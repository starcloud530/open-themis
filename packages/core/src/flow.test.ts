import { describe, expect, it } from "vitest";
import type { WireEvent } from "@themis/contracts";
import { buildMockDeps } from "@themis/mocks";
import { runReply } from "./flow.js";

const freshAsk = (message: string, group_id = "G-fixture-a", onEvent?: (e: WireEvent) => void) =>
  runReply(buildMockDeps(), { group_id, conversation_id: "t-1", message }, onEvent);

describe("mock 全链路（Agent 化 flow）", () => {
  it("话术强命中 → Agent 引用 template 证据 → input_type=0", async () => {
    const res = await freshAsk("hello");
    expect(res, JSON.stringify(res)).toMatchObject({ input_type: 0, matched_type: "greeting" });
    expect(res.reply).toContain("Hello");
  });

  it("话术未命中但 kb 有证据 → kb 证据 submit → input_type=2", async () => {
    const res = await freshAsk("why is there a vip message limit?");
    expect(res.input_type).toBe(2);
    expect(res.reply?.toLowerCase()).toMatch(/vip|quota|message/);
  });

  it("无任何证据 → Agent 主动转人工 → input_type=1 且 reply 为空", async () => {
    const res = await freshAsk("how do i fix my broken phone screen?");
    expect(res.input_type).toBe(1);
    expect(res.reply).toBeNull();
  });

  it("跨库隔离：fixture-b 问题在 fixture-a 不得串答", async () => {
    const res = await freshAsk("how long does billing take?", "G-fixture-a");
    expect(res.input_type).toBe(1); // G-fixture-a 无 billing 知识 → 转人工
    expect(res.reply).toBeNull();
  });

  it("G-fixture-b billing 话术正常命中", async () => {
    const res = await freshAsk("how long does billing take?", "G-fixture-b");
    expect(res.input_type).toBe(0);
    expect(res.matched_type).toBe("billing_time");
  });

  it("拦截命中 → 静默 block", async () => {
    const res = await freshAsk("[blocked] spam content");
    expect(res.input_type).toBe(1);
    expect(res.reply).toBeNull();
  });

  it("NDJSON 事件流完整：trace_start → intercept/translate/agent_run → reply → done", async () => {
    const events: WireEvent[] = [];
    await freshAsk("hello", "G-fixture-a", (e) => events.push(e));
    expect(events[0]?.type).toBe("trace_start");
    expect(events.at(-1)?.type).toBe("done");
    const kinds = events.filter((e) => e.type === "span").map((e) => (e as { kind: string }).kind);
    expect(kinds).toEqual(["intercept", "translate", "agent_run"]);
  });

  it("memory 跨请求累积历史（user + assistant）", async () => {
    const deps = buildMockDeps();
    await runReply(deps, { group_id: "G-fixture-a", conversation_id: "m-1", message: "hello" });
    await runReply(deps, { group_id: "G-fixture-a", conversation_id: "m-1", message: "thanks" });
    const history = await deps.memory.getMessages("m-1");
    expect(history.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(history[0]?.content).toBe("hello");
  });

  it("转人工时 memory 只记 user，不留 assistant 空回复", async () => {
    const deps = buildMockDeps();
    await runReply(deps, { group_id: "G-fixture-a", conversation_id: "m-2", message: "fix my broken phone screen" });
    const history = await deps.memory.getMessages("m-2");
    expect(history.map((m) => m.role)).toEqual(["user"]);
  });
});
