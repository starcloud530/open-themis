import { isCjkChar, isCjkSegment } from "./text.js";

const LATIN_LETTER_RE = /[a-z]/i;

function isWordChar(ch: string): boolean {
  return /[\p{L}\p{N}]/u.test(ch);
}

function termUsesSubstringMatch(term: string): boolean {
  if (LATIN_LETTER_RE.test(term)) return false;
  return [...term].some((ch) => isCjkChar(ch));
}

function hasWordBoundaryMatch(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const lowerHay = haystack.toLocaleLowerCase();
  const lowerNeedle = needle.toLocaleLowerCase();
  let idx = 0;
  while ((idx = lowerHay.indexOf(lowerNeedle, idx)) !== -1) {
    const startOk = idx === 0 || !isWordChar(lowerHay[idx - 1]!);
    const endIdx = idx + lowerNeedle.length;
    const endOk = endIdx >= lowerHay.length || !isWordChar(lowerHay[endIdx]!);
    if (startOk && endOk) return true;
    idx += 1;
  }
  return false;
}

/**
 * Unicode-aware term match for intercept/guard lists.
 * Latin terms require word boundaries; CJK terms use substring match.
 */
export function termMatches(text: string, term: string): boolean {
  if (!term) return false;
  if (termUsesSubstringMatch(term)) {
    return text.toLocaleLowerCase().includes(term.toLocaleLowerCase());
  }
  if (isCjkSegment(term)) {
    return text.toLocaleLowerCase().includes(term.toLocaleLowerCase());
  }
  return hasWordBoundaryMatch(text, term);
}
