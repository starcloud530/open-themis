import { z } from "zod";
import { tool, type MetisTool } from "@themis/metis-core";
import {
  dispositionSchema,
  evidenceSchema,
  knownOpenToolPackages,
  type EmbedClient,
  type Evidence,
  type OpenToolPackage,
  type Rag,
  type TemplateStore,
  type VisionClient,
} from "@themis/contracts";
import { tokenOverlapCoverage } from "@themis/text";
import type { Collector } from "./collector.js";
import { ok, rejected } from "./toolfail.js";
import { searchTemplateFamilies } from "./template-search.js";

/** 工具构建依赖：按单次请求绑定（collector 每个请求独立） */
export interface HarnessDeps {
  groupId: string;
  templates: TemplateStore;
  rag: Rag;
  collector: Collector;
  gate: { require_evidence: boolean };
  /** 可选：话术库语义检索；缺省时仅用 token 重叠 */
  embedClient?: EmbedClient;
  /** Vision captioner for image2text; null/undefined → tool returns unavailable text (passthrough) */
  vision?: VisionClient | null;
}

/** collectTools 选项：未知工具包默认抛错；strict:false 时 warn + skip */
export interface CollectToolsOptions {
  /**
   * When true (default), unknown `agent.tools` package names throw.
   * When false, unknown packages are skipped with a console.warn (observable, non-fatal).
   */
  strict?: boolean;
}

const IMAGE2TEXT_UNAVAILABLE =
  "Tool unavailable: vision client not configured. Cannot describe images for now; continue from the user's text or escalate_to_human.";

function image2textFailureMessage(reason: string): string {
  const short = reason.replace(/\s+/gu, " ").trim().slice(0, 180) || "unknown error";
  return `Tool error: ${short}. Cannot describe images for now; continue from the user's text or escalate_to_human.`;
}

function safeUrlHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "(invalid-url)";
  }
}

/** quote 原文比对前归一化：大小写与连续空白不算改动，其余必须逐字一致 */
function normalizeForQuote(text: string): string {
  return text.toLowerCase().replace(/\s+/gu, " ").trim();
}

/** 过短的摘录（如单个词）没有锚定意义，不算有效 quote */
const MIN_QUOTE_LENGTH = 8;

/** auto_send 时 reply 须与至少一条 template quote 有足够 token 重合，防「无关摘录 + 跑偏回复」 */
const AUTO_SEND_QUOTE_COVERAGE_THRESHOLD = 0.25;

function quoteBackedBy(quote: string, backings: string[]): boolean {
  const q = normalizeForQuote(quote);
  if (q.length < MIN_QUOTE_LENGTH) return false;
  return backings.some((b) => normalizeForQuote(b).includes(q));
}

/** 供 auto_send 路径：回复与话术 quote 的 token 重合度须达阈值 */
export function replyAlignsWithQuotesForAutoSend(reply: string, evidence: Evidence[]): boolean {
  const templateQuotes = evidence
    .filter((e) => e.kind === "template" && e.quote !== undefined)
    .map((e) => e.quote!);
  if (templateQuotes.length === 0) return false;
  return templateQuotes.some(
    (quote) => tokenOverlapCoverage(reply, quote) >= AUTO_SEND_QUOTE_COVERAGE_THRESHOLD,
  );
}

function searchTemplatesTool(deps: HarnessDeps): MetisTool {
  return tool({
    name: "search_templates",
    description:
      "Search the canned-reply (QA template) library of this business line (exact/normalized match first, " +
      "then semantic similarity when embedding is configured, otherwise keyword token overlap). " +
      "Returns the top matching template families with their example questions and approved answers. " +
      "Use the returned family id as evidence when submitting a reply based on a template.",
    schema: z.object({
      query: z
        .string()
        .describe("Search query: prefer English if the translator ran; otherwise pass user text as-is"),
    }),
    execute: async ({ query }) => {
      deps.collector.countToolCall("search_templates");
      const templates = await deps.templates.byGroup(deps.groupId);
      const hits = await searchTemplateFamilies(templates, query, 3, {
        embedClient: deps.embedClient,
      });

      for (const h of hits) {
        const t = templates.find((x) => x.family === h.family);
        if (t) deps.collector.seenTemplateFamilies.set(t.family, t.answers);
      }

      if (hits.length === 0) {
        return ok([], "No template matched. Try search_kb, or escalate_to_human if the topic is out of scope.");
      }
      return ok(
        hits.map(({ family, score, example_questions, approved_answers }) => ({
          family,
          score,
          example_questions,
          approved_answers,
        })),
      );
    },
  });
}

