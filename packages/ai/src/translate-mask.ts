export interface MaskEntry {
  token: string;
  original: string;
}

export interface MaskResult {
  masked: string;
  entries: MaskEntry[];
}

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/gi;
const FENCED_CODE_PATTERN = /```[\s\S]*?```/g;
const INLINE_CODE_PATTERN = /`[^`\n]+`/g;
const PLACEHOLDER_PATTERN = /\{\{[^}]+\}\}/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function nextToken(index: number): string {
  return `⟦TM${index}⟧`;
}

/** Mask URLs, code spans, {{placeholders}}, and optional glossary terms before LLM translate. */
export function maskForTranslation(text: string, glossary: string[] = []): MaskResult {
  const entries: MaskEntry[] = [];

  function maskPattern(pattern: RegExp, source: string): string {
    return source.replace(pattern, (match) => {
      const token = nextToken(entries.length);
      entries.push({ token, original: match });
      return token;
    });
  }

  let masked = text;
  masked = maskPattern(FENCED_CODE_PATTERN, masked);
  masked = maskPattern(URL_PATTERN, masked);
  masked = maskPattern(INLINE_CODE_PATTERN, masked);
  masked = maskPattern(PLACEHOLDER_PATTERN, masked);

  const sortedGlossary = [...glossary].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const term of sortedGlossary) {
    const regex = new RegExp(escapeRegExp(term), "gi");
    masked = masked.replace(regex, (match) => {
      const token = nextToken(entries.length);
      entries.push({ token, original: match });
      return token;
    });
  }

  return { masked, entries };
}

/** Restore masked tokens after LLM translate. */
export function unmaskAfterTranslation(text: string, entries: MaskEntry[]): string {
  let result = text;
  for (const { token, original } of entries) {
    result = result.split(token).join(original);
  }
  return result;
}
