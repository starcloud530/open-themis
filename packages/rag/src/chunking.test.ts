import { describe, expect, it } from "vitest";
import { chunkText } from "./chunking.js";

describe("chunkText", () => {
  it("空内容返回空数组", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("   \n\n  ")).toEqual([]);
  });

  it("短文本整体作为一个 chunk", () => {
    const chunks = chunkText("Hello world. This is short.", { maxChars: 500, overlapChars: 50 });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain("Hello world");
  });

  it("超长文本按 maxChars 切分为多个 chunk 且保留重叠", () => {
    const sentence = "Withdrawal requests are processed within two business days. ";
    const content = sentence.repeat(30); // 远超 maxChars
    const chunks = chunkText(content, { maxChars: 200, overlapChars: 40 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(200 + 40); // 允许末尾句子/重叠带来的少量超出
    }
    // 相邻 chunk 之间应有重叠内容
    const first = chunks[0] as string;
    const second = chunks[1] as string;
    const tail = first.slice(-30);
    expect(second.includes(tail.slice(0, 20))).toBe(true);
  });

  it("按段落切分，保留段落边界", () => {
    const content = "Paragraph one about VIP limits.\n\nParagraph two about withdrawal timing.";
    const chunks = chunkText(content, { maxChars: 500 });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain("VIP limits");
    expect(chunks[0]).toContain("withdrawal timing");
  });
});
