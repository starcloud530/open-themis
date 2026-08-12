import type { LlmClient, QaTemplate, TemplateStore } from "@themis/contracts";
import { describe, expect, it, vi } from "vitest";
import { createIntentRouter } from "./router.js";

const templates: QaTemplate[] = [
  {
    family: "greeting",
    group_id: "G-fixture-a",
    questions: ["hello", "hi"],
    answers: ["Hello, how can I help you?"],
  },
  {
    family: "cancel_subscription",
    group_id: "G-fixture-a",
    questions: ["cancel subscription", "how to cancel"],
    answers: ["Open Settings → Subscriptions (fixture)."],
  },
  {
    family: "greeting",
    group_id: "G-fixture-b",
    questions: ["hello", "hi"],
    answers: ["Hello, I am a customer service representative, how can I help you?"],
  },
  {
    family: "billing_time",
    group_id: "G-fixture-b",
    questions: ["billing", "how long does billing take"],
    answers: ["On fixture line B, invoices settle within two business days."],
  },
];

function makeTemplateStore(list: QaTemplate[] = templates): TemplateStore {
  return {
    async byGroup(groupId) {
      return list.filter((t) => t.group_id === groupId);
    },
    async upsert(t) {
      list.push(t);
    },
    async searchByKeywords() {
      return [];
    },
  };
}

/**
 * vi.fn() 的返回类型是具体字面量类型，无法直接满足 LlmClient.structured 的泛型签名
 * `<T>(...) => Promise<{ data: T; ... }>`（T 可被调用方实例化为任意类型）。
 * 测试里只需要固定返回值，这里做一次受控的类型断言。
 */
function makeFakeLlm(structuredImpl: (...args: unknown[]) => unknown): LlmClient {
  return {
    async chat() {
      throw new Error("fake llm: chat() not used by intent-router");
    },
    structured: structuredImpl as unknown as LlmClient["structured"],
  };
}

describe("createIntentRouter：精确/规范化匹配", () => {
  it("精确命中：话术库内必回，reply 来自话术库原文", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore() });
    const result = await router.route({ groupId: "G-fixture-a", query: "hello" });
    expect(result).toEqual({
      category: "greeting",
      matched_type: "greeting",
      template_reply: "Hello, how can I help you?",
      confidence: 0.95,
    });
  });

  it("大小写/标点变体命中（AC-P0-05）", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore() });
    const result = await router.route({ groupId: "G-fixture-a", query: "  Hello!!  " });
    expect(result.matched_type).toBe("greeting");
    expect(result.template_reply).toBe("Hello, how can I help you?");
    expect(result.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it("近义变体（用户话更长/换种问法）命中，走 token 包含度阈值", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore() });
    const result = await router.route({ groupId: "G-fixture-a", query: "How do I cancel my subscription?" });
    expect(result.matched_type).toBe("cancel_subscription");
    expect(result.template_reply).toBe(templates[1]!.answers[0]);
  });

  it("包含度介于阈值与 1 之间时判为近义命中（非精确），confidence 略低于精确匹配", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore() });
    const result = await router.route({ groupId: "G-fixture-a", query: "how can I cancel" });
    expect(result.matched_type).toBe("cancel_subscription");
    expect(result.confidence).toBe(0.8);
  });

  it("跨库隔离：G-fixture-b 的 billing 话术在 G-fixture-a 查不能命中", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore() });
    const result = await router.route({ groupId: "G-fixture-a", query: "billing" });
    expect(result).toEqual({
      category: "unknown",
      matched_type: null,
      template_reply: null,
      confidence: 0.2,
    });
  });

  it("跨库隔离：反向验证——G-fixture-b 的 billing 话术在本库内可正常命中", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore() });
    const result = await router.route({ groupId: "G-fixture-b", query: "how long does billing take?" });
    expect(result.matched_type).toBe("billing_time");
  });

  it("未命中且无 llm：返回 unknown，不抛错", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore() });
    const result = await router.route({ groupId: "G-fixture-a", query: "completely unrelated gibberish text" });
    expect(result).toEqual({
      category: "unknown",
      matched_type: null,
      template_reply: null,
      confidence: 0.2,
    });
  });
});

describe("createIntentRouter：LLM 分类兜底", () => {
  const faqTemplates: QaTemplate[] = [
    {
      family: "business_hours",
      group_id: "G777",
      questions: ["business hours"],
      answers: ["We are open 9am-5pm on weekdays."],
    },
  ];

  it("一级匹配未命中时，走 LLM 分类兜底并取对应话术族的 answers", async () => {
    const structured = vi.fn(async () => ({
      data: { category: "business_hours", confidence: 0.7 },
      usage: { prompt_tokens: 10, completion_tokens: 5 },
      model: "fake-llm",
    }));
    const router = createIntentRouter({
      templates: makeTemplateStore(faqTemplates),
      llm: makeFakeLlm(structured),
    });

    const result = await router.route({ groupId: "G777", query: "when are you open today" });
    expect(structured).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      category: "business_hours",
      matched_type: "business_hours",
      template_reply: "We are open 9am-5pm on weekdays.",
      confidence: 0.7,
    });
  });

  it("LLM 判定 unknown 时透传为未命中", async () => {
    const structured = vi.fn(async () => ({
      data: { category: "unknown", confidence: 0.3 },
      usage: { prompt_tokens: 10, completion_tokens: 5 },
      model: "fake-llm",
    }));
    const router = createIntentRouter({
      templates: makeTemplateStore(faqTemplates),
      llm: makeFakeLlm(structured),
    });

    const result = await router.route({ groupId: "G777", query: "totally unrelated" });
    expect(result).toEqual({
      category: "unknown",
      matched_type: null,
      template_reply: null,
      confidence: 0.2,
    });
  });

  it("LLM 调用失败时降级为 unknown，不抛错", async () => {
    const structured = vi.fn(async () => {
      throw new Error("network error");
    });
    const router = createIntentRouter({
      templates: makeTemplateStore(faqTemplates),
      llm: makeFakeLlm(structured),
    });

    await expect(router.route({ groupId: "G777", query: "when are you open today" })).resolves.toEqual({
      category: "unknown",
      matched_type: null,
      template_reply: null,
      confidence: 0.2,
    });
  });

  it("没有配置 llm 时，一级未命中直接返回 unknown，不报错", async () => {
    const router = createIntentRouter({ templates: makeTemplateStore(faqTemplates) });
    const result = await router.route({ groupId: "G777", query: "when are you open today" });
    expect(result.category).toBe("unknown");
  });
});
