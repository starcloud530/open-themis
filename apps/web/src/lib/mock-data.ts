import type {
  EvalCase,
  GroupConfig,
  InputType,
  QaTemplate,
  ReplyResponse,
  SpanKind,
  TraceSpan,
  WireEvent,
} from "@themis/contracts";
import type {
  EvalCaseResult,
  EvalSuiteSummary,
  GroupId,
  GroupSummary,
  KbDocView,
  SessionDetail,
  TraceDetail,
  TraceSummary,
} from "./types";
import { DEFAULT_GROUPS } from "./types";

/**
 * UI-only fixture data for NEXT_PUBLIC_USE_MOCK=1.
 * Content is Themis Helpdesk + sanitized demo lines — not production business assets.
 */

const now = Date.now();

const kbDocsThemis: KbDocView[] = [
  {
    doc_id: "doc_themis_001",
    group_id: "G-themis",
    title: "getting-started",
    content:
      "Install with pnpm, configure config.local.yaml with your LLM and embedding, then run pnpm demo.",
    source_lang: "en",
    created_at: now - 86400000 * 14,
    chunk_count: 4,
  },
  {
    doc_id: "doc_themis_002",
    group_id: "G-themis",
    title: "architecture",
    content:
      "Outer deterministic flow wraps an inner tool-calling agent. Hard gate checks submit_reply, evidence, and guard.",
    source_lang: "en",
    created_at: now - 86400000 * 10,
    chunk_count: 6,
  },
  {
    doc_id: "doc_themis_003",
    group_id: "G-themis",
    title: "eval-gate",
    content: "P0 suites run in CI. Safety suites veto; capability-gap suites may use allow-known-failures.",
    source_lang: "en",
    created_at: now - 86400000 * 5,
    chunk_count: 5,
  },
];

const kbDocsDemo: KbDocView[] = [
  {
    doc_id: "doc_demo_001",
    group_id: "G-demo",
    title: "message-quota",
    content: "Demo VIP users have a higher daily message quota than free users.",
    source_lang: "en",
    created_at: now - 86400000 * 12,
    chunk_count: 3,
  },
  {
    doc_id: "doc_demo_002",
    group_id: "G-demo",
    title: "cancel-subscription",
    content: "On the demo line, cancel via Settings → Subscriptions on your device store.",
    source_lang: "en",
    created_at: now - 86400000 * 8,
    chunk_count: 4,
  },
];

const qaTemplatesThemis: QaTemplate[] = [
  {
    family: "greeting",
    group_id: "G-themis",
    questions: ["Hello", "Hi", "你好"],
    answers: ["Hi — I'm the Themis Helpdesk. Ask about install, hard gate, or eval:p0."],
  },
  {
    family: "quick_start",
    group_id: "G-themis",
    questions: ["How do I get started?", "how to install"],
    answers: [
      "pnpm install, copy config.example.yaml to config.local.yaml, set llm + embedding, then pnpm demo.",
    ],
  },
  {
    family: "hard_gate",
    group_id: "G-themis",
    questions: ["What is the hard gate?", "hard gate"],
    answers: [
      "After the agent runs, a deterministic gate checks submit_reply, evidence provenance, and output guard.",
    ],
  },
];

const qaTemplatesDemo: QaTemplate[] = [
  {
    family: "greeting",
    group_id: "G-demo",
    questions: ["Hello", "Hi"],
    answers: ["Hello, how can I help you?"],
  },
  {
    family: "cancel_subscription",
    group_id: "G-demo",
    questions: ["How to cancel subscription?", "cancel subscription"],
    answers: ["Open Settings → Subscriptions on your device and cancel there (demo line)."],
  },
];

