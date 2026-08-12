import type {
  ChatRequest,
  ChatResult,
  ThemisConfig,
  LlmClient,
  Translator,
} from "@themis/contracts";
import type { ZodType } from "zod";
import { createEmbedClient } from "./embed/create-embed-client.js";
import { endpoint, type ClientOptions } from "./shared.js";

export { createEmbedClient };
export type { ClientOptions };

type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

interface OpenAiChatResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
}

class RequestTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`LLM request timed out after ${timeoutMs}ms`);
    this.name = "RequestTimeoutError";
  }
}

class LlmHttpError extends Error {
  constructor(readonly status: number) {
    super(`LLM request failed: ${status}`);
    this.name = "LlmHttpError";
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/** Zod v3 没有稳定的 JSON Schema 导出，因此生成最小提示词 schema 以兼容所有 provider。 */
function zodPromptSchema(schema: unknown): string {
  const def = (schema as { _def?: Record<string, unknown> })._def;
  const typeName = String(def?.typeName ?? "unknown");
  if (typeName === "ZodObject") {
    const shapeFactory = def?.shape;
    const shape = typeof shapeFactory === "function"
      ? (shapeFactory() as Record<string, unknown>)
      : {};
    return `{ ${Object.entries(shape).map(([key, value]) => `"${key}": ${zodPromptSchema(value)}`).join(", ")} }`;
  }
  if (typeName === "ZodEnum") return `enum(${((def?.values as string[] | undefined) ?? []).join("|")})`;
  if (typeName === "ZodLiteral") return JSON.stringify(def?.value);
  if (typeName === "ZodArray") return `[${zodPromptSchema(def?.type)}]`;
  if (typeName === "ZodNumber") return "number";
  if (typeName === "ZodBoolean") return "boolean";
  return "string";
}

/** OpenAI 兼容调用；usage 只透传服务商响应，绝不在本地估算。 */
export function createLlmClient(
  config: ThemisConfig["llm"],
  options: ClientOptions = {},
): LlmClient {
  if (config.provider === "mock") {
    return {
      async chat(req) {
        const user = req.messages.filter((message) => message.role === "user").at(-1)?.content ?? "";
        return {
          text: `MOCK reply to: ${user}`,
          usage: { prompt_tokens: 42, completion_tokens: 17 },
          model: "mock-llm",
        };
      },
      async structured({ schema }) {
        return {
          data: schema.parse({}),
          usage: { prompt_tokens: 10, completion_tokens: 5 },
          model: "mock-llm",
        };
      },
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const baseUrl = options.baseUrl ?? config.base_url;
  const apiKey = options.apiKey ?? config.api_key;

  async function request(body: Record<string, unknown>): Promise<OpenAiChatResponse> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(endpoint(baseUrl, "/chat/completions"), {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!response.ok) {
          const error = new LlmHttpError(response.status);
          if (isRetryableStatus(response.status) && attempt < retries) {
            lastError = error;
            await sleep(100 * 2 ** attempt);
            continue;
          }
          throw error;
        }
        return (await response.json()) as OpenAiChatResponse;
      } catch (error) {
        if (isAbortError(error)) throw new RequestTimeoutError(timeoutMs);
        if (error instanceof LlmHttpError && !isRetryableStatus(error.status)) throw error;
        if (attempt < retries) {
          lastError = error;
          await sleep(100 * 2 ** attempt);
          continue;
        }
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError instanceof Error ? lastError : new Error("LLM request failed");
  }

  async function chat(req: ChatRequest, extra: Record<string, unknown> = {}): Promise<ChatResult> {
    const response = await request({
      model: req.model ?? config.model,
      messages: req.messages,
      ...(req.temperature === undefined ? {} : { temperature: req.temperature }),
      ...(req.maxTokens === undefined ? {} : { max_tokens: req.maxTokens }),
      ...extra,
    });
    return {
      text: response.choices?.[0]?.message?.content ?? "",
      usage: {
        prompt_tokens: response.usage?.prompt_tokens ?? 0,
        completion_tokens: response.usage?.completion_tokens ?? 0,
      },
      model: response.model ?? req.model ?? config.model,
    };
  }

  return {
    chat,
    async structured<T>(req: ChatRequest & { schema: ZodType<T>; schemaName: string }) {
      // 部分 OpenAI 兼容服务不支持 json_schema；json_object + 服务端校验兼容性更高。
      const result = await chat(
        {
          ...req,
          messages: [
            ...req.messages,
            {
              role: "system",
              content: `Return only a JSON object matching ${req.schemaName}: ${zodPromptSchema(req.schema)}.`,
            },
          ],
        },
        { response_format: { type: "json_object" } },
      );

      try {
        return { data: req.schema.parse(JSON.parse(result.text)), usage: result.usage, model: result.model };
      } catch {
        // 结构化输出偶发截断或格式错误时只额外请求一次。
        const retry = await chat(
          {
            ...req,
            messages: [
              ...req.messages,
              {
                role: "system",
                content: `Return valid JSON only, matching ${req.schemaName}: ${zodPromptSchema(req.schema)}.`,
              },
            ],
          },
          { response_format: { type: "json_object" } },
        );
        return {
          data: req.schema.parse(JSON.parse(retry.text)),
          usage: retry.usage,
          model: retry.model,
        };
      }
    },
  };
}

import {
  detectLanguage,
  ensureLanguageDetector,
  isLikelyEnglish,
  isNonEnglishText,
} from "./lid.js";
import { maskForTranslation, unmaskAfterTranslation } from "./translate-mask.js";

export {
  detectLanguage,
  ensureLanguageDetector,
  getLanguageDetector,
  isLikelyEnglish,
  isNonEnglishText,
  resolveLanguage,
  setLanguageDetector,
} from "./lid.js";
export type { LanguageDecision, LanguageDetectResult, LanguageDetector } from "./lid.js";
export { maskForTranslation, unmaskAfterTranslation } from "./translate-mask.js";
export type { MaskEntry, MaskResult } from "./translate-mask.js";

export interface TranslatorOptions {
  /** Product/glossary terms to keep verbatim through translation. */
  glossary?: string[];
}

export function createTranslator(llm: LlmClient, options: TranslatorOptions = {}): Translator {
  const glossary = options.glossary ?? [];

  async function translate(text: string, targetLang: string): Promise<{ text: string }> {
    const { masked, entries } = maskForTranslation(text, glossary);
    const result = await llm.chat({
      messages: [
        { role: "system", content: `Translate the user text into ${targetLang}. Return only the translation.` },
        { role: "user", content: masked },
      ],
      temperature: 0,
    });
    return { text: unmaskAfterTranslation(result.text, entries) };
  }

  return {
    async toEnglish(text) {
      await ensureLanguageDetector();
      if (isLikelyEnglish(text)) return { text, sourceLang: "en" };
      const sourceLang = detectLanguage(text);
      const translated = await translate(text, "English");
      // Reject polluted translations (e.g. hello→你好): keep original as recall query
      if (isNonEnglishText(translated.text)) {
        return { text, sourceLang };
      }
      return { text: translated.text, sourceLang };
    },
    translate,
  };
}
