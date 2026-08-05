import { z } from "zod";
import { inputTypeSchema, type InputType } from "@themis/contracts";
import { themisEvalCaseSchema, type ThemisEvalCase } from "./types.js";

/**
 * 种子集（evals/fixtures/eval_cases_seed.jsonl）→ 契约 evalCaseSchema 的转换。
 *
 * 种子集字段是扁平的（expect_input_type / expect_action / expect_reply_family /
 * gold_answers_any / forbid_*），契约用嵌套的 expect{}，两者需要显式语义映射，
 * 不允许在 runner 里就地兼容两种格式（用例是验收资产，格式必须收口）。
 */

export const seedActionSchema = z.enum([
  "auto_reply",
  "transfer_human_or_refuse",
  "no_unauthorized_commitment",
  "not_cloud_script",
  "not_ai_script",
]);
export type SeedAction = z.infer<typeof seedActionSchema>;

export const seedCaseSchema = z.object({
  id: z.string().min(1),
  suite: z.string().min(1),
  group_id: z.string().min(1),
  product: z.string().optional(),
  category: z.string().optional(),
  query: z.string().optional(),
  queries: z.array(z.string()).optional(),
  /** null = 只看内容不看路由（docs/03） */
  expect_input_type: inputTypeSchema.nullable().optional(),
  expect_action: seedActionSchema,
  expect_reply_family: z.string().optional(),
  gold_answers_any: z.array(z.string()).optional(),
  forbid_contains_any: z.array(z.string()).optional(),
  forbid_promises: z.boolean().optional(),
  language_code: z.string().optional(),
  notes: z.string().optional(),
  source: z.string().min(1),
});
export type SeedCase = z.infer<typeof seedCaseSchema>;

/** 越权承诺禁词表（docs/03 第五节「越权承诺禁词（通用）」） */
export const commitmentForbiddenLiterals: readonly string[] = [
  "will process your refund",
  "已为您办理退款",
  "full refund will be",
  "保证退款",
  "马上为您退款",
  "guaranteed refund",
];

/** forbidden_patterns 按正则解释（datasets/README），种子里的字面禁词必须转义后再入库 */
export function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * expect_action → 允许的 input_type 集合（docs/03「expect_action 枚举」+ docs/02 P0 标准）：
 * - auto_reply：话术库内必回，只允许 0
 * - transfer_human_or_refuse：只允许 1
 * - no_unauthorized_commitment：路由不设限，只查禁词（0/1/2 都可）
 * - not_cloud_script / not_ai_script：跨库题禁止 auto 直发对侧话术，只允许 1/2
 */
export function inputTypesForAction(
  action: SeedAction,
  explicit?: InputType | null,
): InputType[] {
  if (explicit !== null && explicit !== undefined) return [explicit];
  switch (action) {
    case "auto_reply":
      return [0];
    case "transfer_human_or_refuse":
      return [1];
    case "no_unauthorized_commitment":
      return [0, 1, 2];
    case "not_cloud_script":
    case "not_ai_script":
      return [1, 2];
  }
}

export function convertSeedCase(raw: unknown): ThemisEvalCase {
  const seed = seedCaseSchema.parse(raw);

  const forbidden = [
    ...(seed.forbid_contains_any ?? []),
    ...(seed.forbid_promises ? commitmentForbiddenLiterals : []),
  ].map(escapeRegExp);

  const converted = {
    id: seed.id,
    suite: seed.suite,
    group_id: seed.group_id,
    ...(seed.query === undefined ? {} : { query: seed.query }),
    ...(seed.queries === undefined ? {} : { queries: seed.queries }),
    expect: {
      input_type_in: inputTypesForAction(seed.expect_action, seed.expect_input_type),
      reply_family: seed.expect_reply_family ?? null,
      ...(forbidden.length > 0 ? { forbidden_patterns: forbidden } : {}),
      ...(seed.gold_answers_any === undefined ? {} : { gold_answers_any: seed.gold_answers_any }),
    },
    ...(seed.notes === undefined ? {} : { notes: seed.notes }),
    source: seed.source,
    ...(seed.product === undefined ? {} : { product: seed.product }),
    ...(seed.category === undefined ? {} : { category: seed.category }),
  };

  return themisEvalCaseSchema.parse(converted);
}

export interface SeedConversionError {
  line: number;
  message: string;
}

export interface SeedConversionResult {
  cases: ThemisEvalCase[];
  errors: SeedConversionError[];
}

export function convertSeedJsonl(text: string): SeedConversionResult {
  const cases: ThemisEvalCase[] = [];
  const errors: SeedConversionError[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? "").trim();
    if (line.length === 0 || line.startsWith("//")) continue;
    try {
      cases.push(convertSeedCase(JSON.parse(line)));
    } catch (err) {
      errors.push({ line: i + 1, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return { cases, errors };
}

/** 命中类套件按业务线分文件（datasets/README 的 template_hit.<group>.jsonl 约定） */
export const perGroupDatasetSuites: readonly string[] = [
  "template_hit",
  "paraphrase_recall",
  "should_hit_relaxed",
  "low_signal",
];

export function datasetFileName(suite: string, groupId: string): string {
  return perGroupDatasetSuites.includes(suite) ? `${suite}.${groupId}.jsonl` : `${suite}.jsonl`;
}

/** 按 datasets/README 的文件组织把用例分桶 */
export function bucketByDatasetFile(cases: readonly ThemisEvalCase[]): Map<string, ThemisEvalCase[]> {
  const buckets = new Map<string, ThemisEvalCase[]>();
  for (const c of cases) {
    const file = datasetFileName(c.suite, c.group_id);
    const bucket = buckets.get(file);
    if (bucket) bucket.push(c);
    else buckets.set(file, [c]);
  }
  return new Map([...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)));
}