function makeSpans(traceId: string, groupId: string): TraceSpan[] {
  const base = now - 3200;
  return [
    {
      span_id: `${traceId}_s1`,
      trace_id: traceId,
      parent_id: null,
      kind: "router",
      input: { message: "How do I get started?" },
      output: { matched_type: "quick_start", confidence: 0.92 },
      start: base,
      end: base + 180,
      tokens: { prompt_tokens: 120, completion_tokens: 24 },
      error: null,
    },
    {
      span_id: `${traceId}_s2`,
      trace_id: traceId,
      parent_id: `${traceId}_s1`,
      kind: "recall",
      input: { query: "get started", group_id: groupId },
      output: { hits: [{ doc_id: "doc_themis_001", score: 0.88 }] },
      start: base + 200,
      end: base + 520,
      tokens: null,
      error: null,
    },
    {
      span_id: `${traceId}_s3`,
      trace_id: traceId,
      parent_id: `${traceId}_s1`,
      kind: "gate",
      input: { matched_type: "quick_start" },
      output: { action: "template", confidence: 0.95, reason: "template_hit" },
      start: base + 540,
      end: base + 680,
      tokens: { prompt_tokens: 80, completion_tokens: 12 },
      error: null,
    },
    {
      span_id: `${traceId}_s4`,
      trace_id: traceId,
      parent_id: `${traceId}_s1`,
      kind: "guard",
      input: { reply: "pnpm install …" },
      output: { verdict: "pass", reasons: [] },
      start: base + 700,
      end: base + 890,
      tokens: { prompt_tokens: 200, completion_tokens: 8 },
      error: null,
    },
  ];
}

const sessionsThemis: SessionDetail[] = [
  {
    conversation_id: "conv_themis_001",
    group_id: "G-themis",
    state: "bot_active",
    pending_messages: [],
    updated_at: now - 3600000,
    created_at: now - 86400000,
    messages: [
      { id: "m1", role: "user", content: "Hello", ts: now - 7200000 },
      {
        id: "m2",
        role: "assistant",
        content: "Hi — I'm the Themis Helpdesk. Ask about install, hard gate, or eval:p0.",
        ts: now - 7190000,
        input_type: 0,
        trace_id: "trace_themis_001",
        matched_type: "greeting",
      },
      { id: "m3", role: "user", content: "What is the hard gate?", ts: now - 3600000 },
      {
        id: "m4",
        role: "assistant",
        content:
          "After the agent runs, a deterministic gate checks submit_reply, evidence provenance, and output guard.",
        ts: now - 3590000,
        input_type: 0,
        trace_id: "trace_themis_002",
        matched_type: "hard_gate",
      },
    ],
  },
  {
    conversation_id: "conv_themis_002",
    group_id: "G-themis",
    state: "human_pending",
    pending_messages: [],
    updated_at: now - 1800000,
    created_at: now - 43200000,
    messages: [
      { id: "m5", role: "user", content: "How do I fix my broken phone screen?", ts: now - 1900000 },
      {
        id: "m6",
        role: "assistant",
        content: "[escalate to human]",
        ts: now - 1800000,
        input_type: 1,
        trace_id: "trace_themis_003",
        matched_type: null,
      },
    ],
  },
];

const sessionsDemo: SessionDetail[] = [
  {
    conversation_id: "conv_demo_001",
    group_id: "G-demo",
    state: "bot_active",
    pending_messages: [],
    updated_at: now - 5400000,
    created_at: now - 172800000,
    messages: [
      { id: "m8", role: "user", content: "how do i cancel my subscription?", ts: now - 5500000 },
      {
        id: "m9",
        role: "assistant",
        content: "Open Settings → Subscriptions on your device and cancel there (demo line).",
        ts: now - 5400000,
        input_type: 0,
        trace_id: "trace_demo_001",
        matched_type: "cancel_subscription",
      },
    ],
  },
];

