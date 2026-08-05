import type { Trace, TraceSpan, Usage } from "@themis/contracts";
import type { TraceSource } from "../sink/types.js";

export interface SpanNode extends TraceSpan {
  children: SpanNode[];
}

export interface TraceReplay {
  trace: Trace;
  /** 扁平列表，按 start 排序 */
  spans: TraceSpan[];
  /** 按 parent_id 挂成的节点树 */
  tree: SpanNode[];
}

export interface AggregateResult {
  group_id: string;
  from: number;
  to: number;
  trace_count: number;
  /** abstain 次数 / trace 总数；无 trace 时为 0 */
  abstain_rate: number;
  total_tokens: Usage;
  prompt_tokens: number;
  completion_tokens: number;
}

export interface TraceQuery {
  byTraceId(traceId: string): Promise<TraceReplay | null>;
  aggregate(opts: { groupId: string; from: number; to: number }): Promise<AggregateResult>;
  list(opts: { groupId: string; from: number; to: number; limit?: number }): Promise<Trace[]>;
}

function buildTree(spans: TraceSpan[]): SpanNode[] {
  const nodes = new Map<string, SpanNode>();
  for (const s of spans) {
    nodes.set(s.span_id, { ...s, children: [] });
  }
  const roots: SpanNode[] = [];
  for (const s of spans) {
    const node = nodes.get(s.span_id)!;
    if (s.parent_id && nodes.has(s.parent_id)) {
      nodes.get(s.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const sortRec = (list: SpanNode[]) => {
    list.sort((a, b) => a.start - b.start);
    for (const n of list) sortRec(n.children);
  };
  sortRec(roots);
  return roots;
}

/** 基于 TraceSource（memorySink / mongoSink）的回放与成本聚合。 */
export function createTraceQuery(source: TraceSource): TraceQuery {
  return {
    async byTraceId(traceId) {
      const row = await source.getByTraceId(traceId);
      if (!row) return null;
      const spans = row.spans.slice().sort((a, b) => a.start - b.start);
      return {
        trace: row.trace,
        spans,
        tree: buildTree(spans),
      };
    },
    async aggregate({ groupId, from, to }) {
      const traces = await source.listTraces({ groupId, from, to });
      let prompt = 0;
      let completion = 0;
      let abstained = 0;
      for (const t of traces) {
        prompt += t.total_tokens.prompt_tokens;
        completion += t.total_tokens.completion_tokens;
        if (t.abstained) abstained += 1;
      }
      const trace_count = traces.length;
      return {
        group_id: groupId,
        from,
        to,
        trace_count,
        abstain_rate: trace_count === 0 ? 0 : abstained / trace_count,
        total_tokens: { prompt_tokens: prompt, completion_tokens: completion },
        prompt_tokens: prompt,
        completion_tokens: completion,
      };
    },
    async list({ groupId, from, to, limit }) {
      const traces = await source.listTraces({ groupId, from, to });
      traces.sort((a, b) => b.start - a.start);
      if (limit !== undefined && limit > 0) {
        return traces.slice(0, limit);
      }
      return traces;
    },
  };
}
