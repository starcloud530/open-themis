import { describe, expect, it } from "vitest";
import {
  defaultGroupConfig,
  groupConfigSchema,
  type Guard,
  type QaTemplate,
  type Rag,
  type TemplateStore,
} from "@themis/contracts";
import { createScriptedModelClient, type ModelResponse } from "@themis/metis-core";
import { createCsAgent } from "./csagent.js";

const templates: QaTemplate[] = [
  {
    family: "cancel_subscription",
    group_id: "G-fixture-a",
    questions: ["How to cancel subscription?"],
    answers: ["Cancel via Google Play subscriptions page."],
  },
];

const templateStore: TemplateStore = {
  async byGroup(groupId) {
    return templates.filter((t) => t.group_id === groupId);
  },
  async upsert() {},
  async searchByKeywords(groupId, keywordsText, limit) {
    const group = templates.filter((t) => t.group_id === groupId);
    const kws = keywordsText.toLowerCase().split(/\s+/).filter(Boolean);
    return group
      .map((t) => {
        const blob = [...t.questions, ...t.answers].join("\n").toLowerCase();
        const score = kws.filter((k) => blob.includes(k)).length;
        return {
          family: t.family,
          score,
          matched_snippets: score > 0 ? [t.answers[0]!] : [],
          example_questions: t.questions,
          approved_answers: t.answers,
        };
      })
      .filter((h) => h.score > 0)
      .slice(0, limit);
  },
};

const rag: Rag = {
  async retrieve() {
    return { hits: [] };
  },
};

const passGuard: Guard = {
  async review({ draft }) {
    return { verdict: "pass", reply: draft, reasons: [] };
  },
};

const blockGuard: Guard = {
  async review() {
    return { verdict: "block", reply: null, reasons: ["forbidden_commitment"] };
  },
};

const noUsage = { prompt_tokens: 10, completion_tokens: 5 };
const QUOTE = "Cancel via Google Play subscriptions page.";

function toolCall(name: string, args: unknown): ModelResponse {
  return {
    text: "",
    toolCalls: [{ id: `call_${name}_${Math.random().toString(36).slice(2, 6)}`, name, arguments: JSON.stringify(args) }],
    usage: noUsage,
  };
}

function llmMock() {
  return { provider: "mock" as const, base_url: "", api_key: "", model: "scripted" };
}

function buildAgent(script: Parameters<typeof createScriptedModelClient>[0], guard: Guard | null) {
  return createCsAgent({
    llm: llmMock(),
    groupConfig: () => defaultGroupConfig,
    templates: templateStore,
    rag,
    guard,
    modelClient: createScriptedModelClient(script),
  });
}

const baseInput = {
  groupId: "G-fixture-a",
  conversationId: "conv1",
  query: "how to cancel subscription",
  originalMessage: "how to cancel subscription",
};

/** Happy path: search → submit_evidence → submit_reply */
function happyPath(): ModelResponse[] {
  return [
    toolCall("search_templates", { keywords_text: "cancel subscription", limit: 20 }),
    toolCall("submit_evidence", {
      found: true,
      evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
    }),
    toolCall("submit_reply", {
      reply: "You can cancel on the Google Play subscriptions page.",
      evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
      disposition: "auto_send",
    }),
  ];
}

