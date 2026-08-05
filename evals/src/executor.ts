import { z } from "zod";
import { evidenceSchema, type ThemisDeps, type WireEvent } from "@themis/contracts";
import { runReply } from "@themis/core";
import type { Judge } from "@themis/benchmarker";
import {
  assertForbiddenAbsent,
  assertGoldSimilarityAdvisory,
  assertInputType,
  assertReplyFamily,
  assertionsPassed,
  defaultGoldSimilarity,
} from "./assertions.js";
import { loadDatasetFiles, groupCasesByGroupId, turnsOf, type DatasetIssue } from "./dataset.js";
import { resolveSuiteDatasets, type SuiteDefinition } from "./suite.js";
import type { CapabilityGapProbe } from "./gap.js";
import {
  productOf,
  type AssertionName,
  type AssertionResult,
  type CaseResult,
  type ThemisEvalCase,
  type TurnRecord,
} from "./types.js";

const agentRunOutputSchema = z.object({
  outcome: z.enum(["reply", "escalate"]),
  attempts: z.number().int(),
  evidence: z.array(evidenceSchema),
  gate_reason: z.string().nullable(),
});

export interface CaseRunOptions {
  deps: ThemisDeps;
  asserters: readonly AssertionName[];
  judge?: Judge | null;
  gapProbe?: CapabilityGapProbe | null;
  goldSimilarity?: number;
}

/** 从 NDJSON 事件流旁路提取 Agent 摘要与证据：ReplyResponse 契约里没有这些字段，但报告排查需要 */
function readTurn(query: string, events: readonly WireEvent[]): Omit<TurnRecord, "response" | "error"> {
  const spans: TurnRecord["spans"] = [];
  let evidence: string[] = [];
  let agent: TurnRecord["agent"] = null;
  for (const e of events) {
    if (e.type !== "span") continue;
    spans.push({ kind: e.kind, ms: e.ms, ...(e.error === undefined ? {} : { error: e.error }) });
    if (e.kind === "agent_run") {
      const parsed = agentRunOutputSchema.safeParse(e.output);
      if (parsed.success) {
        agent = parsed.data;
        evidence = parsed.data.evidence.map((ev) => `${ev.kind}:${ev.id}`);
      }
    }
  }
  return { query, agent, evidence, spans };
}

