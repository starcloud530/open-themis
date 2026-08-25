import type {
  EvalCase,
  GroupConfig,
  KbDoc,
  QaTemplate,
  ReplyResponse,
  WireEvent,
} from "@themis/contracts";
import type {
  EvalCaseResult,
  EvalSuiteSummary,
  GroupId,
  GroupSummary,
  KbChunkView,
  KbDocView,
  SessionDetail,
  TraceAggregate,
  TraceDetail,
  TraceSummary,
} from "./types";
import { mockApi } from "./mock-data";
import { formatMessage, getStoredLocale, type MessageKey } from "./i18n";

/**
 * 后端 Base URL：
 * - 浏览器访问非 localhost（如 192.168.x.x:3100）时，用同主机 :8080
 * - 本机开发：NEXT_PUBLIC_THEMIS_API 或 http://localhost:8080
 *
 * NEXT_PUBLIC_* 在构建时内联；若写死 localhost，局域网打开页面会请求访问者本机。
 */
function getApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_THEMIS_API;
  if (typeof window !== "undefined") {
    const { protocol, hostname } = window.location;
    const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
    if (!isLocal) {
      // 局域网 / 远程：始终跟页面同源主机，避免 env 里的 localhost 打到访客本机
      return `${protocol}//${hostname}:8080`;
    }
  }
  return fromEnv ?? "http://localhost:8080";
}

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "0";

const WEB_TOKEN_STORAGE_KEY = "themis_web_token";

/** Bearer token for admin APIs; must match server THEMIS_WEB_TOKEN when set. */
function getWebToken(): string | undefined {
  const fromEnv = process.env.NEXT_PUBLIC_THEMIS_WEB_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") {
    const fromStorage = localStorage.getItem(WEB_TOKEN_STORAGE_KEY)?.trim();
    if (fromStorage) return fromStorage;
  }
  return undefined;
}

function authHeaders(): Record<string, string> {
  const token = getWebToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function formatApiError(err: unknown): string {
  if (err instanceof ApiRequestError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function localeMessage(key: MessageKey, vars?: Record<string, string>): string {
  return formatMessage(getStoredLocale(), key, vars);
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getApiBase();
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
        ...init?.headers,
      },
    });
  } catch {
    throw new Error(localeMessage("error.api.connectionFailed", { url: `${base}${path}` }));
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let body: unknown = text;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      // keep raw text
    }
    const detail =
      isRecord(body) && typeof body.message === "string"
        ? body.message
        : typeof body === "string"
          ? body
          : text;
    throw new ApiRequestError(`API ${path} failed: ${res.status} ${detail}`, res.status, body);
  }
  return res.json() as Promise<T>;
}

function unwrapGroupConfigEnvelope(envelope: ApiEnvelope<{ config: GroupConfig }>): GroupConfig {
  if (envelope.code !== 0) {
    throw new Error(envelope.msg || "group config request failed");
  }
  if (!envelope.data?.config || typeof envelope.data.config !== "object") {
    throw new Error("group config envelope missing data.config");
  }
  return envelope.data.config;
}

function unwrapGroupsEnvelope(envelope: ApiEnvelope<{ groups: GroupSummary[] }>): GroupSummary[] {
  if (envelope.code !== 0) {
    throw new Error(envelope.msg || "groups request failed");
  }
  if (!Array.isArray(envelope.data?.groups)) {
    throw new Error("groups envelope missing data.groups");
  }
  return envelope.data.groups;
}

export async function listGroups(): Promise<GroupSummary[]> {
  if (USE_MOCK) return mockApi.listGroups();
  const envelope = await fetchJson<ApiEnvelope<{ groups: GroupSummary[] }>>("/v1/groups");
  return unwrapGroupsEnvelope(envelope);
}

export async function getGroupConfig(groupId: GroupId): Promise<GroupConfig> {
  if (USE_MOCK) return mockApi.getGroupConfig(groupId);
  const envelope = await fetchJson<ApiEnvelope<{ config: GroupConfig }>>(
    `/v1/group/config?group_id=${encodeURIComponent(groupId)}`,
  );
  return unwrapGroupConfigEnvelope(envelope);
}

export async function updateGroupConfig(
  groupId: GroupId,
  config: GroupConfig,
): Promise<GroupConfig> {
  if (USE_MOCK) return mockApi.updateGroupConfig(groupId, config);
  const envelope = await fetchJson<ApiEnvelope<{ config: GroupConfig }>>(
    `/v1/group/config?group_id=${encodeURIComponent(groupId)}`,
    { method: "PUT", body: JSON.stringify(config) },
  );
  return unwrapGroupConfigEnvelope(envelope);
}

export async function listKbDocs(groupId: GroupId): Promise<KbDocView[]> {
  if (USE_MOCK) return mockApi.listKbDocs(groupId);
  const data = await fetchJson<{ docs: KbDocView[] }>(`/v1/kb/docs?group_id=${groupId}`);
  return data.docs.map((d) => ({
    ...d,
    chunk_count: d.chunk_count ?? 0,
    index_status: d.index_status ?? "ready",
  }));
}

