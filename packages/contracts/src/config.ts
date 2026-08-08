import { z } from "zod";

/** Embedding backend identifiers; extend the @themis/ai registry when adding a provider. */
export const EMBEDDING_PROVIDERS = ["mock", "openai", "byteplus"] as const;
export type EmbeddingProviderName = (typeof EMBEDDING_PROVIDERS)[number];

/** All thresholds live in config; threshold changes must pass `pnpm eval:p0` before release. */
export const themisConfigSchema = z.object({
  server: z
    .object({
      port: z.number().int().default(8080),
    })
    .default({}),
  llm: z
    .object({
      provider: z.enum(["openai", "anthropic", "ollama", "oneapi", "mock"]).default("mock"),
      base_url: z.string().default(""),
      api_key: z.string().default(""),
      model: z.string().default("gpt-4o-mini"),
    })
    .default({}),
  embedding: z
    .object({
      provider: z.enum(EMBEDDING_PROVIDERS).default("mock"),
      base_url: z.string().default(""),
      api_key: z.string().default(""),
      model: z.string().default("text-embedding-3-small"),
      dimension: z.number().int().default(1536),
    })
    .default({}),
  storage: z
    .object({
      /** Mongo is the primary store; driver=memory is for tests/evals */
      driver: z.enum(["mongo", "memory"]).default("memory"),
      mongo_uri: z.string().default("mongodb://localhost:27017/themis"),
      /** Directory for zvec / ladybug embedded database files */
      data_dir: z.string().default("./data"),
    })
    .default({}),
  conversation: z
    .object({
      merge_window_seconds: z.number().default(8),
      human_takeover_mutes_ai: z.boolean().default(true),
    })
    .default({}),
  rag: z
    .object({
      top_k: z.number().int().default(5),
      /** Recall hits below this score are dropped (easy-rag style threshold filtering) */
      score_threshold: z.number().default(0.35),
    })
    .default({}),
  guard: z
    .object({
      forbid_commitments: z.boolean().default(true),
      blacklist: z.array(z.string()).default([]),
    })
    .default({}),
  trace: z
    .object({
      enabled: z.boolean().default(true),
      langfuse_dual_write: z.boolean().default(false),
    })
    .default({}),
});

export type ThemisConfig = z.infer<typeof themisConfigSchema>;

export const defaultConfig: ThemisConfig = themisConfigSchema.parse({});

// ---------------------------------------------------------------------------
// v1.2: per-business-line group config (assets/{groupId}/config.yaml)
// effective = deepMerge(global config.yaml, group config), see loadGroupConfig
// ---------------------------------------------------------------------------

/** Component toggles: disabled components are skipped in the outer flow (trace records `skipped`) */
export const componentTogglesSchema = z
  .object({
    translate: z.boolean().default(true),
    intercept: z.boolean().default(true),
    guard: z.boolean().default(true),
  })
  .default({});

export const agentGateConfigSchema = z
  .object({
    /** Max run restarts when the hard gate fails (excludes the first run) */
    max_retries: z.number().int().min(0).default(2),
    /** submit_reply must carry evidence, otherwise REJECTED at the tool layer */
    require_evidence: z.boolean().default(true),
  })
  .default({});

export const agentConfigSchema = z
  .object({
    /** Overrides global llm.model; falls back to global when unset */
    model: z.string().optional(),
    /** Max tool-calling iterations per run */
    max_iterations: z.number().int().min(1).default(6),
    /**
     * Harness tool package names (assembled by name via collectTools).
     * Open-source known packages: see `OPEN_TOOL_PACKAGES` / `knownOpenToolPackages()`.
     * Default omits `image2text` (opt-in). submit_reply is always mounted and must not be listed here.
     */
    tools: z.array(z.string()).default(["templates", "kb", "escalate"]),
    /** Business-domain instructions appended after the global system prompt */
    system_prompt_suffix: z.string().default(""),
    gate: agentGateConfigSchema,
  })
  .default({});

export const groupInterceptConfigSchema = z
  .object({
    blacklist: z.array(z.string()).default([]),
    whitelist: z.array(z.string()).default([]),
    /** Match = transfer to human (rule layer, takes precedence over LLM) */
    to_human_patterns: z.array(z.string()).default([]),
  })
  .default({});

export const groupConfigSchema = z.object({
  meta: z
    .object({
      group_id: z.string().default(""),
      name: z.string().default(""),
      locale: z.string().default("en"),
    })
    .default({}),
  components: componentTogglesSchema,
  agent: agentConfigSchema,
  intercept: groupInterceptConfigSchema,
  rag: z
    .object({
      top_k: z.number().int().min(1).default(5),
      /** Similarity threshold in [0, 1]; hits below are dropped (aligned with Settings form) */
      score_threshold: z.number().min(0).max(1).default(0.35),
    })
    .default({}),
  guard: z
    .object({
      forbid_commitments: z.boolean().default(true),
      blacklist: z.array(z.string()).default([]),
    })
    .default({}),
  conversation: z
    .object({
      merge_window_seconds: z.number().min(0).default(8),
      human_takeover_mutes_ai: z.boolean().default(true),
    })
    .default({}),
});
export type GroupConfig = z.infer<typeof groupConfigSchema>;

export const defaultGroupConfig: GroupConfig = groupConfigSchema.parse({});
