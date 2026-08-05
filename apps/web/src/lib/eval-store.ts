import type { EvalCase } from "@themis/contracts";
import type { GroupId } from "./types";

/** 测试集用例仅存于浏览器 localStorage，按 group 隔离 */
const storageKey = (groupId: GroupId) => `themis-eval-cases-${groupId}`;

export const SUITE_PRESETS = [
  "template_hit",
  "paraphrase_recall",
  "must_abstain",
  "cross_kb_isolation",
] as const;

export function loadEvalCases(groupId: GroupId): EvalCase[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(groupId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as EvalCase[]) : [];
  } catch {
    return [];
  }
}

export function saveEvalCases(groupId: GroupId, cases: EvalCase[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(storageKey(groupId), JSON.stringify(cases));
}

export function slugifyQuery(query: string): string {
  const slug = query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32)
    .replace(/_+$/g, "");
  return slug || "case";
}

/** id 规则：{group}__{suite}__{slug}，冲突时追加序号 */
export function makeCaseId(
  groupId: GroupId,
  suite: string,
  query: string,
  existingIds: string[],
): string {
  const base = `${groupId}__${suite}__${slugifyQuery(query)}`;
  if (!existingIds.includes(base)) return base;
  let seq = 2;
  while (existingIds.includes(`${base}_${seq}`)) seq++;
  return `${base}_${seq}`;
}

export function makeCaseSource(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `web-builder-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toJsonl(cases: EvalCase[]): string {
  return cases.map((c) => JSON.stringify(c)).join("\n") + "\n";
}

export function downloadJsonl(filename: string, cases: EvalCase[]): void {
  const blob = new Blob([toJsonl(cases)], { type: "application/jsonl" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
