import { describe, expect, it, vi } from "vitest";
import type { Trace, TraceSpan } from "@themis/contracts";
import { createMemorySink } from "../sink/memory.js";
import { createTracer, waitForTraceFlush } from "./tracer.js";

describe("createTracer", () => {
  it("记录 span 耗时与 tokens，trace.end 汇总 total_tokens / abstained", async () => {
    const sink = createMemorySink();
    const tracer = createTracer({ sink });
    const trace = tracer.startTrace("reply", "G-fixture-a", { message: "hi" });

    const span = trace.startSpan("generate", { docs: 1 });
    await new Promise((r) => setTimeout(r, 5));
    span.end({ text: "ok" }, { tokens: { prompt_tokens: 10, completion_tokens: 4 } });

    const span2 = trace.startSpan("guard", { draft: "ok" });
    span2.end({ verdict: "pass" }, { tokens: { prompt_tokens: 2, completion_tokens: 0 } });

    trace.end({ input_type: 2, reply: "ok" }, { abstained: false });
    await waitForTraceFlush();

    expect(sink.traces).toHaveLength(1);
    const t = sink.traces[0]!;
    expect(t.trace_id).toBe(trace.traceId);
    expect(t.group_id).toBe("G-fixture-a");
    expect(t.abstained).toBe(false);
    expect(t.total_tokens).toEqual({ prompt_tokens: 12, completion_tokens: 4 });
    expect(t.end - t.start).toBeGreaterThanOrEqual(0);

    expect(sink.spans).toHaveLength(2);
    const gen = sink.spans.find((s) => s.kind === "generate")!;
    expect(gen.end - gen.start).toBeGreaterThanOrEqual(5);
    expect(gen.tokens).toEqual({ prompt_tokens: 10, completion_tokens: 4 });
  });

  it("sink 抛错不影响主流程（runReply 风格调用）", async () => {
    const saveTrace = vi.fn(async () => {
      throw new Error("mongo down");
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tracer = createTracer({ sink: { saveTrace } });

    const result = (() => {
      const trace = tracer.startTrace("reply", "G-fixture-a", { message: "x" });
      const span = trace.startSpan("intercept", { message: "x" });
      span.end({ action: "pass" });
      trace.end({ input_type: 0, reply: "hi" }, { abstained: false });
      return { ok: true, traceId: trace.traceId };
    })();

    expect(result.ok).toBe(true);
    expect(result.traceId).toBeTruthy();
    await waitForTraceFlush();
    expect(saveTrace).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("enabled=false 返回 no-op，不写 sink", async () => {
    const sink = createMemorySink();
    const tracer = createTracer({ sink, enabled: false });
    const trace = tracer.startTrace("reply", "G-fixture-a", {});
    trace.startSpan("router").end({});
    trace.end({}, { abstained: true });
    await waitForTraceFlush();
    expect(sink.traces).toHaveLength(0);
    expect(sink.spans).toHaveLength(0);
  });

  it("埋点内部异常被吞掉，调用方无感", () => {
    const sink = {
      async saveTrace(_t: Trace, _s: TraceSpan[]) {},
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tracer = createTracer({ sink });
    const trace = tracer.startTrace("reply", "G-fixture-a");
    // 重复 end 不应抛
    trace.end({});
    trace.end({});
    expect(trace.traceId).toBeTruthy();
    warn.mockRestore();
  });
});
