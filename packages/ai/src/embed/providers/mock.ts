import type { EmbedClient, ThemisConfig } from "@themis/contracts";
import type { ClientOptions } from "../../shared.js";
import type { EmbedProviderFactory } from "../types.js";

function mockEmbedding(text: string, dimension: number): number[] {
  const vector = new Array<number>(dimension).fill(0);
  for (let i = 0; i < text.length; i += 1) {
    vector[i % dimension] = (vector[i % dimension]! + text.charCodeAt(i)) % 97;
  }
  const norm = Math.hypot(...vector) || 1;
  return vector.map((value) => value / norm);
}

export const createMockEmbedProvider: EmbedProviderFactory = (
  config: ThemisConfig["embedding"],
): EmbedClient => ({
  dimension: config.dimension,
  async embed(texts) {
    return texts.map((text) => mockEmbedding(text, config.dimension));
  },
});