function searchKbTool(deps: HarnessDeps): MetisTool {
  return tool({
    name: "search_kb",
    description:
      "Search the knowledge base of this business line (vector / full-text / graph fused recall). " +
      "Returns evidence chunks with ids. Use the returned chunk id as evidence when submitting " +
      "a reply grounded in KB content.",
    schema: z.object({
      query: z
        .string()
        .describe("Search query: prefer English if the translator ran; otherwise pass user text as-is"),
    }),
    execute: async ({ query }) => {
      deps.collector.countToolCall("search_kb");
      const { hits } = await deps.rag.retrieve({ groupId: deps.groupId, query });
      for (const h of hits) deps.collector.seenKbIds.set(h.chunk_id, h.content);
      if (hits.length === 0) {
        return ok([], "No KB evidence found. If templates also have nothing, escalate_to_human.");
      }
      return ok(
        hits.map((h) => ({
          id: h.chunk_id,
          score: Number(h.score.toFixed(2)),
          content: h.content,
        })),
      );
    },
  });
}

function image2textTool(deps: HarnessDeps): MetisTool {
  return tool({
    name: "image2text",
    description:
      "Describe an image at a public HTTPS URL using a vision model. " +
      "Call this when the user message contains [Image: <url>] before searching templates. " +
      "Returns a text description (or a failure notice — never invent image contents if it fails).",
    schema: z.object({
      image_url: z.string().describe("The image URL from [Image: ...] in the user message"),
      hint: z
        .string()
        .optional()
        .describe("Optional focus hint, e.g. 'error banner' or 'withdrawal screen'"),
    }),
    execute: async ({ image_url, hint }) => {
      deps.collector.countToolCall("image2text");
      const url = (image_url ?? "").trim();
      if (!url) {
        return rejected("image_url is required. Pass the URL from [Image: ...] in the user message.");
      }
      if (!/^https?:\/\//iu.test(url)) {
        return rejected("image_url must be an http(s) URL.");
      }

      const host = safeUrlHost(url);
      const started = Date.now();
      if (!deps.vision) {
        console.warn("[image2text] unavailable", { groupId: deps.groupId, host });
        return ok({ description: IMAGE2TEXT_UNAVAILABLE, ok: false });
      }

      try {
        const prompt = hint?.trim()
          ? `Focus on: ${hint.trim()}. Describe this customer-support screenshot objectively in 2–5 English sentences.`
          : undefined;
        const result = await deps.vision.describeImage({ imageUrl: url, prompt });
        const ms = Date.now() - started;
        console.info("[image2text] ok", {
          groupId: deps.groupId,
          host,
          ms,
          model: result.model ?? null,
          chars: result.text.length,
        });
        return ok({ description: result.text, ok: true });
      } catch (err) {
        const ms = Date.now() - started;
        const reason = err instanceof Error ? err.message : String(err);
        console.warn("[image2text] fail", { groupId: deps.groupId, host, ms, reason: reason.slice(0, 200) });
        return ok({ description: image2textFailureMessage(reason), ok: false });
      }
    },
  });
}

function escalateTool(deps: HarnessDeps): MetisTool {
  return tool({
    name: "escalate_to_human",
    description:
      "Hand the conversation over to a human agent. Use when the question is out of scope, " +
      "evidence is insufficient, the user explicitly asks for a human, or there is legal/refund risk. " +
      "This ends the run.",
    schema: z.object({
      reason: z.string().describe("Short reason for the handover"),
    }),
    returnDirectly: true,
    shouldReturn: (result) => (result as { status?: string })?.status === "OK",
    execute: async ({ reason }) => {
      deps.collector.countToolCall("escalate_to_human");
      deps.collector.escalate(reason);
      return ok({ escalated: true });
    },
  });
}

