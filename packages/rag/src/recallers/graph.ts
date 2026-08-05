import type { RecallHit, RecallQuery, Recaller } from "@themis/contracts";
import type { RagStorage } from "../storage.js";
import { extractKeywords } from "../keywords.js";

const CYPHER = `
MATCH (k:Keyword {group_id: $groupId})<-[:HAS_KEYWORD]-(c:Chunk {group_id: $groupId})<-[:HAS_CHUNK]-(d:Doc {group_id: $groupId})
WHERE k.id IN $keywords
RETURN d.id AS doc_id, c.id AS chunk_id, c.content AS content, count(DISTINCT k) AS matches
ORDER BY matches DESC
LIMIT $topk;
`;

/**
 * 图召回：query 关键词 → 命中 Keyword 节点 → 反向多跳到 Chunk/Doc。
 * 定位为增强路：任何异常（库未建、Cypher 出错等）都在这里兜住，
 * 只记录日志、返回空数组，绝不向上抛出阻塞主链路。
 */
export function createGraphRecaller(storage: RagStorage): Recaller {
  return {
    source: "graph",
    async recall(q: RecallQuery): Promise<RecallHit[]> {
      try {
        const keywords = extractKeywords(q.query);
        if (keywords.length === 0) return [];

        const conn = await storage.getGraphConn(q.groupId);
        const stmt = await conn.prepare(CYPHER);
        const result = await conn.execute(stmt, { groupId: q.groupId, keywords, topk: q.topK });
        const rows = Array.isArray(result) ? result[0] : result;
        const all = rows ? await rows.getAll() : [];

        const hits: RecallHit[] = [];
        for (const row of all) {
          const docId = row["doc_id"];
          const chunkId = row["chunk_id"];
          const content = row["content"];
          const matches = row["matches"];
          if (typeof docId !== "string" || typeof chunkId !== "string" || typeof content !== "string") continue;
          const matchCount = typeof matches === "bigint" ? Number(matches) : Number(matches ?? 0);
          const score = Math.max(0, Math.min(1, matchCount / keywords.length));
          hits.push({ doc_id: docId, chunk_id: chunkId, score, source: "graph", content, group_id: q.groupId });
        }
        return hits;
      } catch (err) {
        console.error(`[rag/graph_recall] group=${q.groupId} 召回失败，降级为空数组:`, err);
        return [];
      }
    },
  };
}
