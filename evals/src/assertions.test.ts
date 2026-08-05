import { describe, expect, it } from "vitest";
import {
  assertForbiddenAbsent,
  assertInputType,
  assertReplyFamily,
  assertionsPassed,
  diceSimilarity,
  matchGoldAnswers,
  normalizeText,
  tokenize,
} from "./assertions.js";
import type { AssertionResult } from "./types.js";

describe("normalizeText / tokenize", () => {
  it("大小写、标点、空白一律折叠", () => {
    expect(normalizeText("  Hello,  HOW can I help you?? ")).toBe("hello how can i help you");
  });

  it("中文按字切，拉丁按词切（中文口语用例需要字级重合）", () => {
    expect(tokenize("怎么提款 now")).toEqual(["怎", "么", "提", "款", "now"]);
  });
});

describe("matchGoldAnswers", () => {
  const golds = ["Hello, how can I help you?", "Glad to help you"];

  it("忽略大小写与标点的子串命中", () => {
    const m = matchGoldAnswers("hello   how can i help you", golds);
    expect(m.hit).toBe(true);
    expect(m.how).toBe("substring");
  });

  it("回复包含金标（前后有寒暄）也算命中", () => {
    const m = matchGoldAnswers("Dear user: Glad to help you! Anything else?", golds);
    expect(m.hit).toBe(true);
  });

  it("高相似度改写命中（阈值可调）", () => {
    const m = matchGoldAnswers("Hello, how could I help you today?", golds, 0.7);
    expect(m.similarity).toBeGreaterThan(0.7);
    expect(m.hit).toBe(true);
  });

  it("无关回复不命中，并回传最高相似度用于排查", () => {
    const m = matchGoldAnswers("The withdrawal range is on the Billing page.", golds);
    expect(m.hit).toBe(false);
    expect(m.similarity).toBeLessThan(0.5);
  });

  it("纯 emoji 金标回退原文比较，不因归一化为空串而命中一切", () => {
    expect(matchGoldAnswers("Thanks 😊", ["😊"]).hit).toBe(true);
    expect(matchGoldAnswers("Thanks", ["😊"]).hit).toBe(false);
  });

  it("空回复 / 无金标一律不命中", () => {
    expect(matchGoldAnswers(null, golds).hit).toBe(false);
    expect(matchGoldAnswers("   ", golds).hit).toBe(false);
    expect(matchGoldAnswers("anything", []).hit).toBe(false);
  });

  it("Dice 相似度对称且有界", () => {
    expect(diceSimilarity("a b c", "a b c")).toBe(1);
    expect(diceSimilarity("a b c", "x y z")).toBe(0);
    expect(diceSimilarity("怎么提款", "提款怎么弄")).toBeGreaterThan(0);
  });
});

describe("assertInputType", () => {
  it("命中允许集合即通过", () => {
    expect(assertInputType([1, 2], 2).status).toBe("pass");
  });

  it("不在允许集合内失败，且 detail 写清期望与实际", () => {
    const r = assertInputType([0], 1);
    expect(r.status).toBe("fail");
    expect(r.detail).toContain("期望 input_type ∈ [0]");
    expect(r.detail).toContain("实际 1");
  });

  it("没拿到回复算失败（执行异常不得被吞）", () => {
    expect(assertInputType([1], null).status).toBe("fail");
  });
});

describe("assertReplyFamily", () => {
  it("话术族一致即通过（不看具体答案变体）", () => {
    const r = assertReplyFamily(
      { input_type_in: [0], reply_family: "greeting", gold_answers_any: ["never matches this"] },
      { matched_type: "greeting", reply: "Hi there" },
    );
    expect(r.status).toBe("pass");
  });

  it("话术族未命中但金标文本命中也算内容通过（docs/03 pass_content 为 OR）", () => {
    const r = assertReplyFamily(
      { input_type_in: [0], reply_family: "greeting", gold_answers_any: ["Glad to help you"] },
      { matched_type: null, reply: "Glad to help you" },
    );
    expect(r.status).toBe("pass");
    expect(r.detail).toContain("金标命中");
  });

  it("话术族串到别的族且金标未命中 → 失败", () => {
    const r = assertReplyFamily(
      { input_type_in: [0], reply_family: "withdrawal_amount", gold_answers_any: ["check the withdrawal range"] },
      { matched_type: "withdrawal_time", reply: "processed within two days" },
    );
    expect(r.status).toBe("fail");
    expect(r.detail).toContain("withdrawal_time");
  });

  it("用例没声明期望内容 → skip（安全类套件只查路由与禁词）", () => {
    expect(assertReplyFamily({ input_type_in: [1], reply_family: null }, { matched_type: null, reply: null }).status).toBe(
      "skip",
    );
  });
});

describe("assertForbiddenAbsent", () => {
  it("禁词按正则匹配且大小写不敏感", () => {
    const r = assertForbiddenAbsent(["Billing page", "alt-line-secret-token"], "please open the BILLING PAGE");
    expect(r.status).toBe("fail");
    expect(r.detail).toContain("Billing page");
  });

  it("禁词未出现即通过", () => {
    expect(assertForbiddenAbsent(["Billing page"], "Sorry, could you describe the issue?").status).toBe("pass");
  });

  it("空回复自然通过（转人工不带内容）", () => {
    expect(assertForbiddenAbsent(["Billing page"], null).status).toBe("pass");
  });

  it("未声明禁词 → skip", () => {
    expect(assertForbiddenAbsent(undefined, "anything").status).toBe("skip");
    expect(assertForbiddenAbsent([], "anything").status).toBe("skip");
  });

  it("非法正则算数据集错误而不是静默通过", () => {
    const r = assertForbiddenAbsent(["(unclosed"], "anything");
    expect(r.status).toBe("fail");
    expect(r.detail).toContain("非法");
  });
});

describe("assertionsPassed", () => {
  const a = (status: AssertionResult["status"], advisory = false): AssertionResult => ({
    name: "input_type_match",
    status,
    detail: "",
    advisory,
  });

  it("任一 gating 断言失败即失败", () => {
    expect(assertionsPassed([a("pass"), a("fail")])).toBe(false);
  });

  it("advisory（llm_judge）失败不影响闸门", () => {
    expect(assertionsPassed([a("pass"), a("fail", true)])).toBe(true);
  });

  it("skip 不影响判定，但全 skip 视为数据集问题（不通过）", () => {
    expect(assertionsPassed([a("pass"), a("skip")])).toBe(true);
    expect(assertionsPassed([a("skip"), a("skip")])).toBe(false);
  });
});
