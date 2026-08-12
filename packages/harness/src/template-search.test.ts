import { describe, expect, it } from "vitest";
import type { QaTemplate } from "@themis/contracts";
import { searchTemplatesByKeywordsLocal } from "./template-search.js";

const chineseTemplates: QaTemplate[] = [
  {
    family: "refund_policy",
    group_id: "G-cn",
    questions: ["怎么申请退款？", "退款需要多久到账？"],
    answers: ["请在设置-订单中提交退款申请。"],
  },
  {
    family: "greeting",
    group_id: "G-cn",
    questions: ["你好"],
    answers: ["您好，有什么可以帮您？"],
  },
];

const englishTemplates: QaTemplate[] = [
  {
    family: "cancel_subscription",
    group_id: "G-fixture",
    questions: ["How to cancel subscription?"],
    answers: ["Open Settings → Subscriptions."],
  },
  {
    family: "greeting",
    group_id: "G-fixture",
    questions: ["Hello there", "hello"],
    answers: ["Hi!"],
  },
];

describe("searchTemplatesByKeywordsLocal", () => {
  it("matches Chinese keywords", () => {
    const hits = searchTemplatesByKeywordsLocal(chineseTemplates, "退款 申请", 2);
    expect(hits[0]?.family).toBe("refund_policy");
    expect(hits[0]?.matched_snippets.length).toBeGreaterThan(0);
  });

  it("matches hello greeting without embed", () => {
    const hits = searchTemplatesByKeywordsLocal(englishTemplates, "hello greeting", 20);
    expect(hits.some((h) => h.family === "greeting")).toBe(true);
  });

  it("ranks by keyword hit count", () => {
    const hits = searchTemplatesByKeywordsLocal(englishTemplates, "cancel subscription", 2);
    expect(hits[0]?.family).toBe("cancel_subscription");
  });

  it("returns empty when no keyword hits", () => {
    expect(searchTemplatesByKeywordsLocal(englishTemplates, "zzzznotfound", 5)).toEqual([]);
  });
});
