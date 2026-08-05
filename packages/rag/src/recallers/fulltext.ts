import type { RecallHit, RecallQuery, Recaller } from "@themis/contracts";
import type { RagStorage } from "../storage.js";

/**
 * zvec FTS 分数是未归一化的 BM25 类打分，用 score/(score+1) 压到 (0,1)，
 * 与 vector 路的 cosine 相似度落在同一量级，方便融合公式里做加权比较。
 */
function squash(score: number): number {
  return score > 0 ? score / (score + 1) : 0;
}

/** 全文召回：zvec 原生 FTS（0.6+ 版本可用，无需 BM25 内存索引兜底）。 */
export function createFulltextRecaller(storage: RagStorage): Recaller {
  return {
    source: "fulltext",
    async recall(q: RecallQuery): Promise<RecallHit[]> {
      const query = q.query.trim();
      if (!query) return [];

      const collection = storage.getVectorCollection(q.groupId);
      let docs;
      try {
        docs = collection.querySync({
          fieldName: "content",
          fts: { matchString: query },
          topk: q.topK,
          outputFields: ["doc_id", "group_id", "content"],
        });
      } catch {
        return [];
      }

      const hits: RecallHit[] = [];
      for (const doc of docs) {
        const groupId = doc.fields["group_id"];
        const docId = doc.fields["doc_id"];
        const content = doc.fields["content"];
        if (typeof groupId !== "string" || groupId !== q.groupId) continue; // 双保险：跨库隔离
        if (typeof docId !== "string" || typeof content !== "string") continue;
        hits.push({ doc_id: docId, chunk_id: doc.id, score: squash(doc.score), source: "fulltext", content, group_id: groupId });
      }
      return hits;
    },
  };
}