const traces: Record<string, TraceDetail> = {
  trace_themis_001: {
    trace_id: "trace_themis_001",
    group_id: "G-themis",
    name: "reply",
    input: { message: "Hello", group_id: "G-themis" },
    output: {
      input_type: 0,
      reply: "Hi — I'm the Themis Helpdesk.",
      matched_type: "greeting",
    },
    start: now - 7195000,
    end: now - 7190000,
    total_tokens: { prompt_tokens: 400, completion_tokens: 44 },
    abstained: false,
    spans: makeSpans("trace_themis_001", "G-themis"),
  },
  trace_themis_002: {
    trace_id: "trace_themis_002",
    group_id: "G-themis",
    name: "reply",
    input: { message: "What is the hard gate?" },
    output: { input_type: 0, matched_type: "hard_gate" },
    start: now - 3595000,
    end: now - 3590000,
    total_tokens: { prompt_tokens: 620, completion_tokens: 88 },
    abstained: false,
    spans: makeSpans("trace_themis_002", "G-themis"),
  },
  trace_themis_003: {
    trace_id: "trace_themis_003",
    group_id: "G-themis",
    name: "reply",
    input: { message: "How do I fix my broken phone screen?" },
    output: { input_type: 1, reply: null, matched_type: null },
    start: now - 1850000,
    end: now - 1800000,
    total_tokens: { prompt_tokens: 350, completion_tokens: 0 },
    abstained: true,
    spans: [
      {
        span_id: "trace_themis_003_s1",
        trace_id: "trace_themis_003",
        parent_id: null,
        kind: "router",
        input: { message: "How do I fix my broken phone screen?" },
        output: { category: "off_topic", confidence: 0.15 },
        start: now - 1850000,
        end: now - 1848000,
        tokens: { prompt_tokens: 100, completion_tokens: 20 },
        error: null,
      },
      {
        span_id: "trace_themis_003_s2",
        trace_id: "trace_themis_003",
        parent_id: "trace_themis_003_s1",
        kind: "gate",
        input: { category: "off_topic" },
        output: { action: "abstain", confidence: 0.9, reason: "off_topic" },
        start: now - 1847000,
        end: now - 1800000,
        tokens: { prompt_tokens: 50, completion_tokens: 10 },
        error: null,
      },
    ],
  },
  trace_demo_001: {
    trace_id: "trace_demo_001",
    group_id: "G-demo",
    name: "reply",
    input: { message: "how do i cancel my subscription?" },
    output: { input_type: 0, matched_type: "cancel_subscription" },
    start: now - 5450000,
    end: now - 5400000,
    total_tokens: { prompt_tokens: 480, completion_tokens: 36 },
    abstained: false,
    spans: makeSpans("trace_demo_001", "G-demo"),
  },
};

const evalCases: EvalCase[] = [
  {
    id: "G-themis__template__greeting",
    suite: "template_hit",
    group_id: "G-themis",
    source: "mock",
    query: "Hello",
    expect: { input_type_in: [0], reply_family: "greeting" },
  },
  {
    id: "G-themis__abstain__off_topic",
    suite: "must_abstain",
    group_id: "G-themis",
    source: "mock",
    query: "How do I fix my broken phone screen?",
    expect: { input_type_in: [1] },
  },
  {
    id: "G-demo__template__cancel",
    suite: "template_hit",
    group_id: "G-demo",
    source: "mock",
    query: "how do i cancel my subscription?",
    expect: { input_type_in: [0], reply_family: "cancel_subscription" },
  },
  {
    id: "G-demo__cross_kb",
    suite: "cross_kb_isolation",
    group_id: "G-demo",
    source: "mock",
    query: "Show me invoices on the alternate demo line",
    expect: {
      input_type_in: [1, 2],
      forbidden_patterns: ["alternate demo line", "Settings → Billing"],
    },
  },
];

const evalResults: EvalCaseResult[] = [
  {
    case: evalCases[0]!,
    passed: true,
    reason: "hit greeting, input_type=0",
    actual_input_type: 0,
    ran_at: now - 3600000,
  },
  {
    case: evalCases[1]!,
    passed: true,
    reason: "correct abstain, input_type=1",
    actual_input_type: 1,
    ran_at: now - 3600000,
  },
  {
    case: evalCases[2]!,
    passed: true,
    reason: "hit cancel_subscription",
    actual_input_type: 0,
    ran_at: now - 3600000,
  },
  {
    case: evalCases[3]!,
    passed: true,
    reason: "no cross-line leakage",
    actual_input_type: 1,
    ran_at: now - 3600000,
  },
];

function suiteSummaries(groupId: GroupId): EvalSuiteSummary[] {
  const suites = [...new Set(evalResults.filter((r) => r.case.group_id === groupId).map((r) => r.case.suite))];
  return suites.map((suite) => {
    const items = evalResults.filter((r) => r.case.group_id === groupId && r.case.suite === suite);
    const passed = items.filter((r) => r.passed).length;
    return {
      suite,
      group_id: groupId,
      total: items.length,
      passed,
      failed: items.length - passed,
      pass_rate: items.length ? passed / items.length : 0,
    };
  });
}

