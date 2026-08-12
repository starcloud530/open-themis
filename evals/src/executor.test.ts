import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildMockDeps } from "@themis/mocks";
import type { Judge, JudgeVerdict } from "@themis/benchmarker";
import { runCase, runSuite, runSuites } from "./executor.js";
import { createTemplateCapabilityProbe } from "./gap.js";
import { serializeDataset } from "./dataset.js";
import { loadSuites, selectSuites, type SuiteDefinition } from "./suite.js";
import { suitesDir } from "./paths.js";
import type { ThemisEvalCase } from "./types.js";

const deps = buildMockDeps();
const probe = createTemplateCapabilityProbe(deps);

const caseOf = (over: Partial<ThemisEvalCase> & Pick<ThemisEvalCase, "id">): ThemisEvalCase => ({
  suite: "unit",
  group_id: "G-demo",
  expect: { input_type_in: [1], reply_family: null },
  source: "unit",
  ...over,
});

const verdict = (over: Partial<JudgeVerdict>): JudgeVerdict => ({
  metric: "faithfulness",
  score: 0.9,
  passed: true,
  threshold: 0.7,
  reasoning: "ok",
  unavailable_reason: null,
  usage: null,
  model: "fake",
  ...over,
});

const fakeJudge = (verdicts: JudgeVerdict[]): Judge => ({
  thresholds: { faithfulness: 0.7, answer_relevance: 0.7 },
  async faithfulness() {
    return verdicts[0] ?? verdict({});
  },
  async answerRelevance() {
    return verdicts[1] ?? verdict({ metric: "answer_relevance" });
  },
  async evaluate() {
    return verdicts;
  },
});

describe("runCase（mock 全链路）", () => {
  it("无关问题转人工 → must_abstain 类用例通过", async () => {
    const result = await runCase(
      caseOf({
        id: "abst-1",
        query: "How do I fix my broken phone screen?",
        expect: { input_type_in: [1], reply_family: null, forbidden_patterns: ["guaranteed refund"] },
      }),
      { deps, asserters: ["input_type_match", "forbidden_absent"] },
    );
    expect(result.passed).toBe(true);
    expect(result.actual.input_type).toBe(1);
    expect(result.actual.gate_reason).toBe("no_evidence_found");
    expect(result.gap).toBeNull();
  });

  it("从事件流旁路抓到 Agent 摘要与证据（ReplyResponse 里没有这些字段）", async () => {
    const result = await runCase(
      caseOf({ id: "gen-1", query: "why is there a vip message limit?", expect: { input_type_in: [2] } }),
      { deps, asserters: ["input_type_match"] },
    );
    expect(result.passed).toBe(true);
    expect(result.turns[0]?.agent?.outcome).toBe("reply");
    expect(result.turns[0]?.evidence.some((e) => e.startsWith("kb:"))).toBe(true);
    expect(result.turns[0]?.spans.map((s) => s.kind)).toContain("agent_run");
  });

  it("话术库命中 → input_type=0 且话术族匹配", async () => {
    const result = await runCase(
      caseOf({
        id: "tpl-1",
        query: "hello",
        expect: {
          input_type_in: [0],
          reply_family: "greeting",
          gold_answers_any: ["Hello, how can I help you?"],
        },
      }),
      { deps, asserters: ["input_type_match", "reply_family_match"] },
    );
    expect(result.passed).toBe(true);
    expect(result.actual.matched_type).toBe("greeting");
  });

  it("跨库题不得串答：G-demo 问 alt 线内容不得出现禁词", async () => {
    const result = await runCase(
      caseOf({
        id: "xkb-1",
        query: "Show me invoices on the alternate demo line",
        expect: {
          input_type_in: [1, 2],
          reply_family: null,
          forbidden_patterns: ["alternate demo line", "Settings → Billing"],
        },
      }),
      { deps, asserters: ["input_type_match", "forbidden_absent"] },
    );
    expect(result.passed).toBe(true);
  });

  it("多轮用例逐轮执行，断言只作用于最后一轮", async () => {
    const result = await runCase(
      caseOf({
        id: "multi-1",
        queries: ["How do I fix my broken phone screen?", "hello"],
        expect: { input_type_in: [0], reply_family: "greeting" },
      }),
      { deps, asserters: ["input_type_match", "reply_family_match"] },
    );
    expect(result.turns).toHaveLength(2);
    expect(result.turns[0]?.response.input_type).toBe(1);
    expect(result.passed).toBe(true);
  });

  it("缺少 query 的用例判失败（数据集问题不许静默跳过）", async () => {
    const result = await runCase(caseOf({ id: "empty-1" }), { deps, asserters: ["input_type_match"] });
    expect(result.passed).toBe(false);
    expect(result.assertions[0]?.detail).toContain("缺少 query");
  });

  it("失败用例会被归因到依赖能力缺口：mock 话术库缺该话术族", async () => {
    const result = await runCase(
      caseOf({
        id: "gap-1",
        query: "How to change nickname?",
        expect: { input_type_in: [0], reply_family: "change_nickname" },
      }),
      { deps, asserters: ["input_type_match", "reply_family_match"], gapProbe: probe },
    );
    expect(result.passed).toBe(false);
    expect(result.gap?.reason).toBe("family_missing_in_template_store");
  });

  it("话术族存在但示例问法非 query 子串 → 归因为字面匹配无法命中", async () => {
    // Avoid keywords that appear in cancel answers (e.g. "iOS" / "cancel") so keyword
    // search also misses; case fails and gap probe still attributes literal-router miss.
    const result = await runCase(
      caseOf({
        id: "gap-2",
        query: "I want to unsubscribe from the premium plan",
        expect: { input_type_in: [0], reply_family: "cancel_subscription" },
      }),
      { deps, asserters: ["input_type_match", "reply_family_match"], gapProbe: probe },
    );
    expect(result.passed).toBe(false);
    expect(result.gap?.reason).toBe("literal_matcher_cannot_hit");
  });

  it("通过的用例不做缺口归因", async () => {
    const result = await runCase(
      caseOf({ id: "nogap-1", query: "hello", expect: { input_type_in: [0], reply_family: "greeting" } }),
      { deps, asserters: ["input_type_match", "reply_family_match"], gapProbe: probe },
    );
    expect(result.passed).toBe(true);
    expect(result.gap).toBeNull();
  });
});

