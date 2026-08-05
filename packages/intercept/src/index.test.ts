import type { LlmClient } from "@themis/contracts";
import { describe, expect, it, vi } from "vitest";
import { createIntercept } from "./index.js";

describe("@themis/intercept", () => {
  it("黑名单（含 mock 语义标记）静默 block", async () => {
    const intercept = createIntercept({ blacklist: ["spam"] });
    await expect(intercept.check({ groupId: "g", message: "this is [blocked]" })).resolves.toMatchObject({
      action: "block",
    });
    await expect(intercept.check({ groupId: "g", message: "SPAM now" })).resolves.toMatchObject({ action: "block" });
  });

  it("法律风险转人工，白名单直通", async () => {
    const intercept = createIntercept({ whitelist: ["trusted phrase"] });
    await expect(intercept.check({ groupId: "g", message: "I will contact a lawyer" })).resolves.toEqual({
      action: "to_human",
      reason: "legal_risk",
    });
    await expect(intercept.check({ groupId: "g", message: "trusted phrase lawsuit" })).resolves.toMatchObject({
      action: "pass",
    });
  });

  it("普通消息通过", async () => {
    const intercept = createIntercept({});
    await expect(intercept.check({ groupId: "g", message: "How can I check an order?" })).resolves.toEqual({ action: "pass" });
  });

  it("LLM 失败时回退规则结果", async () => {
    const llm = { structured: vi.fn().mockRejectedValue(new Error("offline")) } as unknown as LlmClient;
    const intercept = createIntercept({ llm });
    await expect(intercept.check({ groupId: "g", message: "normal message" })).resolves.toEqual({ action: "pass" });
    await expect(intercept.check({ groupId: "g", message: "律师函" })).resolves.toMatchObject({ action: "to_human" });
  });
});
