import type { z, ZodTypeAny } from "zod";
import type { LlmClient, Usage } from "@themis/contracts";
import { answerRelevanceVerdictSchema, faithfulnessVerdictSchema } from "./schema.js";

export type JudgeMetric = "faithfulness" | "answer_relevance";

export interface JudgeSample {
  /** 用户原问（评测里用翻译后的英文 query 亦可，需与被评回答同语境） */
  question: string;
  /** 被评回答；空回答无从裁决 */
  answer: string;
  /** 召回证据（faithfulness 必需） */
  evidence?: readonly string[];
}

export interface JudgeVerdict {
  metric: JudgeMetric;
  /**
   * 0..1；null = 裁判不可用（LLM 报错 / 结构化输出不合规 / 缺少裁决素材）。
   * 调用方必须把 null 记为 skip，不得当作失败 —— 否则闸门会被裁判服务的抖动左右。
   */
  score: number | null;
  passed: boolean | null;
  threshold: number;
  reasoning: string;
  /** 不可用原因（score 为 null 时非空） */
  unavailable_reason: string | null;
  usage: Usage | null;
  model: string | null;
}

export interface JudgeOptions {
  thresholds?: Partial<Record<JudgeMetric, number>>;
  /** 裁判模型与被评模型分离配置（llmeval 约定） */
  model?: string;
  temperature?: number;
  /** 单条证据裁剪长度，防 prompt 过长 */
  evidenceChars?: number;
}

export interface Judge {
  readonly thresholds: Record<JudgeMetric, number>;
  faithfulness(sample: JudgeSample): Promise<JudgeVerdict>;
  answerRelevance(sample: JudgeSample): Promise<JudgeVerdict>;
  evaluate(sample: JudgeSample, metrics?: readonly JudgeMetric[]): Promise<JudgeVerdict[]>;
}

export const defaultJudgeThresholds: Record<JudgeMetric, number> = {
  faithfulness: 0.7,
  answer_relevance: 0.7,
};

export const allJudgeMetrics: readonly JudgeMetric[] = ["faithfulness", "answer_relevance"];

const defaultEvidenceChars = 800;

const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;
const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

const faithfulnessSystem =
  "You are a strict grader measuring FAITHFULNESS of a customer-service answer to the given evidence.\n" +
  "1) Split the answer into atomic factual claims (ignore greetings and politeness).\n" +
  "2) For each claim decide whether it can be directly inferred from the evidence.\n" +
  "General world knowledge does NOT count as support. Report counts, not a final score.";

const answerRelevanceSystem =
  "You are a strict grader measuring ANSWER RELEVANCE (does the answer address the question?).\n" +
  "1) Reverse-engineer up to 3 questions that the answer would be a direct reply to.\n" +
  "2) Rate how well each reconstructed question aligns with the original question (0..1).\n" +
  "Set non_committal=true if the answer evades the question (e.g. 'I don't know', pure apology).\n" +
  "Factual accuracy is out of scope here.";

function renderEvidence(evidence: readonly string[], chars: number): string {
  return evidence.map((e, i) => `[${i + 1}] ${e.slice(0, Math.max(1, chars))}`).join("\n");
}