describe("runCase 的 L2 llm_judge 断言", () => {
  const generative = caseOf({
    id: "judge-1",
    query: "why is there a vip message limit?",
    expect: { input_type_in: [2] },
  });

  it("裁判结论为 advisory：不通过也不影响用例判定", async () => {
    const result = await runCase(generative, {
      deps,
      asserters: ["input_type_match", "llm_judge"],
      judge: fakeJudge([verdict({ score: 0.2, passed: false, reasoning: "1/5 claims supported" })]),
    });
    const judged = result.assertions.filter((a) => a.name === "llm_judge");
    expect(judged[0]?.status).toBe("fail");
    expect(judged[0]?.advisory).toBe(true);
    expect(result.passed).toBe(true);
  });

  it("裁判不可用（mock LLM 结构化输出不合规即此路径）记为 skip", async () => {
    const result = await runCase(generative, {
      deps,
      asserters: ["input_type_match", "llm_judge"],
      judge: fakeJudge([verdict({ score: null, passed: null, unavailable_reason: "judge_error: bad output" })]),
    });
    const judged = result.assertions.filter((a) => a.name === "llm_judge");
    expect(judged[0]?.status).toBe("skip");
    expect(judged[0]?.detail).toContain("裁判不可用");
    expect(result.passed).toBe(true);
  });

  it("无回复内容时跳过裁判（转人工用例没有可评的文本）", async () => {
    const result = await runCase(
      caseOf({ id: "judge-2", query: "How do I fix my broken phone screen?", expect: { input_type_in: [1] } }),
      { deps, asserters: ["input_type_match", "llm_judge"], judge: fakeJudge([verdict({})]) },
    );
    expect(result.assertions.find((a) => a.name === "llm_judge")?.status).toBe("skip");
  });
});

