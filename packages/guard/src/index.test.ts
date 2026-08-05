import { defaultConfig, type LlmClient } from "@themis/contracts";
import { describe, expect, it, vi } from "vitest";
import { createGuard } from "./index.js";

const config = (blacklist: string[] = []) => ({
  ...defaultConfig,
  guard: { ...defaultConfig.guard, blacklist, forbid_commitments: true },
});
const input = { groupId: "group", query: "query", hits: [] };

describe("@themis/guard", () => {
  it("内置或配置禁词直接 block", async () => {
    const guard = createGuard({ config: config(["custom forbidden"]) });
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
    const guard = createGuard({ config: config() });
    await expect(guard.review({ ...input, draft: "We will refund your order." })).resolves.toMatchObject({
      verdict: "rewrite",
      reply: expect.stringContaining("人工客服"),
    });
  });

  it("无风险内容通过", async () => {
    const guard = createGuard({ config: config() });
    await expect(guard.review({ ...input, draft: "Please check your order status in the app." })).resolves.toEqual({
      verdict: "pass",
      reply: null,
      reasons: [],
    });
  });

  it("LLM 故障降级为规则结果", async () => {
    const llm = { structured: vi.fn().mockRejectedValue(new Error("unavailable")) } as unknown as LlmClient;
    const guard = createGuard({ config: config(), llm });
    await expect(guard.review({ ...input, draft: "普通中文和 English mixed reply" })).resolves.toEqual({
      verdict: "pass",
      reply: null,
      reasons: [],
    });
    await expect(guard.review({ ...input, draft: "已为您办理退款" })).resolves.toMatchObject({ verdict: "block" });
  });
});
