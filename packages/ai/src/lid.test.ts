import { describe, expect, it } from "vitest";
import { detectLanguage, isLikelyEnglish, resolveLanguage } from "./lid.js";

describe("language identification", () => {
  it("高置信英语直通", () => {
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
  ])("非英语拉丁语 %s 不得直通为英语", (lang, text) => {
    expect(isLikelyEnglish(text)).toBe(false);
    expect(resolveLanguage(text)).toMatchObject({ kind: "translate", lang });
    expect(detectLanguage(text)).toBe(lang);
  });

  it("中文经脚本快路径识别并触发翻译", () => {
    const text = "你好，如何更改语言？";
    expect(isLikelyEnglish(text)).toBe(false);
    expect(resolveLanguage(text)).toEqual({ kind: "translate", lang: "zh" });
    expect(detectLanguage(text)).toBe("zh");
  });

  it("混合 CJK 与拉丁字母时优先脚本快路径", () => {
    const text = "Hello 你好 world";
    expect(isLikelyEnglish(text)).toBe(false);
    expect(detectLanguage(text)).toBe("zh");
  });

  it("低置信或模糊拉丁文本 fail-open 为翻译", () => {
    const text = "refund policy";
    expect(isLikelyEnglish(text)).toBe(false);
    expect(resolveLanguage(text).kind).toBe("translate");
  });
});
