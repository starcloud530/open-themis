/**
 * Short-text language ID via Tongue (@desert-ant-labs/tongue).
 * Injectable override keeps unit tests free of model I/O; Tongue stays as default once loaded.
 */

export type LanguageDecision =
  | { kind: "english"; lang: "en" }
  | { kind: "translate"; lang: string };

export interface LanguageDetectResult {
  lang: string;
  confidence: number;
}

export interface LanguageDetector {
  detect(text: string): LanguageDetectResult;
}

/** Test override; `null` / clear via setLanguageDetector(null) removes override only. */
let override: LanguageDetector | undefined;
let defaultDetector: LanguageDetector | null = null;
let tongueLoadPromise: Promise<LanguageDetector> | null = null;

/** Test / host override. Pass null to clear the override (Tongue default remains if loaded). */
export function setLanguageDetector(detector: LanguageDetector | null): void {
  override = detector ?? undefined;
}

export function getLanguageDetector(): LanguageDetector | null {
  return override ?? defaultDetector;
}

async function loadTongueDetector(): Promise<LanguageDetector> {
  const { Tongue } = await import("@desert-ant-labs/tongue");
  const tongue = await Tongue.load();
  return {
    detect(text: string): LanguageDetectResult {
      const trimmed = text.trim();
      if (!trimmed) return { lang: "unknown", confidence: 0 };
      const d = tongue.detect(trimmed);
      const lang = d.language ?? "unknown";
      const top = d.candidates?.[0]?.probability ?? 0;
      return { lang, confidence: top };
    },
  };
}

/** Ensure default Tongue detector is ready (honors override if set). */
export async function ensureLanguageDetector(): Promise<LanguageDetector> {
  if (override) return override;
  if (!defaultDetector) {
    if (!tongueLoadPromise) tongueLoadPromise = loadTongueDetector();
    defaultDetector = await tongueLoadPromise;
  }
  return override ?? defaultDetector;
}

const scriptFallback: LanguageDetector = {
  detect(text: string): LanguageDetectResult {
    const t = text.trim();
    if (!t) return { lang: "unknown", confidence: 0 };
    if (/[\u4E00-\u9FFF\u3400-\u4DBF]/u.test(t)) return { lang: "zh", confidence: 1 };
    if (/[\u0400-\u04FF]/u.test(t)) return { lang: "ru", confidence: 1 };
    if (/[\u3040-\u30FF]/u.test(t)) return { lang: "ja", confidence: 1 };
    if (/[\uAC00-\uD7AF]/u.test(t)) return { lang: "ko", confidence: 1 };
    return { lang: "unknown", confidence: 0 };
  },
};

function activeDetector(): LanguageDetector {
  return override ?? defaultDetector ?? scriptFallback;
}

export function resolveLanguage(text: string): LanguageDecision {
  const trimmed = text.trim();
  if (!trimmed) return { kind: "translate", lang: "unknown" };
  const { lang } = activeDetector().detect(trimmed);
  if (lang === "en") return { kind: "english", lang: "en" };
  return { kind: "translate", lang: lang || "unknown" };
}

export function detectLanguage(text: string): string {
  return resolveLanguage(text).lang;
}

export function isLikelyEnglish(text: string): boolean {
  return resolveLanguage(text).kind === "english";
}

/**
 * True when a translation is clearly still not English (CJK / other non-Latin scripts).
 * Used to reject polluted LLM translations (e.g. hello→你好) without re-LID flakiness on short Latin.
 */
export function isNonEnglishText(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  return /[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]/u.test(t);
}