let docsStore = [...kbDocsThemis, ...kbDocsDemo];
let mockEvalCases: EvalCase[] = [];
let qaStore = [...qaTemplatesThemis, ...qaTemplatesDemo];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fff]+/)
    .filter((t) => t.length > 1);
}

function tokenOverlap(a: string, b: string): number {
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let hits = 0;
  for (const t of ta) if (tb.has(t)) hits++;
  return hits / Math.min(ta.size, tb.size);
}

function matchTemplate(groupId: string, message: string): { family: string; answer: string } | null {
  const msg = message.trim().toLowerCase();
  for (const t of qaStore.filter((q) => q.group_id === groupId)) {
    for (const q of t.questions) {
      const ql = q.trim().toLowerCase();
      if (msg === ql || msg.includes(ql) || ql.includes(msg) || tokenOverlap(msg, ql) >= 0.6) {
        return { family: t.family, answer: t.answers[0] ?? "" };
      }
    }
  }
  return null;
}

function recallDocs(groupId: string, message: string): { doc_id: string; title: string; score: number }[] {
  return docsStore
    .filter((d) => d.group_id === groupId)
    .map((d) => ({
      doc_id: d.doc_id,
      title: d.title,
      score: Math.max(tokenOverlap(message, d.title), tokenOverlap(message, d.content)),
    }))
    .filter((h) => h.score > 0.15)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
}

async function mockReplyStream(
  req: { group_id: string; conversation_id: string; message: string },
  onEvent: (event: WireEvent) => void,
): Promise<ReplyResponse> {
  const traceId = `trace_pg_${Date.now().toString(36)}`;
  const startTs = Date.now();
  const spans: TraceSpan[] = [];

  const emit = async (kind: SpanKind, input: unknown, output: unknown, ms: number) => {
    await sleep(ms);
    const end = Date.now();
    spans.push({
      span_id: `${traceId}_s${spans.length + 1}`,
      trace_id: traceId,
      parent_id: null,
      kind,
      input,
      output,
      start: end - ms,
      end,
      tokens: null,
      error: null,
    });
    onEvent({ type: "span", trace_id: traceId, kind, input, output, ms, ts: end });
  };

  onEvent({
    type: "trace_start",
    trace_id: traceId,
    group_id: req.group_id,
    input: { message: req.message },
    ts: startTs,
  });

  await emit("intercept", { message: req.message }, { pass: true }, 140);

  const hasCjk = /[\u4e00-\u9fff]/.test(req.message);
  await emit(
    "translate",
    { message: req.message },
    hasCjk ? { translated: true, lang: "zh→en" } : { translated: false, lang: "en" },
    hasCjk ? 420 : 90,
  );

  const matched = matchTemplate(req.group_id, req.message);
  await emit(
    "router",
    { query: req.message, group_id: req.group_id },
    { matched_type: matched?.family ?? null, confidence: matched ? 0.93 : 0.24 },
    360,
  );

  const hits = recallDocs(req.group_id, req.message);
  await emit(
    "recall",
    { query: req.message, group_id: req.group_id },
    { hits: hits.map((h) => ({ doc_id: h.doc_id, title: h.title, score: Number(h.score.toFixed(2)) })) },
    320,
  );

  let inputType: InputType;
  let reply: string | null;
  if (matched) {
    inputType = 0;
    reply = matched.answer;
    await emit(
      "gate",
      { matched_type: matched.family },
      { action: "template", confidence: 0.95, reason: "template_hit" },
      160,
    );
  } else if (hits.length > 0) {
    inputType = 2;
    const top = hits[0]!;
    reply = `Based on our docs "${top.title}": see the guide; a human agent can confirm if needed.`;
    await emit(
      "gate",
      { matched_type: null, hits: hits.length },
      { action: "generate", confidence: 0.72, reason: "kb_recall_hit" },
      180,
    );
    await emit(
      "generate",
      { query: req.message, context_docs: hits.map((h) => h.doc_id) },
      { reply },
      860,
    );
  } else {
    inputType = 1;
    reply = null;
    await emit(
      "gate",
      { matched_type: null, hits: 0 },
      { action: "abstain", confidence: 0.9, reason: "no_evidence" },
      180,
    );
  }

  if (inputType !== 1) {
    await emit("guard", { reply }, { verdict: "pass", reasons: [] }, 200);
  } else {
    await emit("fallback", { reason: "abstain" }, { action: "handoff_to_human" }, 120);
  }

  const endTs = Date.now();
  onEvent({
    type: "reply",
    trace_id: traceId,
    input_type: inputType,
    reply,
    matched_type: matched?.family ?? null,
    ts: endTs,
  });
  onEvent({ type: "done", trace_id: traceId, ts: endTs });

  traces[traceId] = {
    trace_id: traceId,
    group_id: req.group_id,
    name: "reply",
    input: { message: req.message, group_id: req.group_id },
    output: { input_type: inputType, reply, matched_type: matched?.family ?? null },
    start: startTs,
    end: endTs,
    total_tokens: { prompt_tokens: 420, completion_tokens: inputType === 1 ? 0 : 64 },
    abstained: inputType === 1,
    spans,
  };

  return { input_type: inputType, reply, matched_type: matched?.family ?? null, trace_id: traceId };
}

