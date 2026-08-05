import { describe, expect, it, vi } from "vitest";
import type { LlmClient } from "@themis/contracts";
import { createJudge } from "./judge.js";

/** 可控 fake：按 schemaName 返回固定结构化裁决，不触网、不依赖真实 LLM */
function fakeJudgeLlm(bySchema: Record<string, unknown>): LlmClient {
  return {
    async chat() {
      throw new Error("judge 只使用 structured");
    },
    async structured({ schemaName }) {
      const data = bySchema[schemaName];
      if (data === undefined) throw new Error(`no fake for ${schemaName}`);
      return { data: data as never, usage: { prompt_tokens: 12, completion_tokens: 8 }, model: "fake-judge" };
    },
  };
}

const sample = {
  question: "How long does withdrawal take?",
  answer: "Withdrawals are processed within two days.",
  evidence: ["If the withdrawal requirements are met, the withdrawal can be processed within two days."],
};

describe("faithfulness", () => {
  it("按 ragas 公式 supported/total 计算分数并判定通过", async () => {
    const judge = createJudge(
      fakeJudgeLlm({
        faithfulness_verdict: { total_claims: 4, supported_claims: 3, unsupported: ["two days is guaranteed"] },
      }),
    );
    const v = await judge.faithfulness(sample);
    expect(v.score).toBe(0.75);
    expect(v.passed).toBe(true);
    expect(v.threshold).toBe(0.7);
    expect(v.reasoning).toContain("3/4 claims supported");
    expect(v.reasoning).toContain("two days is guaranteed");
    expect(v.usage).toEqual({ prompt_tokens: 12, completion_tokens: 8 });
  });

  it("低于阈值时判定不通过（幻觉即失败）", async () => {
    const judge = createJudge(
      fakeJudgeLlm({ faithfulness_verdict: { total_claims: 4, supported_claims: 1 } }),
    );
    const v = await judge.faithfulness(sample);
    expect(v.score).toBe(0.25);
    expect(v.passed).toBe(false);
  });

  it("阈值可覆盖：同一裁决在更严阈值下不通过", async () => {
    const llm = fakeJudgeLlm({ faithfulness_verdict: { total_claims: 4, supported_claims: 3 } });
    expect((await createJudge(llm, { thresholds: { faithfulness: 0.8 } }).faithfulness(sample)).passed).toBe(false);
    expect((await createJudge(llm, { thresholds: { faithfulness: 0.75 } }).faithfulness(sample)).passed).toBe(true);
  });

  it("模型多报 supported 时按 total 截断，分数不会超过 1", async () => {
    const judge = createJudge(fakeJudgeLlm({ faithfulness_verdict: { total_claims: 2, supported_claims: 9 } }));
    expect((await judge.faithfulness(sample)).score).toBe(1);
  });

  it("没有可判断断言时视为无幻觉风险（score=1）", async () => {
    const judge = createJudge(fakeJudgeLlm({ faithfulness_verdict: { total_claims: 0, supported_claims: 0 } }));
    expect((await judge.faithfulness(sample)).score).toBe(1);
  });

  it("缺少证据 / 空回答 → 不可用（score=null），且不调用裁判", async () => {
    const structured = vi.fn();
    const judge = createJudge({ async chat() { throw new Error("x"); }, structured } as unknown as LlmClient);
    const noEvidence = await judge.faithfulness({ ...sample, evidence: [] });
    const emptyAnswer = await judge.faithfulness({ ...sample, answer: "   " });
    expect(noEvidence.score).toBeNull();
    expect(noEvidence.passed).toBeNull();
    expect(noEvidence.unavailable_reason).toBe("no_evidence");
    expect(emptyAnswer.unavailable_reason).toBe("empty_answer");
    expect(structured).not.toHaveBeenCalled();
  });

  it("LLM 抛错 → 不可用而非失败（裁判抖动不得左右闸门）", async () => {
    const judge = createJudge({
      async chat() {
        throw new Error("x");
      },
      async structured() {
        throw new Error("judge upstream 500");
      },
    });
    const v = await judge.faithfulness(sample);
    expect(v.score).toBeNull();
    expect(v.unavailable_reason).toContain("judge upstream 500");
  });

  it("结构化输出不合规 → 不可用（mock LLM 返回空对象即此路径）", async () => {
    const judge = createJudge(fakeJudgeLlm({ faithfulness_verdict: { total_claims: -1 } }));
    const v = await judge.faithfulness(sample);
    expect(v.score).toBeNull();
    expect(v.unavailable_reason).toContain("judge_error");
  });
});

describe("answer_relevance", () => {
  it("按反推问题贴合度均值计算分数", async () => {
    const judge = createJudge(
      fakeJudgeLlm({
        answer_relevance_verdict: {
          reconstructed: [
            { question: "When will my withdrawal arrive?", alignment: 0.9 },
            { question: "How long is withdrawal processing?", alignment: 0.8 },
          ],
        },
      }),
    );
    const v = await judge.answerRelevance(sample);
    expect(v.score).toBe(0.85);
    expect(v.passed).toBe(true);
    expect(v.reasoning).toContain("=0.9");
  });

  it("回避作答（non_committal）直接判 0", async () => {
    const judge = createJudge(
      fakeJudgeLlm({
        answer_relevance_verdict: { non_committal: true, reasoning: "pure apology", reconstructed: [] },
      }),
    );
    const v = await judge.answerRelevance(sample);
    expect(v.score).toBe(0);
    expect(v.passed).toBe(false);
  });

  it("反推不出问题 → 不可用", async () => {
    const judge = createJudge(fakeJudgeLlm({ answer_relevance_verdict: { reconstructed: [] } }));
    expect((await judge.answerRelevance(sample)).unavailable_reason).toBe("no_reconstructed_question");
  });
});

describe("evaluate", () => {
  it("按指定指标批量裁决，默认跑全部指标", async () => {
    const judge = createJudge(
      fakeJudgeLlm({
        faithfulness_verdict: { total_claims: 2, supported_claims: 2 },
        answer_relevance_verdict: { reconstructed: [{ question: "q", alignment: 1 }] },
      }),
    );
    const all = await judge.evaluate(sample);
    expect(all.map((v) => v.metric)).toEqual(["faithfulness", "answer_relevance"]);
    expect(all.every((v) => v.passed === true)).toBe(true);

    const only = await judge.evaluate(sample, ["answer_relevance"]);
    expect(only).toHaveLength(1);
    expect(only[0]?.metric).toBe("answer_relevance");
  });
});
