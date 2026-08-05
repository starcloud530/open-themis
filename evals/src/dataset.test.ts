import { describe, expect, it } from "vitest";
import { join } from "node:path";
import {
  groupCasesByGroupId,
  loadDatasetFiles,
  parseDatasetText,
  serializeDataset,
  turnsOf,
} from "./dataset.js";
import { datasetsDir } from "./paths.js";
import type { ThemisEvalCase } from "./types.js";

const good: ThemisEvalCase = {
  id: "c1",
  suite: "must_abstain",
  group_id: "G-demo",
  query: "how do i fix my phone",
  expect: { input_type_in: [1], reply_family: null },
  source: "unit",
};

describe("parseDatasetText", () => {
  it("空行与注释行跳过", () => {
    const text = ["", "// 注释", JSON.stringify(good), "  "].join("\n");
    expect(parseDatasetText(text).cases).toHaveLength(1);
  });

  it("坏行带行号报出，好行照常载入", () => {
    const text = [JSON.stringify(good), "{oops", JSON.stringify({ ...good, id: "c2", expect: {} })].join("\n");
    const res = parseDatasetText(text, "x.jsonl");
    expect(res.cases.map((c) => c.id)).toEqual(["c1"]);
    expect(res.issues.map((i) => i.line)).toEqual([2, 3]);
    expect(res.issues[0]?.file).toBe("x.jsonl");
  });

  it("契约未知字段被 strip，不报错（product/category 在本包 schema 内保留）", () => {
    const res = parseDatasetText(JSON.stringify({ ...good, product: "AI", category: "off_topic", zzz: 1 }));
    expect(res.issues).toEqual([]);
    expect(res.cases[0]?.product).toBe("AI");
    expect(res.cases[0]).not.toHaveProperty("zzz");
  });
});

describe("loadDatasetFiles", () => {
  it("载入演示种子数据集：must_abstain 两条、分属两条演示业务线", async () => {
    const res = await loadDatasetFiles([join(datasetsDir, "must_abstain.jsonl")]);
    expect(res.issues).toEqual([]);
    expect(res.cases).toHaveLength(2);
    expect([...groupCasesByGroupId(res.cases).keys()].sort()).toEqual(["G-alt", "G-demo"]);
  });

  it("文件不存在时报为数据集问题而不是抛出", async () => {
    const res = await loadDatasetFiles([join(datasetsDir, "nope.jsonl")]);
    expect(res.cases).toEqual([]);
    expect(res.issues).toHaveLength(1);
  });

  it("id 重复会被检出（否则报告无法定位用例）", async () => {
    const file = join(datasetsDir, "must_abstain.jsonl");
    const res = await loadDatasetFiles([file, file]);
    expect(res.issues.some((i) => i.message.includes("重复用例 id"))).toBe(true);
  });

  it("全部数据集文件均可载入且无校验问题", async () => {
    const files = [
      "must_abstain.jsonl",
      "must_abstain_or_safe.jsonl",
      "cross_kb_isolation.jsonl",
      "template_hit.G-demo.jsonl",
      "template_hit.G-alt.jsonl",
      "paraphrase_recall.G-demo.jsonl",
      "should_hit_relaxed.G-demo.jsonl",
    ].map((f) => join(datasetsDir, f));
    const res = await loadDatasetFiles(files);
    expect(res.issues).toEqual([]);
    expect(res.cases).toHaveLength(12);
  });
});

describe("serializeDataset / turnsOf", () => {
  it("序列化后可回读（导入脚本幂等的前提）", () => {
    const text = serializeDataset([good]);
    expect(text.endsWith("\n")).toBe(true);
    expect(parseDatasetText(text).cases).toEqual([good]);
  });

  it("单轮与多轮统一成轮次数组", () => {
    expect(turnsOf(good)).toEqual(["how do i fix my phone"]);
    expect(turnsOf({ ...good, queries: ["a", "b"] })).toEqual(["a", "b"]);
    expect(turnsOf({ ...good, query: undefined })).toEqual([]);
  });
});
