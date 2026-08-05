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
 * 启发式脚本：先查话术（强命中即引用 template 证据 submit），
 * 弱命中转查 kb（有证据即引用 kb 证据 submit），全空转人工。
 * 行为对齐 v1.1 固定管道的 mock 语义，但经由真实工具协议与证据校验。
 */
export function createMockCsModelClient(): ModelClient {
  let counter = 0;
  const call = (name: string, args: unknown): ModelResponse => ({
    text: "",
    toolCalls: [{ id: `mock_call_${++counter}`, name, arguments: JSON.stringify(args) }],
    usage: { prompt_tokens: 42, completion_tokens: 17 },
  });

  return {
    async chat(messages) {
      // 从消息流恢复已执行工具的结果（call_id → name 映射来自 assistant.tool_calls）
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
      // 多轮/重试时历史里有多条 user 消息，任务恒为最后一条 "User message:" 前缀消息
      const taskMsg =
        [...messages].reverse().find((m) => m.role === "user" && m.content.startsWith("User message:"))
          ?.content ??
        [...messages].reverse().find((m) => m.role === "user")?.content ??
        "";
      const query = /User message: (.*)/.exec(taskMsg)?.[1] ?? taskMsg;

      const templatesRes = results.get("search_templates") as
        | { data?: Array<{ family: string; score: number; approved_answers: string[] }> }
        | undefined;
      if (!templatesRes) return call("search_templates", { query });

      const top = templatesRes.data?.[0];
      if (top && top.score >= 0.5) {
        const answer = top.approved_answers[0] ?? "";
        return call("submit_reply", {
          reply: answer,
          evidence: [{ kind: "template", id: top.family, quote: answer }],
        });
      }

      const kbRes = results.get("search_kb") as
        | { data?: Array<{ id: string; content: string }> }
        | undefined;
      if (!kbRes) return call("search_kb", { query });

      const hit = kbRes.data?.[0];
      if (hit) {
        return call("submit_reply", {
          reply: `Based on our docs: ${hit.content}`,
          evidence: [{ kind: "kb", id: hit.id, quote: hit.content }],
        });
      }
      return call("escalate_to_human", { reason: "no_evidence" });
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
    intentRouter: createMockIntentRouter(),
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
