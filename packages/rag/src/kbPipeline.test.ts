import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockEmbed, mockTranslator, createMemoryStore } from "@themis/mocks";
import type { Store } from "@themis/contracts";
import { createRagStorage, VECTOR_FIELD_NAME, type RagStorage } from "./storage.js";
import { createKbPipeline } from "./kbPipeline.js";

describe("createKbPipeline", () => {
  let dataDir: string;
  let storage: RagStorage;
  let store: Store;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), "themis-rag-kb-"));
    storage = createRagStorage({ dataDir, dimension: mockEmbed.dimension });
    store = createMemoryStore([]);
  });

  afterEach(async () => {
    await storage.closeAll();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("ingest 按段落切分并写入 zvec + ladybug + docStore", async () => {
    const pipeline = createKbPipeline({ storage, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });

    const result = await pipeline.ingest({
      groupId: "G-fixture-a",
      title: "VIP Limits",
      content: "Non-VIP users have a daily limit of 30 messages, while VIP users have no limit.",
    });

    expect(result.chunks).toBeGreaterThan(0);
    expect(typeof result.docId).toBe("string");

    const collection = storage.getVectorCollection("G-fixture-a");
    expect(collection.stats.docCount).toBe(result.chunks);

    const docs = await store.docs.list("G-fixture-a");
    expect(docs).toHaveLength(1);
    expect(docs[0]?.doc_id).toBe(result.docId);
    expect(docs[0]?.group_id).toBe("G-fixture-a");

    const conn = await storage.getGraphConn("G-fixture-a");
    const res = await conn.query(`MATCH (d:Doc {id: '${result.docId}'}) RETURN d.id AS id;`);
    const rows = Array.isArray(res) ? res[0] : res;
    const all = rows ? await rows.getAll() : [];
    expect(all).toHaveLength(1);
  });

  it("remove 清理 zvec + ladybug + docStore 三处", async () => {
    const pipeline = createKbPipeline({ storage, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });
    const { docId } = await pipeline.ingest({
      groupId: "G-fixture-a",
      title: "Withdrawal",
      content: "The withdrawal range is displayed above the withdrawal amount input box.",
    });

    await pipeline.remove({ groupId: "G-fixture-a", docId });

    const collection = storage.getVectorCollection("G-fixture-a");
    const remaining = collection.querySync({ fieldName: VECTOR_FIELD_NAME, vector: new Array(mockEmbed.dimension).fill(0.1), topk: 10 });
    expect(remaining).toHaveLength(0);

    const docs = await store.docs.list("G-fixture-a");
    expect(docs).toHaveLength(0);

    const conn = await storage.getGraphConn("G-fixture-a");
    const res = await conn.query(`MATCH (d:Doc {id: '${docId}'}) RETURN d.id AS id;`);
    const rows = Array.isArray(res) ? res[0] : res;
    const all = rows ? await rows.getAll() : [];
    expect(all).toHaveLength(0);
  });
});
