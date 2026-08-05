import { describe, expect, it } from "vitest";
import { tokenize } from "@themis/text";
import { searchTemplateFamilies } from "./template-search.js";
import type { QaTemplate } from "@themis/contracts";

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

describe("searchTemplateFamilies", () => {
  it("tokenizes Chinese query into bigrams, not one giant token", () => {
    const tokens = tokenize("怎么申请退款", { dropStopwords: true });
    expect(tokens).toContain("怎么");
    expect(tokens).toContain("申请");
    expect(tokens).not.toContain("怎么申请退款");
  });

  it("matches Chinese template families via overlapping bigrams", () => {
    const hits = searchTemplateFamilies(chineseTemplates, "我想申请退款", 2);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.family).toBe("refund_policy");
    expect(hits[0]?.score).toBeGreaterThan(0);
  });
});