export async function listKbDocChunks(groupId: GroupId, docId: string): Promise<KbChunkView[]> {
  if (USE_MOCK) return mockApi.listKbDocChunks(groupId, docId);
  const data = await fetchJson<{ chunks: KbChunkView[] }>(
    `/v1/kb/docs/${docId}/chunks?group_id=${groupId}`,
  );
  return data.chunks;
}

/** POST /v1/kb/docs 同步执行 chunk → 翻译 → embedding → 入库，耗时可达数秒 */
export type KbIngestResult = { docId: string; chunks: number };

export async function createKbDoc(doc: Omit<KbDoc, "doc_id" | "created_at">): Promise<KbIngestResult> {
  if (USE_MOCK) return mockApi.createKbDoc(doc);
  return fetchJson<KbIngestResult>("/v1/kb/docs", { method: "POST", body: JSON.stringify(doc) });
}

export async function deleteKbDoc(groupId: GroupId, docId: string): Promise<void> {
  if (USE_MOCK) return mockApi.deleteKbDoc(docId);
  await fetchJson<void>(`/v1/kb/docs/${docId}?group_id=${groupId}`, { method: "DELETE" });
}

export async function listQaTemplates(groupId: GroupId): Promise<QaTemplate[]> {
  if (USE_MOCK) return mockApi.listQaTemplates(groupId);
  const data = await fetchJson<{ templates: QaTemplate[] }>(
    `/v1/qa/templates?group_id=${groupId}`,
  );
  return data.templates;
}

export async function upsertQaTemplate(template: QaTemplate): Promise<QaTemplate> {
  if (USE_MOCK) return mockApi.upsertQaTemplate(template);
  return fetchJson<QaTemplate>("/v1/qa/templates", { method: "PUT", body: JSON.stringify(template) });
}

export type ReplyRequestInput = {
  group_id: string;
  conversation_id: string;
  message: string;
  /** 期望回复语言，如 zh / zh-CN / en；省略则跟用户消息语言 */
  language_code?: string;
};

/** 对外同步回复统一信封：HTTP 恒 200，成败看 code（见 backend2front 变更说明） */
type ApiEnvelope<T> = { code: number; msg: string; data: T };

function unwrapReplyEnvelope(envelope: ApiEnvelope<ReplyResponse>): ReplyResponse {
  if (envelope.code !== 0) {
    throw new Error(envelope.msg || "reply failed");
  }
  if (!envelope.data || typeof envelope.data !== "object") {
    throw new Error("reply envelope missing data");
  }
  return envelope.data;
}

/**
 * POST /api/v1/reply —— 同步回复（信封格式）。
 * 与 SSE 一样走 runReply，会落盘 Trace（可用 GET /v1/traces/:id 查询）。
 */
export async function sendReply(req: ReplyRequestInput): Promise<ReplyResponse> {
  if (USE_MOCK) return mockApi.reply(req);
  const envelope = await fetchJson<ApiEnvelope<ReplyResponse>>("/api/v1/reply", {
    method: "POST",
    body: JSON.stringify(req),
  });
  return unwrapReplyEnvelope(envelope);
}

/**
 * POST /v1/reply/stream —— SSE over POST。
 * 用 fetch + ReadableStream 手工解析 "event: X\ndata: {...}\n\n"，
 * span/reply/done 事件即时回调；末尾 result 仍为扁平 ReplyResponse（暂未改信封）。
 * 同样走 runReply，Trace 会落盘，Playground 结果里的 trace_id 可跳转详情。
 *
 * Playground 开关 `themis.playground.stream`（默认 "1"）：on → 本函数；off → sendReply。
 * Mock 模式同样分流：mockApi.replyStream vs mockApi.reply。
 */
