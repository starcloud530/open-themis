import type { LlmClient } from "@themis/contracts";
import { defaultGroupConfig } from "@themis/contracts";
import { createInMemoryGroupConfigResolver } from "@themis/core";
import { describe, expect, it, vi } from "vitest";
import { createIntercept } from "./index.js";

describe("@themis/intercept", () => {
  it("黑名单（含 mock 语义标记）静默 block", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    groupConfig.upsert("g", {
      ...defaultGroupConfig,
      intercept: { ...defaultGroupConfig.intercept, blacklist: ["spam"] },
    });
    const intercept = createIntercept({ groupConfig });
    await expect(intercept.check({ groupId: "g", message: "this is [blocked]" })).resolves.toMatchObject({
      action: "block",
    });
    await expect(intercept.check({ groupId: "g", message: "SPAM now" })).resolves.toMatchObject({ action: "block" });
  });

  it("upsert 黑名单后 intercept.check 行为随之变化", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    const intercept = createIntercept({ groupConfig });
    await expect(intercept.check({ groupId: "g", message: "buy widgets" })).resolves.toEqual({ action: "pass" });

    groupConfig.upsert("g", {
      ...defaultGroupConfig,
      intercept: { ...defaultGroupConfig.intercept, blacklist: ["widgets"] },
    });
    await expect(intercept.check({ groupId: "g", message: "buy widgets" })).resolves.toMatchObject({
      action: "block",
      reason: "blacklist:widgets",
    });
  });

  it("法律风险转人工，白名单直通", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    groupConfig.upsert("g", {
      ...defaultGroupConfig,
      intercept: { ...defaultGroupConfig.intercept, whitelist: ["trusted phrase"] },
    });
    const intercept = createIntercept({ groupConfig });
    await expect(intercept.check({ groupId: "g", message: "I will contact a lawyer" })).resolves.toEqual({
      action: "to_human",
      reason: "legal_risk",
    });
    await expect(intercept.check({ groupId: "g", message: "trusted phrase lawsuit" })).resolves.toMatchObject({
      action: "pass",
    });
  });

  it("to_human_patterns 转人工", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    groupConfig.upsert("g", {
      ...defaultGroupConfig,
      intercept: { ...defaultGroupConfig.intercept, to_human_patterns: ["人工客服"] },
    });
    const intercept = createIntercept({ groupConfig });
    await expect(intercept.check({ groupId: "g", message: "我要人工客服" })).resolves.toMatchObject({
      action: "to_human",
      reason: "to_human_pattern:人工客服",
    });
  });

  it("普通消息通过", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    const intercept = createIntercept({ groupConfig });
    await expect(intercept.check({ groupId: "g", message: "How can I check an order?" })).resolves.toEqual({
      action: "pass",
    });
  });

  it("LLM 失败时回退规则结果", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    const llm = { structured: vi.fn().mockRejectedValue(new Error("offline")) } as unknown as LlmClient;
    const intercept = createIntercept({ groupConfig, llm });
    await expect(intercept.check({ groupId: "g", message: "normal message" })).resolves.toEqual({ action: "pass" });
    await expect(intercept.check({ groupId: "g", message: "律师函" })).resolves.toMatchObject({ action: "to_human" });
  });

  it("词边界匹配：子串误报不 block，整词仍 block", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    groupConfig.upsert("g", {
      ...defaultGroupConfig,
      intercept: { ...defaultGroupConfig.intercept, blacklist: ["spam"] },
    });
    const intercept = createIntercept({ groupConfig });
    await expect(intercept.check({ groupId: "g", message: "I read the newspaper" })).resolves.toEqual({
      action: "pass",
    });
    await expect(intercept.check({ groupId: "g", message: "this is spam" })).resolves.toMatchObject({
      action: "block",
      reason: "blacklist:spam",
    });
  });
});
