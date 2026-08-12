import type { QaTemplate, TemplateKeywordHit } from "@themis/contracts";

const DEFAULT_SNIPPET_MAX = 160;

function splitKeywords(keywordsText: string): string[] {
  return keywordsText
    .trim()
    .split(/\s+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
}

const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u;

/** Latin: whole-token (so "fix" ≠ "fixture"); CJK: substring (no spaces). */
function fieldHasKeyword(field: string, kw: string): boolean {
  if (CJK_RE.test(kw)) {
    return field.toLowerCase().includes(kw.toLowerCase());
  }
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, "iu").test(field);
}

function snippetAround(haystack: string, needle: string): string | null {
  const lowerHay = haystack.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  const idx = lowerHay.indexOf(lowerNeedle);
  if (idx < 0) return null;
  const start = Math.max(0, idx - 40);
  const end = Math.min(haystack.length, idx + needle.length + 40);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < haystack.length ? "…" : "";
  return `${prefix}${haystack.slice(start, end)}${suffix}`.slice(0, DEFAULT_SNIPPET_MAX);
}

/**
 * In-memory keyword highlight ranking (memory driver + Mongo fallback).
 * Score = number of keyword hits across questions/answers
 * (Latin whole-token / CJK substring).
 */
export function searchTemplatesByKeywords(
  templates: QaTemplate[],
  keywordsText: string,
  limit: number,
): TemplateKeywordHit[] {
  const keywords = splitKeywords(keywordsText);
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
          const snip = snippetAround(field, kw);
          if (snip && !snippets.includes(snip)) snippets.push(snip);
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
