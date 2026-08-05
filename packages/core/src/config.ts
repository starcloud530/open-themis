import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { themisConfigSchema, type ThemisConfig } from "@themis/contracts";

/**
 * 加载配置：显式路径 > THEMIS_CONFIG 环境变量 > {rootDir}/config.local.yaml（含密钥，gitignore）
 * > {rootDir}/config.yaml > 全默认。
 * rootDir 缺省为 cwd；apps 入口应传仓库根（pnpm --filter 的 cwd 是包目录，直接相对找不到）。
 * THEMIS_LLM_API_KEY / THEMIS_LLM_BASE_URL / THEMIS_LLM_MODEL 环境变量覆盖敏感项。
 */
export function loadConfig(path?: string, rootDir: string = process.cwd()): ThemisConfig {
  const local = join(rootDir, "config.local.yaml");
  const candidate =
    path ?? process.env.THEMIS_CONFIG ?? (existsSync(local) ? local : join(rootDir, "config.yaml"));
  const raw = existsSync(candidate) ? (parse(readFileSync(candidate, "utf8")) ?? {}) : {};
  const config = themisConfigSchema.parse(raw);

  if (process.env.THEMIS_LLM_API_KEY) config.llm.api_key = process.env.THEMIS_LLM_API_KEY;
  if (process.env.THEMIS_LLM_BASE_URL) config.llm.base_url = process.env.THEMIS_LLM_BASE_URL;
  if (process.env.THEMIS_LLM_MODEL) config.llm.model = process.env.THEMIS_LLM_MODEL;

  if (process.env.THEMIS_EMBED_API_KEY) config.embedding.api_key = process.env.THEMIS_EMBED_API_KEY;
  if (process.env.THEMIS_EMBED_BASE_URL) config.embedding.base_url = process.env.THEMIS_EMBED_BASE_URL;
  if (process.env.THEMIS_EMBED_MODEL) config.embedding.model = process.env.THEMIS_EMBED_MODEL;
  // 未单独配置 embedding 密钥时复用 LLM 密钥（BytePlus 等同账号常见场景）
  if (!config.embedding.api_key && config.llm.api_key) config.embedding.api_key = config.llm.api_key;

  return config;
}
