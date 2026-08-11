import type { ThemisConfig, Store } from "@themis/contracts";
import { createMemoryStore } from "@themis/mocks";
import { createMongoStore } from "./mongo.js";

export { createMongoStore } from "./mongo.js";
export { searchTemplatesByKeywords } from "./keyword-search.js";
export {
  MySqlDocStore,
  MySqlSessionStore,
  MySqlStore,
  MySqlTemplateStore,
} from "./mysql.js";

export async function createStore(config: ThemisConfig): Promise<Store> {
  if (config.storage.driver === "memory") {
    return createMemoryStore();
  }
  return createMongoStore(config.storage.mongo_uri);
}
