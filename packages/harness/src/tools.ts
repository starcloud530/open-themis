import { z } from "zod";
import { tool, type MetisTool } from "@themis/metis-core";
import {
  dispositionSchema,
  evidenceSchema,
  knownOpenToolPackages,
  type Evidence,
  type OpenToolPackage,
  type Rag,
  type TemplateStore,
  type VisionClient,
} from "@themis/contracts";
import { tokenOverlapCoverage } from "@themis/text";
import type { Collector } from "./collector.js";
import { ok, rejected } from "./toolfail.js";

/** 工具构建依赖：按单次请求绑定（collector 每个请求独立） */
export interface HarnessDeps {
  groupId: string;
  templates: TemplateStore;
  rag: Rag;
  collector: Collector;
  gate: { require_evidence: boolean };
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
  /** Phase1: mount submit_evidence instead of submit_reply */
  phase?: "evidence" | "reply";
  /** Phase2: whether escalate package tools are included when listed in names */
  includeEscalate?: boolean;
}

const DEFAULT_TEMPLATE_LIMIT = 20;
const MAX_TEMPLATE_LIMIT = 50;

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
      "Search the canned-reply (QA template) library with space-separated keywords (Mongo/text highlight). " +
      "Pass keywords_text like \"hello greeting\" or \"vip cancel\". Returns matching families with " +
      "matched_snippets — copy snippets verbatim later into submit_evidence quotes.",
    schema: z.object({
      keywords_text: z
        .string()
        .describe("Space-separated keywords extracted from the user question (prefer English)"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(MAX_TEMPLATE_LIMIT)
        .optional()
        .describe(`Max families to return (default ${DEFAULT_TEMPLATE_LIMIT}, max ${MAX_TEMPLATE_LIMIT})`),
    }),
    execute: async ({ keywords_text, limit }) => {
      deps.collector.countToolCall("search_templates");
      const topK = Math.min(limit ?? DEFAULT_TEMPLATE_LIMIT, MAX_TEMPLATE_LIMIT);
      const hits = await deps.templates.searchByKeywords(deps.groupId, keywords_text, topK);

      for (const h of hits) {
        deps.collector.seenTemplateFamilies.set(h.family, h.approved_answers);
      }

      const payload = hits.map((h) => ({
        family: h.family,
        score: h.score,
        matched_snippets: h.matched_snippets,
        example_questions: h.example_questions,
        approved_answers: h.approved_answers,
      }));
      deps.collector.appendSearchText(JSON.stringify(payload));

      if (hits.length === 0) {
        return ok([], "No template matched. Try different keywords or search_kb.");
      }
      return ok(payload);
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
      const payload = hits.map((h) => ({
        id: h.chunk_id,
        score: Number(h.score.toFixed(2)),
        content: h.content,
      }));
      deps.collector.appendSearchText(JSON.stringify(payload));
      if (hits.length === 0) {
        return ok([], "No KB evidence found. Try other keywords or submit_evidence with found=false.");
      }
      return ok(payload);
    },
  });
}

function submitEvidenceTool(deps: HarnessDeps): MetisTool {
  return tool({
    name: "submit_evidence",
    description:
      "End Phase 1 by submitting evidence. HOW TO PASS VALIDATION: first call search_templates " +
      "(and/or search_kb), then copy a contiguous verbatim substring from the tool return text into " +
      "each evidence quote/text — do NOT paraphrase, translate, summarize, or invent. " +
      "found=true requires a non-empty evidence list whose quotes are substrings of prior search results " +
      "(simple includes check). found=false with empty evidence means nothing usable was found " +
      "(skips reply phase). On REJECTED, fix the quote from search text; do not invent new wording.",
    schema: z.object({
      found: z.boolean().describe("true if usable evidence was found in search results"),
      evidence: z.array(evidenceSchema).describe(
        "When found=true: list with kind/id and quote copied verbatim from search tool output. " +
          "When found=false: empty list [].",
      ),
    }),
    returnDirectly: true,
    shouldReturn: (result) => (result as { status?: string })?.status === "OK",
    execute: async ({ found, evidence }) => {
      deps.collector.countToolCall("submit_evidence");
      if (!found) {
        deps.collector.acceptNoEvidence();
        return ok({ found: false, evidence: [] });
      }
      if (evidence.length === 0) {
        return rejected("found=true requires a non-empty evidence list with verbatim quotes from search results.");
      }
      const haystack = deps.collector.searchHaystack;
      const bad = evidence.filter((e) => {
        const needle = (e.quote ?? "").trim();
        if (!needle) return true;
        if (haystack.includes(needle)) return false;
        // Also accept verbatim quotes from registered seen contents (same session retrieval)
        if (e.kind === "template") {
          const answers = deps.collector.seenTemplateFamilies.get(e.id) ?? [];
          if (answers.some((a) => a.includes(needle))) return false;
        } else {
          const content = deps.collector.seenKbIds.get(e.id) ?? "";
          if (content.includes(needle)) return false;
        }
        return true;
      });
      if (bad.length > 0) {
        return rejected(
          `Evidence includes() check failed for: ${bad.map((e) => `${e.kind}:${e.id}`).join(", ")}. ` +
            "Copy a contiguous substring exactly from prior search_templates/search_kb JSON output into quote.",
        );
      }
      for (const e of evidence) {
        if (e.kind === "template") deps.collector.seenTemplateFamilies.set(e.id, deps.collector.seenTemplateFamilies.get(e.id) ?? []);
      }
      deps.collector.acceptEvidence(evidence);
      return ok({ found: true, evidence });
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
 * - phase=evidence：search* + submit_evidence（无 submit_reply / escalate）
 * - phase=reply（默认）：配置的包 + submit_reply（escalate 仅当包名包含）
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
  const phase = options?.phase ?? "reply";
  const tools: MetisTool[] = [];
  for (const name of names) {
    if (phase === "evidence" && name === "escalate") continue;
    if (phase === "reply" && (name === "templates" || name === "kb" || name === "image2text")) continue;
    const build = PACKAGES[name as OpenToolPackage];
    if (!build) {
      if (strict) throw new Error(`harness: unknown tool package "${name}"`);
      console.warn(`[harness] unknown tool package "${name}" — skipped (strict=false)`);
      continue;
    }
    tools.push(...build(deps));
  }
  if (phase === "evidence") {
    tools.push(submitEvidenceTool(deps));
  } else {
    tools.push(submitReplyTool(deps));
  }
  return tools;
}

/** Open-source package names; delegated to contracts so Web/Settings stay aligned. */
export function knownToolPackages(): string[] {
  return [...knownOpenToolPackages()];
}
