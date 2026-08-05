/**
 * LLM-free 关键词抽取：给图召回建图（doc→chunk→keyword）与 wiki 关键词匹配召回共用。
 * 纯规则：分词（Unicode 单词边界）+ 停用词过滤 + 短词过滤 + 频次排序去重。
 */
import { passesMinLength, tokenize, type MinLengthPolicy } from "@themis/text";

export interface KeywordOptions {
  /** 抽取的最多关键词数量（按频次降序） */
  limit?: number;
  /** @deprecated 使用 minLengthPolicy.latin */
  minLength?: number;
  /** 按书写系统分别设定最短词长 */
  minLengthPolicy?: MinLengthPolicy;
}

/** 返回按频次降序、去重后的关键词（拉丁小写；CJK 保留原字形）。 */
export function extractKeywords(text: string, opts: KeywordOptions = {}): string[] {
  const limit = opts.limit ?? 16;
  const minLengthPolicy: MinLengthPolicy = opts.minLengthPolicy ?? {
    latin: opts.minLength ?? 3,
    cjk: 1,
  };

  const freq = new Map<string, number>();
  for (const word of tokenize(text, { dropStopwords: true, lowercase: true })) {
    if (!passesMinLength(word, minLengthPolicy)) continue;
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }

  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}
