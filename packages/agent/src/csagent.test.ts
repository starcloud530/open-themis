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

describe("createCsAgent", () => {
  it("检索→带证据 submit：首轮过 gate，input_type=0", async () => {
    const agent = buildAgent(
      [
        toolCall("search_templates", { query: "cancel subscription" }),
        toolCall("submit_reply", {
          reply: "You can cancel on the Google Play subscriptions page.",
          evidence: [
            {
              kind: "template",
              id: "cancel_subscription",
              quote: "Cancel via Google Play subscriptions page.",
            },
          ],
        }),
      ],
      passGuard,
    );
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("reply");
    expect(res.inputType).toBe(0);
    expect(res.matchedType).toBe("cancel_subscription");
    expect(res.attempts).toBe(1);
    expect(res.usage.prompt_tokens).toBeGreaterThan(0);
  });

  it("空跑不 submit：注入 UserWarning 重启 Run，第二轮成功", async () => {
    let sawWarning = false;
    const agent = buildAgent(
      [
        // Run1：纯文本自然终止（未 submit）→ gate no_submit
        { text: "I think you can cancel it somehow.", toolCalls: [], usage: noUsage },
        // Run2：脚本步是函数，可断言 warning 已注入历史
        (messages) => {
          sawWarning = messages.some(
            (m) => m.role === "user" && m.content.includes("⚠️"),
          );
          return toolCall("search_templates", { query: "cancel subscription" });
        },
        toolCall("submit_reply", {
          reply: "Cancel via Google Play subscriptions page.",
          evidence: [{ kind: "template", id: "cancel_subscription" }],
        }),
      ],
      passGuard,
    );
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("reply");
    expect(res.attempts).toBe(2);
    expect(sawWarning).toBe(true);
  });

  it("escalate_to_human 是合法出口：outcome=escalate，input_type=1", async () => {
    const agent = buildAgent([toolCall("escalate_to_human", { reason: "out_of_scope" })], passGuard);
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("escalate");
    expect(res.inputType).toBe(1);
    expect(res.gateReason).toBe("escalated:out_of_scope");
  });

  it("guard 持续 block：重试用尽后兜底转人工", async () => {
    const submitOnce = () => [
      toolCall("search_templates", { query: "cancel subscription" }),
      toolCall("submit_reply", {
        reply: "I promise a full refund!",
        evidence: [{ kind: "template", id: "cancel_subscription" }],
      }),
    ];
    // max_retries=2 → 最多 3 轮，每轮 2 步
    const agent = buildAgent([...submitOnce(), ...submitOnce(), ...submitOnce()], blockGuard);
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("escalate");
    expect(res.attempts).toBe(3);
    expect(res.gateReason).toContain("guard_block");
  });

  it("submit 编造证据被工具层拒绝，模型自纠后同轮成功", async () => {
    const agent = buildAgent(
      [
        toolCall("search_templates", { query: "cancel subscription" }),
        toolCall("submit_reply", {
          reply: "made up",
          evidence: [{ kind: "kb", id: "fabricated#0" }],
        }),
        // 工具层 REJECTED 回灌，模型自纠（仍在同一轮 Run 内）
        toolCall("submit_reply", {
          reply: "Cancel via Google Play subscriptions page.",
          evidence: [{ kind: "template", id: "cancel_subscription" }],
        }),
      ],
      passGuard,
    );
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("reply");
    expect(res.attempts).toBe(1);
    expect(res.evidence).toEqual([{ kind: "template", id: "cancel_subscription" }]);
  });

  describe("disposition 交付判断", () => {
    const ragWithHit: Rag = {
      async retrieve() {
        return {
          hits: [
            {
              doc_id: "doc1",
              chunk_id: "doc1#0",
              score: 0.9,
              source: "vector" as const,
              content: "Cancel subscription via the store account page.",
              group_id: "G-fixture-a",
            },
          ],
        };
      },
    };

    function buildAgentWithKb(script: Parameters<typeof createScriptedModelClient>[0]) {
      return createCsAgent({
        llm: llmMock(),
        groupConfig: () => defaultGroupConfig,
        templates: templateStore,
        rag: ragWithHit,
        guard: passGuard,
        modelClient: createScriptedModelClient(script),
      });
    }

    it("auto_send + 话术证据背书 + 全 quote：混合证据也判 0（默认规则应为 2）", async () => {
      const agent = buildAgentWithKb([
        toolCall("search_templates", { query: "cancel subscription" }),
        toolCall("search_kb", { query: "cancel subscription" }),
        toolCall("submit_reply", {
          reply: "Cancel via Google Play subscriptions page.",
          evidence: [
            {
              kind: "template",
              id: "cancel_subscription",
              quote: "Cancel via Google Play subscriptions page.",
            },
            { kind: "kb", id: "doc1#0", quote: "Cancel subscription via the store account page." },
          ],
          disposition: "auto_send",
        }),
      ]);
      const res = await agent.run(baseInput);
      expect(res.outcome).toBe("reply");
      expect(res.inputType).toBe(0);
    });

    it("auto_send 无话术证据：验证不过，维持保守判 2", async () => {
      const agent = buildAgentWithKb([
        toolCall("search_kb", { query: "cancel subscription" }),
        toolCall("submit_reply", {
          reply: "Cancel via the store account page.",
          evidence: [
            { kind: "kb", id: "doc1#0", quote: "Cancel subscription via the store account page." },
          ],
          disposition: "auto_send",
        }),
      ]);
      const res = await agent.run(baseInput);
      expect(res.outcome).toBe("reply");
      expect(res.inputType).toBe(2);
    });

    it("auto_send 缺 quote：原文摘录是判 0 的硬门槛，降为 2", async () => {
      const agent = buildAgentWithKb([
        toolCall("search_templates", { query: "cancel subscription" }),
        toolCall("submit_reply", {
          reply: "Cancel via Google Play subscriptions page.",
          evidence: [{ kind: "template", id: "cancel_subscription" }],
          disposition: "auto_send",
        }),
      ]);
      const res = await agent.run(baseInput);
      expect(res.outcome).toBe("reply");
      expect(res.inputType).toBe(2);
    });

    it("needs_human_review 自降级：纯话术证据 + quote 也判 2（保守方向恒采纳）", async () => {
      const agent = buildAgentWithKb([
        toolCall("search_templates", { query: "cancel subscription" }),
        toolCall("submit_reply", {
          reply: "Cancel via Google Play subscriptions page.",
          evidence: [
            {
              kind: "template",
              id: "cancel_subscription",
              quote: "Cancel via Google Play subscriptions page.",
            },
          ],
          disposition: "needs_human_review",
        }),
      ]);
      const res = await agent.run(baseInput);
      expect(res.outcome).toBe("reply");
      expect(res.inputType).toBe(2);
    });
  });

  it("组配置可换工具包与迭代上限", async () => {
    const group = groupConfigSchema.parse({
      agent: { tools: ["templates", "escalate"], max_iterations: 3 },
    });
    const agent = createCsAgent({
      llm: llmMock(),
      groupConfig: () => group,
      templates: templateStore,
      rag,
      guard: passGuard,
      modelClient: createScriptedModelClient([
        toolCall("search_kb", { query: "anything" }), // kb 未装配 → unknown tool 回灌
        toolCall("escalate_to_human", { reason: "kb_unavailable" }),
      ]),
    });
    const res = await agent.run(baseInput);
    expect(res.outcome).toBe("escalate");
  });
});