describe("createCsAgent", () => {
  it("检索→submit_evidence→submit_reply：input_type=0", async () => {
    const agent = buildAgent(happyPath(), passGuard);
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("reply");
    expect(res.inputType).toBe(0);
    expect(res.matchedType).toBe("cancel_subscription");
    expect(res.attempts).toBe(1);
  });

  it("found=false：跳过 Phase2，input_type=1", async () => {
    const agent = buildAgent(
      [
        toolCall("search_templates", { keywords_text: "zzz", limit: 20 }),
        toolCall("submit_evidence", { found: false, evidence: [] }),
      ],
      passGuard,
    );
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("escalate");
    expect(res.inputType).toBe(1);
    expect(res.gateReason).toBe("no_evidence_found");
    expect(res.reply).toBeNull();
  });

  it("纯文本想溜：强制重续后仍可完成", async () => {
    const agent = buildAgent(
      [
        { text: "I will just answer without tools.", toolCalls: [], usage: noUsage },
        toolCall("search_templates", { keywords_text: "cancel subscription", limit: 20 }),
        toolCall("submit_evidence", {
          found: true,
          evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
        }),
        toolCall("submit_reply", {
          reply: QUOTE,
          evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
          disposition: "auto_send",
        }),
      ],
      passGuard,
    );
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("reply");
    expect(res.attempts).toBe(1);
  });

  it("证据 includes 失败留在 Phase1，自纠后进入 Phase2", async () => {
    const agent = buildAgent(
      [
        toolCall("search_templates", { keywords_text: "cancel subscription", limit: 20 }),
        toolCall("submit_evidence", {
          found: true,
          evidence: [{ kind: "template", id: "cancel_subscription", quote: "NOT IN HAYSTACK" }],
        }),
        toolCall("submit_evidence", {
          found: true,
          evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
        }),
        toolCall("submit_reply", {
          reply: QUOTE,
          evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
          disposition: "auto_send",
        }),
      ],
      passGuard,
    );
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("reply");
    expect(res.attempts).toBe(1);
  });

  it("guard 持续 block：重试用尽后兜底转人工", async () => {
    const once = () => [
      toolCall("search_templates", { keywords_text: "cancel subscription", limit: 20 }),
      toolCall("submit_evidence", {
        found: true,
        evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
      }),
      toolCall("submit_reply", {
        reply: "I promise a full refund!",
        evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
      }),
    ];
    const agent = buildAgent([...once(), ...once(), ...once()], blockGuard);
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("escalate");
    expect(res.attempts).toBe(3);
    expect(res.gateReason).toContain("guard_block");
  });

  it("groupConfigSchema defaults max_iterations=6", () => {
    expect(groupConfigSchema.parse({}).agent.max_iterations).toBe(6);
  });

  it("Phase1+Phase2 共享 max_iterations：预算=3 时 happy path 成功", async () => {
    const agent = createCsAgent({
      llm: llmMock(),
      groupConfig: () => ({
        ...defaultGroupConfig,
        agent: {
          ...defaultGroupConfig.agent,
          max_iterations: 3,
          gate: { ...defaultGroupConfig.agent.gate, max_retries: 0 },
        },
      }),
      templates: templateStore,
      rag,
      guard: passGuard,
      modelClient: createScriptedModelClient(happyPath()),
    });
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("reply");
    expect(res.attempts).toBe(1);
  });

  it("Phase1+Phase2 共享 max_iterations：Phase1 用尽后不再给 Phase2 额外 turn", async () => {
    const agent = createCsAgent({
      llm: llmMock(),
      groupConfig: () => ({
        ...defaultGroupConfig,
        agent: {
          ...defaultGroupConfig.agent,
          max_iterations: 2,
          gate: { ...defaultGroupConfig.agent.gate, max_retries: 0 },
        },
      }),
      templates: templateStore,
      rag,
      guard: passGuard,
      // Phase1: search + submit_evidence (=2) → turnsLeft=0 → 不得再跑 Phase2
      modelClient: createScriptedModelClient([
        toolCall("search_templates", { keywords_text: "cancel subscription", limit: 20 }),
        toolCall("submit_evidence", {
          found: true,
          evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
        }),
        toolCall("submit_reply", {
          reply: "should not run",
          evidence: [{ kind: "template", id: "cancel_subscription", quote: QUOTE }],
          disposition: "auto_send",
        }),
      ]),
    });
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("escalate");
    expect(res.gateReason).toContain("shared_max_iterations_exhausted");
  });
});
