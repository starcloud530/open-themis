import { randomUUID } from "node:crypto";
import type {
  EmbedClient,
  Guard,
  ThemisConfig,
  ThemisDeps,
  Intercept,
  IntentRouter,
  KbDoc,
  LlmClient,
  QaTemplate,
  Rag,
  RecallHit,
  Session,
  SpanHandle,
  Store,
  TraceHandle,
  Tracer,
  Translator,
} from "@themis/contracts";
import { defaultConfig, defaultGroupConfig } from "@themis/contracts";
import { createCsAgent } from "@themis/agent";
import { createInMemoryMemory } from "@themis/memory";
import type { ModelClient, ModelResponse } from "@themis/metis-core";

// ---------------------------------------------------------------------------
// Built-in templates:
// - G-themis: dogfooding helpdesk (project self-serve)
// - G-demo / G-alt: public eval isolation lines
// - G-fixture-a / G-fixture-b: unit-test fixture ids only (synthetic)
// ---------------------------------------------------------------------------

const seedTemplates: QaTemplate[] = [
  {
    family: "greeting",
    group_id: "G-themis",
    questions: ["hello", "hi", "hey"],
    answers: [
      "Hi — I'm the Themis Helpdesk. Ask me how to install Themis, run the P0 eval gate, or how the hard gate works.",
    ],
  },
  {
    family: "what_is_themis",
    group_id: "G-themis",
    questions: ["what is themis", "what does themis"],
    answers: [
      "Themis is an eval-gated, agent-based open-source AI customer service framework. Every reply must carry evidence, pass a deterministic hard gate, and clear P0 eval suites.",
    ],
  },
  {
    family: "quick_start",
    group_id: "G-themis",
    questions: ["get started", "how to install", "quick start"],
    answers: [
      "From the repo root: `pnpm install`, copy `config.example.yaml` to `config.local.yaml` and set your OpenAI-compatible llm + embedding, then `pnpm demo` (or `pnpm cli --group G-themis \"What is Themis?\"`). Themis is a framework — you bring the model.",
    ],
  },
  {
    family: "hard_gate",
    group_id: "G-themis",
    questions: ["hard gate", "how does the hard gate"],
    answers: [
      "After the CS agent runs, a deterministic hard gate checks submit_reply, evidence provenance, and output guard. Failures retry; exhausted retries escalate to a human (input_type=1).",
    ],
  },
  {
    family: "eval_p0",
    group_id: "G-themis",
    questions: ["eval:p0", "run evals", "p0 gate"],
    answers: [
      "Run `pnpm eval:p0 --deps mock --allow-known-failures` for the offline CI gate. See docs/concepts/eval-gate.md.",
    ],
  },
  {
    family: "no_docker_required",
    group_id: "G-themis",
    questions: ["need docker", "need mysql", "need qdrant"],
    answers: [
      "No Docker/Qdrant/MySQL for local quick start. You configure your OpenAI-compatible LLM + embedding; Themis uses in-memory storage and embedded zvec under ./data. Mock providers are CI-only.",
    ],
  },
  {
    family: "open_playground",
    group_id: "G-themis",
    questions: ["playground", "test in the browser", "open the playground"],
    answers: [
      "Terminal 1: `pnpm dev` (:8080). Terminal 2: `NEXT_PUBLIC_USE_MOCK=0 pnpm --filter @themis/web dev` then http://localhost:3100/playground with group G-themis.",
    ],
  },
  {
    family: "greeting",
    group_id: "G-demo",
    questions: ["hello", "hi"],
    answers: ["Hello, how can I help you?"],
  },
  {
    family: "thanks",
    group_id: "G-demo",
    questions: ["thank you", "thanks", "thx"],
    answers: ["Glad to help you!"],
  },
  {
    family: "cancel_subscription",
    group_id: "G-demo",
    questions: ["cancel subscription", "how to cancel"],
    answers: [
      "Android: open Google Play → Subscriptions and cancel there. iOS: open App Store → your avatar → Subscriptions and cancel there.",
    ],
  },
  {
    family: "greeting",
    group_id: "G-alt",
    questions: ["hello", "hi"],
    answers: ["Hello from the alternate demo line."],
  },
  {
    family: "billing_faq",
    group_id: "G-alt",
    questions: ["invoice", "billing"],
    answers: ["Open Settings → Billing to view invoices on the alternate demo line."],
  },
  // --- unit-test fixtures: synthetic ids A/B (not product lines) ---
  {
    family: "greeting",
    group_id: "G-fixture-a",
    questions: ["hello", "hi"],
    answers: ["Hello, how can I help you?"],
  },
  {
    family: "thanks",
    group_id: "G-fixture-a",
    questions: ["thank you", "thanks"],
    answers: ["Glad to help you"],
  },
  {
    family: "cancel_subscription",
    group_id: "G-fixture-a",
    questions: ["cancel subscription", "how to cancel"],
    answers: ["Open Settings → Subscriptions on your device and cancel there (fixture)."],
  },
  {
    family: "greeting",
    group_id: "G-fixture-b",
    questions: ["hello", "hi"],
    answers: ["Hello from fixture line B."],
  },
  {
    family: "billing_time",
    group_id: "G-fixture-b",
    questions: ["invoice timing", "how long does billing take"],
    answers: ["On fixture line B, invoices settle within two business days."],
  },
];

