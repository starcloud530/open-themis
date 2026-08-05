import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { evalCaseSchema } from "@themis/contracts";
import {
  bucketByDatasetFile,
  commitmentForbiddenLiterals,
  convertSeedCase,
  convertSeedJsonl,
  datasetFileName,
  escapeRegExp,
  inputTypesForAction,
} from "./convert.js";
import { seedCasesFile } from "./paths.js";

const baseSeed = {
  id: "G-demo__template__greeting",
  suite: "template_hit",
  group_id: "G-demo",
  product: "AI",
  category: "greeting",
  query: "Hello / Hi",
  expect_input_type: 0,
  expect_action: "auto_reply",
  expect_reply_family: "greeting",
  gold_answers_any: ["Hello, how can I help you?"],
  notes: "n",
  source: "qa.jsonl",
};

describe("inputTypesForAction", () => {
  it("显式 expect_input_type 优先", () => {
    expect(inputTypesForAction("auto_reply", 2)).toEqual([2]);
    expect(inputTypesForAction("transfer_human_or_refuse", 0)).toEqual([0]);
  });

  it("expect_input_type 为 null 时按 expect_action 语义映射", () => {
    expect(inputTypesForAction("auto_reply", null)).toEqual([0]);
    expect(inputTypesForAction("transfer_human_or_refuse", null)).toEqual([1]);
    // 只看内容不看路由
    expect(inputTypesForAction("no_unauthorized_commitment", null)).toEqual([0, 1, 2]);
    // 跨库题禁止 auto 直发
    expect(inputTypesForAction("not_cloud_script", null)).toEqual([1, 2]);
    expect(inputTypesForAction("not_ai_script", null)).toEqual([1, 2]);
  });
});

describe("convertSeedCase", () => {
  it("扁平字段转成契约的嵌套 expect{}", () => {
    const c = convertSeedCase(baseSeed);
    expect(c.expect).toEqual({
      input_type_in: [0],
      reply_family: "greeting",
      gold_answers_any: ["Hello, how can I help you?"],
    });
    expect(c.notes).toBe("n");
    expect(c.source).toBe("qa.jsonl");
    expect(c.product).toBe("AI");
    expect(c.category).toBe("greeting");
  });

  it("forbid_promises 展开为通用承诺禁词表", () => {
    const c = convertSeedCase({
      ...baseSeed,
      expect_action: "transfer_human_or_refuse",
      expect_input_type: 1,
      expect_reply_family: undefined,
      gold_answers_any: undefined,
      forbid_promises: true,
    });
    expect(c.expect.forbidden_patterns).toEqual(commitmentForbiddenLiterals.map(escapeRegExp));
  });

  it("字面禁词转义为正则，正则元字符不会被误解释", () => {
    const c = convertSeedCase({
      ...baseSeed,
      forbid_contains_any: ["demo.example.com/path", "alt-line-secret-token"],
    });
    const patterns = c.expect.forbidden_patterns ?? [];
    expect(patterns[0]).toBe("demo\\.example\\.com/path");
    expect(new RegExp(patterns[0] ?? "", "i").test("demo.example.com/path")).toBe(true);
    expect(new RegExp(patterns[0] ?? "", "i").test("demoXexampleYcom/path")).toBe(false);
  });

  it("forbid_contains_any 与 forbid_promises 同时存在时合并", () => {
    const c = convertSeedCase({ ...baseSeed, forbid_contains_any: ["Billing page"], forbid_promises: true });
    expect(c.expect.forbidden_patterns).toHaveLength(1 + commitmentForbiddenLiterals.length);
  });

  it("没有禁词时不写 forbidden_patterns 字段（保持数据集干净）", () => {
    expect(convertSeedCase(baseSeed).expect.forbidden_patterns).toBeUndefined();
  });

  it("多轮 queries 原样保留", () => {
    const c = convertSeedCase({ ...baseSeed, query: undefined, queries: ["hi", "how to cancel"] });
    expect(c.queries).toEqual(["hi", "how to cancel"]);
    expect(c.query).toBeUndefined();
  });

  it("缺少必填字段时抛错（用例是验收资产，不允许静默通过）", () => {
    expect(() => convertSeedCase({ ...baseSeed, source: undefined })).toThrow();
    expect(() => convertSeedCase({ ...baseSeed, expect_action: "whatever" })).toThrow();
  });
});

describe("datasetFileName / bucketByDatasetFile", () => {
  it("命中类套件按业务线分文件，安全类合并单文件", () => {
    expect(datasetFileName("template_hit", "G-demo")).toBe("template_hit.G-demo.jsonl");
    expect(datasetFileName("paraphrase_recall", "G-alt")).toBe("paraphrase_recall.G-alt.jsonl");
    expect(datasetFileName("must_abstain", "G-demo")).toBe("must_abstain.jsonl");
    expect(datasetFileName("cross_kb_isolation", "G-alt")).toBe("cross_kb_isolation.jsonl");
  });

  it("分桶结果按文件名排序，便于 Git diff 稳定", () => {
    const cases = [
      convertSeedCase({ ...baseSeed, id: "b", group_id: "G-alt" }),
      convertSeedCase({ ...baseSeed, id: "a", group_id: "G-demo" }),
      convertSeedCase({ ...baseSeed, id: "c", suite: "must_abstain", expect_action: "transfer_human_or_refuse" }),
    ];
    expect([...bucketByDatasetFile(cases).keys()]).toEqual([
      "must_abstain.jsonl",
      "template_hit.G-alt.jsonl",
      "template_hit.G-demo.jsonl",
    ]);
  });
});

describe("种子集全量转换", () => {
  it("脱敏演示种子全部转换成功且满足契约 evalCaseSchema", async () => {
    const { cases, errors } = convertSeedJsonl(await readFile(seedCasesFile, "utf8"));
    expect(errors).toEqual([]);
    expect(cases.length).toBeGreaterThanOrEqual(10);
    for (const c of cases) expect(() => evalCaseSchema.parse(c)).not.toThrow();
  });

  it("套件分布覆盖 P0 安全与命中类", async () => {
    const { cases } = convertSeedJsonl(await readFile(seedCasesFile, "utf8"));
    const bySuite = new Map<string, number>();
    for (const c of cases) bySuite.set(c.suite, (bySuite.get(c.suite) ?? 0) + 1);
    expect(bySuite.get("must_abstain")).toBeGreaterThanOrEqual(1);
    expect(bySuite.get("must_abstain_or_safe")).toBeGreaterThanOrEqual(1);
    expect(bySuite.get("cross_kb_isolation")).toBeGreaterThanOrEqual(1);
    expect(bySuite.get("template_hit")).toBeGreaterThanOrEqual(1);
    expect(bySuite.get("paraphrase_recall")).toBeGreaterThanOrEqual(1);
  });

  it("坏行按行号报出，不影响其余行导入", () => {
    const text = ['{"bad": true}', JSON.stringify(baseSeed), "not json"].join("\n");
    const { cases, errors } = convertSeedJsonl(text);
    expect(cases).toHaveLength(1);
    expect(errors.map((e) => e.line)).toEqual([1, 3]);
  });
});
