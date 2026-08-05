import type { EmbedClient, RecallHit, RecallQuery, Recaller } from "@themis/contracts";
import type { RagStorage } from "../storage.js";
import { VECTOR_FIELD_NAME } from "../storage.js";

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** 向量召回：query embed（注入的 EmbedClient）→ zvec querySync topK（cosine 距离转相似度）。 */
export function createVectorRecaller(storage: RagStorage, embedClient: EmbedClient): Recaller {
  return {
    source: "vector",
    async recall(q: RecallQuery): Promise<RecallHit[]> {
      const query = q.query.trim();
      if (!query) return [];

      const [vector] = await embedClient.embed([query]);
      if (!vector) return [];

      const collection = storage.getVectorCollection(q.groupId);
      const docs = collection.querySync({
        fieldName: VECTOR_FIELD_NAME,
        vector,
        topk: q.topK,
        outputFields: ["doc_id", "group_id", "content"],
      });

      const hits: RecallHit[] = [];
      for (const doc of docs) {
        const groupId = doc.fields["group_id"];
        const docId = doc.fields["doc_id"];
        const content = doc.fields["content"];
        if (typeof groupId !== "string" || groupId !== q.groupId) continue; // 双保险：跨库隔离
        if (typeof docId !== "string" || typeof content !== "string") continue;
        // zvec COSINE 索引返回的 score 是距离（0=完全相同，2=完全相反），转换为相似度。
        const similarity = clamp01(1 - doc.score);
        hits.push({ doc_id: docId, chunk_id: doc.id, score: similarity, source: "vector", content, group_id: groupId });
      }
      return hits;
    },
  };
}
