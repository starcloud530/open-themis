import type { QaTemplate } from "@themis/contracts";

const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "do", "does", "did",
  "can", "could", "will", "would", "should", "may", "might", "i", "you", "my", "me",
  "it", "its", "to", "of", "in", "on", "for", "with", "and", "or", "how", "what",
  "why", "when", "where", "who", "please", "there", "this", "that", "your",
]);

function contentTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fff]+/u)
    .filter((t) => t.length > 0 && !STOPWORDS.has(t));
  return new Set(tokens);
}

function overlapScore(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let hit = 0;
  for (const t of a) if (b.has(t)) hit += 1;
  return hit / Math.min(a.size, b.size);
}

export interface TemplateSearchHit {
  family: string;
  score: number;
  rank: number;
  example_questions: string[];
  approved_answers: string[];
}

/**
 * 与 Agent `search_templates` 工具同源：按问法 token 重叠打分，返回 top-k 话术族。
 * 供 HTTP 召回单测与评测脚本使用，不经过 LLM。
 */
export function searchTemplateFamilies(
  templates: QaTemplate[],
  query: string,
  topK = 3,
): TemplateSearchHit[] {
  const queryTokens = contentTokens(query);
  const scored = templates
    .map((t) => ({
      template: t,
      score: Math.max(...t.questions.map((q) => overlapScore(contentTokens(q), queryTokens)), 0),
    }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored.map((s, i) => ({
    family: s.template.family,
    score: Number(s.score.toFixed(2)),
    rank: i + 1,
    example_questions: s.template.questions.slice(0, 4),
    approved_answers: s.template.answers,
  }));
}
