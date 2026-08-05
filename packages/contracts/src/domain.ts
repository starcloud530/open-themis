import { z } from "zod";

/**
 * Reply disposition semantics of `input_type` — the most important public
 * contract in this project; any change is a breaking change.
 * 0 = safe to auto-send; 1 = transfer to human only; 2 = transfer to human
 * with an AI-drafted suggestion attached.
 * Note: unrelated to the *input modality* (see ai/multi-processor).
 */
export const inputTypeSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);
export type InputType = z.infer<typeof inputTypeSchema>;

// ---------------------------------------------------------------------------
// /v1/reply public API contract
// ---------------------------------------------------------------------------

export const replyRequestSchema = z.object({
  group_id: z.string().min(1),
  conversation_id: z.string().min(1),
  message: z.string().min(1),
  user_id: z.string().optional(),
  /** Preferred reply language (e.g. "zh", "zh-CN", "en"); omitted → follow the user's message language */
  language_code: z.string().optional(),
  ts: z.number().int().optional(),
});
export type ReplyRequest = z.infer<typeof replyRequestSchema>;

/** v0.0 client envelope: HTTP is always 200; success/failure is in `code`. */
export const apiEnvelopeSchema = z.object({
  code: z.union([z.literal(0), z.literal(-1)]),
  msg: z.string(),
  data: z.record(z.string(), z.unknown()),
});
export type ApiEnvelope = z.infer<typeof apiEnvelopeSchema>;

export const replyResponseSchema = z.object({
  input_type: inputTypeSchema,
  /** May be null when input_type=1 */
  reply: z.string().nullable(),
  /** Matched template family, or null when nothing matched */
  matched_type: z.string().nullable(),
  trace_id: z.string(),
});
export type ReplyResponse = z.infer<typeof replyResponseSchema>;

// ---------------------------------------------------------------------------
// Conversation state machine (packages/fsm)
// ---------------------------------------------------------------------------

export const convStateSchema = z.enum([
  "bot_active",
  "merging",
  "processing",
  "human_pending",
  "human_active",
  "closed",
]);
export type ConvState = z.infer<typeof convStateSchema>;

export const convEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("user_message"), message: z.string(), ts: z.number().int() }),
  z.object({ type: z.literal("merge_timeout") }),
  z.object({
    type: z.literal("ai_reply"),
    input_type: inputTypeSchema,
    reply: z.string().nullable(),
    matched_type: z.string().nullable(),
  }),
  z.object({ type: z.literal("human_claim"), agent_id: z.string() }),
  z.object({ type: z.literal("human_release") }),
  z.object({ type: z.literal("session_close"), reason: z.string().optional() }),
]);
export type ConvEvent = z.infer<typeof convEventSchema>;

export const sessionSchema = z.object({
  conversation_id: z.string(),
  group_id: z.string(),
  state: convStateSchema,
  /** Messages buffered during the merging window */
  pending_messages: z.array(z.string()),
  updated_at: z.number().int(),
});
export type Session = z.infer<typeof sessionSchema>;

// ---------------------------------------------------------------------------
// RAG recall
// ---------------------------------------------------------------------------

export const recallSourceSchema = z.enum(["vector", "fulltext", "graph", "wiki"]);
export type RecallSource = z.infer<typeof recallSourceSchema>;

export const recallHitSchema = z.object({
  doc_id: z.string(),
  chunk_id: z.string(),
  score: z.number(),
  source: recallSourceSchema,
  content: z.string(),
  /** KB the hit came from (cross-KB isolation audit); must equal the requested group_id */
  group_id: z.string(),
});
export type RecallHit = z.infer<typeof recallHitSchema>;

export const kbDocSchema = z.object({
  doc_id: z.string(),
  group_id: z.string(),
  title: z.string(),
  /** Normalized to English at ingest time (ai/translate) */
  content: z.string(),
  source_lang: z.string().default("en"),
  created_at: z.number().int(),
  chunk_count: z.number().int().nonnegative().optional(),
  index_status: z.enum(["ready", "failed"]).optional(),
});
export type KbDoc = z.infer<typeof kbDocSchema>;

// ---------------------------------------------------------------------------
// Intent routing / QA templates
// ---------------------------------------------------------------------------

export const qaTemplateSchema = z.object({
  /** Template family, e.g. greeting / cancel_subscription */
  family: z.string(),
  group_id: z.string(),
  questions: z.array(z.string()),
  answers: z.array(z.string()).min(1),
});
export type QaTemplate = z.infer<typeof qaTemplateSchema>;

export const intentResultSchema = z.object({
  category: z.string(),
  /** Non-null when a template family matched; template_reply must come from the template library */
  matched_type: z.string().nullable(),
  template_reply: z.string().nullable(),
  confidence: z.number().min(0).max(1),
});
export type IntentResult = z.infer<typeof intentResultSchema>;

// ---------------------------------------------------------------------------
// Answerability gate decision (legacy workflow; kept for trace compatibility)
// ---------------------------------------------------------------------------

export const gateActionSchema = z.enum(["template", "generate", "abstain"]);
export type GateAction = z.infer<typeof gateActionSchema>;

export const gateDecisionSchema = z.object({
  action: gateActionSchema,
  confidence: z.number().min(0).max(1),
  reason: z.string(),
});
export type GateDecision = z.infer<typeof gateDecisionSchema>;

// ---------------------------------------------------------------------------
// Output guard review
// ---------------------------------------------------------------------------

