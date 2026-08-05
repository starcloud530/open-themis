import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import {
  defaultGroupConfig,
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

/** 进程内可写组配置解析器：GET 走 resolve，PUT 走 upsert（不落盘，重启丢失） */
export type MutableGroupConfigResolver = GroupConfigResolver & {
  upsert(groupId: string, config: GroupConfig): GroupConfig;
};

/**
 * 按组生效配置：effective = deepMerge(全局 config.yaml 相关段, assets/{groupId}/config.yaml)。
 * 组文件缺失时退化为全局默认；结果带缓存。`upsert` 仅更新进程内缓存，不写 assets/。
 */
export function createGroupConfigResolver(opts: {
  assetsDir: string;
  global: ThemisConfig;
}): MutableGroupConfigResolver {
  const cache = new Map<string, GroupConfig>();

  function resolve(groupId: string): GroupConfig {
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
  }

  function upsert(groupId: string, config: GroupConfig): GroupConfig {
    const parsed = groupConfigSchema.parse({
      ...config,
      meta: { ...config.meta, group_id: groupId },
    });
    cache.set(groupId, parsed);
    return parsed;
  }

  const resolver = resolve as MutableGroupConfigResolver;
  resolver.upsert = upsert;
  return resolver;
}

/** 无 assets 目录时的纯内存组配置（评测/测试用） */
export function createInMemoryGroupConfigResolver(
  seed: GroupConfig = defaultGroupConfig,
): MutableGroupConfigResolver {
  const cache = new Map<string, GroupConfig>();

  function resolve(groupId: string): GroupConfig {
    if (!cache.has(groupId)) {
      cache.set(
        groupId,
        groupConfigSchema.parse({
          ...seed,
          meta: { ...seed.meta, group_id: groupId },
        }),
      );
    }
    return cache.get(groupId)!;
  }

  function upsert(groupId: string, config: GroupConfig): GroupConfig {
    const parsed = groupConfigSchema.parse({
      ...config,
      meta: { ...config.meta, group_id: groupId },
    });
    cache.set(groupId, parsed);
    return parsed;
  }

  const resolver = resolve as MutableGroupConfigResolver;
  resolver.upsert = upsert;
  return resolver;
}
