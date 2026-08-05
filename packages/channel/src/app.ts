import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import {
  groupConfigSchema,
  qaTemplateSchema,
  replyRequestSchema,
  type ConversationMeta,
  type ThemisDeps,
  type KbPipeline,
  type MemoryMessage,
  type ReplyResponse,
  type Store,
  type WireEvent,
} from "@themis/contracts";
import { runReply } from "@themis/core";
import type { MutableGroupConfigResolver } from "@themis/core";
import { searchTemplateFamilies } from "@themis/harness";
import type { TraceQuery } from "@themis/trace-record";
import { apiFail, apiOk, toReplyApiData, toV0ResponseData } from "./envelope.js";
import { v0CustomerServiceRequestSchema, v0ToReplyRequest } from "./v0-compat.js";
import { createWebAuthMiddleware } from "./web-auth.js";

export type GroupSummary = { id: string; label?: string };

export interface ChannelAppOpts {
  /** 管理台轨迹查询；未注入时 traces 端点返回 501 */
  traceQuery?: TraceQuery;
  /** 可用业务线列表（assets 发现 + 展示名）；未注入时 GET /v1/groups 返回 501 */
  listGroups?: () => GroupSummary[] | Promise<GroupSummary[]>;
  /** 管理台组配置读写（磁盘 resolver 的 upsert 会写 assets/）；未注入时返回 501 */
  groupConfigAdmin?: MutableGroupConfigResolver;
  /** 管理台写操作 Bearer 鉴权；未设置时不校验（本地 / CI） */
  webToken?: string;
  /** 管理台知识库/话术库读写；未注入时 admin 端点返回 501 */
  admin?: {
    store: Store;
    kbPipeline: KbPipeline;
    listDocChunks?: (input: {
      groupId: string;
      docId: string;
    }) => Promise<Array<{ id: string; content: string }>>;
  };
}

const kbIngestSchema = z.object({
  group_id: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
  source_lang: z.string().optional(),
});

const templateSearchSchema = z.object({
  group_id: z.string().min(1),
  query: z.string().min(1),
  top_k: z.number().int().min(1).max(20).optional(),
});

/**
 * 事件队列：把 runReply 的同步 onEvent 回调桥接到 streamSSE 异步写循环，
 * 实现「事件产生即推送」，而非先收集完再吐。
 */
function createEventBridge() {
  const queue: WireEvent[] = [];
  let wake: (() => void) | null = null;
  let finished = false;
  let result: ReplyResponse | undefined;
  let failure: unknown;

  const notify = () => {
    const w = wake;
    wake = null;
    w?.();
  };

  const wait = () =>
    new Promise<void>((resolve) => {
      if (queue.length > 0 || finished) {
        resolve();
        return;
      }
      wake = resolve;
    });

  return {
    onEvent(e: WireEvent) {
      queue.push(e);
      notify();
    },
    setResult(res: ReplyResponse) {
      result = res;
      finished = true;
      notify();
    },
    setFailure(err: unknown) {
      failure = err;
      finished = true;
      notify();
    },
    async *events(): AsyncGenerator<WireEvent> {
      while (!finished || queue.length > 0) {
        if (queue.length === 0) {
          await wait();
          continue;
        }
        const next = queue.shift();
        if (next) yield next;
      }
    },
    get result() {
      return result;
    },
    get failure() {
      return failure;
    },
  };
}