export async function sendReplyStream(
  req: ReplyRequestInput,
  onEvent: (event: WireEvent) => void,
): Promise<ReplyResponse> {
  if (USE_MOCK) return mockApi.replyStream(req, onEvent);

  let res: Response;
  const base = getApiBase();
  try {
    res = await fetch(`${base}/v1/reply/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
  } catch {
    throw new Error(localeMessage("error.api.connectionFailed", { url: `${base}/v1/reply/stream` }));
  }
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => "");
    throw new Error(`API /v1/reply/stream failed: ${res.status} ${body}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ReplyResponse | null = null;
  let replyEvent: Extract<WireEvent, { type: "reply" }> | null = null;

  const handleBlock = (block: string) => {
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    if (dataLines.length === 0) return;
    const payload = JSON.parse(dataLines.join("\n")) as unknown;
    if (eventName === "result") {
      result = payload as ReplyResponse;
      return;
    }
    if (eventName === "error") {
      const message = (payload as { message?: string }).message ?? "stream error";
      throw new Error(message);
    }
    const event = payload as WireEvent;
    if (event.type === "reply") replyEvent = event;
    onEvent(event);
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) handleBlock(block);
  }
  if (buffer.trim()) handleBlock(buffer);

  if (result) return result;
  if (replyEvent) {
    const r = replyEvent as Extract<WireEvent, { type: "reply" }>;
    return { input_type: r.input_type, reply: r.reply, matched_type: r.matched_type, trace_id: r.trace_id };
  }
  throw new Error(localeMessage("error.api.sseNoResult"));
}

export async function listSessions(groupId: GroupId): Promise<SessionDetail[]> {
  if (USE_MOCK) return mockApi.listSessions(groupId);
  return fetchJson<SessionDetail[]>(`/v1/sessions?group_id=${groupId}`);
}

export async function getSession(conversationId: string): Promise<SessionDetail | null> {
  if (USE_MOCK) return mockApi.getSession(conversationId);
  try {
    return await fetchJson<SessionDetail>(`/v1/sessions/${conversationId}`);
  } catch {
    return null;
  }
}

export async function getTrace(traceId: string): Promise<TraceDetail | null> {
  if (USE_MOCK) return mockApi.getTrace(traceId);
  try {
    const replay = await fetchJson<{ trace: TraceDetail; spans: TraceDetail["spans"] }>(
      `/v1/traces/${traceId}`,
    );
    return { ...replay.trace, spans: replay.spans };
  } catch {
    return null;
  }
}

export async function listTraces(
  groupId: GroupId,
  from: number,
  to: number,
  limit = 100,
): Promise<TraceSummary[]> {
  if (USE_MOCK) return mockApi.listTraces(groupId, from, to, limit);
  const data = await fetchJson<{ traces: TraceSummary[] }>(
    `/v1/traces/list?group_id=${groupId}&from=${from}&to=${to}&limit=${limit}`,
  );
  return data.traces.map((t) => ({
    ...t,
    query_preview: extractQueryPreview(t),
  }));
}

export async function getTraceAggregate(
  groupId: GroupId,
  from: number,
  to: number,
): Promise<TraceAggregate> {
  if (USE_MOCK) return mockApi.getTraceAggregate(groupId, from, to);
  return fetchJson<TraceAggregate>(`/v1/traces?group_id=${groupId}&from=${from}&to=${to}`);
}

function extractQueryPreview(t: TraceSummary): string | undefined {
  if (t.query_preview) return t.query_preview;
  const input = t.input as { message?: string } | undefined;
  if (input?.message) return input.message;
  return undefined;
}

export async function listEvalResults(groupId: GroupId): Promise<EvalCaseResult[]> {
  if (USE_MOCK) return mockApi.listEvalResults(groupId);
  return fetchJson<EvalCaseResult[]>(`/v1/evals/results?group_id=${groupId}`);
}

export async function listEvalSuiteSummaries(groupId: GroupId): Promise<EvalSuiteSummary[]> {
  if (USE_MOCK) return mockApi.listEvalSuiteSummaries(groupId);
  return fetchJson<EvalSuiteSummary[]>(`/v1/evals/summaries?group_id=${groupId}`);
}

export async function listEvalCases(groupId: GroupId, suite?: string): Promise<EvalCase[]> {
  if (USE_MOCK) return mockApi.listEvalCases(groupId, suite);
  const q = suite ? `&suite=${encodeURIComponent(suite)}` : "";
  const data = await fetchJson<{ cases: EvalCase[] }>(`/v1/evals/cases?group_id=${groupId}${q}`);
  return data.cases;
}

export async function saveEvalCase(item: EvalCase): Promise<void> {
  if (USE_MOCK) return mockApi.saveEvalCase(item);
  await fetchJson("/v1/evals/cases", { method: "POST", body: JSON.stringify(item) });
}

export async function deleteEvalCase(groupId: GroupId, id: string): Promise<void> {
  if (USE_MOCK) return mockApi.deleteEvalCase(groupId, id);
  await fetchJson(`/v1/evals/cases/${id}?group_id=${groupId}`, { method: "DELETE" });
}

export async function startEvalRun(groupId: GroupId, suite: string): Promise<{ run_id: string }> {
  if (USE_MOCK) return mockApi.startEvalRun(groupId, suite);
  return fetchJson<{ run_id: string }>("/v1/evals/runs", {
    method: "POST",
    body: JSON.stringify({ group_id: groupId, suite }),
  });
}

export async function getEvalRun(runId: string): Promise<{
  run_id: string;
  status: string;
  result?: unknown;
  error?: string;
}> {
  if (USE_MOCK) return mockApi.getEvalRun(runId);
  return fetchJson(`/v1/evals/runs/${runId}`);
}

export async function healthCheck(): Promise<{ ok: boolean }> {
  if (USE_MOCK) return { ok: true };
  return fetchJson<{ ok: boolean }>("/healthz");
}

export { getApiBase, USE_MOCK, getWebToken };
