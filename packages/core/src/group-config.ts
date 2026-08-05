import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import {
  groupConfigSchema,
  type GroupConfig,
  type GroupConfigResolver,
  type ThemisConfig,
} from "@themis/contracts";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 递归合并：对象逐键深合并，数组与标量整体覆盖 */
export function deepMerge(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const prev = out[key];
    out[key] = isPlainObject(prev) && isPlainObject(value) ? deepMerge(prev, value) : value;
  }
  return out;
}

/**
 * 按组生效配置：effective = deepMerge(全局 config.yaml 相关段, assets/{groupId}/config.yaml)。
 * 组文件缺失时退化为全局默认；结果带缓存（配置变更需重启进程）。
 */
export function createGroupConfigResolver(opts: {
  assetsDir: string;
  global: ThemisConfig;
}): GroupConfigResolver {
  const cache = new Map<string, GroupConfig>();
  return (groupId) => {
    const hit = cache.get(groupId);
    if (hit) return hit;

    const globalBase: Record<string, unknown> = {
      meta: { group_id: groupId },
      rag: opts.global.rag,
      guard: opts.global.guard,
      conversation: opts.global.conversation,
    };
    const file = join(opts.assetsDir, groupId, "config.yaml");
    const groupRaw = existsSync(file)
      ? ((parse(readFileSync(file, "utf8")) ?? {}) as Record<string, unknown>)
      : {};
    const parsed = groupConfigSchema.parse(deepMerge(globalBase, groupRaw));
    cache.set(groupId, parsed);
    return parsed;
  };
}
