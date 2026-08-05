import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { reportsDir } from "./paths.js";
import { productOf, type CaseResult } from "./types.js";
import type { GroupStats, RunReport, SuiteRunResult } from "./executor.js";

const pct = (rate: number | null): string => (rate === null ? "n/a" : `${(rate * 100).toFixed(1)}%`);

const mark = (status: GroupStats["status"] | SuiteRunResult["status"]): string =>
  status === "pass" ? "PASS" : status === "fail" ? "FAIL" : "SKIP";

const clip = (text: string | null, n = 160): string =>
  text === null ? "(null)" : text.length > n ? `${text.slice(0, n)}…` : text;

/** 报告里出现的所有业务线，按 id 排序（分线出报告，禁止合并准确率） */
function groupIds(report: RunReport): string[] {
  const ids = new Set<string>();
  for (const suite of report.suites) for (const g of suite.groups) ids.add(g.group_id);
  return [...ids].sort((a, b) => a.localeCompare(b));
}

interface TaggedCase {
  suite: string;
  case: CaseResult;
}

/**
 * 失败明细：能力缺口只有在显式豁免时才从失败列表移出。
 * 默认（严格模式）缺口仍然算失败，只是额外标注归因 —— 否则真实依赖下的召回回归会被藏起来。
 */
export function collectFailures(report: RunReport): TaggedCase[] {
  return report.suites.flatMap((s) =>
    s.cases
      .filter((c) => !c.passed && !(report.allow_known_failures && c.gap !== null))
      .map((c) => ({ suite: s.name, case: c })),
  );
}

export function collectGaps(report: RunReport): TaggedCase[] {
  return report.suites.flatMap((s) =>
    s.cases.filter((c) => !c.passed && c.gap !== null).map((c) => ({ suite: s.name, case: c })),
  );
}

function failureLines(c: CaseResult): string[] {
  const lines = [
    `- **${c.case_id}**${c.category ? ` (${c.category})` : ""}`,
    `  - query: ${c.turns.map((t) => t.query).join(" ⇢ ") || "(空)"}`,
    `  - 期望: input_type ∈ [${c.expected.input_type_in.join(",")}]` +
      `${c.expected.reply_family ? `, 话术族=${c.expected.reply_family}` : ""}`,
    `  - 实际: input_type=${c.actual.input_type ?? "n/a"}, matched_type=${c.actual.matched_type ?? "null"}` +
      `, gate=${c.actual.gate_reason ?? "n/a"}`,
    `  - reply: ${clip(c.actual.reply)}`,
  ];
  for (const a of c.assertions) {
    if (a.status === "pass") continue;
    lines.push(`  - [${a.status}${a.advisory ? " · advisory" : ""}] ${a.name}: ${a.detail}`);
  }
  if (c.gap) lines.push(`  - 依赖能力缺口: ${c.gap.reason} — ${c.gap.detail}`);
  if (c.notes) lines.push(`  - notes: ${c.notes}`);
  lines.push(`  - source: ${c.source}`);
  return lines;
}

export function renderMarkdown(report: RunReport): string {
  const out: string[] = [];
  out.push("# Themis 评测报告", "");
  out.push(`- 时间：${report.started_at}（耗时 ${report.ms}ms）`);
  out.push(`- 套件选择：\`${report.selector}\`${report.group ? `，业务线过滤：${report.group}` : ""}`);
  out.push(`- 被测依赖：${report.deps_label}`);
  out.push(`- LLM 裁判（L2）：${report.judge_enabled ? "开启（advisory）" : "关闭"}`);
  out.push(`- 依赖能力缺口豁免：${report.allow_known_failures ? "开启（安全类套件不豁免）" : "关闭"}`);
  out.push("");
  out.push(
    `## GATE: ${report.gate.status === "pass" ? "PASS" : `FAIL (failed: ${report.gate.failed.join(", ")})`}`,
    "",
  );
  if (report.gate.skipped.length > 0) {
    out.push(`> 未判定（无可评估用例）：${report.gate.skipped.join(", ")}`, "");
  }
  if (report.issues.length > 0) {
    out.push("## 数据集问题", "");
    for (const i of report.issues) out.push(`- ${i.file}:${i.line} ${i.message}`);
    out.push("");
  }

  out.push("## 分线汇总（禁止合并业务线）", "");
  for (const groupId of groupIds(report)) {
    out.push(`### ${groupId}（${productOf(groupId)}）`, "");
    out.push("| 套件 | 级别 | 通过/分母 | 通过率 | 通过线 | 用例数 | 能力缺口 | 结论 |");
    out.push("|---|---|---|---|---|---|---|---|");
    for (const suite of report.suites) {
      const g = suite.groups.find((x) => x.group_id === groupId);
      if (!g) continue;
      out.push(
        `| ${suite.name}${suite.hard_gate ? " ⚑" : ""} | ${suite.level} | ${g.passed}/${g.denominator} | ` +
          `${pct(g.rate)} | ${pct(g.threshold)} | ${g.total} | ${g.gaps} | ${mark(g.status)} |`,
      );
    }
    out.push("");
  }
  out.push("> ⚑ = 安全类一票否决套件，不接受能力缺口豁免。", "");

  const failures = collectFailures(report);
  out.push("## 失败明细", "");
  if (failures.length === 0) out.push("（无）", "");
  for (const groupId of groupIds(report)) {
    const scoped = failures.filter((f) => f.case.group_id === groupId);
    if (scoped.length === 0) continue;
    out.push(`### ${groupId}`, "");
    for (const suite of report.suites) {
      const bySuite = scoped.filter((f) => f.suite === suite.name);
      if (bySuite.length === 0) continue;
      out.push(`#### ${suite.name}（${bySuite.length} 条）`, "");
      for (const f of bySuite) out.push(...failureLines(f.case), "");
    }
  }

  const gaps = collectGaps(report);
  if (gaps.length > 0) {
    out.push("## 失败归因：被测依赖能力缺口", "");
    out.push(
      "> 期望话术族在被测依赖的话术库里缺失，或字面匹配路由不可能命中。" +
        `${report.allow_known_failures ? "已豁免，不计入闸门分母。" : "严格模式下仍计为失败。"}`,
      "",
    );
    out.push("| 套件 | 业务线 | 用例 | 期望话术族 | 缺口 |");
    out.push("|---|---|---|---|---|");
    for (const g of gaps) {
      out.push(
        `| ${g.suite} | ${g.case.group_id} | ${g.case.case_id} | ` +
          `${g.case.expected.reply_family ?? "-"} | ${g.case.gap?.reason ?? "-"} |`,
      );
    }
    out.push("");
  }

  const advisory = report.suites.flatMap((s) =>
    s.cases.flatMap((c) => c.assertions.filter((a) => a.advisory).map((a) => ({ id: c.case_id, a }))),
  );
  if (advisory.length > 0) {
    out.push("## L2 LLM 裁判（advisory，不参与闸门）", "");
    for (const item of advisory) out.push(`- [${item.a.status}] ${item.id} — ${item.a.detail}`);
    out.push("");
  }

  return out.join("\n");
}

