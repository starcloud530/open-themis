import type { InputType, SpanKind } from "./domain.js";

/**
 * NDJSON event stream (shared by CLI stdout and SSE), aligned with the metis
 * event protocol: one JSON object per line, flushed immediately.
 */
export type WireEvent =
  | { type: "trace_start"; trace_id: string; group_id: string; input: unknown; ts: number }
  | {
      type: "span";
      trace_id: string;
      kind: SpanKind;
      input?: unknown;
      output?: unknown;
      ms: number;
      error?: string;
      ts: number;
    }
  | {
      type: "reply";
      trace_id: string;
      input_type: InputType;
      reply: string | null;
      matched_type: string | null;
      ts: number;
    }
  | { type: "error"; trace_id?: string; message: string; ts: number }
  | { type: "done"; trace_id: string; ts: number };

export type WireEventHandler = (event: WireEvent) => void;