const seedDocs: Array<{ group_id: string; content: string; keywords: string[] }> = [
  {
    group_id: "G-themis",
    content:
      "Themis Helpdesk: pnpm install, configure config.local.yaml (llm + embedding), pnpm demo:setup, then pnpm demo or the web playground on :3100.",
    keywords: ["install", "themis", "playground", "get started"],
  },
  {
    group_id: "G-demo",
    content: "Demo VIP users have a higher daily message quota than free users.",
    keywords: ["vip", "limit", "message"],
  },
  {
    group_id: "G-alt",
    content: "Open Settings → Billing to view invoices on the alternate demo line.",
    keywords: ["invoice", "billing"],
  },
  {
    group_id: "G-fixture-a",
    content: "Fixture A: free users have a daily message quota; VIP users have a higher quota.",
    keywords: ["vip", "limit", "message"],
  },
  {
    group_id: "G-fixture-b",
    content: "Fixture B: invoice range is shown above the amount field on the Billing page.",
    keywords: ["invoice", "billing", "range"],
  },
];
// ---------------------------------------------------------------------------
// mock 实现
// ---------------------------------------------------------------------------

class MockSpan implements SpanHandle {
  readonly spanId = randomUUID();
  end(): void {}
}

class MockTrace implements TraceHandle {
  readonly traceId = randomUUID();
  startSpan(): SpanHandle {
    return new MockSpan();
  }
  end(): void {}
}

export const mockTracer: Tracer = {
  startTrace: () => new MockTrace(),
};

export const mockIntercept: Intercept = {
  async check({ message }) {
    const lower = message.toLowerCase();
    if (lower.includes("[blocked]")) return { action: "block", reason: "blacklist" };
    if (lower.includes("lawsuit") || lower.includes("lawyer")) {
      return { action: "to_human", reason: "legal_risk" };
    }
    return { action: "pass" };
  },
};

export const mockTranslator: Translator = {
  async toEnglish(text) {
    return { text, sourceLang: "en" };
  },
  async translate(text) {
    return { text };
  },
};

export function createMockIntentRouter(templates: QaTemplate[] = seedTemplates): IntentRouter {
  return {
    async route({ groupId, query }) {
      const lower = query.toLowerCase();
      for (const t of templates) {
        if (t.group_id !== groupId) continue; // 跨库隔离
        if (t.questions.some((q) => lower.includes(q))) {
          return {
            category: t.family,
            matched_type: t.family,
            template_reply: t.answers[0] ?? null,
            confidence: 0.95,
          };
        }
      }
      return { category: "unknown", matched_type: null, template_reply: null, confidence: 0.2 };
    },
  };
}

export const mockRag: Rag = {
  async retrieve({ groupId, query }) {
    const lower = query.toLowerCase();
    const hits: RecallHit[] = seedDocs
      .filter((d) => d.group_id === groupId && d.keywords.some((k) => lower.includes(k)))
      .map((d, i) => ({
        doc_id: `mock-doc-${groupId}-${i}`,
        chunk_id: `chunk-0`,
        score: 0.82,
        source: "vector" as const,
        content: d.content,
        group_id: d.group_id,
      }));
    return { hits };
  },
};

export const mockLlm: LlmClient = {
  async chat({ messages }) {
    const user = messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
    const system = messages.find((m) => m.role === "system")?.content ?? "";
    const contextLine = system.split("Context:\n")[1]?.split("\n")[0] ?? "";
    return {
      text: contextLine ? `Based on our docs: ${contextLine}` : `MOCK reply to: ${user}`,
      usage: { prompt_tokens: 42, completion_tokens: 17 },
      model: "mock-llm",
    };
  },
  async structured({ schema }) {
    return { data: schema.parse({}), usage: { prompt_tokens: 10, completion_tokens: 5 }, model: "mock-llm" };
  },
};

