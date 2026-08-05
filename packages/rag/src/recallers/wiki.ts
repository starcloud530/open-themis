import type { DocStore, RecallHit, RecallQuery, Recaller } from "@themis/contracts";
import { extractKeywords } from "../keywords.js";

/**
 * wiki 召回：对注入的 Store.docs（DocStore）做标题/正文关键词匹配的轻量召回，
 * 不依赖 zvec/ladybug——用于覆盖“文档已经在主存但还没走完 kb ingest 流程”的场景，
 * 以及作为向量/全文/图三路之外的第四路信号参与融合。
 */
export function createWikiRecaller(store: DocStore): Recaller {
  return {
    source: "wiki",
    async recall(q: RecallQuery): Promise<RecallHit[]> {
      const keywords = extractKeywords(q.query);
      if (keywords.length === 0) return [];

      const docs = await store.list(q.groupId);
      const hits: RecallHit[] = [];
      for (const doc of docs) {
        if (doc.group_id !== q.groupId) continue; // 双保险：跨库隔离
        const haystack = `${doc.title} ${doc.content}`.toLowerCase();
        const matched = keywords.filter((k) => haystack.includes(k));
        if (matched.length === 0) continue;
        const score = Math.max(0, Math.min(1, matched.length / keywords.length));
        hits.push({
          doc_id: doc.doc_id,
          chunk_id: `${doc.doc_id}-wiki`,
          score,
          source: "wiki",
          content: doc.content,
          group_id: doc.group_id,
        });
      }
      hits.sort((a, b) => b.score - a.score);
      return hits.slice(0, q.topK);
    },
  };
}
