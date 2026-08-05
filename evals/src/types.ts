import { z } from "zod";
import { evalCaseSchema, type Evidence, type InputType, type ReplyResponse } from "@themis/contracts";

/**
 * 评测用例 = 契约 evalCaseSchema + 报告用附加字段。
 *
 * 契约摩擦：evalCaseSchema 没有 product / category（种子集有），而报告要按业务线分线、
 * 按话术族定位失败。这里在本包内 extend，datasets 里的 jsonl 仍然 100% 满足契约
 * （zod object 默认 strip 未知字段，不会因多字段校验失败）。
 */
export const themisEvalCaseSchema = evalCaseSchema.extend({
  /** Optional product label for reports */
  product: z.string().optional(),
  /** 话术族 / 场景分类，用于失败明细定位 */
  category: z.string().optional(),
});
export type ThemisEvalCase = z.infer<typeof themisEvalCaseSchema>;

/** group_id → report label */
export const productOf = (groupId: string): string => {
  if (groupId === "G-themis") return "Themis";
  if (groupId === "G-demo") return "Demo";
  if (groupId === "G-alt") return "Alt";
  return groupId;
};

/** 断言名对齐 evals/suites/README 的内置断言器表；gold_similarity 为 advisory（Agent 允许改写话术） */
export type AssertionName =
  | "input_type_match"
  | "reply_family_match"
  | "forbidden_absent"
  | "gold_similarity"
  | "llm_judge";

export type AssertionStatus = "pass" | "fail" | "skip";

export interface AssertionResult {
  name: AssertionName;
  status: AssertionStatus;
  /** 人类可读的判定依据，直接进报告失败明细 */
  detail: string;
  /** advisory 断言（llm_judge）不参与闸门计算，只做参考（P0 必须确定性可复现） */
  advisory: boolean;
}

/** 单次 Agent Run 的旁路摘要（从 agent_run span 事件解析） */
export interface AgentRunSummary {
  outcome: "reply" | "escalate";
  attempts: number;
  evidence: Evidence[];
  gate_reason: string | null;
}

/** 单轮执行记录：response + 从事件流旁路抓到的 Agent 摘要与证据 */
export interface TurnRecord {
  query: string;
  response: ReplyResponse;
  agent: AgentRunSummary | null;
  /** 证据描述符（"template:family" / "kb:chunk_id"） */
  evidence: string[];
  spans: Array<{ kind: string; ms: number; error?: string }>;
  error: string | null;
}

/** 依赖能力缺口：如 mock 话术库根本没有该话术族，用例失败并非被测逻辑回归 */
export interface CapabilityGap {
  reason: string;
  detail: string;
}

export interface CaseResult {
  case_id: string;
  suite: string;
  group_id: string;
  product: string;
  category: string | null;
  /** 多轮用例保留全部轮次，断言只作用于最后一轮的最终回复 */
  turns: TurnRecord[];
  actual: {
    input_type: InputType | null;
    reply: string | null;
    matched_type: string | null;
    trace_id: string | null;
    gate_reason: string | null;
  };
  expected: ThemisEvalCase["expect"];
  assertions: AssertionResult[];
  /** 只由非 advisory 断言决定 */
  passed: boolean;
  /** 非空 = 该失败可归因于依赖能力缺口（--allow-known-failures 下不计入闸门分母） */
  gap: CapabilityGap | null;
  notes: string | null;
  source: string;
  ms: number;
}
