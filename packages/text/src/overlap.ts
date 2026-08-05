import { tokenize } from "./text.js";

/**
 * Fraction of the smaller token set shared by both strings (stopwords dropped).
 * Used to verify reply text is grounded in quoted evidence for auto_send.
 */
export function tokenOverlapCoverage(a: string, b: string): number {
  const ta = new Set(tokenize(a, { dropStopwords: true }));
  const tb = new Set(tokenize(b, { dropStopwords: true }));
  if (ta.size === 0 || tb.size === 0) return 0;
  let hits = 0;
  for (const t of ta) {
    if (tb.has(t)) hits += 1;
  }
  return hits / Math.min(ta.size, tb.size);
}