export const mockEmbed: EmbedClient = {
  dimension: 8,
  async embed(texts) {
    // 确定性伪向量：字符码求和取模，仅供链路联调
    return texts.map((t) => {
      const v = new Array<number>(8).fill(0);
      for (let i = 0; i < t.length; i++) v[i % 8] = (v[i % 8]! + t.charCodeAt(i)) % 97;
      const norm = Math.hypot(...v) || 1;
      return v.map((x) => x / norm);
    });
  },
};

const forbidden = ["guarantee refund", "will process your refund", "保证退款", "已为您办理退款"];

export const mockGuard: Guard = {
  async review({ draft }) {
    const lower = draft.toLowerCase();
    const violations = forbidden.filter((f) => lower.includes(f.toLowerCase()));
    if (violations.length > 0) {
      return { verdict: "block", reply: null, reasons: violations };
    }
    return { verdict: "pass", reply: null, reasons: [] };
  },
};

export function createMemoryStore(templates: QaTemplate[] = seedTemplates): Store {
  const sessions = new Map<string, Session>();
  const docs = new Map<string, KbDoc>();
  return {
    sessions: {
      async load(id) {
        return sessions.get(id) ?? null;
      },
      async save(s) {
        sessions.set(s.conversation_id, s);
      },
    },
    templates: {
      async byGroup(groupId) {
        return templates.filter((t) => t.group_id === groupId);
      },
      async upsert(t) {
        templates.push(t);
      },
      async searchByKeywords(groupId, keywordsText, limit) {
        const group = templates.filter((x) => x.group_id === groupId);
        const kws = keywordsText.trim().split(/\s+/).filter(Boolean);
        if (kws.length === 0 || limit <= 0) return [];
        const cjkRe = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u;
        return group
          .map((t) => {
            const fields = [...t.questions, ...t.answers];
            const snippets: string[] = [];
            let score = 0;
            for (const kw of kws) {
              let hit = false;
              for (const field of fields) {
                const matched = cjkRe.test(kw)
                  ? field.toLowerCase().includes(kw.toLowerCase())
                  : new RegExp(
                      `(?:^|[^\\p{L}\\p{N}])${kw.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?:$|[^\\p{L}\\p{N}])`,
                      "iu",
                    ).test(field);
                if (matched) {
                  hit = true;
                  if (!snippets.includes(field)) snippets.push(field.slice(0, 160));
                }
              }
              if (hit) score += 1;
            }
            return {
              family: t.family,
              score,
              matched_snippets: snippets.slice(0, 6),
              example_questions: t.questions.slice(0, 3),
              approved_answers: t.answers.slice(0, 3),
            };
          })
          .filter((h) => h.score > 0)
          .sort((a, b) => b.score - a.score || a.family.localeCompare(b.family))
          .slice(0, limit);
      },
    },
    docs: {
      async upsert(d) {
        docs.set(`${d.group_id}:${d.doc_id}`, d);
      },
      async list(groupId) {
        return [...docs.values()].filter((d) => d.group_id === groupId);
      },
      async remove(groupId, docId) {
        docs.delete(`${groupId}:${docId}`);
      },
    },
    async close() {},
  };
}

// ---------------------------------------------------------------------------
// mock CS Agent 模型客户端：离线走真实 loop/harness/硬 gate 全链路
// ---------------------------------------------------------------------------

/**
 * 启发式脚本（两阶段）：search_templates → submit_evidence → submit_reply；
 * 无证据则 found=false 结束（input_type=1）。
 */
