import type { LlmClient } from "@themis/contracts";
import { describe, expect, it, vi } from "vitest";
import { createTranslator } from "./index.js";
import { maskForTranslation, unmaskAfterTranslation } from "./translate-mask.js";

describe("translate-mask", () => {
  it("masks URLs, placeholders, inline code, and glossary terms", () => {
    const { masked, entries } = maskForTranslation(
      "访问 https://docs.example.com/help 查看 `npm install` 与 {{product_name}}，了解 Themis 产品",
      ["Themis"],
    );
    expect(masked).not.toContain("https://");
    expect(masked).not.toContain("{{product_name}}");
    expect(masked).not.toContain("`npm install`");
    expect(masked).not.toContain("Themis");
    expect(entries).toHaveLength(4);
    expect(unmaskAfterTranslation(masked, entries)).toBe(
      "访问 https://docs.example.com/help 查看 `npm install` 与 {{product_name}}，了解 Themis 产品",
    );
  });

  it("keeps protected tokens through a mangling mock LLM", async () => {
    const input =
      "请访问 https://docs.example.com/help 了解 {{product_name}} 和 Themis 产品";
    const chat = vi.fn().mockImplementation(async (req: { messages: Array<{ role: string; content: string }> }) => {
      const user = req.messages.find((m) => m.role === "user")?.content ?? "";
      if (user.includes("https://") || user.includes("Themis") || user.includes("{{")) {
        return {
          text: "Please visit https://文档.example.com/帮助 to learn about {{产品名}} and 泰米斯 product",
          usage: { prompt_tokens: 1, completion_tokens: 1 },
          model: "mangle",
        };
      }
      return {
        text: `Please visit ⟦TM0⟧ to learn about ⟦TM1⟧ and ⟦TM2⟧ product`,
        usage: { prompt_tokens: 1, completion_tokens: 1 },
        model: "mangle",
      };
    });
    const translator = createTranslator({ chat, structured: vi.fn() } as unknown as LlmClient, {
      glossary: ["Themis"],
    });
    await expect(translator.toEnglish(input)).resolves.toEqual({
      text: "Please visit https://docs.example.com/help to learn about {{product_name}} and Themis product",
      sourceLang: "zh",
    });
    const sentUser = chat.mock.calls[0]?.[0]?.messages.find((m: { role: string }) => m.role === "user")?.content;
    expect(sentUser).not.toContain("https://");
    expect(sentUser).not.toContain("Themis");
  });
});