/** HTTP 出入口：healthz / reply / SSE / webhook / traces */
export function createChannelApp(deps: ThemisDeps, opts: ChannelAppOpts = {}) {
  const app = new Hono();
  const webAuth = createWebAuthMiddleware(opts.webToken);

  // 管理台（localhost:3100）与 widget 宿主页面跨域访问；SSE 需要暴露 content-type
  app.use("*", cors());

  app.get("/healthz", (c) => c.json({ ok: true }));

  async function runReplyEnvelope(req: Parameters<typeof runReply>[1]) {
    const res = await runReply(deps, req);
    return apiOk(toReplyApiData(res));
  }

  /** 话术库召回单测：先强制 toEnglish（无视组 translate 开关），再与 Agent search_templates 同源打分（全等优先 + 可选语义） */
  async function runTemplateSearch(body: z.infer<typeof templateSearchSchema>) {
    const templates = await deps.store.templates.byGroup(body.group_id);
    const translated = await deps.translator.toEnglish(body.query);
    const queryEn = translated.text;
    const hits = await searchTemplateFamilies(templates, queryEn, body.top_k ?? 3, {
      embedClient: deps.embedClient,
    });
    return apiOk({
      query: body.query,
      query_en: queryEn,
      source_lang: translated.sourceLang,
      retrieved_families: hits.map((h) => h.family),
      hits,
    });
  }

  /** 新对外契约：统一信封 + Themis 字段名 */
  app.post("/api/v1/reply", async (c) => {
    const parsed = replyRequestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(apiFail("invalid_request"), 200);
    }
    try {
      return c.json(await runReplyEnvelope(parsed.data), 200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json(apiFail(msg), 200);
    }
  });

  app.post("/api/v1/templates/search", async (c) => {
    const parsed = templateSearchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(apiFail("invalid_request"), 200);
    }
    try {
      return c.json(await runTemplateSearch(parsed.data), 200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json(apiFail(msg), 200);
    }
  });

  /** v0.0 兼容：POST /api/v1/customer_service/responses */
  app.post("/api/v1/customer_service/responses", async (c) => {
    const parsed = v0CustomerServiceRequestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(apiFail("invalid_request"), 200);
    }
    try {
      const res = await runReply(deps, v0ToReplyRequest(parsed.data));
      return c.json(apiOk(toV0ResponseData(res)), 200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json(apiFail(msg), 200);
    }
  });

  app.post("/v1/reply", async (c) => {
    const parsed = replyRequestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(apiFail("invalid_request"), 200);
    }
    try {
      return c.json(await runReplyEnvelope(parsed.data), 200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json(apiFail(msg), 200);
    }
  });

  app.post("/v1/templates/search", async (c) => {
    const parsed = templateSearchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(apiFail("invalid_request"), 200);
    }
    try {
      return c.json(await runTemplateSearch(parsed.data), 200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json(apiFail(msg), 200);
    }
  });

  /** SSE 实时流：事件产生即 writeSSE */
  app.post("/v1/reply/stream", async (c) => {
    const parsed = replyRequestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "invalid_request", issues: parsed.error.issues }, 400);
    }
    return streamSSE(c, async (stream) => {
      const bridge = createEventBridge();
      const running = runReply(deps, parsed.data, (e) => bridge.onEvent(e))
        .then((res) => bridge.setResult(res))
        .catch((err) => bridge.setFailure(err));

      for await (const e of bridge.events()) {
        await stream.writeSSE({ event: e.type, data: JSON.stringify(e) });
      }
      await running;
      if (bridge.failure) {
        const message =
          bridge.failure instanceof Error ? bridge.failure.message : String(bridge.failure);
        await stream.writeSSE({
          event: "error",
          data: JSON.stringify({ type: "error", message, ts: Date.now() }),
        });
        return;
      }
      await stream.writeSSE({ event: "result", data: JSON.stringify(bridge.result) });
    });
  });

  /**
   * 通用 webhook 回调入口（微信/淘宝反代二期）。
   * 形状与 /v1/reply 相同：group_id + conversation_id + message。
   */
  app.post("/v1/webhook", async (c) => {
    const parsed = replyRequestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(apiFail("invalid_request"), 200);
    }
    try {
      return c.json(await runReplyEnvelope(parsed.data), 200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json(apiFail(msg), 200);
    }
  });

  // ------------------------------------------------------------------
  // 管理台会话页：memory（消息历史/元数据）+ store.sessions（FSM 状态）拼装
  // 响应形状对齐 apps/web SessionDetail：列表为裸数组（api.ts 约定）
  // ------------------------------------------------------------------

  async function buildSessionDetail(meta: ConversationMeta) {
    const [messages, fsm] = await Promise.all([
      deps.memory.getMessages(meta.conversation_id),
      deps.store.sessions.load(meta.conversation_id),
    ]);
    return {
      conversation_id: meta.conversation_id,
      group_id: meta.group_id,
      state: fsm?.state ?? "bot_active",
      created_at: meta.created_at,
      messages: messages
        .filter((m): m is MemoryMessage & { role: "user" | "assistant" | "system" } =>
          m.role !== "tool",
        )
        .map((m, i) => ({
          id: `${meta.conversation_id}#${i}`,
          role: m.role,
          content: m.content,
          ts: m.ts,
        })),
    };
  }

  app.get("/v1/sessions", webAuth, async (c) => {
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    const metas = await deps.memory.list(groupId);
    return c.json(await Promise.all(metas.map(buildSessionDetail)));
  });

  app.get("/v1/sessions/:conversationId", webAuth, async (c) => {
    const meta = await deps.memory.get(c.req.param("conversationId"));
    if (!meta) return c.json({ error: "not_found" }, 404);
    return c.json(await buildSessionDetail(meta));
  });

  app.get("/v1/traces/list", webAuth, async (c) => {
    if (!opts.traceQuery) {
      return c.json({ error: "trace_query_unavailable" }, 501);
    }
    const groupId = c.req.query("group_id");
    const fromRaw = c.req.query("from");
    const toRaw = c.req.query("to");
    const limitRaw = c.req.query("limit");
    if (!groupId || fromRaw === undefined || toRaw === undefined) {
      return c.json({ error: "invalid_request", message: "group_id, from, to required" }, 400);
    }
    const from = Number(fromRaw);
    const to = Number(toRaw);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      return c.json({ error: "invalid_request", message: "from/to must be numbers" }, 400);
    }
    const limit = limitRaw !== undefined ? Number(limitRaw) : 100;
    const traces = await opts.traceQuery.list({ groupId, from, to, limit });
    return c.json({ traces });
  });

  app.get("/v1/traces/:traceId", webAuth, async (c) => {
    if (!opts.traceQuery) {
      return c.json({ error: "trace_query_unavailable" }, 501);
    }
    const replay = await opts.traceQuery.byTraceId(c.req.param("traceId"));
    if (!replay) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json(replay);
  });

  app.get("/v1/traces", webAuth, async (c) => {
    if (!opts.traceQuery) {
      return c.json({ error: "trace_query_unavailable" }, 501);
    }
    const groupId = c.req.query("group_id");
    const fromRaw = c.req.query("from");
    const toRaw = c.req.query("to");
    if (!groupId || fromRaw === undefined || toRaw === undefined) {
      return c.json({ error: "invalid_request", message: "group_id, from, to required" }, 400);
    }
    const from = Number(fromRaw);
    const to = Number(toRaw);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      return c.json({ error: "invalid_request", message: "from/to must be numbers" }, 400);
    }
    const agg = await opts.traceQuery.aggregate({ groupId, from, to });
    return c.json(agg);
  });

  // ------------------------------------------------------------------
  // 管理台端点：知识库文档 + 话术库（group_id 隔离在 store/kb 层保证）
  // ------------------------------------------------------------------

  const requireAdmin = () => opts.admin ?? null;

  app.get("/v1/kb/docs", webAuth, async (c) => {
    const admin = requireAdmin();
    if (!admin) return c.json({ error: "admin_unavailable" }, 501);
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    const docs = await admin.store.docs.list(groupId);
    return c.json({
      docs: docs.map((d) => ({
        ...d,
        chunk_count: d.chunk_count ?? 0,
        index_status: d.index_status ?? "ready",
      })),
    });
  });

  app.get("/v1/kb/docs/:docId/chunks", webAuth, async (c) => {
    const admin = requireAdmin();
    if (!admin?.listDocChunks) return c.json({ error: "chunks_unavailable" }, 501);
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    const chunks = await admin.listDocChunks({ groupId, docId: c.req.param("docId") });
    return c.json({ chunks });
  });

  app.post("/v1/kb/docs", webAuth, async (c) => {
    const admin = requireAdmin();
    if (!admin) return c.json({ error: "admin_unavailable" }, 501);
    const parsed = kbIngestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "invalid_request", issues: parsed.error.issues }, 400);
    }
    const { group_id, title, content, source_lang } = parsed.data;
    const res = await admin.kbPipeline.ingest({
      groupId: group_id,
      title,
      content,
      sourceLang: source_lang,
    });
    return c.json(res, 201);
  });

  app.delete("/v1/kb/docs/:docId", webAuth, async (c) => {
    const admin = requireAdmin();
    if (!admin) return c.json({ error: "admin_unavailable" }, 501);
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    await admin.kbPipeline.remove({ groupId, docId: c.req.param("docId") });
    return c.json({ ok: true });
  });

  app.get("/v1/qa/templates", webAuth, async (c) => {
    const admin = requireAdmin();
    if (!admin) return c.json({ error: "admin_unavailable" }, 501);
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    return c.json({ templates: await admin.store.templates.byGroup(groupId) });
  });

  app.put("/v1/qa/templates", webAuth, async (c) => {
    const admin = requireAdmin();
    if (!admin) return c.json({ error: "admin_unavailable" }, 501);
    const parsed = qaTemplateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "invalid_request", issues: parsed.error.issues }, 400);
    }
    await admin.store.templates.upsert(parsed.data);
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------------
  // 业务线发现（assets 目录扫描；展示名来自组配置 meta）
  // ------------------------------------------------------------------

  app.get("/v1/groups", webAuth, async (c) => {
    if (!opts.listGroups) {
      return c.json({ error: "groups_unavailable" }, 501);
    }
    const groups = await opts.listGroups();
    return c.json(apiOk({ groups }), 200);
  });

  // ------------------------------------------------------------------
  // 组配置（playground / ops preview；进程内缓存）
  // ------------------------------------------------------------------

  app.get("/v1/group/config", webAuth, async (c) => {
    if (!opts.groupConfigAdmin) {
      return c.json({ error: "group_config_unavailable" }, 501);
    }
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    const config = opts.groupConfigAdmin(groupId);
    return c.json(apiOk({ config }), 200);
  });

  app.put("/v1/group/config", webAuth, async (c) => {
    if (!opts.groupConfigAdmin) {
      return c.json({ error: "group_config_unavailable" }, 501);
    }
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    const parsed = groupConfigSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "invalid_request", issues: parsed.error.issues }, 400);
    }
    const config = opts.groupConfigAdmin.upsert(groupId, parsed.data);
    return c.json(apiOk({ config }), 200);
  });

  return app;
}
