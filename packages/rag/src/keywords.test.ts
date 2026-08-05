import { describe, expect, it } from "vitest";
import { extractKeywords } from "./keywords.js";

describe("extractKeywords", () => {
  it("returns non-empty keywords for Chinese text", () => {
    const keywords = extractKeywords("用户可以在设置里申请退款，退款将在三个工作日内处理。");
    expect(keywords.length).toBeGreaterThan(0);
    expect(keywords.some((k) => k.includes("退") || k.includes("款"))).toBe(true);
  });

  it("still extracts English keywords with Latin min length", () => {
    const keywords = extractKeywords("Refund requests are processed within three business days.");
    expect(keywords).toContain("refund");
    expect(keywords).toContain("requests");
    expect(keywords).toContain("processed");
    expect(keywords).not.toContain("are");
  });

  it("includes CJK bigrams in keyword output", () => {
    const keywords = extractKeywords("退款退款流程");
    expect(keywords).toContain("退款");
  });
});
