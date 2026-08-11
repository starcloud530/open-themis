import type { ZodType } from "zod";
import type {
  ConversationMeta,
  ConvEvent,
  Evidence,
  GuardResult,
  InputType,
  IntentResult,
  KbDoc,
  MemoryMessage,
  QaTemplate,
  RecallHit,
  RecallSource,
  Session,
  SpanKind,
  Usage,
} from "./domain.js";
import type { GroupConfig, ThemisConfig } from "./config.js";
import type { WireEventHandler } from "./events.js";

// ---------------------------------------------------------------------------
// trace-record
// ---------------------------------------------------------------------------

export interface SpanEndOpts {
  tokens?: Usage;
  error?: string;
}

export interface SpanHandle {
  readonly spanId: string;
  end(output?: unknown, opts?: SpanEndOpts): void;
}

export interface TraceHandle {
  readonly traceId: string;
  startSpan(kind: SpanKind, input?: unknown): SpanHandle;
  end(output?: unknown, opts?: { abstained?: boolean; error?: string }): void;
}

/** Async and non-blocking: a sink failure only drops telemetry, never affects the reply. */
export interface Tracer {
  startTrace(name: string, groupId: string, input?: unknown): TraceHandle;
}

// ---------------------------------------------------------------------------
// intercept (LLM judgment + black/white lists)
// ---------------------------------------------------------------------------

export interface InterceptResult {
  action: "pass" | "block" | "to_human";
  reason?: string;
}

export interface Intercept {
  check(input: { groupId: string; message: string }): Promise<InterceptResult>;
}

// ---------------------------------------------------------------------------
// ai/translate and ai/embed
// ---------------------------------------------------------------------------

export interface Translator {
  /** Aligns the query with the KB language before retrieval; passthrough (no call) when already English */
  toEnglish(text: string): Promise<{ text: string; sourceLang: string }>;
  translate(text: string, targetLang: string): Promise<{ text: string }>;
}

export interface EmbedClient {
  /** Changing the model or dimension = full index rebuild (breaking change) */
  readonly dimension: number;
  /** Batch text embedding; each provider handles protocol differences internally */
  embed(texts: string[]): Promise<number[][]>;
}

// ---------------------------------------------------------------------------
// LLM client (OpenAI-compatible)
// ---------------------------------------------------------------------------

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface ChatResult {
  text: string;
  usage: Usage;
  model: string;
}

export interface LlmClient {
  chat(req: ChatRequest): Promise<ChatResult>;
  /** json_schema structured output (intent-router's "big prompt + enum choice" relies on this) */
  structured<T>(req: ChatRequest & { schema: ZodType<T>; schemaName: string }): Promise<{
    data: T;
    usage: Usage;
    model: string;
  }>;
}

/** Vision / VLM client used by the image2text harness tool (not the main CS LLM). */
export interface VisionDescribeInput {
  imageUrl: string;
  /** Optional extra instruction; default is CS screenshot captioning. */
  prompt?: string;
}

export interface VisionDescribeResult {
  text: string;
  usage?: Usage;
  model?: string;
}

export interface VisionClient {
  describeImage(input: VisionDescribeInput): Promise<VisionDescribeResult>;
}

// ---------------------------------------------------------------------------
// intent-router
// ---------------------------------------------------------------------------

export interface IntentRouter {
  /** In-library questions must be answered: a matched family must return its template_reply */
  route(input: { groupId: string; query: string }): Promise<IntentResult>;
}

// ---------------------------------------------------------------------------
// RAG multi-path recall + KB ingest
// ---------------------------------------------------------------------------

export interface RecallQuery {
  groupId: string;
  /** Query already translated to English */
  query: string;
  topK: number;
}

export interface Recaller {
  readonly source: RecallSource;
  recall(q: RecallQuery): Promise<RecallHit[]>;
}

export interface Rag {
  /** Multi-path recall + fusion ranking + threshold filter; every hit's group_id must equal the requested groupId (cross-KB isolation) */
  retrieve(q: { groupId: string; query: string }): Promise<{ hits: RecallHit[] }>;
}

export interface KbPipeline {
  /** chunking → translate (to English) → embedding → write to each recall index */
  ingest(doc: {
    groupId: string;
    title: string;
    content: string;
    sourceLang?: string;
  }): Promise<{ docId: string; chunks: number }>;
  remove(input: { groupId: string; docId: string }): Promise<void>;
}

// ---------------------------------------------------------------------------
// Output guard
// ---------------------------------------------------------------------------

export interface Guard {
  /** Forbidden words / unauthorized commitments (refund guarantees etc.) / no auto-send beyond the template library */
  review(input: {
    groupId: string;
    draft: string;
    query: string;
    hits: RecallHit[];
    /** Client reply language; used for commitment rewrites when present. */
    language_code?: string;
  }): Promise<GuardResult>;
}

// ---------------------------------------------------------------------------
// store (Mongo primary; MySQL slot reserved)
// ---------------------------------------------------------------------------

