import type { Trace, TraceSpan } from "@themis/contracts";

/** 异步落库；故障只丢埋点，绝不抛回主链路。 */
export interface TraceSink {
  saveTrace(trace: Trace, spans: TraceSpan[]): Promise<void>;
}

/** query 层读取面：与 sink 可同实现（memory），也可拆开（mongo）。 */
export interface TraceSource {
  getByTraceId(traceId: string): Promise<{ trace: Trace; spans: TraceSpan[] } | null>;
  listTraces(opts: { groupId: string; from: number; to: number }): Promise<Trace[]>;
}
