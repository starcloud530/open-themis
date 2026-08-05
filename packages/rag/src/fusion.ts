import type { RecallHit, RecallSource } from "@themis/contracts";

/**
 * 融合公式：加权归一化 RRF（Weighted Reciprocal Rank Fusion，归一化到 (0,1]）。
 *
 * 设 W = 全部四路权重之和（默认配置下 W=1），对每个 hit（以 chunk_id 去重合并）：
 *   raw(hit)   = Σ_{s ∈ sources(hit)} weight[s] / (k + rank_s(hit))
 *   maxRaw     = W / (k + 1)   —— 若该 hit 在全部四路都排第 1 名时的理论满分
 *   score(hit) = raw(hit) / maxRaw
 *
 * 其中 rank_s(hit) 是该 hit 在来源 s 自身结果列表中的排名（从 1 开始），
 * k 是经典 RRF 平滑常数（默认 60）。分母固定用「全部四路权重之和」而不是
 * 「命中它的那几路权重之和」，这样只被一路弱信号（graph/wiki）命中的证据
 * 天然拿不到满分——score(hit) 退化为「命中它的来源权重之和 / 全部来源权重之和」，
 * 即“这条证据被多大比例的召回信号联合确认”，因此天然落在 (0,1] 区间，
 * 可以直接和 config.rag.score_threshold 比较，不需要额外的分数标定。
 * 排名越靠后的贡献按 1/(k+rank) 衰减，同一路内部的相对顺序仍被保留。
 *
 * 各路默认权重：vector=0.4、fulltext=0.3、graph=0.15、wiki=0.15（合计 1）。
 * vector/fulltext 是主力召回，graph/wiki 定位增强路：单独命中时（如 0.15）低于
 * 默认阈值 0.35 会被过滤，只有和主力路叠加或多路共同确认时才能通过阈值。
 */
export const DEFAULT_SOURCE_WEIGHTS: Record<RecallSource, number> = {
  vector: 0.4,
  fulltext: 0.3,
  graph: 0.15,
  wiki: 0.15,
};

export const DEFAULT_RRF_K = 60;

export interface FuseOptions {
  weights?: Partial<Record<RecallSource, number>>;
  k?: number;
}

/** 单来源召回结果按其自身 score 降序排列后视为该来源的排名列表。 */
function rankOf(hits: RecallHit[]): Map<string, number> {
  const sorted = [...hits].sort((a, b) => b.score - a.score);
  const ranks = new Map<string, number>();
  sorted.forEach((hit, idx) => {
    if (!ranks.has(hit.chunk_id)) ranks.set(hit.chunk_id, idx + 1);
  });
  return ranks;
}

/**
 * 融合多路召回结果为单一排序列表；同 chunk_id 的多路 hit 合并为一条，
 * content/doc_id/group_id 取第一次出现的值，score 替换为融合分。
 */
export function fuseHits(hitsBySource: Partial<Record<RecallSource, RecallHit[]>>, opts: FuseOptions = {}): RecallHit[] {
  const weights = { ...DEFAULT_SOURCE_WEIGHTS, ...opts.weights };
  const k = opts.k ?? DEFAULT_RRF_K;

  const rankBySource = new Map<RecallSource, Map<string, number>>();
  for (const [source, hits] of Object.entries(hitsBySource) as [RecallSource, RecallHit[] | undefined][]) {
    if (hits) rankBySource.set(source, rankOf(hits));
  }

  const totalWeight = Object.values(weights).reduce((a, b) => a + (b ?? 0), 0);
  const maxRaw = totalWeight / (k + 1);

  const merged = new Map<string, RecallHit>();
  const rawScore = new Map<string, number>();

  for (const [source, hits] of Object.entries(hitsBySource) as [RecallSource, RecallHit[] | undefined][]) {
    if (!hits) continue;
    const weight = weights[source] ?? 0;
    const ranks = rankBySource.get(source);
    for (const hit of hits) {
      if (!merged.has(hit.chunk_id)) merged.set(hit.chunk_id, hit);
      const rank = ranks?.get(hit.chunk_id) ?? hits.length;
      rawScore.set(hit.chunk_id, (rawScore.get(hit.chunk_id) ?? 0) + weight / (k + rank));
    }
  }

  const fused: RecallHit[] = [];
  for (const [chunkId, hit] of merged) {
    const raw = rawScore.get(chunkId) ?? 0;
    const score = maxRaw > 0 ? raw / maxRaw : 0;
    fused.push({ ...hit, score });
  }

  fused.sort((a, b) => b.score - a.score);
  return fused;
}

/** 低于 score_threshold 的融合结果直接丢弃（easy-rag 阈值过滤思路）。 */
export function filterByThreshold(hits: RecallHit[], threshold: number): RecallHit[] {
  return hits.filter((hit) => hit.score >= threshold);
}
