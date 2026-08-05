import type { Trace, TraceSpan } from "@themis/contracts";
import { MongoClient } from "mongodb";
import type { TraceSink, TraceSource } from "./types.js";

/** find 游标最小面：只要能 toArray 即可（单测 fake 友好）。 */
export interface FindLike {
  toArray(): Promise<unknown[]>;
}

/** 可注入的最小 collection 面（单测用 fake，不连真实 Mongo）。 */
export interface TraceCollectionLike {
  insertOne(doc: unknown): Promise<unknown>;
  findOne(filter: unknown): Promise<unknown>;
  find(filter: unknown): FindLike;
  createIndex(spec: unknown, opts?: unknown): Promise<unknown>;
}

export interface SpanCollectionLike {
  insertMany(docs: unknown[]): Promise<unknown>;
  find(filter: unknown): FindLike;
  createIndex(spec: unknown, opts?: unknown): Promise<unknown>;
  deleteMany(filter: unknown): Promise<unknown>;
}

export interface TraceCollections {
  traces: TraceCollectionLike;
  spans: SpanCollectionLike;
}

export type MongoSinkOpts =
  | { uri: string; dbName?: string }
  | TraceCollections;

export interface MongoSink extends TraceSink, TraceSource {
  /** uri 模式下的就绪 Promise；注入 collection 时已就绪 */
  readonly ready: Promise<void>;
  close(): Promise<void>;
}

/**
 * Mongo 落库：traces / spans 两集合，带 group_id 索引。
 * 连接失败 / 写失败吞错不抛（P0：埋点故障不影响主链路）。
 */
export function createMongoSink(opts: MongoSinkOpts): MongoSink {
  let tracesCol: TraceCollectionLike | null = null;
  let spansCol: SpanCollectionLike | null = null;
  let client: MongoClient | null = null;
  let closed = false;

  const ready =
    "uri" in opts
      ? (async () => {
          try {
            client = new MongoClient(opts.uri);
            await client.connect();
            const db = client.db(opts.dbName);
            tracesCol = db.collection("traces") as unknown as TraceCollectionLike;
            spansCol = db.collection("spans") as unknown as SpanCollectionLike;
            await Promise.all([
              tracesCol.createIndex({ group_id: 1, start: 1 }),
              tracesCol.createIndex({ trace_id: 1 }, { unique: true }),
              spansCol.createIndex({ trace_id: 1 }),
              spansCol.createIndex({ group_id: 1 }),
            ]);
          } catch (err) {
            console.warn("[trace-record] mongo connect/index failed", err);
            tracesCol = null;
            spansCol = null;
          }
        })()
      : Promise.resolve().then(() => {
          tracesCol = opts.traces;
          spansCol = opts.spans;
          void Promise.all([
            tracesCol.createIndex({ group_id: 1, start: 1 }).catch(() => undefined),
            tracesCol.createIndex({ trace_id: 1 }, { unique: true }).catch(() => undefined),
            spansCol.createIndex({ trace_id: 1 }).catch(() => undefined),
            spansCol.createIndex({ group_id: 1 }).catch(() => undefined),
          ]);
        });

  return {
    ready,
    async close() {
      closed = true;
      if (client) {
        try {
          await client.close();
        } catch (err) {
          console.warn("[trace-record] mongo close failed", err);
        }
        client = null;
      }
    },
    async saveTrace(trace, spans) {
      try {
        await ready;
        if (closed || !tracesCol || !spansCol) return;
        // 写入时带上 group_id，租户隔离是 P0
        await tracesCol.insertOne({ ...trace });
        if (spans.length > 0) {
          await spansCol.insertMany(
            spans.map((s) => ({ ...s, group_id: trace.group_id })),
          );
        }
      } catch (err) {
        console.warn("[trace-record] mongo saveTrace failed", err);
      }
    },
    async getByTraceId(traceId) {
      try {
        await ready;
        if (!tracesCol || !spansCol) return null;
        const trace = (await tracesCol.findOne({ trace_id: traceId })) as Trace | null;
        if (!trace) return null;
        const raw = await spansCol.find({ trace_id: traceId }).toArray();
        const spans = (raw as unknown as TraceSpan[]).slice().sort((a, b) => a.start - b.start);
        return { trace, spans };
      } catch (err) {
        console.warn("[trace-record] mongo getByTraceId failed", err);
        return null;
      }
    },
    async listTraces({ groupId, from, to }) {
      try {
        await ready;
        if (!tracesCol) return [];
        const raw = await tracesCol
          .find({
            group_id: groupId,
            start: { $gte: from, $lte: to },
          })
          .toArray();
        return raw as unknown as Trace[];
      } catch (err) {
        console.warn("[trace-record] mongo listTraces failed", err);
        return [];
      }
    },
  };
}
