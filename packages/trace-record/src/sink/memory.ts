import type { Trace, TraceSpan } from "@themis/contracts";
import type { TraceSink, TraceSource } from "./types.js";

export interface MemorySink extends TraceSink, TraceSource {
  /** 测试用：清空内存 */
  clear(): void;
  /** 测试用：已落库 trace 快照 */
  readonly traces: readonly Trace[];
  /** 测试用：已落库 span 快照 */
  readonly spans: readonly TraceSpan[];
}

/** 单机内存后端：测试与 query 回放共用。 */
export function createMemorySink(): MemorySink {
  const traces: Trace[] = [];
  const spans: TraceSpan[] = [];

  return {
    get traces() {
      return traces;
    },
    get spans() {
      return spans;
    },
    clear() {
      traces.length = 0;
      spans.length = 0;
    },
    async saveTrace(trace, spansIn) {
      const idx = traces.findIndex((t) => t.trace_id === trace.trace_id);
      if (idx >= 0) {
        traces[idx] = trace;
        for (let i = spans.length - 1; i >= 0; i--) {
          if (spans[i]?.trace_id === trace.trace_id) spans.splice(i, 1);
        }
      } else {
        traces.push(trace);
      }
      spans.push(...spansIn);
    },
    async getByTraceId(traceId) {
      const trace = traces.find((t) => t.trace_id === traceId);
      if (!trace) return null;
      return {
        trace,
        spans: spans.filter((s) => s.trace_id === traceId).slice().sort((a, b) => a.start - b.start),
      };
    },
    async listTraces({ groupId, from, to }) {
      return traces.filter(
        (t) => t.group_id === groupId && t.start >= from && t.start <= to,
      );
    },
  };
}