export interface SessionStore {
  load(conversationId: string): Promise<Session | null>;
  save(session: Session): Promise<void>;
}

/** Keyword / text-search hit for template families (no embedding). */
export interface TemplateKeywordHit {
  family: string;
  score: number;
  /** Highlight snippets from matched questions/answers */
  matched_snippets: string[];
  example_questions: string[];
  approved_answers: string[];
}

export interface TemplateStore {
  byGroup(groupId: string): Promise<QaTemplate[]>;
  upsert(template: QaTemplate): Promise<void>;
  /**
   * Space-separated keywords → ranked families with highlight snippets.
   * `limit` defaults to 20 at the tool layer; store implementations should honor the passed limit.
   */
  searchByKeywords(
    groupId: string,
    keywordsText: string,
    limit: number,
  ): Promise<TemplateKeywordHit[]>;
}

export interface DocStore {
  upsert(doc: KbDoc): Promise<void>;
  list(groupId: string): Promise<KbDoc[]>;
  remove(groupId: string, docId: string): Promise<void>;
}

export interface Store {
  sessions: SessionStore;
  templates: TemplateStore;
  docs: DocStore;
  close(): Promise<void>;
}

// ---------------------------------------------------------------------------
// fsm/conversation: transition results and Effects (side effects as data)
// ---------------------------------------------------------------------------

export type ConvEffect =
  | { kind: "persist" }
  | { kind: "set_timer"; ms: number }
  | { kind: "clear_timer" }
  | { kind: "run_pipeline"; mergedMessage: string }
  | { kind: "deliver_reply"; inputType: InputType; reply: string | null; matchedType: string | null }
  | { kind: "emit"; event: string; data?: unknown };

export interface ConversationEngine {
  /** Pure transition function: no IO; side effects are returned as Effects and executed by the runtime */
  dispatch(session: Session, event: ConvEvent): { session: Session; effects: ConvEffect[] };
}

// ---------------------------------------------------------------------------
// v1.2 memory: unified conversation history (aligned with Eino's Memory/Session/Store abstraction)
// ---------------------------------------------------------------------------

export interface Memory {
  getOrCreate(groupId: string, conversationId: string): Promise<ConversationMeta>;
  /** Read-only lookup; null when the conversation does not exist (no side effects) */
  get(conversationId: string): Promise<ConversationMeta | null>;
  append(conversationId: string, messages: MemoryMessage[]): Promise<void>;
  getMessages(conversationId: string, opts?: { limit?: number }): Promise<MemoryMessage[]>;
  list(groupId: string): Promise<ConversationMeta[]>;
  delete(conversationId: string): Promise<void>;
  close(): Promise<void>;
}

// ---------------------------------------------------------------------------
// v1.2 CS agent node: inner LLM decisions, outer hard-gate acceptance
// ---------------------------------------------------------------------------

export interface CsAgentResult {
  outcome: "reply" | "escalate";
  reply: string | null;
  evidence: Evidence[];
  /** Template family of the primary evidence (compatible with ReplyResponse.matched_type / eval assertions) */
  matchedType: string | null;
  /** Pure template evidence = 0; KB-grounded generation = 2; abstain/escalate = 1 */
  inputType: InputType;
  /** Number of runs actually executed (1 = passed the gate on the first run) */
  attempts: number;
  usage: Usage;
  /** Final reason when retries are exhausted and the gate still fails */
  gateReason?: string;
}

export interface CsAgentInput {
  groupId: string;
  conversationId: string;
  /** Query after translation alignment per component toggles */
  query: string;
  /** Original user message (for reply-language alignment etc.) */
  originalMessage: string;
  /** Preferred reply language (e.g. "zh-CN"); when set, overrides "follow user's language" */
  languageCode?: string;
  history?: MemoryMessage[];
  onEvent?: WireEventHandler;
  /** Outer trace (agent_run / tool / gate_retry spans attach here) */
  trace?: TraceHandle;
}

export interface CsAgent {
  run(input: CsAgentInput): Promise<CsAgentResult>;
}

/** Resolves the effective per-group config (deepMerge of global + assets/{groupId}/config.yaml, cached) */
export type GroupConfigResolver = (groupId: string) => GroupConfig;

// ---------------------------------------------------------------------------
// Dependency bundle (shared assembly point for server / cli / evals)
// ---------------------------------------------------------------------------

export interface ThemisDeps {
  config: ThemisConfig;
  tracer: Tracer;
  intercept: Intercept;
  translator: Translator;
  rag: Rag;
  llm: LlmClient;
  guard: Guard;
  store: Store;
  /** Inner customer-service agent node (includes hard-gate retries) */
  csAgent: CsAgent;
  /** Unified conversation history */
  memory: Memory;
  /** Per-group effective config resolver (deepMerge of global + assets/{groupId}/config.yaml) */
  groupConfig: GroupConfigResolver;
  /** Optional embed client for KB/RAG indexing & vector recall (not template search) */
  embedClient?: EmbedClient;
}
