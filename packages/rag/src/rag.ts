import type { DocStore, EmbedClient, Rag, RecallHit, RecallSource, Recaller } from "@themis/contracts";
import type { RagStorage } from "./storage.js";
import { createVectorRecaller } from "./recallers/vector.js";
import { createFulltextRecaller } from "./recallers/fulltext.js";
import { createGraphRecaller } from "./recallers/graph.js";
import { createWikiRecaller } from "./recallers/wiki.js";
import { fuseHits, filterByThreshold, type FuseOptions } from "./fusion.js";

export interface CreateRagOptions {
  storage: RagStorage;
  embedClient: EmbedClient;
  docStore: DocStore;
  /** 默认取 config.rag.top_k（=5） */
  topK?: number;
  /** 默认取 config.rag.score_threshold（=0.35） */
  scoreThreshold?: number;
  /** 融合前每路的候选数量，默认 max(topK*4, 20) 保证融合有足够排名信息 */
  candidateTopK?: number;
  fusion?: FuseOptions;
}

const DEFAULT_TOP_K = 5;
const DEFAULT_SCORE_THRESHOLD = 0.35;

/**
 * 四路召回融合：Promise.allSettled 并行跑 vector/fulltext/graph/wiki，
 * 任意一路 reject 或抛错都不影响其它路（图召回自己也做了兜底，这里是第二层保险）；
 * 融合公式见 fusion.ts 的 fuseHits 文档注释。
 *
 * 硬性不变量（P0）：出口断言每个 hit.group_id === 请求的 groupId，
 * 任何越界结果直接丢弃并打日志，而不是让跨库串答泄漏到上层。
 */
export function createRag(opts: CreateRagOptions): Rag {
  const topK = opts.topK ?? DEFAULT_TOP_K;
  const scoreThreshold = opts.scoreThreshold ?? DEFAULT_SCORE_THRESHOLD;
  const candidateTopK = opts.candidateTopK ?? Math.max(topK * 4, 20);

  const recallers: Recaller[] = [
    createVectorRecaller(opts.storage, opts.embedClient),
    createFulltextRecaller(opts.storage),
    createGraphRecaller(opts.storage),
    createWikiRecaller(opts.docStore),
  ];

  return {
    async retrieve({ groupId, query }) {
      const settled = await Promise.allSettled(
        recallers.map((r) => r.recall({ groupId, query, topK: candidateTopK })),
      );

      const hitsBySource: Partial<Record<RecallSource, RecallHit[]>> = {};
      settled.forEach((result, i) => {
        const source = recallers[i]?.source;
        if (!source) return;
        if (result.status === "fulfilled") {
          hitsBySource[source] = result.value;
        } else {
          console.error(`[rag/retrieve] group=${groupId} source=${source} 召回失败，降级为空数组:`, result.reason);
          hitsBySource[source] = [];
        }
      });

      const fused = fuseHits(hitsBySource, opts.fusion);
      const filtered = filterByThreshold(fused, scoreThreshold);
      const topHits = filtered.slice(0, topK);

      // 出口断言：跨库隔离是 P0 验收项，宁可漏召回也不能让越界数据流出。
      const safeHits = topHits.filter((hit) => {
        if (hit.group_id !== groupId) {
          console.error(`[rag/retrieve] 检测到跨库越界 hit，已丢弃: expected=${groupId} got=${hit.group_id}`);
          return false;
        }
        return true;
      });

      return { hits: safeHits };
    },
  };
}