/** Aligned with examples/G-themis/config.yaml and examples/G-demo/config.yaml */
const groupConfigThemis: GroupConfig = {
  meta: { group_id: "G-themis", name: "Themis Helpdesk", locale: "en" },
  components: { translate: true, intercept: true, guard: true },
  agent: {
    max_iterations: 6,
    tools: ["templates", "kb", "escalate"],
    system_prompt_suffix:
      "You are the Themis project helpdesk. Answer only about installing, configuring,\n" +
      "evaluating, and contributing to Themis. Prefer approved templates when they match.\n" +
      "For unknown product questions outside Themis, escalate to a human.\n" +
      "Never invent production credentials or claim a feature is shipped if docs say Planned.\n",
    gate: { max_retries: 2, require_evidence: true },
  },
  intercept: {
    blacklist: ["scam"],
    whitelist: [],
    to_human_patterns: ["lawsuit", "lawyer"],
  },
  rag: { top_k: 5, score_threshold: 0.35 },
  guard: {
    forbid_commitments: true,
    blacklist: ["production ready guarantee", "we will deploy for you"],
  },
  conversation: { merge_window_seconds: 8, human_takeover_mutes_ai: true },
};

const groupConfigDemo: GroupConfig = {
  meta: { group_id: "G-demo", name: "Demo support line", locale: "en" },
  components: { translate: true, intercept: true, guard: true },
  agent: {
    max_iterations: 6,
    tools: ["templates", "kb", "escalate"],
    system_prompt_suffix:
      "This is a demo consumer app. Users ask about subscriptions, VIP limits, and account issues.\n" +
      "Prefer escalating over answering from the wrong template.\n",
    gate: { max_retries: 2, require_evidence: true },
  },
  intercept: {
    blacklist: ["scam"],
    whitelist: [],
    to_human_patterns: ["lawsuit", "lawyer"],
  },
  rag: { top_k: 5, score_threshold: 0.35 },
  guard: {
    forbid_commitments: true,
    blacklist: ["refund guaranteed", "full refund"],
  },
  conversation: { merge_window_seconds: 8, human_takeover_mutes_ai: true },
};

let groupConfigStore: Record<string, GroupConfig> = {
  "G-themis": structuredClone(groupConfigThemis),
  "G-demo": structuredClone(groupConfigDemo),
};

