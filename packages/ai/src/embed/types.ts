import type { EmbedClient, ThemisConfig } from "@themis/contracts";
import type { ClientOptions } from "../shared.js";

/** Provider 工厂：各后端实现此签名，由 registry 统一装配为 EmbedClient。 */
export type EmbedProviderFactory = (
  config: ThemisConfig["embedding"],
  options: ClientOptions,
) => EmbedClient;