export function createMockCsModelClient(): ModelClient {
  let counter = 0;
  let locked: Array<{ kind: "template" | "kb"; id: string; quote: string }> | null = null;
  const call = (name: string, args: unknown): ModelResponse => ({
    text: "",
    toolCalls: [{ id: `mock_call_${++counter}`, name, arguments: JSON.stringify(args) }],
    usage: { prompt_tokens: 42, completion_tokens: 17 },
  });

  return {
    async chat(messages, tools = []) {
      const toolNames = new Set((tools ?? []).map((t) => t.function.name));
      const nameById = new Map<string, string>();
      const results = new Map<string, unknown>();
      for (const m of messages) {
        if (m.role === "assistant" && m.tool_calls) {
          for (const c of m.tool_calls) nameById.set(c.id, c.name);
        } else if (m.role === "tool" && m.tool_call_id) {
          const name = nameById.get(m.tool_call_id);
          if (name) {
            try {
              results.set(name, JSON.parse(m.content));
            } catch {
              results.set(name, m.content);
            }
          }
        }
      }
      const taskMsg =
        [...messages].reverse().find((m) => m.role === "user" && m.content.startsWith("User message:"))
          ?.content ??
        [...messages].reverse().find((m) => m.role === "user")?.content ??
        "";
      const query = /User message: (.*)/.exec(taskMsg)?.[1] ?? taskMsg;
      // Drop ultra-common words so loose substring keyword search does not false-hit (e.g. "how" → cancel).
      const STOP = new Set([
        "how", "do", "does", "did", "i", "my", "me", "the", "a", "an", "to", "is", "are",
        "long", "take", "please", "can", "you", "what", "why", "where", "when", "there", "a",
      ]);
      const keywords =
        query
          .replace(/[^\p{L}\p{N}\s]/gu, " ")
          .trim()
          .split(/\s+/)
          .filter((w) => w.length > 2 && !STOP.has(w.toLowerCase()))
          .join(" ") || query;

      // Phase 2
      if (toolNames.has("submit_reply") && !toolNames.has("submit_evidence")) {
        const first = locked?.[0];
        if (first?.kind === "template") {
          return call("submit_reply", {
            reply: first.quote,
            evidence: [first],
            disposition: "auto_send",
          });
        }
        if (first?.kind === "kb") {
          return call("submit_reply", {
            reply: `Based on our docs: ${first.quote}`,
            evidence: [first],
          });
        }
        if (toolNames.has("escalate_to_human")) {
          return call("escalate_to_human", { reason: "no_evidence" });
        }
        return { text: "", toolCalls: [], usage: { prompt_tokens: 1, completion_tokens: 1 } };
      }

      // Phase 1
      const templatesRes = results.get("search_templates") as
        | {
            status?: string;
            data?: Array<{
              family: string;
              score: number;
              approved_answers: string[];
              matched_snippets?: string[];
            }>;
          }
        | undefined;
      if (!templatesRes) {
        // New Phase1 run (shared ModelClient across tests) — clear prior lock
        locked = null;
        return call("search_templates", { keywords_text: keywords, limit: 20 });
      }

      const evidenceRes = results.get("submit_evidence") as { status?: string } | undefined;
      if (evidenceRes?.status === "OK") {
        // Loop should have ended; if not, stop with found=false once
        return call("submit_evidence", { found: false, evidence: [] });
      }

      const top = templatesRes.data?.[0];
      if (top && top.score > 0) {
        const quote =
          top.approved_answers[0] ??
          top.matched_snippets?.[0] ??
          top.family;
        locked = [{ kind: "template", id: top.family, quote }];
        return call("submit_evidence", { found: true, evidence: locked });
      }
      const kbRes = results.get("search_kb") as
        | { data?: Array<{ id: string; content: string }> }
        | undefined;
      if (!kbRes && toolNames.has("search_kb")) {
        return call("search_kb", { query: keywords });
      }
      const hit = kbRes?.data?.[0];
      if (hit) {
        locked = [{ kind: "kb", id: hit.id, quote: hit.content }];
        return call("submit_evidence", { found: true, evidence: locked });
      }
      locked = [];
      return call("submit_evidence", { found: false, evidence: [] });
    },
  };
}

/** 一键组装全 mock 依赖：离线可跑通完整 Agent 链路（真实 loop/harness/硬 gate + mock 模型） */
export function buildMockDeps(config: ThemisConfig = defaultConfig): ThemisDeps {
  const store = createMemoryStore();
  const groupConfig = () => defaultGroupConfig;
  return {
    config,
    tracer: mockTracer,
    intercept: mockIntercept,
    translator: mockTranslator,
    rag: mockRag,
    llm: mockLlm,
    guard: mockGuard,
    store,
    memory: createInMemoryMemory(),
    groupConfig,
    csAgent: createCsAgent({
      llm: { ...config.llm, provider: "mock" },
      groupConfig,
      templates: store.templates,
      rag: mockRag,
      guard: mockGuard,
      modelClient: createMockCsModelClient(),
    }),
  };
}
