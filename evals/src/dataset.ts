import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { themisEvalCaseSchema, type ThemisEvalCase } from "./types.js";

export interface DatasetIssue {
  file: string;
  line: number;
  message: string;
}

export interface DatasetLoadResult {
  cases: ThemisEvalCase[];
  issues: DatasetIssue[];
}

/** jsonl → 用例；逐行 zod 校验，坏行带行号报出而不是整文件失败 */
export function parseDatasetText(text: string, file = "<inline>"): DatasetLoadResult {
  const cases: ThemisEvalCase[] = [];
  const issues: DatasetIssue[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? "").trim();
    if (line.length === 0 || line.startsWith("//")) continue;
    try {
      cases.push(themisEvalCaseSchema.parse(JSON.parse(line)));
    } catch (err) {
      issues.push({ file, line: i + 1, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return { cases, issues };
}

export async function loadDatasetFile(path: string): Promise<DatasetLoadResult> {
  try {
    return parseDatasetText(await readFile(path, "utf8"), basename(path));
  } catch (err) {
    return {
      cases: [],
      issues: [{ file: basename(path), line: 0, message: err instanceof Error ? err.message : String(err) }],
    };
  }
}

export async function loadDatasetFiles(paths: readonly string[]): Promise<DatasetLoadResult> {
  const cases: ThemisEvalCase[] = [];
  const issues: DatasetIssue[] = [];
  for (const path of paths) {
    const res = await loadDatasetFile(path);
    cases.push(...res.cases);
    issues.push(...res.issues);
  }
  // id 重复会让报告无法定位，视为数据集错误
  const seen = new Set<string>();
  for (const c of cases) {
    if (seen.has(c.id)) issues.push({ file: "<dataset>", line: 0, message: `重复用例 id: ${c.id}` });
    seen.add(c.id);
  }
  return { cases, issues };
}

export function serializeDataset(cases: readonly ThemisEvalCase[]): string {
  return cases.map((c) => JSON.stringify(c)).join("\n") + (cases.length > 0 ? "\n" : "");
}

export function groupCasesByGroupId(cases: readonly ThemisEvalCase[]): Map<string, ThemisEvalCase[]> {
  const out = new Map<string, ThemisEvalCase[]>();
  for (const c of cases) {
    const bucket = out.get(c.group_id);
    if (bucket) bucket.push(c);
    else out.set(c.group_id, [c]);
  }
  return new Map([...out.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

/** 用例的执行轮次：单轮 query 与多轮 queries 统一成数组 */
export function turnsOf(testCase: ThemisEvalCase): string[] {
  if (testCase.queries && testCase.queries.length > 0) return [...testCase.queries];
  if (testCase.query !== undefined && testCase.query.length > 0) return [testCase.query];
  return [];
}
