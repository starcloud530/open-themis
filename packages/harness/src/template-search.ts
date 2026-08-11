import type { QaTemplate, TemplateKeywordHit } from "@themis/contracts";

const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u;

/** Latin: whole-token; CJK: substring. */
function fieldHasKeyword(field: string, kw: string): boolean {
  if (CJK_RE.test(kw)) {
    return field.toLowerCase().includes(kw.toLowerCase());
  }
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, "iu").test(field);
}

/**
 * In-process keyword highlight ranking (tests / helpers).
 * Production Agent path uses TemplateStore.searchByKeywords — no embedding.
 */
export function searchTemplatesByKeywordsLocal(
  templates: QaTemplate[],
  keywordsText: string,
  limit = 20,
): TemplateKeywordHit[] {
  const keywords = keywordsText
    .trim()
    .split(/\s+/)
    .map((k) => k.trim())
    .filter(Boolean);
  if (keywords.length === 0 || limit <= 0) return [];

  const scored: TemplateKeywordHit[] = [];
  for (const t of templates) {
    const fields = [...t.questions, ...t.answers];
    let score = 0;
    const snippets: string[] = [];
    for (const kw of keywords) {
      let hit = false;
      for (const field of fields) {
        if (fieldHasKeyword(field, kw)) {
          hit = true;
          const snip = field.slice(0, 160);
          if (!snippets.includes(snip)) snippets.push(snip);
        }
      }
      if (hit) score += 1;
    }
    if (score <= 0) continue;
    scored.push({
      family: t.family,
      score,
      matched_snippets: snippets.slice(0, 6),
      example_questions: t.questions.slice(0, 3),
      approved_answers: t.answers.slice(0, 3),
    });
  }
  scored.sort((a, b) => b.score - a.score || a.family.localeCompare(b.family));
  return scored.slice(0, limit);
}

/** @deprecated Use searchTemplatesByKeywordsLocal / TemplateStore.searchByKeywords */
export async function searchTemplateFamilies(
  templates: QaTemplate[],
  query: string,
  topK = 20,
): Promise<Array<TemplateKeywordHit & { rank: number }>> {
  const hits = searchTemplatesByKeywordsLocal(templates, query, topK);
  return hits.map((h, i) => ({ ...h, rank: i + 1 }));
}
