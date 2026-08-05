import { describe, expect, it } from "vitest";
import { defaultGroupConfig } from "@themis/contracts";
import { createInMemoryGroupConfigResolver } from "@themis/core";
import { createIntercept } from "@themis/intercept";
import { buildMockDeps } from "@themis/mocks";
import {
  createMemorySink,
  createTracer,
  createTraceQuery,
  waitForTraceFlush,
} from "@themis/trace-record";
import { createChannelApp } from "./app.js";

const body = {
  group_id: "G-fixture-a",
  conversation_id: "c-1",
  message: "hello",
};

function parseSse(text: string): Array<{ event: string; data: unknown }> {
  const frames = text.split("\n\n").filter((f) => f.trim().length > 0);
  return frames.map((frame) => {
    let event = "message";
    let data = "";
    for (const line of frame.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      if (line.startsWith("data:")) data += line.slice(5).trim();
    }
    return { event, data: data ? JSON.parse(data) : null };
  });
}

describe("createChannelApp", () => {
  it("GET /healthz", async () => {
    const app = createChannelApp(buildMockDeps());
    const res = await app.request("/healthz");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("POST /api/v1/templates/search 话术召回：先 toEnglish 再检索", async () => {
    const app = createChannelApp(buildMockDeps());
    const res = await app.request("/api/v1/templates/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        group_id: "G-fixture-a",
        query: "How do I cancel my subscription?",
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      code: number;
      data: {
        query_en: string;
        source_lang: string;
        retrieved_families: string[];
        hits: Array<{ family: string; score: number }>;
      };
    };
    expect(json.code).toBe(0);
    expect(json.data.query_en).toBe("How do I cancel my subscription?");
    expect(json.data.source_lang).toBe("en");
    expect(json.data.retrieved_families[0]).toBe("cancel_subscription");
    expect(json.data.hits[0]?.score).toBeGreaterThan(0);
  });

  it("GET /v1/sessions 列表与详情：对话后可查，未知会话 404", async () => {
    const app = createChannelApp(buildMockDeps());
    await app.request("/v1/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    const missingGroup = await app.request("/v1/sessions");
    expect(missingGroup.status).toBe(400);

    const list = await app.request("/v1/sessions?group_id=G-fixture-a");
    expect(list.status).toBe(200);
    const sessions = (await list.json()) as Array<{
      conversation_id: string;
      state: string;
      messages: Array<{ role: string; content: string }>;
    }>;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.conversation_id).toBe("c-1");
    expect(sessions[0]?.state).toBe("bot_active");
    expect(sessions[0]?.messages.map((m) => m.role)).toEqual(["user", "assistant"]);

    // group 隔离：fixture-b 看不到 fixture-a 的会话
    const other = await app.request("/v1/sessions?group_id=G-fixture-b");
    expect(await other.json()).toEqual([]);

    const detail = await app.request("/v1/sessions/c-1");
    expect(detail.status).toBe(200);

    const notFound = await app.request("/v1/sessions/nope");
    expect(notFound.status).toBe(404);
  });

  it("POST /v1/reply 正常与无效请求（统一信封）", async () => {
    const app = createChannelApp(buildMockDeps());
    const ok = await app.request("/v1/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(ok.status).toBe(200);
    const json = (await ok.json()) as {
      code: number;
      msg: string;
      data: {
        input_type: number;
        matched_type: string | null;
        trace_id: string;
        reply: string | null;
      };
    };
    expect(json.code).toBe(0);
    expect(json.msg).toBe("success");
    expect(json.data.input_type).toBe(0);
    expect(json.data.matched_type).toBe("greeting");
    expect(json.data.trace_id).toBeTruthy();

    const bad = await app.request("/v1/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ group_id: "G-fixture-a" }),
    });
    expect(bad.status).toBe(200);
    const fail = (await bad.json()) as { code: number; msg: string };
    expect(fail.code).toBe(-1);
  });

  it("POST /api/v1/reply 与 /api/v1/customer_service/responses", async () => {
    const app = createChannelApp(buildMockDeps());

    const themis = await app.request("/api/v1/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...body,
        language_code: "zh-CN",
      }),
    });
    expect(themis.status).toBe(200);
    const h = (await themis.json()) as { code: number; data: { trace_id: string } };
    expect(h.code).toBe(0);
    expect(h.data.trace_id).toBeTruthy();

    const v0 = await app.request("/api/v1/customer_service/responses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        input: [{ type: "text", text: "hello" }],
        language_code: "zh",
        group_id: "G-fixture-a",
        user_id: "14566789212f222",
        pkg: "xx.com",
      }),
    });
    expect(v0.status).toBe(200);
    const v = (await v0.json()) as {
      code: number;
      data: { input_id: string; input_type: number; response: string };
    };
    expect(v.code).toBe(0);
    expect(v.data.input_id).toBeTruthy();
    expect(v.data.input_type).toBe(0);
    expect(v.data.response.length).toBeGreaterThan(0);
  });

  it("POST /v1/reply/stream：事件顺序且实时推送", async () => {
    const deps = buildMockDeps();
    // 拉长 intercept，便于观察首包早于整链完成
    const slowCheck = deps.intercept.check.bind(deps.intercept);
    deps.intercept.check = async (input) => {
      await new Promise((r) => setTimeout(r, 40));
      return slowCheck(input);
    };

    const app = createChannelApp(deps);
    const res = await app.request("/v1/reply/stream", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type") ?? "").toContain("text/event-stream");

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    const arrival: Array<{ event: string; at: number }> = [];
    const t0 = Date.now();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop() ?? "";
      for (const part of parts) {
        if (!part.trim()) continue;
        let event = "message";
        for (const line of part.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
        }
        arrival.push({ event, at: Date.now() - t0 });
      }
    }

    const types = arrival.map((a) => a.event);
    expect(types[0]).toBe("trace_start");
    expect(types).toContain("span");
    expect(types).toContain("reply");
    expect(types).toContain("done");
    expect(types.at(-1)).toBe("result");

    // 实时性：首个 trace_start 必须早于整链收尾事件（不依赖 wall-clock 阈值，避免 CI 抖动）
    const first = arrival[0]!;
    const doneAt = arrival.find((a) => a.event === "done")?.at;
    const resultAt = arrival.find((a) => a.event === "result")?.at;
    expect(first.event).toBe("trace_start");
    expect(doneAt).toBeDefined();
    expect(resultAt).toBeDefined();
    expect(first.at).toBeLessThan(doneAt!);
    expect(first.at).toBeLessThan(resultAt!);
  });

  it("SSE 完整事件顺序 trace_start→span*→reply→done→result", async () => {
    const app = createChannelApp(buildMockDeps());
    const res = await app.request("/v1/reply/stream", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    const frames = parseSse(text);
    const types = frames.map((f) => f.event);
    expect(types[0]).toBe("trace_start");
    expect(types.at(-1)).toBe("result");
    const replyIdx = types.indexOf("reply");
    const doneIdx = types.indexOf("done");
    expect(replyIdx).toBeGreaterThan(0);
    expect(doneIdx).toBeGreaterThan(replyIdx);
    expect(types.slice(0, doneIdx).filter((t) => t === "span").length).toBeGreaterThan(0);
  });

  it("POST /v1/webhook", async () => {
    const app = createChannelApp(buildMockDeps());
    const res = await app.request("/v1/webhook", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { code: number; data: { input_type: number } };
    expect(json.code).toBe(0);
    expect(json.data.input_type).toBe(0);
  });

  it("traces 端点：无 query → 501；注入 memory query 可查", async () => {
    const bare = createChannelApp(buildMockDeps());
    expect((await bare.request("/v1/traces/abc")).status).toBe(501);
    expect((await bare.request("/v1/traces?group_id=G-fixture-a&from=0&to=1")).status).toBe(501);

    const sink = createMemorySink();
    const tracer = createTracer({ sink });
    const deps = buildMockDeps();
    deps.tracer = tracer;
    const query = createTraceQuery(sink);
    const app = createChannelApp(deps, { traceQuery: query });

    const reply = await app.request("/v1/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const envelope = (await reply.json()) as { code: number; data: { trace_id: string } };
    const trace_id = envelope.data.trace_id;
    await waitForTraceFlush();

    const one = await app.request(`/v1/traces/${trace_id}`);
    expect(one.status).toBe(200);
    const replay = (await one.json()) as {
      trace: { trace_id: string };
      spans: unknown[];
    };
    expect(replay.trace.trace_id).toBe(trace_id);
    expect(Array.isArray(replay.spans)).toBe(true);

    const agg = await app.request(
      `/v1/traces?group_id=G-fixture-a&from=${Date.now() - 60_000}&to=${Date.now() + 1000}`,
    );
    expect(agg.status).toBe(200);
    const data = (await agg.json()) as { trace_count: number };
    expect(data.trace_count).toBeGreaterThanOrEqual(1);

    expect((await app.request("/v1/traces/missing-id")).status).toBe(404);
  });

  it("GET /v1/groups：未注入 501，注入后返回业务线列表", async () => {
    const bare = createChannelApp(buildMockDeps());
    expect((await bare.request("/v1/groups")).status).toBe(501);

    const app = createChannelApp(buildMockDeps(), {
      listGroups: () => [
        { id: "G-alpha", label: "Alpha line" },
        { id: "G-beta" },
      ],
    });
    const res = await app.request("/v1/groups");
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      code: number;
      msg: string;
      data: { groups: Array<{ id: string; label?: string }> };
    };
    expect(json.code).toBe(0);
    expect(json.msg).toBe("success");
    expect(json.data.groups).toEqual([
      { id: "G-alpha", label: "Alpha line" },
      { id: "G-beta" },
    ]);
  });

  it("GET/PUT /v1/group/config：未注入 501，Zod 拒绝无效 body，PUT 后 GET 一致", async () => {
    const bare = createChannelApp(buildMockDeps());
    expect((await bare.request("/v1/group/config?group_id=G1")).status).toBe(501);

    const groupConfig = createInMemoryGroupConfigResolver();
    const deps = buildMockDeps();
    deps.groupConfig = groupConfig;
    deps.intercept = createIntercept({ groupConfig });
    const app = createChannelApp(deps, { groupConfigAdmin: groupConfig });

    const missingGroup = await app.request("/v1/group/config");
    expect(missingGroup.status).toBe(400);

    const invalid = await app.request("/v1/group/config?group_id=G1", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ agent: { max_iterations: "not-a-number" } }),
    });
    expect(invalid.status).toBe(400);
    const invalidJson = (await invalid.json()) as { error: string; issues: unknown[] };
    expect(invalidJson.error).toBe("invalid_request");
    expect(invalidJson.issues.length).toBeGreaterThan(0);

    const payload = {
      ...defaultGroupConfig,
      intercept: { ...defaultGroupConfig.intercept, blacklist: ["api-blocked"] },
    };
    const put = await app.request("/v1/group/config?group_id=G1", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(put.status).toBe(200);
    const putJson = (await put.json()) as { code: number; data: { config: { intercept: { blacklist: string[] } } } };
    expect(putJson.code).toBe(0);
    expect(putJson.data.config.intercept.blacklist).toEqual(["api-blocked"]);

    const get = await app.request("/v1/group/config?group_id=G1");
    expect(get.status).toBe(200);
    const getJson = (await get.json()) as { code: number; data: { config: { intercept: { blacklist: string[] } } } };
    expect(getJson.data.config.intercept.blacklist).toEqual(["api-blocked"]);

    await expect(deps.intercept.check({ groupId: "G1", message: "api-blocked word" })).resolves.toMatchObject({
      action: "block",
    });
  });

  it("PUT /v1/group/config web auth：配置 token 时无/错 Bearer 401，正确 Bearer 200；未配置 token 仍放行", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    const deps = buildMockDeps();
    deps.groupConfig = groupConfig;
    const payload = {
      ...defaultGroupConfig,
      intercept: { ...defaultGroupConfig.intercept, blacklist: ["auth-test"] },
    };
    const putBody = JSON.stringify(payload);
    const putHeaders = { "content-type": "application/json" };
    const bearer = { authorization: "Bearer secret-token" };

    const secured = createChannelApp(deps, {
      groupConfigAdmin: groupConfig,
      webToken: "secret-token",
    });

    const noAuth = await secured.request("/v1/group/config?group_id=G1", {
      method: "PUT",
      headers: putHeaders,
      body: putBody,
    });
    expect(noAuth.status).toBe(401);
    const noAuthJson = (await noAuth.json()) as { error: string; message: string };
    expect(noAuthJson.error).toBe("unauthorized");

    const wrongAuth = await secured.request("/v1/group/config?group_id=G1", {
      method: "PUT",
      headers: { ...putHeaders, authorization: "Bearer wrong" },
      body: putBody,
    });
    expect(wrongAuth.status).toBe(401);

    const ok = await secured.request("/v1/group/config?group_id=G1", {
      method: "PUT",
      headers: { ...putHeaders, ...bearer },
      body: putBody,
    });
    expect(ok.status).toBe(200);

    const getNoAuth = await secured.request("/v1/group/config?group_id=G1");
    expect(getNoAuth.status).toBe(401);

    const getOk = await secured.request("/v1/group/config?group_id=G1", { headers: bearer });
    expect(getOk.status).toBe(200);

    const open = createChannelApp(deps, { groupConfigAdmin: groupConfig });
    const openPut = await open.request("/v1/group/config?group_id=G1", {
      method: "PUT",
      headers: putHeaders,
      body: putBody,
    });
    expect(openPut.status).toBe(200);

    const openGet = await open.request("/v1/group/config?group_id=G1");
    expect(openGet.status).toBe(200);
  });

  it("敏感 GET web auth：配置 token 时无 Bearer 401、有 Bearer 200；未配置 token 仍 200", async () => {
    const groupConfig = createInMemoryGroupConfigResolver();
    const deps = buildMockDeps();
    deps.groupConfig = groupConfig;
    const bearer = { authorization: "Bearer secret-token" };
    const secured = createChannelApp(deps, {
      groupConfigAdmin: groupConfig,
      listGroups: () => [{ id: "G1", label: "One" }],
      webToken: "secret-token",
      admin: {
        store: deps.store,
        kbPipeline: { ingest: async () => ({ docId: "x", chunks: 0 }), remove: async () => {} },
      },
    });

    await secured.request("/v1/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    const sensitiveGets = [
      "/v1/sessions?group_id=G-fixture-a",
      "/v1/sessions/c-1",
      "/v1/groups",
      "/v1/group/config?group_id=G1",
      "/v1/kb/docs?group_id=G-fixture-a",
      "/v1/qa/templates?group_id=G-fixture-a",
    ];

    for (const path of sensitiveGets) {
      const denied = await secured.request(path);
      expect(denied.status, path).toBe(401);
      const allowed = await secured.request(path, { headers: bearer });
      expect(allowed.status, path).toBe(200);
    }

    const open = createChannelApp(deps, {
      groupConfigAdmin: groupConfig,
      listGroups: () => [{ id: "G1" }],
      admin: {
        store: deps.store,
        kbPipeline: { ingest: async () => ({ docId: "x", chunks: 0 }), remove: async () => {} },
      },
    });
    for (const path of sensitiveGets) {
      const res = await open.request(path);
      expect(res.status, path).toBe(200);
    }

    const health = await secured.request("/healthz");
    expect(health.status).toBe(200);
    const reply = await secured.request("/v1/reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(reply.status).toBe(200);
  });
});
