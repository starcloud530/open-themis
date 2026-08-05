import { describe, expect, it } from "vitest";
import { fuseHits, filterByThreshold, DEFAULT_SOURCE_WEIGHTS } from "./fusion.js";
import type { RecallHit } from "@themis/contracts";

function hit(source: RecallHit["source"], chunkId: string, score: number): RecallHit {
  return { doc_id: "doc1", chunk_id: chunkId, score, source, content: `content-${chunkId}`, group_id: "G1" };
}

describe("fuseHits", () => {
  it("单路排第一时，融合分等于该路权重占全部权重之比", () => {
    const fused = fuseHits({ vector: [hit("vector", "c1", 0.9)] });
    expect(fused).toHaveLength(1);
    // 分母固定为全部四路权重之和（默认合计 1），只被 vector 命中 => score = weight[vector]
    expect(fused[0]?.score).toBeCloseTo(DEFAULT_SOURCE_WEIGHTS.vector, 5);
  });

  it("两路都排第一命中同一 chunk 时，融合分等于两路权重之和", () => {
    const fused = fuseHits({
      vector: [hit("vector", "c1", 0.9)],
      fulltext: [hit("fulltext", "c1", 0.8)],
    });
    expect(fused).toHaveLength(1);
    const totalWeight = Object.values(DEFAULT_SOURCE_WEIGHTS).reduce((a, b) => a + b, 0);
    const expected = (DEFAULT_SOURCE_WEIGHTS.vector + DEFAULT_SOURCE_WEIGHTS.fulltext) / totalWeight;
    expect(fused[0]?.score).toBeCloseTo(expected, 5);
  });

  it("仅弱路（graph/wiki）单独命中时融合分明显低于强路单独命中", () => {
    const weak = fuseHits({ graph: [hit("graph", "c1", 0.6)] });
    const strong = fuseHits({ vector: [hit("vector", "c2", 0.9)] });
    expect(weak[0]!.score).toBeLessThan(strong[0]!.score);
  });

  it("排名越靠后融合分越低", () => {
    const fused = fuseHits({
      vector: [hit("vector", "c1", 0.9), hit("vector", "c2", 0.8), hit("vector", "c3", 0.7)],
    });
    expect(fused[0]?.chunk_id).toBe("c1");
    expect(fused[0]!.score).toBeGreaterThan(fused[1]!.score);
    expect(fused[1]!.score).toBeGreaterThan(fused[2]!.score);
  });

  it("多路混合按融合分排序去重合并", () => {
    const fused = fuseHits({
      vector: [hit("vector", "a", 0.9), hit("vector", "b", 0.5)],
      fulltext: [hit("fulltext", "b", 0.95)],
    });
    const ids = fused.map((h) => h.chunk_id);
    expect(new Set(ids).size).toBe(ids.length); // 去重
    expect(ids).toContain("a");
    expect(ids).toContain("b");
  });

  it("filterByThreshold 丢弃低分融合结果", () => {
    const hits: RecallHit[] = [hit("vector", "a", 0.9), hit("wiki", "b", 0.1)];
    const filtered = filterByThreshold(hits, 0.35);
    expect(filtered.map((h) => h.chunk_id)).toEqual(["a"]);
  });
});
