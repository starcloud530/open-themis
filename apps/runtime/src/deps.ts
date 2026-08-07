import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type {
  GroupConfigResolver,
  ThemisConfig,
  ThemisDeps,
  KbPipeline,
  LlmClient,
  Memory,
  Store,
  Translator,
} from "@themis/contracts";
import { createEmbedClient, createLlmClient, createTranslator } from "@themis/ai";
import { createCsAgent } from "@themis/agent";
import { createGroupConfigResolver, createInMemoryGroupConfigResolver, type MutableGroupConfigResolver } from "@themis/core";
import { createGuard } from "@themis/guard";
import { createIntercept } from "@themis/intercept";
import { createInMemoryMemory, createMongoMemory } from "@themis/memory";
import { createKbPipeline, createRag, createRagStorage, type RagStorage } from "@themis/rag";
import { createMemoryStore, createMockCsModelClient } from "@themis/mocks";
import { createMongoStore } from "@themis/store";
import {
  createMemorySink,
  createMongoSink,
  createTracer,
  createTraceQuery,
  type TraceQuery,
  type TraceSink,
  type TraceSource,
} from "@themis/trace-record";
import { seedQaTemplates } from "./qa.js";

/** True for real directories and symlinks that resolve to directories (private mounts). */
function isGroupDirectory(assetsDir: string, name: string, dirent: { isDirectory(): boolean }): boolean {
  if (name.startsWith(".") || name.startsWith("_")) return false;
  if (dirent.isDirectory()) return true;
  try {
    return statSync(join(assetsDir, name)).isDirectory();
  } catch {
    return false;
  }
}

/** Discover group folders under assetsDir (e.g. G-themis). Default dogfood line when empty. */
export function discoverAssetGroups(assetsDir?: string): string[] {
  if (!assetsDir || !existsSync(assetsDir)) return ["G-themis"];
  const found = readdirSync(assetsDir, { withFileTypes: true })
    .filter((d) => isGroupDirectory(assetsDir, d.name, d))
    .map((d) => d.name)
    .sort();
  return found.length > 0 ? found : ["G-themis"];
}

export interface RuntimeOptions {
  /** 资产根目录（{assetsDir}/{groupId}/{config.yaml,qa.jsonl,kb/}）；不传则不种话术库、组配置全默认 */
  assetsDir?: string;
  /** 业务线；缺省时扫描 assetsDir 子目录，否则默认 G-themis */
  groups?: readonly string[];
  /** rag/zvec/ladybug 数据目录覆盖（评测用临时目录）；默认 config.storage.data_dir */
  dataDir?: string;
  /** 覆盖按组配置解析；缺省由 assetsDir 构建（无 assetsDir 时全部 defaultGroupConfig） */
  groupConfig?: GroupConfigResolver;
}

export interface ThemisRuntime {
  deps: ThemisDeps;
  store: Store;
  llm: LlmClient;
  kbPipeline: KbPipeline;
  ragStorage: RagStorage;
  traceQuery: TraceQuery;
  /** 进程内可写组配置（PUT /v1/group/config 与 intercept/guard 按组列表共用） */
  groupConfig: MutableGroupConfigResolver;
  shutdown(): Promise<void>;
}

/**
 * 阶段 2 真实依赖组装：所有模块都是 packages/ 的真实实现，
 * 只有 llm/embedding 按 config.provider 决定是否离线（默认 mock 可零外部依赖跑通）。
 *
 * LLM 增强位（router 分类兜底 / gate 灰区复核 / guard 复核 / intercept 判断）只在
 * 非 mock provider 时注入：mockLlm.structured 对必填字段 schema 必抛，注入只会产生无谓降级。
 */
