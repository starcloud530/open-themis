import { mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  ZVecCreateAndOpen,
  ZVecOpen,
  ZVecCollectionSchema,
  ZVecDataType,
  ZVecIndexType,
  ZVecMetricType,
  type ZVecCollection,
} from "@zvec/zvec";
import { Database, Connection } from "@ladybugdb/core";

/**
 * 每个 group_id 物理隔离一套存储：
 *   {dataDir}/rag/{groupId}/vector/   zvec collection（向量 + FTS 全文）
 *   {dataDir}/rag/{groupId}/graph/    ladybug 图库目录
 * 物理隔离 = 跨库串答从存储层就不可能，而不是仅靠查询条件过滤（P0 红线的第一道保险）。
 * 节点/文档上仍写 group_id 字段/属性，作为第二道保险（RagStorage 的调用方 double-check）。
 */
export interface RagStorageOptions {
  dataDir: string;
  dimension: number;
}

export interface GraphHandle {
  db: Database;
  conn: Connection;
}

export interface RagStorage {
  readonly dataDir: string;
  readonly dimension: number;
  /** 打开或创建该 group 的 zvec collection（首次访问创建，之后复用/重开） */
  getVectorCollection(groupId: string): ZVecCollection;
  /** 打开或创建该 group 的 ladybug 图库连接并确保 schema 存在 */
  getGraphConn(groupId: string): Promise<Connection>;
  /** 关闭某个 group 的句柄并从缓存移除（用于测试模拟“进程重启后重新打开”） */
  closeGroup(groupId: string): Promise<void>;
  /** 关闭全部句柄，释放文件锁 */
  closeAll(): Promise<void>;
}

const VECTOR_FIELD = "embedding";
export const VECTOR_FIELD_NAME = VECTOR_FIELD;

function buildKbSchema(dimension: number): ZVecCollectionSchema {
  return new ZVecCollectionSchema({
    name: "kb_docs",
    vectors: {
      name: VECTOR_FIELD,
      dataType: ZVecDataType.VECTOR_FP32,
      dimension,
      indexParams: { indexType: ZVecIndexType.FLAT, metricType: ZVecMetricType.COSINE },
    },
    fields: [
      { name: "doc_id", dataType: ZVecDataType.STRING, indexParams: { indexType: ZVecIndexType.INVERT } },
      { name: "group_id", dataType: ZVecDataType.STRING, indexParams: { indexType: ZVecIndexType.INVERT } },
      {
        name: "content",
        dataType: ZVecDataType.STRING,
        indexParams: { indexType: ZVecIndexType.FTS, tokenizerName: "standard", filters: ["lowercase"] },
      },
    ],
  });
}

async function ensureGraphSchema(conn: Connection): Promise<void> {
  await conn.query(`CREATE NODE TABLE IF NOT EXISTS Doc(id STRING, group_id STRING, title STRING, PRIMARY KEY(id));`);
  await conn.query(
    `CREATE NODE TABLE IF NOT EXISTS Chunk(id STRING, group_id STRING, doc_id STRING, content STRING, PRIMARY KEY(id));`,
  );
  await conn.query(`CREATE NODE TABLE IF NOT EXISTS Keyword(id STRING, group_id STRING, PRIMARY KEY(id));`);
  await conn.query(`CREATE REL TABLE IF NOT EXISTS HAS_CHUNK(FROM Doc TO Chunk);`);
  await conn.query(`CREATE REL TABLE IF NOT EXISTS HAS_KEYWORD(FROM Chunk TO Keyword);`);
}

export function createRagStorage(opts: RagStorageOptions): RagStorage {
  const { dataDir, dimension } = opts;
  const vectorCollections = new Map<string, ZVecCollection>();
  const graphHandles = new Map<string, GraphHandle>();
  const graphInitPromises = new Map<string, Promise<Connection>>();

  const groupRoot = (groupId: string) => join(dataDir, "rag", groupId);
  const vectorPath = (groupId: string) => join(groupRoot(groupId), "vector");
  const graphPath = (groupId: string) => join(groupRoot(groupId), "graph");

  function getVectorCollection(groupId: string): ZVecCollection {
    const cached = vectorCollections.get(groupId);
    if (cached) return cached;

    mkdirSync(groupRoot(groupId), { recursive: true });
    const path = vectorPath(groupId);
    const collection = existsSync(path) ? ZVecOpen(path) : ZVecCreateAndOpen(path, buildKbSchema(dimension));
    vectorCollections.set(groupId, collection);
    return collection;
  }

  async function getGraphConn(groupId: string): Promise<Connection> {
    const cachedHandle = graphHandles.get(groupId);
    if (cachedHandle) return cachedHandle.conn;

    const pending = graphInitPromises.get(groupId);
    if (pending) return pending;

    const initPromise = (async () => {
      mkdirSync(groupRoot(groupId), { recursive: true });
      const db = new Database(graphPath(groupId));
      const conn = new Connection(db);
      await conn.init();
      await ensureGraphSchema(conn);
      graphHandles.set(groupId, { db, conn });
      return conn;
    })();
    graphInitPromises.set(groupId, initPromise);
    try {
      return await initPromise;
    } finally {
      graphInitPromises.delete(groupId);
    }
  }

  async function closeGroup(groupId: string): Promise<void> {
    const collection = vectorCollections.get(groupId);
    if (collection) {
      collection.closeSync();
      vectorCollections.delete(groupId);
    }
    const handle = graphHandles.get(groupId);
    if (handle) {
      await handle.conn.close();
      await handle.db.close();
      graphHandles.delete(groupId);
    }
  }

  async function closeAll(): Promise<void> {
    const groupIds = new Set([...vectorCollections.keys(), ...graphHandles.keys()]);
    for (const groupId of groupIds) {
      await closeGroup(groupId);
    }
  }

  return { dataDir, dimension, getVectorCollection, getGraphConn, closeGroup, closeAll };
}