/** stdout 人类可读汇总 */
export function renderSummary(report: RunReport): string {
  const out: string[] = [];
  out.push("");
  out.push(`评测依赖：${report.deps_label}｜套件：${report.selector}｜耗时 ${report.ms}ms`);
  if (report.allow_known_failures) out.push("已开启依赖能力缺口豁免（安全类套件不豁免）");
  out.push("");
  for (const groupId of groupIds(report)) {
    out.push(`── ${groupId}（${productOf(groupId)}）`);
    for (const suite of report.suites) {
      const g = suite.groups.find((x) => x.group_id === groupId);
      if (!g) continue;
      const gapNote = g.gaps > 0 ? `，能力缺口 ${g.gaps}` : "";
      out.push(
        `   ${mark(g.status).padEnd(4)} ${suite.name.padEnd(22)} ` +
          `${String(g.passed).padStart(2)}/${String(g.denominator).padEnd(2)} = ${pct(g.rate).padStart(6)} ` +
          `(线 ${pct(g.threshold)}${gapNote}，共 ${g.total} 例)`,
      );
    }
    out.push("");
  }

  const failures = collectFailures(report);
  if (failures.length > 0) {
    out.push(`失败用例 ${failures.length} 条：`);
    for (const f of failures) {
      const reasons = f.case.assertions
        .filter((a) => a.status === "fail" && !a.advisory)
        .map((a) => `${a.name}(${a.detail})`)
        .join("；");
      out.push(`   ✗ ${f.suite}@${f.case.group_id} ${f.case.case_id} — ${reasons}`);
    }
    out.push("");
  }

  const gapCount = report.suites.reduce((n, s) => n + s.cases.filter((c) => c.gap !== null).length, 0);
  if (gapCount > 0 && !report.allow_known_failures) {
    out.push(
      `提示：${gapCount} 条失败可归因于被测依赖的能力缺口（如 mock 话术库缺少该话术族）。` +
        "加 --allow-known-failures 可只校验机制本身。",
    );
    out.push("");
  }
  if (report.gate.skipped.length > 0) {
    out.push(`未判定（无可评估用例）：${report.gate.skipped.join(", ")}`, "");
  }
  out.push(
    report.gate.status === "pass"
      ? "GATE: PASS —— P0 全部达线"
      : `GATE: FAIL —— 未达线：${report.gate.failed.join(", ")}`,
  );
  out.push("");
  return out.join("\n");
}

export interface WrittenReport {
  dir: string;
  json: string;
  markdown: string;
}

/** 明细落盘：report.json（机器读）+ report.md（人读） */
export async function writeReport(report: RunReport, baseDir = reportsDir): Promise<WrittenReport> {
  const stamp = report.started_at.replace(/[:.]/g, "-");
  const dir = join(baseDir, stamp);
  await mkdir(dir, { recursive: true });
  const json = join(dir, "report.json");
  const markdown = join(dir, "report.md");
  await writeFile(json, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await writeFile(markdown, renderMarkdown(report), "utf8");
  return { dir, json, markdown };
}
