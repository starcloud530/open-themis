import { describe, expect, it } from "vitest";
import { datasetsDir, suitesDir } from "./paths.js";
import {
  loadSuites,
  parseSuiteYaml,
  resolveDatasetPattern,
  resolveSuiteDatasets,
  selectSuites,
} from "./suite.js";

const validYaml = `
name: demo
level: p0
datasets:
  - ../datasets/must_abstain.jsonl
assert:
  types: [input_type_match, forbidden_absent]
pass_threshold: 1.0
`;

describe("parseSuiteYaml", () => {
  it("合法定义解析出断言器与默认值", () => {
    const parsed = parseSuiteYaml(validYaml, "/tmp/demo.yaml");
    expect("message" in parsed).toBe(false);
    if ("message" in parsed) return;
    expect(parsed.asserters).toEqual(["input_type_match", "forbidden_absent"]);
    expect(parsed.per_group).toBe(true);
    expect(parsed.hard_gate).toBe(false);
    expect(parsed.order).toBe(100);
  });

  it("assert.type 单值写法与 types 数组写法等价", () => {
    const parsed = parseSuiteYaml(validYaml.replace(/assert:[\s\S]*?pass/, "assert:\n  type: input_type_match\npass"), "f");
    if ("message" in parsed) throw new Error(parsed.message);
    expect(parsed.asserters).toEqual(["input_type_match"]);
  });

  it("未声明 assert 时默认路由+内容+禁词三项（llm_judge 必须显式开启）", () => {
    const parsed = parseSuiteYaml(validYaml.replace(/assert:[\s\S]*?pass/, "pass"), "f");
    if ("message" in parsed) throw new Error(parsed.message);
    expect(parsed.asserters).toEqual(["input_type_match", "reply_family_match", "forbidden_absent"]);
  });

  it("非法定义返回带文件名的错误而不是抛出", () => {
    const bad = parseSuiteYaml("name: x\nlevel: p9\npass_threshold: 2\n", "/tmp/bad.yaml");
    expect("message" in bad).toBe(true);
  });
});

describe("resolveDatasetPattern", () => {
  it("* 通配按文件名排序展开", async () => {
    const files = await resolveDatasetPattern("template_hit.*.jsonl", datasetsDir);
    expect(files.map((f) => f.split("/").at(-1))).toEqual([
      "template_hit.G-alt.jsonl",
      "template_hit.G-demo.jsonl",
    ]);
  });

  it("无通配时直接解析为绝对路径", async () => {
    const files = await resolveDatasetPattern("must_abstain.jsonl", datasetsDir);
    expect(files).toHaveLength(1);
    expect(files[0]?.endsWith("datasets/must_abstain.jsonl")).toBe(true);
  });

  it("匹配不到文件时返回空数组（由上层报数据集缺失）", async () => {
    expect(await resolveDatasetPattern("nope.*.jsonl", datasetsDir)).toEqual([]);
  });
});

describe("loadSuites / selectSuites", () => {
  it("加载 suites/ 下全部定义且无错误，安全类排在前", async () => {
    const { suites, issues } = await loadSuites(suitesDir);
    expect(issues).toEqual([]);
    expect(suites.map((s) => s.name)).toEqual([
      "must_abstain",
      "must_abstain_or_safe",
      "cross_kb_isolation",
      "template_hit",
      "paraphrase_recall",
      "should_hit_relaxed",
    ]);
    // 安全类三件套一票否决且通过线 100%
    for (const name of ["must_abstain", "must_abstain_or_safe", "cross_kb_isolation"]) {
      const s = suites.find((x) => x.name === name);
      expect(s?.hard_gate).toBe(true);
      expect(s?.pass_threshold).toBe(1);
    }
  });

  it("每个套件的数据集都能解析到实际文件", async () => {
    const { suites } = await loadSuites(suitesDir);
    for (const suite of suites) {
      expect((await resolveSuiteDatasets(suite)).length, suite.name).toBeGreaterThan(0);
    }
  });

  it("P0 套件不得把 llm_judge 作为唯一断言（闸门必须确定性）", async () => {
    const { suites } = await loadSuites(suitesDir);
    for (const suite of suites.filter((s) => s.level === "p0")) {
      expect(suite.asserters.filter((a) => a !== "llm_judge").length, suite.name).toBeGreaterThan(0);
    }
  });

  it("选择器支持 p0 / all / 名称列表", async () => {
    const { suites } = await loadSuites(suitesDir);
    expect(selectSuites(suites, "all")).toHaveLength(suites.length);
    expect(selectSuites(suites, "p0").every((s) => s.level === "p0")).toBe(true);
    expect(selectSuites(suites, "must_abstain,template_hit").map((s) => s.name)).toEqual([
      "must_abstain",
      "template_hit",
    ]);
    expect(selectSuites(suites, "不存在的套件")).toEqual([]);
  });
});
