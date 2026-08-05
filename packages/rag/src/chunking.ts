/**
 * 入库分块：先按空行切段落，段落过长再按句子切，最后按 maxChars 做滑动窗口
 * 合并/切割，窗口间保留 overlapChars 重叠，缓解语义在切点被截断的问题。
 */
export interface ChunkOptions {
  /** 单个 chunk 的最大字符数 */
  maxChars?: number;
  /** 相邻 chunk 的重叠字符数 */
  overlapChars?: number;
}

const DEFAULT_MAX_CHARS = 500;
const DEFAULT_OVERLAP_CHARS = 80;

const SENTENCE_SPLIT_RE = /(?<=[.!?。！？])\s+/;

function splitParagraphs(content: string): string[] {
  return content
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

function splitSentences(paragraph: string): string[] {
  return paragraph
    .split(SENTENCE_SPLIT_RE)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** 把句子序列打包为不超过 maxChars 的窗口，窗口间保留 overlapChars 的尾部重叠。 */
function packWithOverlap(units: string[], maxChars: number, overlapChars: number): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const unit of units) {
    const candidate = current ? `${current} ${unit}` : unit;
    if (candidate.length <= maxChars || current === "") {
      current = candidate;
      continue;
    }
    chunks.push(current);
    const tail = current.slice(Math.max(0, current.length - overlapChars));
    current = `${tail} ${unit}`.trim();
  }
  if (current) chunks.push(current);
  return chunks;
}

/** 单个超长句子（无法再拆）按固定窗口硬切，保留重叠。 */
function hardSplit(text: string, maxChars: number, overlapChars: number): string[] {
  const chunks: string[] = [];
  const step = Math.max(1, maxChars - overlapChars);
  for (let start = 0; start < text.length; start += step) {
    chunks.push(text.slice(start, start + maxChars));
    if (start + maxChars >= text.length) break;
  }
  return chunks;
}

/** 按段落/句子切分内容，带 overlap；返回非空 chunk 文本数组（保序）。 */
export function chunkText(content: string, opts: ChunkOptions = {}): string[] {
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = Math.min(opts.overlapChars ?? DEFAULT_OVERLAP_CHARS, Math.floor(maxChars / 2));
  const trimmed = content.trim();
  if (trimmed.length === 0) return [];

  const paragraphs = splitParagraphs(trimmed);
  const sentenceUnits: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= maxChars) {
      sentenceUnits.push(paragraph);
      continue;
    }
    for (const sentence of splitSentences(paragraph)) {
      if (sentence.length <= maxChars) {
        sentenceUnits.push(sentence);
      } else {
        sentenceUnits.push(...hardSplit(sentence, maxChars, overlapChars));
      }
    }
  }

  return packWithOverlap(sentenceUnits, maxChars, overlapChars);
}
