import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createNdjsonWriter } from "./ndjson.js";

describe("createNdjsonWriter", () => {
  it("每事件一行 JSON 并立即写入", () => {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(String(chunk));
        cb();
      },
    });
    const emit = createNdjsonWriter(stream);
    emit({ type: "trace_start", trace_id: "t1", group_id: "G-fixture-a", input: "hi", ts: 1 });
    emit({ type: "done", trace_id: "t1", ts: 2 });

    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toBe(
      `${JSON.stringify({ type: "trace_start", trace_id: "t1", group_id: "G-fixture-a", input: "hi", ts: 1 })}\n`,
    );
    expect(chunks[1]!.endsWith("\n")).toBe(true);
    expect(JSON.parse(chunks[1]!.trim())).toEqual({ type: "done", trace_id: "t1", ts: 2 });
  });
});
