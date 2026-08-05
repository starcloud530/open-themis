import { z } from "zod";
import { tool, type MetisTool } from "@themis/metis-core";
import { dispositionSchema, evidenceSchema, type EmbedClient, type Evidence, type Rag, type TemplateStore } from "@themis/contracts";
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

/** 工具包注册表：组配置 agent.tools 按名装配；submit_reply 恒定挂载（Run 的唯一合法出口之一） */
const PACKAGES: Record<string, (deps: HarnessDeps) => MetisTool[]> = {
  templates: (deps) => [searchTemplatesTool(deps)],
  kb: (deps) => [searchKbTool(deps)],
  escalate: (deps) => [escalateTool(deps)],
};

export function collectTools(names: readonly string[], deps: HarnessDeps): MetisTool[] {
  const tools: MetisTool[] = [];
  for (const name of names) {
    const build = PACKAGES[name];
    if (!build) throw new Error(`harness: unknown tool package "${name}"`);
    tools.push(...build(deps));
  }
  tools.push(submitReplyTool(deps));
  return tools;
}

export function knownToolPackages(): string[] {
  return Object.keys(PACKAGES);
}
