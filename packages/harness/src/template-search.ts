import type { EmbedClient, QaTemplate } from "@themis/contracts";
import { tokenize } from "@themis/text";

/** 规范化全等命中：始终置顶 */
const EXACT_SCORE = 1;

export interface TemplateSearchOptions {
  embedClient?: EmbedClient;
  /** 可选：跨请求复用的问法向量缓存，键为 normalizeForMatch(text) */
  embedCache?: Map<string, number[]>;
}

export interface TemplateSearchHit {
  family: string;
  score: number;
  rank: number;
  example_questions: string[];
  approved_answers: string[];
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function contentTokens(text: string): Set<string> {
  return new Set(tokenize(text, { dropStopwords: true }));
}

function overlapScore(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let hit = 0;
  for (const t of a) if (b.has(t)) hit += 1;
  return hit / Math.min(a.size, b.size);
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const av = a[i]!;
    const bv = b[i]!;
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function bestTokenScore(template: QaTemplate, queryTokens: Set<string>): number {
  return Math.max(...template.questions.map((q) => overlapScore(contentTokens(q), queryTokens)), 0);
}

function findExactFamily(templates: QaTemplate[], normalizedQuery: string): string | null {
  for (const template of templates) {
    for (const question of template.questions) {
      if (normalizeForMatch(question) === normalizedQuery) return template.family;
    }
  }
  return null;
}

async function embedTexts(
  texts: string[],
  embedClient: EmbedClient,
  cache: Map<string, number[]>,
): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  const pending: string[] = [];
  for (const text of texts) {
    const key = normalizeForMatch(text);
    if (!key) continue;
    const cached = cache.get(key);
    if (cached) {
      out.set(key, cached);
      continue;
    }
    if (!pending.includes(text)) pending.push(text);
  }

  if (pending.length === 0) return out;

  try {
    const vectors = await embedClient.embed(pending);
    for (let i = 0; i < pending.length; i++) {
      const text = pending[i]!;
      const key = normalizeForMatch(text);
      const vec = vectors[i];
      if (!key || !vec) continue;
      cache.set(key, vec);
      out.set(key, vec);
    }
  } catch {
    // embed 不可用或失败时由调用方回退 token 重叠
  }
  return out;
}

function bestEmbedScore(
  template: QaTemplate,
  queryVec: number[],
  vectors: Map<string, number[]>,
): number {
  let best = 0;
  for (const question of template.questions) {
    const key = normalizeForMatch(question);
    const vec = vectors.get(key);
    if (!vec) continue;
    best = Math.max(best, clamp01(cosineSimilarity(queryVec, vec)));
  }
  return best;
}

/**
 * 与 Agent `search_templates` 工具同源：规范化全等优先，其次 embedding 余弦（若可用），
 * 否则回退 @themis/text token 重叠。供 HTTP 召回单测与评测脚本使用，不经过 LLM。
 */
export async function searchTemplateFamilies(
  templates: QaTemplate[],
  query: string,
  topK = 3,
  opts: TemplateSearchOptions = {},
): Promise<TemplateSearchHit[]> {
  const normalizedQuery = normalizeForMatch(query);
  if (!normalizedQuery) return [];

  const exactFamily = findExactFamily(templates, normalizedQuery);
  const queryTokens = contentTokens(query);
  const cache = opts.embedCache ?? new Map<string, number[]>();

  let queryVec: number[] | undefined;
  let questionVectors = new Map<string, number[]>();

  if (opts.embedClient && !exactFamily) {
    const allTexts = [query, ...templates.flatMap((t) => t.questions)];
    questionVectors = await embedTexts(allTexts, opts.embedClient, cache);
    queryVec = questionVectors.get(normalizedQuery);
  }

  const scored = templates
    .map((template) => {
      if (exactFamily && template.family === exactFamily) {
        return { template, score: EXACT_SCORE };
      }

      const tokenScore = bestTokenScore(template, queryTokens);
      const embedScore =
        queryVec && questionVectors.size > 0
          ? bestEmbedScore(template, queryVec, questionVectors)
          : 0;
      const score =
        opts.embedClient && queryVec ? Math.max(tokenScore, embedScore) : tokenScore;

      return { template, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.template.family.localeCompare(b.template.family);
    })
    .slice(0, topK);

  return scored.map((s, i) => ({
    family: s.template.family,
    score: Number(s.score.toFixed(2)),
    rank: i + 1,
    example_questions: s.template.questions.slice(0, 4),
    approved_answers: s.template.answers,
  }));
}