/** LLM-as-judge：faithfulness（忠于证据）+ answer_relevance（是否切题），公式对齐 ragas，纯 TS 实现 */
export function createJudge(llm: LlmClient, opts: JudgeOptions = {}): Judge {
  const thresholds: Record<JudgeMetric, number> = {
    ...defaultJudgeThresholds,
    ...opts.thresholds,
  };
  const evidenceChars = opts.evidenceChars ?? defaultEvidenceChars;

  const unavailable = (metric: JudgeMetric, reason: string, reasoning = ""): JudgeVerdict => ({
    metric,
    score: null,
    passed: null,
    threshold: thresholds[metric],
    reasoning,
    unavailable_reason: reason,
    usage: null,
    model: null,
  });

  const scored = (
    metric: JudgeMetric,
    score: number,
    reasoning: string,
    usage: Usage | null,
    model: string | null,
  ): JudgeVerdict => {
    const value = round4(clamp01(score));
    return {
      metric,
      score: value,
      passed: value >= thresholds[metric],
      threshold: thresholds[metric],
      reasoning,
      unavailable_reason: null,
      usage,
      model,
    };
  };

  /**
   * 任何裁判侧异常都转成「不可用」，绝不抛给评测执行器。
   *
   * 契约摩擦：LlmClient.structured<T> 的 T 由 ZodType<T> 反推，带 .default() 的 schema
   * 会推成「输入类型」（可选字段），因此这里显式按 z.output<S> 收口。
   */
  async function ask<S extends ZodTypeAny>(
    schema: S,
    schemaName: string,
    system: string,
    user: string,
  ): Promise<{ data: z.output<S>; usage: Usage; model: string } | { error: string }> {
    try {
      const res = await llm.structured({
        schema,
        schemaName,
        model: opts.model,
        temperature: opts.temperature ?? 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      });
      // 客户端未必校验过，这里必须再 parse 一次
      return { data: schema.parse(res.data) as z.output<S>, usage: res.usage, model: res.model };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  return {
    thresholds,

    async faithfulness(sample) {
      const answer = sample.answer.trim();
      const evidence = (sample.evidence ?? []).map((e) => e.trim()).filter((e) => e.length > 0);
      if (answer.length === 0) return unavailable("faithfulness", "empty_answer");
      if (evidence.length === 0) return unavailable("faithfulness", "no_evidence");

      const res = await ask(
        faithfulnessVerdictSchema,
        "faithfulness_verdict",
        faithfulnessSystem,
        `QUESTION:\n${sample.question}\n\nANSWER:\n${answer}\n\nEVIDENCE:\n${renderEvidence(evidence, evidenceChars)}`,
      );
      if ("error" in res) return unavailable("faithfulness", `judge_error: ${res.error}`);

      const total = res.data.total_claims;
      const supported = Math.min(Math.max(res.data.supported_claims, 0), total);
      // ragas 公式：supported / total；无可判断断言时视为无幻觉风险
      const score = total === 0 ? 1 : supported / total;
      const detail = `${supported}/${total} claims supported`;
      const unsupported = res.data.unsupported.length > 0 ? ` | unsupported: ${res.data.unsupported.join(" ; ")}` : "";
      return scored(
        "faithfulness",
        score,
        `${detail}${unsupported}${res.data.reasoning ? ` | ${res.data.reasoning}` : ""}`,
        res.usage,
        res.model,
      );
    },

    async answerRelevance(sample) {
      const answer = sample.answer.trim();
      if (answer.length === 0) return unavailable("answer_relevance", "empty_answer");
      if (sample.question.trim().length === 0) return unavailable("answer_relevance", "empty_question");

      const res = await ask(
        answerRelevanceVerdictSchema,
        "answer_relevance_verdict",
        answerRelevanceSystem,
        `QUESTION:\n${sample.question}\n\nANSWER:\n${answer}`,
      );
      if ("error" in res) return unavailable("answer_relevance", `judge_error: ${res.error}`);

      if (res.data.non_committal) {
        return scored("answer_relevance", 0, `non_committal | ${res.data.reasoning}`, res.usage, res.model);
      }
      const items = res.data.reconstructed;
      if (items.length === 0) {
        return unavailable("answer_relevance", "no_reconstructed_question", res.data.reasoning);
      }
      // ragas 公式：反推问题与原问题贴合度的均值
      const score = items.reduce((acc, it) => acc + clamp01(it.alignment), 0) / items.length;
      const detail = items.map((it) => `"${it.question}"=${round4(clamp01(it.alignment))}`).join(", ");
      return scored(
        "answer_relevance",
        score,
        `${detail}${res.data.reasoning ? ` | ${res.data.reasoning}` : ""}`,
        res.usage,
        res.model,
      );
    },

    async evaluate(sample, metrics = allJudgeMetrics) {
      const out: JudgeVerdict[] = [];
      for (const metric of metrics) {
        out.push(metric === "faithfulness" ? await this.faithfulness(sample) : await this.answerRelevance(sample));
      }
      return out;
    },
  };
}
