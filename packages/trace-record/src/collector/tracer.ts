import { randomUUID } from "node:crypto";
import type {
  SpanEndOpts,
  SpanHandle,
  SpanKind,
  Trace,
  TraceHandle,
  Tracer,
  TraceSpan,
  Usage,
} from "@themis/contracts";
import type { TraceSink } from "../sink/types.js";

export interface CreateTracerOpts {
  sink: TraceSink;
  /** false 时返回 no-op handle，零开销（仅分配 traceId） */
  enabled?: boolean;
}

function safeCall(label: string, fn: () => void): void {
  try {
    fn();
  } catch (err) {
    console.warn(`[trace-record] ${label} failed`, err);
  }
}

function noopSpan(): SpanHandle {
  return {
    spanId: "noop",
    end() {},
  };
}

function noopTrace(): TraceHandle {
  return {
    traceId: randomUUID(),
    startSpan() {
      return noopSpan();
    },
    end() {},
  };
}

function sumTokens(spans: TraceSpan[]): Usage {
  let prompt = 0;
  let completion = 0;
  for (const s of spans) {
    if (!s.tokens) continue;
    prompt += s.tokens.prompt_tokens;
    completion += s.tokens.completion_tokens;
  }
  return { prompt_tokens: prompt, completion_tokens: completion };
}

/**
 * 埋点入口：内存攒批，trace.end 后异步 flush 到 sink。
 * 不变量：sink 故障 / 埋点异常只 console.warn，绝不影响调用方。
 */
export function createTracer(opts: CreateTracerOpts): Tracer {
  const enabled = opts.enabled ?? true;

  if (!enabled) {
    return {
      startTrace() {
        return noopTrace();
      },
    };
  }

  return {
    startTrace(name, groupId, input): TraceHandle {
      try {
        const traceId = randomUUID();
        const start = Date.now();
        const pendingSpans: TraceSpan[] = [];
        /** 可选嵌套：记录最近未结束的 span，作为下一层 parent（扁平时恒为 null） */
        let openSpanId: string | null = null;
        let ended = false;

        const handle: TraceHandle = {
          traceId,
          startSpan(kind: SpanKind, spanInput?: unknown): SpanHandle {
            try {
              const spanId = randomUUID();
              const spanStart = Date.now();
              const parentId = openSpanId;
              openSpanId = spanId;
              let spanEnded = false;

              const spanHandle: SpanHandle = {
                spanId,
                end(output?: unknown, endOpts?: SpanEndOpts) {
                  safeCall("span.end", () => {
                    if (spanEnded) return;
                    spanEnded = true;
                    if (openSpanId === spanId) openSpanId = parentId;
                    pendingSpans.push({
                      span_id: spanId,
                      trace_id: traceId,
                      parent_id: parentId,
                      kind,
                      input: spanInput ?? null,
                      output: output ?? null,
                      start: spanStart,
                      end: Date.now(),
                      tokens: endOpts?.tokens ?? null,
                      error: endOpts?.error ?? null,
                    });
                  });
                },
              };
              return spanHandle;
            } catch (err) {
              console.warn("[trace-record] startSpan failed", err);
              return noopSpan();
            }
          },
          end(output?: unknown, endOpts?: { abstained?: boolean; error?: string }) {
            safeCall("trace.end", () => {
              if (ended) return;
              ended = true;
              const end = Date.now();
              const spans = pendingSpans.slice();
              const trace: Trace = {
                trace_id: traceId,
                group_id: groupId,
                name,
                input: input ?? null,
                output: output ?? (endOpts?.error ? { error: endOpts.error } : null),
                start,
                end,
                total_tokens: sumTokens(spans),
                abstained: endOpts?.abstained ?? false,
              };
              // 异步不阻塞主链路：攒批后 fire-and-forget flush
              void Promise.resolve()
                .then(() => opts.sink.saveTrace(trace, spans))
                .catch((err) => {
                  console.warn("[trace-record] sink.flush failed", err);
                });
            });
          },
        };

        return handle;
      } catch (err) {
        console.warn("[trace-record] startTrace failed", err);
        return noopTrace();
      }
    },
  };
}

/** 测试辅助：等待微任务队列上的 sink flush 完成 */
export async function waitForTraceFlush(): Promise<void> {
  await new Promise<void>((r) => setImmediate(r));
  await Promise.resolve();
}
