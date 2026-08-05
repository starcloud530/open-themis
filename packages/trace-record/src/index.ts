export { createTracer, waitForTraceFlush } from "./collector/tracer.js";
export type { CreateTracerOpts } from "./collector/tracer.js";

export type { TraceSink, TraceSource } from "./sink/types.js";
export { createMemorySink } from "./sink/memory.js";
export type { MemorySink } from "./sink/memory.js";
export { createMongoSink } from "./sink/mongo.js";
export type {
  FindLike,
  MongoSink,
  MongoSinkOpts,
  SpanCollectionLike,
  TraceCollectionLike,
  TraceCollections,
} from "./sink/mongo.js";
export { createLangfuseSink } from "./sink/langfuse.js";
export type { LangfuseSinkOpts } from "./sink/langfuse.js";

export { createTraceQuery } from "./query/query.js";
export type {
  AggregateResult,
  SpanNode,
  TraceQuery,
  TraceReplay,
} from "./query/query.js";
