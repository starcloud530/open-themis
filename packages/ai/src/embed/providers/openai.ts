import type { EmbedClient, ThemisConfig } from "@themis/contracts";
import { endpoint, resolveCredential, type ClientOptions } from "../../shared.js";
import type { EmbedProviderFactory } from "../types.js";

export const createOpenAiEmbedProvider: EmbedProviderFactory = (
  config: ThemisConfig["embedding"],
  options: ClientOptions = {},
): EmbedClient => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = resolveCredential(
    config.base_url,
    options.baseUrl,
    ["THEMIS_EMBED_BASE_URL", "THEMIS_LLM_BASE_URL"],
    "https://api.openai.com/v1",
  );
  const apiKey = resolveCredential(config.api_key, options.apiKey, ["THEMIS_EMBED_API_KEY", "THEMIS_LLM_API_KEY"]);

  return {
    dimension: config.dimension,
    async embed(texts) {
      const response = await fetchImpl(endpoint(baseUrl, "/embeddings"), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: config.model,
          input: texts,
          dimensions: config.dimension,
        }),
      });
      if (!response.ok) throw new Error(`Embedding request failed: ${response.status}`);
      const data = (await response.json()) as { data?: Array<{ embedding?: number[] }> };
      return (data.data ?? []).map((item) => item.embedding ?? []);
    },
  };
};
