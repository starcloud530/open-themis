import { francAll } from "franc-min";

/** ISO 639-3 codes for Latin-script languages common in CS queries (franc-min scope). */
const LATIN_CANDIDATES = [
  "eng",
  "fra",
  "spa",
  "deu",
  "por",
  "ita",
  "nld",
  "ron",
  "ces",
  "swe",
  "pol",
  "hun",
  "dan",
  "fin",
  "tur",
] as const;

/** Top trigram score must reach this to treat a Latin language as confident. */
const HIGH_CONFIDENCE_SCORE = 0.95;

/** Minimum gap between 1st and 2nd candidate to avoid ambiguous passthrough. */
const MIN_WINNER_MARGIN = 0.15;

const FRANC_TO_SHORT: Record<string, string> = {
  eng: "en",
  fra: "fr",
  spa: "es",
  deu: "de",
  por: "pt",
  ita: "it",
  nld: "nl",
  ron: "ro",
  ces: "cs",
  swe: "sv",
  pol: "pl",
  hun: "hu",
  dan: "da",
  fin: "fi",
  tur: "tr",
};

export type LanguageDecision =
  | { kind: "english"; lang: "en" }
  | { kind: "translate"; lang: string };

/** Cheap Unicode script fast-path for obvious non-Latin languages. */
function detectScriptLanguage(text: string): string | null {
  if (/[\u4E00-\u9FFF\u3400-\u4DBF]/u.test(text)) return "zh";
  if (/[\u0400-\u04FF]/u.test(text)) return "ru";
  if (/[\u3040-\u30FF]/u.test(text)) return "ja";
  if (/[\uAC00-\uD7AF]/u.test(text)) return "ko";
  return null;
}

function toShortLang(francCode: string): string {
  if (francCode === "und") return "unknown";
  return FRANC_TO_SHORT[francCode] ?? francCode;
}

/**
 * CLD3/lingua-style decision policy on top of franc-min n-gram scores:
 * - high-confidence English → passthrough
 * - confident non-English Latin → translate
 * - low confidence / unknown → translate (fail-open for retrieval quality)
 */
export function resolveLanguage(text: string): LanguageDecision {
  const trimmed = text.trim();
  if (!trimmed) return { kind: "translate", lang: "unknown" };

  const scriptLang = detectScriptLanguage(trimmed);
  if (scriptLang) return { kind: "translate", lang: scriptLang };

  const [[top, topScore] = ["und", 0], [, secondScore] = ["und", 0]] = francAll(trimmed, {
    only: [...LATIN_CANDIDATES],
    minLength: 3,
  });
  const margin = topScore - secondScore;

  if (top === "eng" && topScore >= HIGH_CONFIDENCE_SCORE && margin >= MIN_WINNER_MARGIN) {
    return { kind: "english", lang: "en" };
  }

  if (top !== "und" && top !== "eng" && topScore >= HIGH_CONFIDENCE_SCORE) {
    return { kind: "translate", lang: toShortLang(top) };
  }

  return { kind: "translate", lang: top === "eng" ? "unknown" : toShortLang(top) };
}

export function detectLanguage(text: string): string {
  const decision = resolveLanguage(text);
  return decision.lang;
}

export function isLikelyEnglish(text: string): boolean {
  return resolveLanguage(text).kind === "english";
}