export async function buildRealDeps(
  config: ThemisConfig,
  opts: RuntimeOptions = {},
): Promise<ThemisRuntime> {
  if (config.trace.langfuse_dual_write) {
    throw new Error(
      "config.trace.langfuse_dual_write=true but Langfuse dual-write sink is not implemented yet " +
        "(createLangfuseSink is a no-op placeholder). Set langfuse_dual_write: false or wait for phase-2.",
    );
  }

  const llm = createLlmClient(config.llm);
  const embed = createEmbedClient(config.embedding);
  const llmAssist = config.llm.provider === "mock" ? undefined : llm;
  // mock provider 下翻译必须直通：mock chat 会把 query 替换成 "MOCK reply to: ..."，
  // 一旦流入 router/rag 会污染整条链路（中文近义命中因此成为离线跑的已知能力缺口）
  const translator: Translator = llmAssist
    ? createTranslator(llm)
    : {
        async toEnglish(text) {
          return { text, sourceLang: "en" };
        },
        async translate(text) {
          return { text };
        },
      };

  // memory driver 用干净模板库（不带 mocks 的演示话术），mongo 走真实实现
  const store: Store =
    config.storage.driver === "memory"
      ? createMemoryStore([])
      : await createMongoStore(config.storage.mongo_uri);

  const groups = opts.groups ?? discoverAssetGroups(opts.assetsDir);
  if (opts.assetsDir) {
    await seedQaTemplates(store, opts.assetsDir, groups);
  }

  const dataDir = opts.dataDir ?? config.storage.data_dir;
  const ragStorage = createRagStorage({ dataDir, dimension: config.embedding.dimension });
  const rag = createRag({
    storage: ragStorage,
    embedClient: embed,
    docStore: store.docs,
    topK: config.rag.top_k,
    scoreThreshold: config.rag.score_threshold,
  });
  const kbPipeline = createKbPipeline({
    storage: ragStorage,
    translator,
    embedClient: embed,
    docStore: store.docs,
  });

  const sink: TraceSink & TraceSource =
    config.storage.driver === "mongo"
      ? createMongoSink({ uri: config.storage.mongo_uri })
      : createMemorySink();
  const tracer = createTracer({ sink, enabled: config.trace.enabled });
  const traceQuery = createTraceQuery(sink);

  const memory: Memory =
    config.storage.driver === "memory"
      ? createInMemoryMemory()
      : await createMongoMemory(config.storage.mongo_uri);

  const groupConfig: MutableGroupConfigResolver =
    (opts.groupConfig as MutableGroupConfigResolver | undefined) ??
    (opts.assetsDir
      ? createGroupConfigResolver({ assetsDir: opts.assetsDir, global: config })
      : createInMemoryGroupConfigResolver());
  const guard = createGuard({ groupConfig, llm: llmAssist });

  // 内层客服 Agent 节点：mock provider 注入启发式脚本客户端（离线可跑），
  // 真实 provider 由 metis-core 按 config.llm 创建 OpenAI 兼容 tool-calling 客户端
  const csAgent = createCsAgent({
    llm: config.llm,
    groupConfig,
    templates: store.templates,
    rag,
    guard,
    modelClient: config.llm.provider === "mock" ? createMockCsModelClient() : undefined,
    embedClient: embed,
  });

  const deps: ThemisDeps = {
    config,
    tracer,
    intercept: createIntercept({ groupConfig, llm: llmAssist }),
    translator,
    rag,
    llm,
    guard,
    store,
    csAgent,
    memory,
    groupConfig,
    embedClient: embed,
  };

  return {
    deps,
    store,
    llm,
    kbPipeline,
    ragStorage,
    traceQuery,
    groupConfig,
    async shutdown() {
      // 进程退出前释放 zvec/ladybug 文件锁与存储连接；trace sink 故障不阻塞退出
      await ragStorage.closeAll();
      await store.close();
      await memory.close();
      const closable = sink as { close?: () => Promise<void> };
      if (typeof closable.close === "function") await closable.close();
    },
  };
}

/**
 * Ingest markdown under assets/{groupId}/kb/*.md (Themis Helpdesk / demo lines).
 * Falls back to a tiny built-in G-themis blurb when assets are missing.
 */
export async function seedDemoKb(
  kb: KbPipeline,
  store: Store,
  assetsDir?: string,
): Promise<void> {
  const groups = discoverAssetGroups(assetsDir);
  let ingested = 0;
  if (assetsDir) {
    for (const groupId of groups) {
      const kbDir = join(assetsDir, groupId, "kb");
      if (!existsSync(kbDir)) continue;
      for (const name of readdirSync(kbDir).filter((f) => f.endsWith(".md")).sort()) {
        const title = name.replace(/\.md$/i, "");
        const content = readFileSync(join(kbDir, name), "utf8");
        const existing = await store.docs.list(groupId);
        if (existing.some((d) => d.title === title)) continue;
        await kb.ingest({ groupId, title, content });
        ingested++;
      }
    }
  }
  if (ingested > 0) return;

  const fallback = {
    groupId: "G-themis",
    title: "getting-started",
    content:
      "Themis Helpdesk: run `pnpm install`, set llm + embedding in `config.local.yaml`, copy `examples/G-themis` to `assets/G-themis`, then `pnpm demo` or open the web playground against `pnpm dev`.",
  };
  const existing = await store.docs.list(fallback.groupId);
  if (existing.some((d) => d.title === fallback.title)) return;
  await kb.ingest(fallback);
}
