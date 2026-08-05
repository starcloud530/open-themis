import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { defaultConfig, defaultGroupConfig, themisConfigSchema } from "@themis/contracts";
import { createGroupConfigResolver, createInMemoryGroupConfigResolver, deepMerge } from "./group-config.js";

const assetsDir = mkdtempSync(join(tmpdir(), "themis-assets-"));
afterAll(() => rmSync(assetsDir, { recursive: true, force: true }));

function writeGroup(groupId: string, yaml: string): void {
  mkdirSync(join(assetsDir, groupId), { recursive: true });
  writeFileSync(join(assetsDir, groupId, "config.yaml"), yaml);
}

describe("deepMerge", () => {
  it("对象深合并，数组与标量整体覆盖", () => {
    const merged = deepMerge(
      { a: { x: 1, y: 2 }, list: [1, 2], keep: "base" },
      { a: { y: 9 }, list: [3] },
    );
    expect(merged).toEqual({ a: { x: 1, y: 9 }, list: [3], keep: "base" });
  });
});

describe("createGroupConfigResolver", () => {
  it("组文件覆盖全局默认，未覆盖段沿用全局", () => {
    const global = themisConfigSchema.parse({ rag: { top_k: 7 }, guard: { blacklist: ["x"] } });
    writeGroup("G1", "agent:\n  max_iterations: 3\nrag:\n  score_threshold: 0.5\n");
    const resolve = createGroupConfigResolver({ assetsDir, global });
    const cfg = resolve("G1");
    expect(cfg.agent.max_iterations).toBe(3);
    expect(cfg.rag.score_threshold).toBe(0.5);
    expect(cfg.rag.top_k).toBe(7); // 全局
    expect(cfg.guard.blacklist).toEqual(["x"]); // 全局
    expect(cfg.meta.group_id).toBe("G1");
  });

  it("无组文件时退化为全局默认 + schema 默认", () => {
    const resolve = createGroupConfigResolver({ assetsDir, global: defaultConfig });
    const cfg = resolve("G-nothing");
    expect(cfg.agent.tools).toEqual(["templates", "kb", "escalate"]);
    expect(cfg.agent.gate.max_retries).toBe(2);
    expect(cfg.components.translate).toBe(true);
  });

  it("组件开关与工具包可按组关闭", () => {
    writeGroup("G2", "components:\n  translate: false\nagent:\n  tools: [templates, escalate]\n");
    const resolve = createGroupConfigResolver({ assetsDir, global: defaultConfig });
    const cfg = resolve("G2");
    expect(cfg.components.translate).toBe(false);
    expect(cfg.agent.tools).toEqual(["templates", "escalate"]);
  });

  it("upsert 更新进程内缓存，不写盘", () => {
    const resolve = createGroupConfigResolver({ assetsDir, global: defaultConfig });
    const before = resolve("G-upsert");
    expect(before.intercept.blacklist).toEqual([]);

    const updated = resolve.upsert("G-upsert", {
      ...before,
      intercept: { ...before.intercept, blacklist: ["blocked-term"] },
    });
    expect(updated.intercept.blacklist).toEqual(["blocked-term"]);
    expect(resolve("G-upsert").intercept.blacklist).toEqual(["blocked-term"]);
  });
});

describe("createInMemoryGroupConfigResolver", () => {
  it("懒加载默认配置并支持 upsert", () => {
    const resolve = createInMemoryGroupConfigResolver();
    const cfg = resolve.upsert("G-mem", {
      ...defaultGroupConfig,
      guard: { ...defaultGroupConfig.guard, blacklist: ["x"] },
    });
    expect(cfg.guard.blacklist).toEqual(["x"]);
    expect(resolve("G-mem").guard.blacklist).toEqual(["x"]);
  });
});
