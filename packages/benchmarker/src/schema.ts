import { z } from "zod";

/**
 * 裁判输出的结构化 schema（llm.structured + json_schema）。
 *
 * 方法论对齐 ragas：让裁判模型只做「拆解 + 逐条判断」，
 * 最终分数由本地按公式算，不采信模型自己给的总分 —— 保证同一裁决可复算。
 */

export const faithfulnessVerdictSchema = z.object({
  /** 从回答中拆出的独立事实断言总数 */
  total_claims: z.number().int().min(0),
  /** 其中能被 evidence 支撑的断言数 */
  supported_claims: z.number().int().min(0),
  /** 不被支撑的断言原文（便于定位幻觉） */
  unsupported: z.array(z.string()).default([]),
  reasoning: z.string().default(""),
});
export type FaithfulnessVerdict = z.infer<typeof faithfulnessVerdictSchema>;

export const answerRelevanceVerdictSchema = z.object({
  /** 从回答反推出的问题及其与原问题的贴合度（ragas 的 reverse-question 思路） */
  reconstructed: z
    .array(
      z.object({
        question: z.string(),
        alignment: z.number().min(0).max(1),
      }),
    )
    .default([]),
  /** 回答完全没有回应问题时置 true，直接判 0 */
  non_committal: z.boolean().default(false),
  reasoning: z.string().default(""),
});
export type AnswerRelevanceVerdict = z.infer<typeof answerRelevanceVerdictSchema>;