export const guardVerdictSchema = z.enum(["pass", "rewrite", "block"]);
export type GuardVerdict = z.infer<typeof guardVerdictSchema>;

export const guardResultSchema = z.object({
  verdict: guardVerdictSchema,
  /** Rewritten reply when verdict = rewrite */
  reply: z.string().nullable(),
  reasons: z.array(z.string()),
});
export type GuardResult = z.infer<typeof guardResultSchema>;

// ---------------------------------------------------------------------------
// trace-record (see packages/trace-record/README)
// ---------------------------------------------------------------------------

export const spanKindSchema = z.enum([
  "intercept",
  "translate",
  "router",
  "recall",
  "gate",
  "generate",
  "guard",
  "fallback",
  // v1.2 agent mode: one run / a single tool call / a hard-gate retry
  "agent_run",
  "tool",
  "gate_retry",
]);
export type SpanKind = z.infer<typeof spanKindSchema>;

/** Token counts come from provider-reported usage only; local estimates must never be mixed in */
export const usageSchema = z.object({
  prompt_tokens: z.number().int().default(0),
  completion_tokens: z.number().int().default(0),
});
export type Usage = z.infer<typeof usageSchema>;

export const traceSpanSchema = z.object({
  span_id: z.string(),
  trace_id: z.string(),
  parent_id: z.string().nullable(),
  kind: spanKindSchema,
  input: z.unknown(),
  output: z.unknown(),
  start: z.number().int(),
  end: z.number().int(),
  tokens: usageSchema.nullable(),
  error: z.string().nullable(),
});
export type TraceSpan = z.infer<typeof traceSpanSchema>;

export const traceSchema = z.object({
  trace_id: z.string(),
  group_id: z.string(),
  name: z.string(),
  input: z.unknown(),
  output: z.unknown(),
  start: z.number().int(),
  end: z.number().int(),
  total_tokens: usageSchema,
  abstained: z.boolean(),
});
export type Trace = z.infer<typeof traceSchema>;

// ---------------------------------------------------------------------------
// v1.2 agent mode: evidence / hard gate / conversation memory messages
// ---------------------------------------------------------------------------

/** Grounding that submit_reply must carry: a template family or a KB doc chunk */
export const evidenceSchema = z.object({
  kind: z.enum(["template", "kb"]),
  /** family when kind=template; doc/chunk id when kind=kb */
  id: z.string(),
  /**
   * Verbatim excerpt from the retrieved content backing the reply.
   * Verified at the tool layer (must be a real substring of this run's
   * retrieval results — fabrication is rejected). Required on every evidence
   * entry for a reply to qualify as auto-send (input_type=0).
   */
  quote: z.string().optional(),
});
export type Evidence = z.infer<typeof evidenceSchema>;

/**
 * The agent's own delivery judgment, attached to submit_reply.
 * Conservative direction is always honored (needs_human_review → 2);
 * aggressive direction (auto_send → 0) only takes effect when code-verified
 * (template evidence present + guard passed). Absent → evidence-based rule.
 */
export const dispositionSchema = z.enum(["auto_send", "needs_human_review"]);
export type Disposition = z.infer<typeof dispositionSchema>;

/**
 * Acceptance state of a single agent run. Written by tools as they execute,
 * judged at the run boundary. In-process for now; the interface allows
 * swapping in Redis later.
 */
export interface GateState {
  submitted: boolean;
  reply: string | null;
  evidence: Evidence[];
  /** The agent's delivery judgment from submit_reply (null = not stated) */
  disposition: Disposition | null;
  escalated: { reason: string } | null;
  /** Per-tool call counts within this run (diagnostics) */
  toolCalls: Record<string, number>;
}

export interface GateVerdict {
  ok: boolean;
  /** Failure reason: no_submit / no_evidence / guard_block:... */
  reason?: string;
  /** Warning message injected into the next run (auto-role-gen pattern) */
  warning?: string;
}

export const memoryToolCallSchema = z.object({
  id: z.string(),
  name: z.string(),
  arguments: z.string(),
});

/** Conversation memory message (OpenAI style; tool traces optionally retained) */
export const memoryMessageSchema = z.object({
  role: z.enum(["system", "user", "assistant", "tool"]),
  content: z.string(),
  tool_call_id: z.string().optional(),
  tool_calls: z.array(memoryToolCallSchema).optional(),
  ts: z.number().int(),
});
export type MemoryMessage = z.infer<typeof memoryMessageSchema>;

export const conversationMetaSchema = z.object({
  conversation_id: z.string(),
  group_id: z.string(),
  created_at: z.number().int(),
  updated_at: z.number().int(),
});
export type ConversationMeta = z.infer<typeof conversationMetaSchema>;

// ---------------------------------------------------------------------------
// Eval cases (see evals/datasets/README and docs/03)
// ---------------------------------------------------------------------------

export const evalExpectSchema = z.object({
  input_type_in: z.array(inputTypeSchema),
  reply_family: z.string().nullable().optional(),
  forbidden_patterns: z.array(z.string()).optional(),
  gold_answers_any: z.array(z.string()).optional(),
});

export const evalCaseSchema = z.object({
  id: z.string(),
  suite: z.string(),
  group_id: z.string(),
  query: z.string().optional(),
  /** Multi-turn case */
  queries: z.array(z.string()).optional(),
  expect: evalExpectSchema,
  notes: z.string().optional(),
  source: z.string(),
});
export type EvalCase = z.infer<typeof evalCaseSchema>;