function submitReplyTool(deps: HarnessDeps): MetisTool {
  return tool({
    name: "submit_reply",
    description:
      "Submit the final reply to the user. Every reply MUST cite evidence: template families from " +
      "search_templates results and/or KB chunk ids from search_kb results of THIS conversation. " +
      "Rephrasing template answers is allowed, but never invent facts beyond the evidence. This ends the run.",
    schema: z.object({
      reply: z.string().describe("Final reply text, in the user's language"),
      evidence: z.array(evidenceSchema).describe(
        'Evidence list, e.g. [{"kind":"template","id":"cancel_subscription","quote":"<verbatim excerpt>"}]. ' +
          "Each entry SHOULD include a 'quote': a verbatim excerpt (copied exactly, no paraphrasing) from " +
          "the approved answer / KB chunk backing your reply. A reply only qualifies for auto-send when " +
          "every evidence entry carries a verified quote; without quotes it goes to human review.",
      ),
      disposition: dispositionSchema.optional().describe(
        "Your delivery judgment. 'auto_send': the cited template fully covers the question and the reply " +
          "can go out without human review (only honored when template evidence backs it). " +
          "'needs_human_review': you are unsure or the reply goes beyond canned answers — a human will " +
          "review it before sending. Omit if you have no opinion.",
      ),
    }),
    returnDirectly: true,
    shouldReturn: (result) => (result as { status?: string })?.status === "OK",
    execute: async ({ reply, evidence, disposition }) => {
      deps.collector.countToolCall("submit_reply");
      if (deps.gate.require_evidence && evidence.length === 0) {
        return rejected(
          "Evidence is required. Call search_templates / search_kb first, then cite what you found; " +
            "if nothing supports an answer, call escalate_to_human instead.",
        );
      }
      const unknown = evidence.filter((e) =>
        e.kind === "template"
          ? !deps.collector.seenTemplateFamilies.has(e.id)
          : !deps.collector.seenKbIds.has(e.id),
      );
      if (unknown.length > 0) {
        return rejected(
          `Unknown evidence ids: ${unknown.map((e) => `${e.kind}:${e.id}`).join(", ")}. ` +
            "Evidence must come from search_templates / search_kb results in this conversation.",
        );
      }
      // quote 原文校验：带了 quote 就必须是本轮召回内容的逐字摘录，伪造/改写直接拒绝
      const badQuotes = evidence.filter((e) => {
        if (e.quote === undefined) return false;
        const backings =
          e.kind === "template"
            ? (deps.collector.seenTemplateFamilies.get(e.id) ?? [])
            : [deps.collector.seenKbIds.get(e.id) ?? ""];
        return !quoteBackedBy(e.quote, backings);
      });
      if (badQuotes.length > 0) {
        return rejected(
          `Quote verification failed for: ${badQuotes.map((e) => `${e.kind}:${e.id}`).join(", ")}. ` +
            "A quote must be a verbatim excerpt (at least a full phrase, copied exactly) from that " +
            "evidence's content returned in this conversation. Fix the quote or omit it.",
        );
      }
      let effectiveDisposition = disposition;
      if (
        disposition === "auto_send" &&
        !replyAlignsWithQuotesForAutoSend(reply, evidence)
      ) {
        effectiveDisposition = "needs_human_review";
      }
      deps.collector.submit(reply, evidence, effectiveDisposition);
      return ok({ submitted: true });
    },
  });
}

/**
 * 开源默认工具包注册表（键与 `@themis/contracts` 的 `OPEN_TOOL_PACKAGES` 对齐）。
 * 组配置 `agent.tools` 按名装配；`submit_reply` 恒定挂载（Run 的唯一合法出口之一）。
 *
 * - templates → search_templates
 * - kb → search_kb
 * - escalate → escalate_to_human
 * - image2text → image2text（可插拔 VisionClient；缺省返回不可用文案，不崩溃）
 */
const PACKAGES: Record<OpenToolPackage, (deps: HarnessDeps) => MetisTool[]> = {
  templates: (deps) => [searchTemplatesTool(deps)],
  kb: (deps) => [searchKbTool(deps)],
  escalate: (deps) => [escalateTool(deps)],
  image2text: (deps) => [image2textTool(deps)],
};

export function collectTools(
  names: readonly string[],
  deps: HarnessDeps,
  options?: CollectToolsOptions,
): MetisTool[] {
  const strict = options?.strict ?? true;
  const tools: MetisTool[] = [];
  for (const name of names) {
    const build = PACKAGES[name as OpenToolPackage];
    if (!build) {
      if (strict) throw new Error(`harness: unknown tool package "${name}"`);
      console.warn(`[harness] unknown tool package "${name}" — skipped (strict=false)`);
      continue;
    }
    tools.push(...build(deps));
  }
  tools.push(submitReplyTool(deps));
  return tools;
}

/** Open-source package names; delegated to contracts so Web/Settings stay aligned. */
export function knownToolPackages(): string[] {
  return [...knownOpenToolPackages()];
}
