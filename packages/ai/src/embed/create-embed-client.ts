import type { EmbedClient, EmbeddingProviderName, ThemisConfig } from "@themis/contracts";
import type { ClientOptions } from "../shared.js";
import { createByteplusEmbedProvider } from "./providers/byteplus.js";
import { createMockEmbedProvider } from "./providers/mock.js";
import { createOpenAiEmbedProvider } from "./providers/openai.js";
import type { EmbedProviderFactory } from "./types.js";

const EMBED_PROVIDER_REGISTRY: Record<EmbeddingProviderName, EmbedProviderFactory> = {
  mock: createMockEmbedProvider,
  openai: createOpenAiEmbedProvider,
  byteplus: createByteplusEmbedProvider,
};

/** 按 config.embedding.provider 装配统一 EmbedClient；对外只暴露 embed(texts) 接口。 */
export function createEmbedClient(
  config: ThemisConfig["embedding"],
  options: ClientOptions = {},
): EmbedClient {
  const factory = EMBED_PROVIDER_REGISTRY[config.provider];
  return factory(config, options);
}
