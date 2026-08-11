import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  detectLanguage,
  ensureLanguageDetector,
  isLikelyEnglish,
  resolveLanguage,
  setLanguageDetector,
  type LanguageDetector,
} from "./lid.js";

function mockDetector(map: Record<string, string>): LanguageDetector {
  return {
    detect(text: string) {
      const key = text.trim();
      const lang = map[key] ?? "unknown";
      return { lang, confidence: lang === "unknown" ? 0 : 0.9 };
    },
  };
}

describe("language identification", () => {
  afterEach(() => {
    setLanguageDetector(null);
  });

  it("注入检测器：英语直通", () => {
    setLanguageDetector(mockDetector({ "How do I change the application language settings?": "en" }));
    const text = "How do I change the application language settings?";
    expect(isLikelyEnglish(text)).toBe(true);
    expect(resolveLanguage(text)).toEqual({ kind: "english", lang: "en" });
    expect(detectLanguage(text)).toBe("en");
  });

  it.each([
    ["fr", "Comment changer la langue de l'application ?"],
    ["es", "¿Cómo cambio el idioma de la aplicación?"],
    ["de", "Wie ändere ich die Sprache der Anwendung?"],
    ["pt", "Como alterar o idioma do aplicativo?"],
  ])("注入检测器：非英语 %s 不得直通", (lang, text) => {
    setLanguageDetector(mockDetector({ [text]: lang }));
    expect(isLikelyEnglish(text)).toBe(false);
    expect(resolveLanguage(text)).toMatchObject({ kind: "translate", lang });
    expect(detectLanguage(text)).toBe(lang);
  });

  it("中文脚本快路径（无注入时）", () => {
    const text = "你好，如何更改语言？";
    expect(isLikelyEnglish(text)).toBe(false);
    expect(resolveLanguage(text)).toEqual({ kind: "translate", lang: "zh" });
  });

  it("hello 不得标成 nl（Tongue 或注入 en）", async () => {
    setLanguageDetector(null);
    await ensureLanguageDetector();
    expect(detectLanguage("hello")).toBe("en");
    expect(isLikelyEnglish("hello")).toBe(true);
  });

  it("短英文 refund policy 直通", async () => {
    setLanguageDetector(null);
    await ensureLanguageDetector();
    expect(isLikelyEnglish("refund policy")).toBe(true);
  });
});

describe("Tongue integration smoke", () => {
  beforeEach(() => setLanguageDetector(null));
  afterEach(() => setLanguageDetector(null));

  it("loads Tongue and classifies longer English", async () => {
    await ensureLanguageDetector();
    expect(isLikelyEnglish("How do I change the application language settings?")).toBe(true);
  });
});
