import { describe, expect, it, vi } from "vitest";
import type { Trace, TraceSpan } from "@themis/contracts";
import { createMongoSink } from "./mongo.js";

function fakeCollections() {
  const tracesInserted: unknown[] = [];
  const spansInserted: unknown[] = [];
  const indexes: unknown[] = [];

  const traces = {
    insertOne: vi.fn(async (doc: unknown) => {
      tracesInserted.push(doc);
      return { acknowledged: true, insertedId: "x" };
    }),
    findOne: vi.fn(async (q: { trace_id?: string }) => {
      return (
        (tracesInserted.find(
          (t) => (t as Trace).trace_id === q.trace_id,
        ) as Trace | undefined) ?? null
      );
    }),
    find: vi.fn((q: { group_id?: string; start?: { $gte: number; $lte: number } }) => ({
      toArray: async () =>
        tracesInserted.filter((t) => {
          const tr = t as Trace;
          if (q.group_id && tr.group_id !== q.group_id) return false;
          if (q.start) {
            if (tr.start < q.start.$gte || tr.start > q.start.$lte) return false;
          }
          return true;
        }),
    })),
    createIndex: vi.fn(async (spec: unknown) => {
      indexes.push(spec);
      return "ok";
    }),
  };

  const spans = {
    insertMany: vi.fn(async (docs: unknown[]) => {
      spansInserted.push(...docs);
      return { acknowledged: true, insertedCount: docs.length };
    }),
    find: vi.fn((q: { trace_id?: string }) => ({
      toArray: async () =>
        spansInserted.filter((s) => (s as TraceSpan).trace_id === q.trace_id),
    })),
    createIndex: vi.fn(async (spec: unknown) => {
      indexes.push(spec);
      return "ok";
    }),
    deleteMany: vi.fn(async () => ({ acknowledged: true, deletedCount: 0 })),
  };

  return { traces, spans, tracesInserted, spansInserted, indexes };
}

describe("createMongoSink", () => {
  it("注入 fake collection 时按预期形状写入，并带 group_id", async () => {
    const fake = fakeCollections();
    const sink = createMongoSink({ traces: fake.traces, spans: fake.spans });
    await sink.ready;

    const trace: Trace = {
      trace_id: "t1",
      group_id: "G-fixture-a",
      name: "reply",
      input: {},
      output: {},
      start: 1,
      end: 2,
      total_tokens: { prompt_tokens: 1, completion_tokens: 2 },
      abstained: false,
    };
    const spans: TraceSpan[] = [
      {
        span_id: "s1",
        trace_id: "t1",
        parent_id: null,
        kind: "router",
        input: null,
        output: null,
        start: 1,
        end: 2,
        tokens: null,
        error: null,
      },
    ];

    await sink.saveTrace(trace, spans);
    expect(fake.traces.insertOne).toHaveBeenCalledWith(expect.objectContaining({ trace_id: "t1" }));
    expect(fake.spans.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ span_id: "s1", group_id: "G-fixture-a" }),
    ]);
    expect(fake.indexes.length).toBeGreaterThan(0);

    const got = await sink.getByTraceId("t1");
    expect(got?.trace.trace_id).toBe("t1");
    expect(got?.spans).toHaveLength(1);
  });

  it("写失败吞错不抛", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sink = createMongoSink({
      traces: {
        insertOne: async () => {
          throw new Error("write fail");
        },
        findOne: async () => null,
        find: () => ({ toArray: async () => [] }),
        createIndex: async () => "ok",
      },
      spans: {
        insertMany: async () => ({ acknowledged: true, insertedCount: 0 }),
        find: () => ({ toArray: async () => [] }),
        createIndex: async () => "ok",
        deleteMany: async () => ({ acknowledged: true, deletedCount: 0 }),
      },
    });
    await expect(
      sink.saveTrace(
        {
          trace_id: "t",
          group_id: "G",
          name: "n",
          input: null,
          output: null,
          start: 0,
          end: 1,
          total_tokens: { prompt_tokens: 0, completion_tokens: 0 },
          abstained: false,
        },
        [],
      ),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
