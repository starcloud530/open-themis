import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRagStorage, VECTOR_FIELD_NAME, type RagStorage } from "./storage.js";

describe("createRagStorage", () => {
  let dataDir: string;
  let storage: RagStorage;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), "themis-rag-storage-"));
    storage = createRagStorage({ dataDir, dimension: 8 });
  });

  afterEach(async () => {
    await storage.closeAll();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("首次访问自动创建 group 的 zvec collection 与 ladybug 图库目录", async () => {
    const collection = storage.getVectorCollection("G-fixture-a");
    expect(collection).toBeTruthy();
    await storage.getGraphConn("G-fixture-a");
    expect(existsSync(join(dataDir, "rag", "G-fixture-a", "vector"))).toBe(true);
    expect(existsSync(join(dataDir, "rag", "G-fixture-a", "graph"))).toBe(true);
  });

  it("不同 group 物理隔离到不同目录，互不干扰", async () => {
    storage.getVectorCollection("G-fixture-a");
    storage.getVectorCollection("G-fixture-b");
    expect(existsSync(join(dataDir, "rag", "G-fixture-a", "vector"))).toBe(true);
    expect(existsSync(join(dataDir, "rag", "G-fixture-b", "vector"))).toBe(true);
    // 目录互不相同
    expect(join(dataDir, "rag", "G-fixture-a")).not.toBe(join(dataDir, "rag", "G-fixture-b"));
  });

  it("写入后关闭再重开（模拟进程重启）仍能查到数据", async () => {
    const collection = storage.getVectorCollection("G-fixture-a");
    collection.insertSync([{ id: "c1", vectors: { [VECTOR_FIELD_NAME]: [1, 0, 0, 0, 0, 0, 0, 0] }, fields: { doc_id: "d1", group_id: "G-fixture-a", content: "hello" } }]);
    await storage.closeGroup("G-fixture-a");

    const reopened = storage.getVectorCollection("G-fixture-a");
    const results = reopened.querySync({ fieldName: VECTOR_FIELD_NAME, vector: [1, 0, 0, 0, 0, 0, 0, 0], topk: 1 });
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe("c1");
  });

  it("图库重开后 schema 与数据仍存在", async () => {
    const conn = await storage.getGraphConn("G-fixture-a");
    await conn.query(`CREATE (:Doc {id: 'd1', group_id: 'G-fixture-a', title: 't'});`);
    await storage.closeGroup("G-fixture-a");

    const conn2 = await storage.getGraphConn("G-fixture-a");
    const res = await conn2.query(`MATCH (d:Doc {id: 'd1'}) RETURN d.id AS id;`);
    const rows = Array.isArray(res) ? res[0] : res;
    const all = rows ? await rows.getAll() : [];
    expect(all).toEqual([{ id: "d1" }]);
  });
});
