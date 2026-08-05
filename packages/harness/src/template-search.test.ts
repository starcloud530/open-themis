import { describe, expect, it } from "vitest";
import type { EmbedClient, QaTemplate } from "@themis/contracts";
import { tokenize } from "@themis/text";
import { searchTemplateFamilies } from "./template-search.js";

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
    questions: ["Hello there"],
    answers: ["Hi!"],
  },
];

/** 可控语义向量：cancel/unsubscribe 同簇，greeting 另一簇 */
const semanticEmbed: EmbedClient = {
  dimension: 3,
  async embed(texts) {
    return texts.map((text) => {
      const lower = text.toLowerCase();
      if (lower.includes("cancel") || lower.includes("unsubscribe") || lower.includes("subscription")) {
        return [1, 0, 0];
      }
      if (lower.includes("hello") || lower.includes("greet") || lower.includes("hi")) {
        return [0, 1, 0];
      }
      return [0, 0, 1];
    });
  },
};

describe("searchTemplateFamilies", () => {
  it("tokenizes Chinese query into bigrams, not one giant token", () => {
    const tokens = tokenize("怎么申请退款", { dropStopwords: true });
    expect(tokens).toContain("怎么");
    expect(tokens).toContain("申请");
    expect(tokens).not.toContain("怎么申请退款");
  });

  it("matches Chinese template families via overlapping bigrams", async () => {
    const hits = await searchTemplateFamilies(chineseTemplates, "我想申请退款", 2);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.family).toBe("refund_policy");
    expect(hits[0]?.score).toBeGreaterThan(0);
  });

  it("ranks paraphrase via embedding when token overlap is zero", async () => {
    const hits = await searchTemplateFamilies(
      englishTemplates,
      "I'd like to unsubscribe from the service",
      2,
      { embedClient: semanticEmbed },
    );
    expect(hits[0]?.family).toBe("cancel_subscription");
    expect(hits[0]?.score).toBeGreaterThan(hits[1]?.score ?? 0);
  });

  it("keeps exact normalized match at rank 1 even when embedding favors another family", async () => {
    const hits = await searchTemplateFamilies(
      englishTemplates,
      "  Hello   there! ",
      2,
      { embedClient: semanticEmbed },
    );
    expect(hits[0]?.family).toBe("greeting");
    expect(hits[0]?.score).toBe(1);
  });

  it("falls back to token overlap when embed client is absent", async () => {
    const hits = await searchTemplateFamilies(englishTemplates, "cancel my subscription", 2);
    expect(hits[0]?.family).toBe("cancel_subscription");
  });

  it("reuses embed cache for repeated question texts", async () => {
    const cache = new Map<string, number[]>();
    let calls = 0;
    const countingEmbed: EmbedClient = {
      dimension: 3,
      async embed(texts) {
        calls += 1;
        return semanticEmbed.embed(texts);
      },
    };

    await searchTemplateFamilies(englishTemplates, "unsubscribe please", 2, {
      embedClient: countingEmbed,
      embedCache: cache,
    });
    const firstCalls = calls;
    expect(cache.size).toBeGreaterThan(0);

    await searchTemplateFamilies(englishTemplates, "another unsubscribe request", 2, {
      embedClient: countingEmbed,
      embedCache: cache,
    });
    expect(calls).toBe(firstCalls + 1);
  });
});
