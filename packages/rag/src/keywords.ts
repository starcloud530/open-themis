/**
 * LLM-free 关键词抽取：给图召回建图（doc→chunk→keyword）与 wiki 关键词匹配召回共用。
 * 纯规则：分词（Unicode 单词边界）+ 停用词过滤 + 短词过滤 + 频次排序去重。
 */
const STOPWORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
  "and", "or", "but", "if", "then", "than", "so", "of", "to", "in", "on",
  "at", "by", "for", "with", "about", "as", "into", "like", "through",
  "after", "before", "between", "out", "against", "during", "without",
  "this", "that", "these", "those", "it", "its", "you", "your", "i",
  "we", "us", "our", "they", "their", "he", "she", "his", "her", "them",
  "do", "does", "did", "can", "could", "will", "would", "should",
  "have", "has", "had", "not", "no", "yes", "please", "how", "what",
  "when", "where", "why", "who", "which", "there", "here", "up", "down",
  "from", "just", "any", "all", "some", "my", "me", "im", "am",
]);

const WORD_RE = /[\p{L}\p{N}]+/gu;

export interface KeywordOptions {
  /** 抽取的最多关键词数量（按频次降序） */
  limit?: number;
  /** 关键词最小长度 */
  minLength?: number;
}

/** 返回按频次降序、去重后的关键词（全部小写）。 */
export function extractKeywords(text: string, opts: KeywordOptions = {}): string[] {
  const limit = opts.limit ?? 16;
  const minLength = opts.minLength ?? 3;

  const freq = new Map<string, number>();
  for (const match of text.toLowerCase().matchAll(WORD_RE)) {
    const word = match[0];
    if (word.length < minLength) continue;
    if (STOPWORDS.has(word)) continue;
    if (/^\d+$/.test(word)) continue;
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }

  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}
