import type { EmbedClient, ThemisConfig } from "@themis/contracts";
import { resolveCredential, type ClientOptions } from "../../shared.js";
import type { EmbedProviderFactory } from "../types.js";

const DEFAULT_BASE_URL = "https://ark.ap-southeast.bytepluses.com/api/v3/embeddings/multimodal";

function extractEmbeddings(result: unknown): number[][] {
  const embeddings: number[][] = [];
  if (!result || typeof result !== "object" || !("data" in result)) return embeddings;

  const { data } = result as { data?: unknown };
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    if ("embedding" in data && Array.isArray((data as { embedding?: number[] }).embedding)) {
      embeddings.push((data as { embedding: number[] }).embedding);
    } else if ("data" in data && Array.isArray((data as { data?: unknown[] }).data)) {
      for (const item of (data as { data: unknown[] }).data) {
        if (item && typeof item === "object" && "embedding" in item) {
          embeddings.push((item as { embedding: number[] }).embedding);
        }
      }
    }
  } else if (Array.isArray(data)) {
    for (const item of data) {
      if (item && typeof item === "object" && "embedding" in item) {
        embeddings.push((item as { embedding: number[] }).embedding);
      }
    }
  }
  return embeddings;
}

export const createByteplusEmbedProvider: EmbedProviderFactory = (
  config: ThemisConfig["embedding"],
  options: ClientOptions = {},
): EmbedClient => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = resolveCredential(
    config.base_url,
    options.baseUrl,
    ["THEMIS_EMBED_BASE_URL"],
    DEFAULT_BASE_URL,
  );
  const apiKey = resolveCredential(config.api_key, options.apiKey, ["THEMIS_EMBED_API_KEY", "THEMIS_LLM_API_KEY"]);
  if (!apiKey) throw new Error("BytePlus embedding requires api_key in config.embedding or config.llm");

  return {
    dimension: config.dimension,
    async embed(texts) {
      if (texts.length === 0) return [];

      const body: Record<string, unknown> = {
        model: config.model,
        input: texts.map((text) => ({ type: "text", text })),
      };
      if (config.dimension > 0) body.dimensions = config.dimension;

      const response = await fetchImpl(baseUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });

      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          result && typeof result === "object" && "error" in result
            ? String((result as { error?: { message?: string } }).error?.message ?? response.status)
            : String(response.status);
        throw new Error(`BytePlus embedding request failed: ${message}`);
      }

      const embeddings = extractEmbeddings(result);
      if (embeddings.length === texts.length) return embeddings;

      // 部分多模态接口一次只返回单向量：逐条请求保证 batch 语义一致
      if (texts.length === 1) {
        throw new Error("BytePlus embedding response did not contain a vector");
      }

      const rows: number[][] = [];
      for (const text of texts) {
        const single = await fetchImpl(baseUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            input: [{ type: "text", text }],
            ...(config.dimension > 0 ? { dimensions: config.dimension } : {}),
          }),
        });
        const singleResult: unknown = await single.json();
        if (!single.ok) {
          throw new Error(`BytePlus embedding request failed: ${single.status}`);
        }
        const [vector] = extractEmbeddings(singleResult);
        if (!vector) throw new Error("BytePlus embedding response did not contain a vector");
        rows.push(vector);
      }
      return rows;
    },
  };
};
