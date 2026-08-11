import { defaultConfig, type LlmClient } from "@themis/contracts";
import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import { createEmbedClient, createLlmClient, createTranslator } from "./index.js";

const llmConfig = { ...defaultConfig.llm, provider: "openai" as const, base_url: "https://llm.test/v1", api_key: "key" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("@themis/ai", () => {
  it("透传 chat 并仅提取服务商 usage", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      json({ choices: [{ message: { content: "hello" } }], usage: { prompt_tokens: 12, completion_tokens: 3 }, model: "x" }),
    );
    const client = createLlmClient(llmConfig, { fetchImpl });
    await expect(client.chat({ messages: [{ role: "user", content: "hi" }], maxTokens: 12 })).resolves.toEqual({
      text: "hello",
      usage: { prompt_tokens: 12, completion_tokens: 3 },
      model: "x",
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://llm.test/v1/chat/completions",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("遇到 429 后指数退避并重试", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ error: "slow down" }, 429))
      .mockResolvedValueOnce(json({ choices: [{ message: { content: "ok" } }] }));
    const client = createLlmClient(llmConfig, { fetchImpl });
    await expect(client.chat({ messages: [] })).resolves.toMatchObject({ text: "ok" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("超时后抛出明确错误", async () => {
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }),
    );
    const client = createLlmClient(llmConfig, { fetchImpl, retries: 0, timeoutMs: 1 });
    await expect(client.chat({ messages: [] })).rejects.toThrow("timed out");
  });

  it("解析并校验 structured JSON", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      json({ choices: [{ message: { content: '{"action":"pass"}' } }], usage: { prompt_tokens: 1, completion_tokens: 2 } }),
    );
    const client = createLlmClient(llmConfig, { fetchImpl });
    await expect(
      client.structured({ messages: [], schema: z.object({ action: z.literal("pass") }), schemaName: "decision" }),
    ).resolves.toMatchObject({ data: { action: "pass" }, usage: { prompt_tokens: 1, completion_tokens: 2 } });
  });

  it("批量调用 OpenAI embeddings 接口", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: [{ embedding: [1, 2] }, { embedding: [3, 4] }] }));
    const embed = createEmbedClient(
      {
        ...defaultConfig.embedding,
        provider: "openai",
        model: "embed",
        dimension: 2,
        base_url: "https://embed.test/v1",
        api_key: "key",
      },
      { fetchImpl },
    );
    await expect(embed.embed(["one", "two"])).resolves.toEqual([[1, 2], [3, 4]]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://embed.test/v1/embeddings",
      expect.objectContaining({ method: "POST" }),
    );
    expect(JSON.parse((fetchImpl.mock.calls[0]?.[1] as RequestInit).body as string).input).toEqual(["one", "two"]);
  });

  it("批量调用 BytePlus 多模态 embedding 接口", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      json({
        data: [{ embedding: [0.1, 0.2] }, { embedding: [0.3, 0.4] }],
      }),
    );
    const embed = createEmbedClient({
      ...defaultConfig.embedding,
      provider: "byteplus",
      base_url: "https://ark.test/embeddings/multimodal",
      api_key: "key",
      model: "ep-test",
      dimension: 2,
    }, { fetchImpl });
    await expect(embed.embed(["alpha", "beta"])).resolves.toEqual([[0.1, 0.2], [0.3, 0.4]]);
    expect(JSON.parse((fetchImpl.mock.calls[0]?.[1] as RequestInit).body as string)).toMatchObject({
      model: "ep-test",
      dimensions: 2,
      input: [{ type: "text", text: "alpha" }, { type: "text", text: "beta" }],
    });
  });

  it("高置信英语直通且中文会触发翻译", async () => {
    const { setLanguageDetector } = await import("./lid.js");
    setLanguageDetector({
      detect(text) {
        if (text.includes("How do I")) return { lang: "en", confidence: 1 };
        if (/[\u4E00-\u9FFF]/u.test(text)) return { lang: "zh", confidence: 1 };
        return { lang: "unknown", confidence: 0 };
      },
    });
    const chat = vi.fn().mockResolvedValue({ text: "hello", usage: { prompt_tokens: 0, completion_tokens: 0 }, model: "test" });
    const translator = createTranslator({ chat, structured: vi.fn() } as unknown as LlmClient);
    await expect(translator.toEnglish("How do I change the application language settings?")).resolves.toEqual({
      text: "How do I change the application language settings?",
      sourceLang: "en",
    });
    expect(chat).not.toHaveBeenCalled();
    await expect(translator.toEnglish("你好")).resolves.toEqual({ text: "hello", sourceLang: "zh" });
    expect(chat).toHaveBeenCalledOnce();
    setLanguageDetector(null);
  });

  it("法语 query 不会英语直通", async () => {
    const { setLanguageDetector } = await import("./lid.js");
    setLanguageDetector({
      detect(text) {
        if (text.startsWith("Comment")) return { lang: "fr", confidence: 0.9 };
        return { lang: "en", confidence: 0.9 };
      },
    });
    const chat = vi.fn().mockResolvedValue({ text: "How to change language?", usage: { prompt_tokens: 0, completion_tokens: 0 }, model: "test" });
    const translator = createTranslator({ chat, structured: vi.fn() } as unknown as LlmClient);
    await expect(translator.toEnglish("Comment changer la langue de l'application ?")).resolves.toEqual({
      text: "How to change language?",
      sourceLang: "fr",
    });
    expect(chat).toHaveBeenCalledOnce();
    setLanguageDetector(null);
  });

  it("译文含 CJK 时回退原文（防 hello→你好）", async () => {
    const { setLanguageDetector } = await import("./lid.js");
    setLanguageDetector({
      detect(text) {
        if (text === "hello") return { lang: "nl", confidence: 0.5 };
        if (/[\u4E00-\u9FFF]/u.test(text)) return { lang: "zh", confidence: 1 };
        return { lang: "en", confidence: 0.9 };
      },
    });
    const chat = vi.fn().mockResolvedValue({ text: "你好", usage: { prompt_tokens: 0, completion_tokens: 0 }, model: "test" });
    const translator = createTranslator({ chat, structured: vi.fn() } as unknown as LlmClient);
    await expect(translator.toEnglish("hello")).resolves.toEqual({ text: "hello", sourceLang: "nl" });
    setLanguageDetector(null);
  });
});
