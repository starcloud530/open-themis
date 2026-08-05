import { defaultGroupConfig, type LlmClient } from "@themis/contracts";
import { createInMemoryGroupConfigResolver } from "@themis/core";
import { describe, expect, it, vi } from "vitest";
import { createGuard } from "./index.js";

const input = { groupId: "group", query: "query", hits: [] };

function groupConfigWithBlacklist(blacklist: string[] = []) {
  const groupConfig = createInMemoryGroupConfigResolver();
  groupConfig.upsert("group", {
    ...defaultGroupConfig,
    guard: { ...defaultGroupConfig.guard, blacklist, forbid_commitments: true },
  });
  return groupConfig;
}

describe("@themis/guard", () => {
  it("内置或配置禁词直接 block", async () => {
    const guard = createGuard({ groupConfig: groupConfigWithBlacklist(["custom forbidden"]) });
    await expect(guard.review({ ...input, draft: "We GUARANTEE REFUND today." })).resolves.toEqual({
      verdict: "block",
      reply: null,
      reasons: ["guarantee refund"],
    });
    await expect(guard.review({ ...input, draft: "这是 custom forbidden 内容" })).resolves.toMatchObject({
      verdict: "block",
    });
  });

  it("承诺句式改写为安全转人工话术", async () => {
    const guard = createGuard({ groupConfig: groupConfigWithBlacklist() });
    await expect(guard.review({ ...input, draft: "We will refund your order." })).resolves.toMatchObject({
      verdict: "rewrite",
      reply: expect.stringContaining("human agent"),
    });
    await expect(guard.review({ ...input, draft: "我们保证处理您的订单。" })).resolves.toMatchObject({
      verdict: "rewrite",
      reply: expect.stringContaining("人工客服"),
    });
  });

  it("LLM rewrite 使用与草稿一致的语言", async () => {
    const llm = {
      structured: vi.fn().mockResolvedValue({ data: { verdict: "rewrite", reasons: ["unsafe promise"] } }),
    } as unknown as LlmClient;
    const guard = createGuard({ groupConfig: groupConfigWithBlacklist(), llm });

    await expect(
      guard.review({ ...input, draft: "Your refund should be credited within 24 hours." }),
    ).resolves.toMatchObject({
      verdict: "rewrite",
      reply: expect.stringContaining("human agent"),
    });
    await expect(guard.review({ ...input, draft: "预计您的退款会在24小时内到账。" })).resolves.toMatchObject({
      verdict: "rewrite",
      reply: expect.stringContaining("人工客服"),
    });
  });

  it("language_code 优先于草稿脚本检测", async () => {
    const guard = createGuard({ groupConfig: groupConfigWithBlacklist() });
    await expect(
      guard.review({
        ...input,
        draft: "We will refund your order.",
        language_code: "zh-CN",
      }),
    ).resolves.toMatchObject({
      verdict: "rewrite",
      reply: expect.stringContaining("人工客服"),
    });
  });

  it("无风险内容通过", async () => {
    const guard = createGuard({ groupConfig: groupConfigWithBlacklist() });
    await expect(guard.review({ ...input, draft: "Please check your order status in the app." })).resolves.toEqual({
      verdict: "pass",
      reply: null,
      reasons: [],
    });
  });

  it("LLM 故障降级为规则结果", async () => {
    const llm = { structured: vi.fn().mockRejectedValue(new Error("unavailable")) } as unknown as LlmClient;
    const guard = createGuard({ groupConfig: groupConfigWithBlacklist(), llm });
    await expect(guard.review({ ...input, draft: "普通中文和 English mixed reply" })).resolves.toEqual({
      verdict: "pass",
      reply: null,
      reasons: [],
    });
    await expect(guard.review({ ...input, draft: "已为您办理退款" })).resolves.toMatchObject({ verdict: "block" });
  });

  it("词边界匹配：子串误报不 block，整词/短语仍 block", async () => {
    const guard = createGuard({ groupConfig: groupConfigWithBlacklist(["spam"]) });
    await expect(guard.review({ ...input, draft: "newspaper delivery update" })).resolves.toMatchObject({
      verdict: "pass",
    });
    await expect(guard.review({ ...input, draft: "this looks like spam" })).resolves.toMatchObject({
      verdict: "block",
      reasons: ["spam"],
    });
  });
});
