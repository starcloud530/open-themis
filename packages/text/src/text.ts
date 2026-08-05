/**
 * Shared tokenization, English stopwords, and per-script length policy
 * for keyword extraction and template search.
 */

/** English function-word stoplist (keyword / search tokenization). */
export const ENGLISH_STOPWORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
  "and", "or", "but", "if", "then", "than", "so", "of", "to", "in", "on",
  "at", "by", "for", "with", "about", "as", "into", "like", "through",
  "after", "before", "between", "out", "against", "during", "without",
  "this", "that", "these", "those", "it", "its", "you", "your", "i",
  "we", "us", "our", "they", "their", "he", "she", "his", "her", "them",
  "do", "does", "did", "can", "could", "will", "would", "should", "may", "might",
  "have", "has", "had", "not", "no", "yes", "please", "how", "what",
  "when", "where", "why", "who", "which", "there", "here", "up", "down",
  "from", "just", "any", "all", "some", "my", "me", "im", "am",
]);

const SEGMENT_RE = /[\p{L}\p{N}]+/gu;

const CJK_SCRIPT_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** True when the string is a single CJK-script character. */
export function isCjkChar(ch: string): boolean {
  return ch.length === 1 && CJK_SCRIPT_RE.test(ch);
}

/** True when every character in the segment is CJK-script. */
export function isCjkSegment(segment: string): boolean {
  if (segment.length === 0) return false;
  return [...segment].every((ch) => isCjkChar(ch));
}

/** True when the token is a Latin (non-CJK) alphabetic word. */
export function isLatinToken(token: string): boolean {
  return token.length > 0 && !isCjkSegment(token);
}

export interface MinLengthPolicy {
  /** Minimum length for Latin tokens (default 3). */
  latin?: number;
  /** Minimum length for CJK unigrams / bigrams (default 1). */
  cjk?: number;
}

export const DEFAULT_MIN_LENGTH: Readonly<Required<MinLengthPolicy>> = {
  latin: 3,
  cjk: 1,
};

/** Apply per-script minimum length; pure-digit tokens always fail. */
export function passesMinLength(token: string, policy: MinLengthPolicy = {}): boolean {
  if (/^\d+$/.test(token)) return false;
  const latinMin = policy.latin ?? DEFAULT_MIN_LENGTH.latin;
  const cjkMin = policy.cjk ?? DEFAULT_MIN_LENGTH.cjk;
  if (isCjkSegment(token)) return token.length >= cjkMin;
  return token.length >= latinMin;
}

export interface TokenizeOptions {
  /** Lowercase Latin tokens (default true). */
  lowercase?: boolean;
  /** Drop English stopwords (default false). */
  dropStopwords?: boolean;
  /** Emit CJK character unigrams (default true). */
  cjkUnigrams?: boolean;
  /** Emit adjacent CJK character bigrams (default true). */
  cjkBigrams?: boolean;
}

function expandCjkRun(run: string, opts: Required<Pick<TokenizeOptions, "cjkUnigrams" | "cjkBigrams">>): string[] {
  const chars = [...run];
  const out: string[] = [];
  if (opts.cjkUnigrams) {
    for (const ch of chars) out.push(ch);
  }
  if (opts.cjkBigrams) {
    for (let i = 0; i < chars.length - 1; i++) {
      out.push(chars[i]! + chars[i + 1]!);
    }
  }
  return out;
}

function tokenizeSegment(
  segment: string,
  opts: Required<Pick<TokenizeOptions, "lowercase" | "cjkUnigrams" | "cjkBigrams">>,
): string[] {
  const chars = [...segment];
  const out: string[] = [];
  let i = 0;
  while (i < chars.length) {
    const cjk = isCjkChar(chars[i]!);
    let j = i + 1;
    while (j < chars.length && isCjkChar(chars[j]!) === cjk) j++;
    const run = chars.slice(i, j).join("");
    if (cjk) {
      out.push(...expandCjkRun(run, opts));
    } else {
      out.push(opts.lowercase ? run.toLowerCase() : run);
    }
    i = j;
  }
  return out;
}

/**
 * Tokenize text into search / keyword terms.
 * Latin words stay whole; CJK runs become unigrams + adjacent bigrams.
 */
export function tokenize(text: string, opts: TokenizeOptions = {}): string[] {
  const lowercase = opts.lowercase ?? true;
  const dropStopwords = opts.dropStopwords ?? false;
  const cjkUnigrams = opts.cjkUnigrams ?? true;
  const cjkBigrams = opts.cjkBigrams ?? true;

  const normalized = lowercase ? text.toLowerCase() : text;
  const tokens: string[] = [];
  for (const match of normalized.matchAll(SEGMENT_RE)) {
    const segment = match[0];
    tokens.push(
      ...tokenizeSegment(segment, { lowercase, cjkUnigrams, cjkBigrams }),
    );
  }

  if (!dropStopwords) return tokens;
  return tokens.filter((t) => !ENGLISH_STOPWORDS.has(t));
}