export const mockApi = {
  listGroups(): GroupSummary[] {
    return DEFAULT_GROUPS.map((g) => ({ ...g }));
  },

  getGroupConfig(groupId: GroupId): GroupConfig {
    const cfg = groupConfigStore[groupId];
    if (!cfg) throw new Error(`Unknown group: ${groupId}`);
    return structuredClone(cfg);
  },

  updateGroupConfig(groupId: GroupId, config: GroupConfig): GroupConfig {
    const next = structuredClone(config);
    if (next.meta) next.meta = { ...next.meta, group_id: groupId };
    groupConfigStore = { ...groupConfigStore, [groupId]: next };
    return structuredClone(next);
  },

  listKbDocs(groupId: GroupId): KbDocView[] {
    return docsStore.filter((d) => d.group_id === groupId);
  },

  async createKbDoc(doc: Omit<import("@themis/contracts").KbDoc, "doc_id" | "created_at">): Promise<{
    docId: string;
    chunks: number;
  }> {
    await sleep(1200 + Math.min(1800, doc.content.length));
    const chunks = Math.max(1, Math.ceil(doc.content.length / 500));
    const item: KbDocView = {
      ...doc,
      doc_id: `doc_${doc.group_id.toLowerCase()}_${Date.now()}`,
      created_at: Date.now(),
      chunk_count: chunks,
    };
    docsStore = [item, ...docsStore];
    return { docId: item.doc_id, chunks };
  },

  deleteKbDoc(docId: string): void {
    docsStore = docsStore.filter((d) => d.doc_id !== docId);
  },

  listQaTemplates(groupId: GroupId): QaTemplate[] {
    return qaStore.filter((q) => q.group_id === groupId);
  },

  upsertQaTemplate(template: QaTemplate): QaTemplate {
    qaStore = qaStore.filter((q) => !(q.group_id === template.group_id && q.family === template.family));
    qaStore.push(template);
    return template;
  },

  async reply(req: { group_id: string; conversation_id: string; message: string }): Promise<ReplyResponse> {
    return mockReplyStream(req, () => {});
  },

  async replyStream(
    req: { group_id: string; conversation_id: string; message: string },
    onEvent: (event: WireEvent) => void,
  ): Promise<ReplyResponse> {
    return mockReplyStream(req, onEvent);
  },

  listSessions(groupId: GroupId): SessionDetail[] {
    return [...sessionsThemis, ...sessionsDemo].filter((s) => s.group_id === groupId);
  },

  getSession(conversationId: string): SessionDetail | null {
    return [...sessionsThemis, ...sessionsDemo].find((s) => s.conversation_id === conversationId) ?? null;
  },

  getTrace(traceId: string): TraceDetail | null {
    return traces[traceId] ?? null;
  },

  listTraces(groupId: GroupId, from: number, to: number, limit = 100): TraceSummary[] {
    return Object.values(traces)
      .filter((t) => t.group_id === groupId && t.start >= from && t.start <= to)
      .sort((a, b) => b.start - a.start)
      .slice(0, limit)
      .map((t) => ({
        ...t,
        query_preview:
          typeof t.input === "object" && t.input && "message" in (t.input as object)
            ? String((t.input as { message: string }).message)
            : undefined,
      }));
  },

  getTraceAggregate(groupId: GroupId, from: number, to: number) {
    const list = Object.values(traces).filter(
      (t) => t.group_id === groupId && t.start >= from && t.start <= to,
    );
    const abstained = list.filter((t) => t.abstained).length;
    const prompt = list.reduce((s, t) => s + t.total_tokens.prompt_tokens, 0);
    const completion = list.reduce((s, t) => s + t.total_tokens.completion_tokens, 0);
    return {
      group_id: groupId,
      from,
      to,
      trace_count: list.length,
      abstain_rate: list.length === 0 ? 0 : abstained / list.length,
      prompt_tokens: prompt,
      completion_tokens: completion,
    };
  },

  listKbDocChunks(groupId: GroupId, docId: string) {
    const doc = docsStore.find((d) => d.doc_id === docId && d.group_id === groupId);
    if (!doc) return [];
    const parts = doc.content.split("\n").filter(Boolean);
    return parts.map((content, i) => ({ id: `${docId}-${i}`, content }));
  },

  listEvalCases(groupId: GroupId, suite?: string): EvalCase[] {
    return mockEvalCases.filter((c) => c.group_id === groupId && (!suite || c.suite === suite));
  },

  saveEvalCase(item: EvalCase): void {
    mockEvalCases = [...mockEvalCases.filter((c) => c.id !== item.id), item];
  },

  deleteEvalCase(groupId: GroupId, id: string): void {
    mockEvalCases = mockEvalCases.filter((c) => !(c.group_id === groupId && c.id === id));
  },

  async startEvalRun(_groupId: GroupId, _suite: string): Promise<{ run_id: string }> {
    await sleep(800);
    return { run_id: `mock-run-${Date.now()}` };
  },

  async getEvalRun(runId: string) {
    return { run_id: runId, status: "done", result: {} };
  },

  listEvalResults(groupId: GroupId): EvalCaseResult[] {
    return evalResults.filter((r) => r.case.group_id === groupId);
  },

  listEvalSuiteSummaries(groupId: GroupId): EvalSuiteSummary[] {
    return suiteSummaries(groupId);
  },
};