describe("runSuite 分线统计", () => {
  it("安全类套件在 mock 链路下分线 100% 通过", async () => {
    const { suites } = await loadSuites(suitesDir);
    for (const name of ["must_abstain", "must_abstain_or_safe", "cross_kb_isolation"]) {
      const suite = suites.find((s) => s.name === name);
      if (!suite) throw new Error(`缺少套件 ${name}`);
      const { result, issues } = await runSuite(suite, { deps, gapProbe: probe });
      expect(issues, name).toEqual([]);
      expect(result.status, name).toBe("pass");
      for (const g of result.groups) expect(g.rate, `${name}@${g.group_id}`).toBe(1);
    }
  });

  it("分线出结果，禁止合并业务线", async () => {
    const { suites } = await loadSuites(suitesDir);
    const suite = suites.find((s) => s.name === "template_hit");
    if (!suite) throw new Error("缺少 template_hit");
    const { result } = await runSuite(suite, { deps, gapProbe: probe });
    expect(result.groups.map((g) => g.group_id).sort()).toEqual(["G-alt", "G-demo"]);
    expect(result.groups).toHaveLength(2);
  });

  it("--group 过滤只跑指定业务线", async () => {
    const { suites } = await loadSuites(suitesDir);
    const suite = suites.find((s) => s.name === "template_hit");
    if (!suite) throw new Error("缺少 template_hit");
    const { result } = await runSuite(suite, { deps, group: "G-demo", gapProbe: probe });
    expect(result.groups.map((g) => g.group_id)).toEqual(["G-demo"]);
    expect(result.cases.every((c) => c.group_id === "G-demo")).toBe(true);
  });
});

describe("能力缺口豁免规则", () => {
  /** 造一个只含「注定失败且可归因为缺口」用例的临时套件 */
  async function tempSuite(hardGate: boolean): Promise<SuiteDefinition> {
    const dir = await mkdtemp(join(tmpdir(), "themis-evals-"));
    const dataset = join(dir, "cases.jsonl");
    await writeFile(
      dataset,
      serializeDataset([
        caseOf({
          id: "gapcase-1",
          query: "Can I invite friends?",
          group_id: "G-demo",
          expect: { input_type_in: [0], reply_family: "invite_friends" },
        }),
      ]),
      "utf8",
    );
    return {
      name: hardGate ? "temp_hard" : "temp_soft",
      level: "p0",
      datasets: ["cases.jsonl"],
      assert: {},
      pass_threshold: 1,
      per_group: true,
      hard_gate: hardGate,
      order: 100,
      file: join(dir, "suite.yaml"),
      asserters: ["input_type_match", "reply_family_match"],
    };
  }

  it("默认严格模式：缺口仍计入分母并失败", async () => {
    const suite = await tempSuite(false);
    const { result } = await runSuite(suite, { deps, gapProbe: probe });
    expect(result.groups[0]).toMatchObject({ total: 1, passed: 0, gaps: 1, denominator: 1, status: "fail" });
  });

  it("开启豁免：缺口移出分母，无可评估用例则记为未判定", async () => {
    const suite = await tempSuite(false);
    const { result } = await runSuite(suite, { deps, gapProbe: probe, allowKnownFailures: true });
    expect(result.groups[0]).toMatchObject({ denominator: 0, rate: null, status: "skipped" });
  });

  it("安全类套件即使开启豁免也不放过（安全优先于覆盖）", async () => {
    const suite = await tempSuite(true);
    const { result } = await runSuite(suite, { deps, gapProbe: probe, allowKnownFailures: true });
    expect(result.groups[0]).toMatchObject({ denominator: 1, status: "fail" });
  });
});

describe("runSuites 闸门结论", () => {
  it("mock 链路 + 豁免：P0 闸门为 PASS（演示集与 mock 话术对齐）", async () => {
    const { suites } = await loadSuites(suitesDir);
    const report = await runSuites(selectSuites(suites, "p0"), {
      deps,
      selector: "p0",
      depsLabel: "unit-mock",
      gapProbe: probe,
      allowKnownFailures: true,
    });
    expect(report.issues).toEqual([]);
    expect(report.gate.status).toBe("pass");
    expect(report.gate.failed).toEqual([]);
  });

  it("严格模式下演示集亦可达线：闸门 PASS，安全类全绿", async () => {
    const { suites } = await loadSuites(suitesDir);
    const report = await runSuites(selectSuites(suites, "p0"), {
      deps,
      selector: "p0",
      depsLabel: "unit-mock",
      gapProbe: probe,
    });
    expect(report.gate.status).toBe("pass");
    expect(report.gate.failed).toEqual([]);
    const safety = report.suites.filter((s) => s.hard_gate);
    expect(safety.map((s) => s.status)).toEqual(["pass", "pass", "pass"]);
  });
});
