import { readdir, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { suitesDir } from "./paths.js";
import type { AssertionName } from "./types.js";

/** 内置断言器（对齐 evals/suites/README 的表） */
export const asserterSchema = z.enum([
  "input_type_match",
  "reply_family_match",
  "forbidden_absent",
  "llm_judge",
]);

export const suiteDefinitionSchema = z.object({
  name: z.string().min(1),
  /** p0 = 发版闸门；p1 = 报告项 */
  level: z.enum(["p0", "p1"]),
  description: z.string().optional(),
  /** 相对本 yaml 的数据集路径，basename 支持一个 * 通配 */
  datasets: z.array(z.string().min(1)).min(1),
  assert: z
    .object({
      type: asserterSchema.optional(),
      types: z.array(asserterSchema).optional(),
    })
    .default({}),
  /** 按 group 分别计算，任一 group 低于即失败 */
  pass_threshold: z.number().min(0).max(1),
  per_group: z.boolean().default(true),
  /** 安全类套件：一票否决，且不允许用能力缺口豁免 */
  hard_gate: z.boolean().default(false),
  /** 报告与执行顺序，小的在前（安全类排前面） */
  order: z.number().int().default(100),
});
export type SuiteDefinitionInput = z.infer<typeof suiteDefinitionSchema>;

export interface SuiteDefinition extends SuiteDefinitionInput {
  /** yaml 文件绝对路径 */
  file: string;
  /** 归一化后的断言器集合 */
  asserters: AssertionName[];
}

export interface SuiteLoadIssue {
  file: string;
  message: string;
}

export interface SuiteLoadResult {
  suites: SuiteDefinition[];
  issues: SuiteLoadIssue[];
}

function normalizeAsserters(def: SuiteDefinitionInput): AssertionName[] {
  const list = def.assert.types ?? (def.assert.type ? [def.assert.type] : []);
  // 未声明时默认跑路由 + 内容 + 禁词三项（llm_judge 必须显式声明，P0 闸门要确定性）
  const asserters = list.length > 0 ? list : ["input_type_match", "reply_family_match", "forbidden_absent"];
  return [...new Set(asserters)] as AssertionName[];
}

/** 极简 glob：只支持 basename 里的一个 *（数据集命名约定 template_hit.*.jsonl） */
export async function resolveDatasetPattern(pattern: string, baseDir: string): Promise<string[]> {
  const abs = isAbsolute(pattern) ? pattern : resolve(baseDir, pattern);
  if (!abs.includes("*")) return [abs];
  const dir = dirname(abs);
  const base = abs.slice(dir.length + 1);
  const re = new RegExp(`^${base.split("*").map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
  const entries = await readdir(dir).catch(() => [] as string[]);
  return entries
    .filter((e) => re.test(e))
    .sort((a, b) => a.localeCompare(b))
    .map((e) => join(dir, e));
}

export async function resolveSuiteDatasets(suite: SuiteDefinition): Promise<string[]> {
  const baseDir = dirname(suite.file);
  const out: string[] = [];
  for (const pattern of suite.datasets) out.push(...(await resolveDatasetPattern(pattern, baseDir)));
  return [...new Set(out)];
}

export function parseSuiteYaml(text: string, file: string): SuiteDefinition | SuiteLoadIssue {
  try {
    const def = suiteDefinitionSchema.parse(parseYaml(text));
    return { ...def, file, asserters: normalizeAsserters(def) };
  } catch (err) {
    return { file, message: err instanceof Error ? err.message : String(err) };
  }
}

export async function loadSuites(dir: string = suitesDir): Promise<SuiteLoadResult> {
  const suites: SuiteDefinition[] = [];
  const issues: SuiteLoadIssue[] = [];
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch (err) {
    return { suites, issues: [{ file: dir, message: err instanceof Error ? err.message : String(err) }] };
  }
  for (const entry of entries.filter((e) => e.endsWith(".yaml") || e.endsWith(".yml")).sort()) {
    const file = join(dir, entry);
    const parsed = parseSuiteYaml(await readFile(file, "utf8"), file);
    if ("message" in parsed) issues.push(parsed);
    else suites.push(parsed);
  }
  suites.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  return { suites, issues };
}

/** --suites p0 | all | <name>[,<name>...] */
export function selectSuites(all: readonly SuiteDefinition[], selector: string): SuiteDefinition[] {
  const key = selector.trim().toLowerCase();
  if (key === "all") return [...all];
  if (key === "p0" || key === "p1") return all.filter((s) => s.level === key);
  const wanted = new Set(
    selector
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
  );
  return all.filter((s) => wanted.has(s.name));
}
