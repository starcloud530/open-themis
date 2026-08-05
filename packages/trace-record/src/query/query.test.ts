import { describe, expect, it } from "vitest";
import { createMemorySink } from "../sink/memory.js";
import { createTracer, waitForTraceFlush } from "../collector/tracer.js";
import { createTraceQuery } from "./query.js";

describe("createTraceQuery", () => {
  it("byTraceId 回放：spans 按 start 排序并建树", async () => {
    const sink = createMemorySink();
    const tracer = createTracer({ sink });
    const query = createTraceQuery(sink);

    const trace = tracer.startTrace("reply", "G-fixture-a", { message: "hello" });
    const a = trace.startSpan("intercept");
    a.end({ action: "pass" });
    const b = trace.startSpan("router");
    b.end({ matched_type: "greeting" });
    trace.end({ input_type: 0, reply: "hi" }, { abstained: false });
    await waitForTraceFlush();

    const replay = await query.byTraceId(trace.traceId);
    expect(replay).not.toBeNull();
    expect(replay!.spans.map((s) => s.kind)).toEqual(["intercept", "router"]);
    expect(replay!.tree).toHaveLength(2);
    expect(replay!.trace.group_id).toBe("G-fixture-a");
  });

  it("aggregate 按 group 汇总 tokens / abstain 率", async () => {
    const sink = createMemorySink();
    const tracer = createTracer({ sink });
    const query = createTraceQuery(sink);
    const from = Date.now() - 1000;

    const t1 = tracer.startTrace("reply", "G-fixture-a", {});
    t1.startSpan("generate").end({}, { tokens: { prompt_tokens: 10, completion_tokens: 5 } });
    t1.end({}, { abstained: false });

    const t2 = tracer.startTrace("reply", "G-fixture-a", {});
    t2.startSpan("fallback").end({});
    t2.end({}, { abstained: true });

    const other = tracer.startTrace("reply", "G-fixture-b", {});
    other.startSpan("generate").end({}, { tokens: { prompt_tokens: 99, completion_tokens: 1 } });
    other.end({}, { abstained: false });

    await waitForTraceFlush();
    const to = Date.now() + 1000;

    const agg = await query.aggregate({ groupId: "G-fixture-a", from, to });
    expect(agg.trace_count).toBe(2);
    expect(agg.prompt_tokens).toBe(10);
    expect(agg.completion_tokens).toBe(5);
    expect(agg.abstain_rate).toBe(0.5);

    const empty = await query.aggregate({ groupId: "G999", from, to });
    expect(empty.trace_count).toBe(0);
    expect(empty.abstain_rate).toBe(0);
  });

  it("未知 traceId 返回 null", async () => {
    const query = createTraceQuery(createMemorySink());
    expect(await query.byTraceId("missing")).toBeNull();
  });
});