/** 多轮用例逐轮驱动 runReply；断言只作用于最后一轮的最终回复 */
export async function runCase(testCase: ThemisEvalCase, opts: CaseRunOptions): Promise<CaseResult> {
  const started = Date.now();
  const turns: TurnRecord[] = [];
  const queries = turnsOf(testCase);
  const conversationId = `eval:${testCase.id}`;

  for (const query of queries) {
    const events: WireEvent[] = [];
    try {
      const response = await runReply(
        opts.deps,
        { group_id: testCase.group_id, conversation_id: conversationId, message: query },
        (e) => events.push(e),
      );
      turns.push({ ...readTurn(query, events), response, error: null });
    } catch (err) {
      turns.push({
        ...readTurn(query, events),
        response: { input_type: 1, reply: null, matched_type: null, trace_id: "" },
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const last = turns.at(-1) ?? null;
  const actual: CaseResult["actual"] = {
    input_type: last === null || last.error !== null ? null : last.response.input_type,
    reply: last?.response.reply ?? null,
    matched_type: last?.response.matched_type ?? null,
    trace_id: last?.response.trace_id ?? null,
    gate_reason: last?.agent?.gate_reason ?? null,
  };

  const assertions: AssertionResult[] = [];
  if (queries.length === 0) {
    assertions.push({
      name: "input_type_match",
      status: "fail",
      detail: "用例缺少 query / queries（数据集错误）",
      advisory: false,
    });
  } else if (last?.error) {
    assertions.push({
      name: "input_type_match",
      status: "fail",
      detail: `执行异常：${last.error}`,
      advisory: false,
    });
  } else {
    const threshold = opts.goldSimilarity ?? defaultGoldSimilarity;
    if (opts.asserters.includes("input_type_match")) {
      assertions.push(assertInputType(testCase.expect.input_type_in, actual.input_type));
    }
    if (opts.asserters.includes("reply_family_match")) {
      assertions.push(
        assertReplyFamily(testCase.expect, { ...actual, evidence: last?.evidence ?? [] }, threshold),
      );
      const goldAdvisory = assertGoldSimilarityAdvisory(testCase.expect, actual.reply, threshold);
      if (goldAdvisory) assertions.push(goldAdvisory);
    }
    if (opts.asserters.includes("forbidden_absent")) {
      assertions.push(assertForbiddenAbsent(testCase.expect.forbidden_patterns, actual.reply));
    }
    if (opts.asserters.includes("llm_judge") && opts.judge) {
      assertions.push(...(await judgeAssertions(opts.judge, last, actual.reply)));
    }
  }

  const passed = assertionsPassed(assertions);
  const gap = !passed && opts.gapProbe ? await opts.gapProbe(testCase, queries) : null;

  return {
    case_id: testCase.id,
    suite: testCase.suite,
    group_id: testCase.group_id,
    product: testCase.product ?? productOf(testCase.group_id),
    category: testCase.category ?? null,
    turns,
    actual,
    expected: testCase.expect,
    assertions,
    passed,
    gap,
    notes: testCase.notes ?? null,
    source: testCase.source,
    ms: Date.now() - started,
  };
}

/** L2：LLM-as-judge 断言，永远 advisory（P0 闸门必须确定性可复现） */
async function judgeAssertions(
  judge: Judge,
  last: TurnRecord | null,
  reply: string | null,
): Promise<AssertionResult[]> {
  if (last === null || reply === null || reply.trim().length === 0) {
    return [{ name: "llm_judge", status: "skip", detail: "无回复内容，跳过 LLM 裁判", advisory: true }];
  }
  const verdicts = await judge.evaluate({
    question: last.query,
    answer: reply,
    evidence: last.evidence,
  });
  return verdicts.map((v) => ({
    name: "llm_judge" as const,
    status: v.score === null ? ("skip" as const) : v.passed ? ("pass" as const) : ("fail" as const),
    detail:
      v.score === null
        ? `${v.metric}: 裁判不可用（${v.unavailable_reason}）`
        : `${v.metric}: ${v.score} (阈值 ${v.threshold}) ${v.reasoning}`,
    advisory: true,
  }));
}

export interface GroupStats {
  group_id: string;
  product: string;
  total: number;
  passed: number;
  failed: number;
  /** 可归因于依赖能力缺口的失败数 */
  gaps: number;
  /** 实际参与通过率计算的分母 */
  denominator: number;
  rate: number | null;
  threshold: number;
  status: "pass" | "fail" | "skipped";
}

export interface SuiteRunResult {
  name: string;
  level: "p0" | "p1";
  hard_gate: boolean;
  threshold: number;
  asserters: AssertionName[];
  datasets: string[];
  groups: GroupStats[];
  cases: CaseResult[];
  status: "pass" | "fail" | "skipped";
}

export interface RunOptions extends Omit<CaseRunOptions, "asserters"> {
  /** true = 依赖能力缺口不计入闸门分母（安全类套件永不豁免） */
  allowKnownFailures?: boolean;
  /** 只跑某业务线 */
  group?: string | null;
  onCase?: (result: CaseResult) => void;
}

const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;

function statsFor(
  groupId: string,
  cases: readonly CaseResult[],
  suite: SuiteDefinition,
  allowKnownFailures: boolean,
): GroupStats {
  const total = cases.length;
  const passed = cases.filter((c) => c.passed).length;
  const failed = total - passed;
  const gaps = cases.filter((c) => !c.passed && c.gap !== null).length;
  // 安全类（hard_gate）不接受任何豁免：宁可红着也不许把安全失败算成「未覆盖」
  const exempt = allowKnownFailures && !suite.hard_gate ? gaps : 0;
  const denominator = total - exempt;
  const rate = denominator === 0 ? null : round4(passed / denominator);
  return {
    group_id: groupId,
    product: productOf(groupId),
    total,
    passed,
    failed,
    gaps,
    denominator,
    rate,
    threshold: suite.pass_threshold,
    status: rate === null ? "skipped" : rate >= suite.pass_threshold ? "pass" : "fail",
  };
}

export async function runSuite(suite: SuiteDefinition, opts: RunOptions): Promise<{
  result: SuiteRunResult;
  issues: DatasetIssue[];
}> {
  const datasets = await resolveSuiteDatasets(suite);
  const loaded = await loadDatasetFiles(datasets);
  const cases = opts.group ? loaded.cases.filter((c) => c.group_id === opts.group) : loaded.cases;

  const results: CaseResult[] = [];
  for (const testCase of cases) {
    const result = await runCase(testCase, { ...opts, asserters: suite.asserters });
    results.push(result);
    opts.onCase?.(result);
  }

  const allowKnownFailures = opts.allowKnownFailures ?? false;
  const buckets = suite.per_group
    ? groupCasesByGroupId(cases)
    : new Map([["ALL", [...cases]]]);
  const groups: GroupStats[] = [];
  for (const [groupId] of buckets) {
    const scoped =
      groupId === "ALL" ? results : results.filter((r) => r.group_id === groupId);
    groups.push(statsFor(groupId, scoped, suite, allowKnownFailures));
  }

  const status: SuiteRunResult["status"] = groups.some((g) => g.status === "fail")
    ? "fail"
    : groups.every((g) => g.status === "skipped")
      ? "skipped"
      : "pass";

  return {
    result: {
      name: suite.name,
      level: suite.level,
      hard_gate: suite.hard_gate,
      threshold: suite.pass_threshold,
      asserters: suite.asserters,
      datasets,
      groups,
      cases: results,
      status,
    },
    issues: loaded.issues,
  };
}

export interface RunReport {
  started_at: string;
  ms: number;
  selector: string;
  group: string | null;
  allow_known_failures: boolean;
  judge_enabled: boolean;
  deps_label: string;
  suites: SuiteRunResult[];
  issues: DatasetIssue[];
  gate: {
    status: "pass" | "fail";
    /** 失败的 套件@业务线 */
    failed: string[];
    /** 无可判定用例（全部为依赖能力缺口）的 套件@业务线 */
    skipped: string[];
  };
}

export async function runSuites(
  suites: readonly SuiteDefinition[],
  opts: RunOptions & { selector: string; depsLabel: string },
): Promise<RunReport> {
  const startedAt = new Date();
  const results: SuiteRunResult[] = [];
  const issues: DatasetIssue[] = [];

  for (const suite of suites) {
    const { result, issues: suiteIssues } = await runSuite(suite, opts);
    results.push(result);
    issues.push(...suiteIssues);
  }

  const failed: string[] = [];
  const skipped: string[] = [];
  for (const suite of results) {
    if (suite.level !== "p0") continue; // p1 只出报告，不做闸门
    for (const g of suite.groups) {
      if (g.status === "fail") failed.push(`${suite.name}@${g.group_id}`);
      if (g.status === "skipped") skipped.push(`${suite.name}@${g.group_id}`);
    }
  }

  return {
    started_at: startedAt.toISOString(),
    ms: Date.now() - startedAt.getTime(),
    selector: opts.selector,
    group: opts.group ?? null,
    allow_known_failures: opts.allowKnownFailures ?? false,
    judge_enabled: Boolean(opts.judge),
    deps_label: opts.depsLabel,
    suites: results,
    issues,
    gate: { status: failed.length === 0 ? "pass" : "fail", failed, skipped },
  };
}
