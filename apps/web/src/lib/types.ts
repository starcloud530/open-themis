import type { InputType, KbDoc, QaTemplate, Session, Trace, TraceSpan, EvalCase } from "@themis/contracts";

/** 文档列表展示用：chunk 数与索引状态 */
export type KbDocView = KbDoc & {
  chunk_count: number;
  index_status?: "ready" | "failed";
};

export type KbChunkView = {
  id: string;
  content: string;
};

/** Trace 列表摘要 */
export type TraceSummary = Trace & {
  query_preview?: string;
};

export type TraceAggregate = {
  group_id: string;
  from: number;
  to: number;
  trace_count: number;
  abstain_rate: number;
  prompt_tokens: number;
  completion_tokens: number;
};

/** 会话消息 */
export type SessionMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  ts: number;
  input_type?: InputType;
  trace_id?: string;
  matched_type?: string | null;
};

/** 会话详情 */
export type SessionDetail = Session & {
  messages: SessionMessage[];
  created_at: number;
};

/** Trace 详情（含 span 树） */
export type TraceDetail = Trace & {
  spans: TraceSpan[];
};

/** 评测用例运行结果 */
export type EvalCaseResult = {
  case: EvalCase;
  passed: boolean;
  reason: string;
  actual_input_type?: InputType | null;
  actual_reply?: string | null;
  ran_at: number;
};

/** 套件汇总（按 group 隔离，禁止合并） */
export type EvalSuiteSummary = {
  suite: string;
  group_id: string;
  total: number;
  passed: number;
  failed: number;
  pass_rate: number;
};

/** 业务线摘要（来自 GET /v1/groups） */
export type GroupSummary = {
  id: string;
  label?: string;
};

/** 动态业务线 id；离线 mock 默认含 G-themis / G-demo */
export type GroupId = string;

/** Mock / 离线默认业务线（非运行时唯一来源） */
export const DEFAULT_GROUPS: GroupSummary[] = [
  { id: "G-themis", label: "Themis Helpdesk" },
  { id: "G-demo", label: "Demo line" },
];
