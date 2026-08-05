import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { defaultConfig, defaultGroupConfig, groupConfigSchema, themisConfigSchema } from "@themis/contracts";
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

  it("upsert 更新进程内缓存并写入 assets/{groupId}/config.yaml", () => {
    const resolve = createGroupConfigResolver({ assetsDir, global: defaultConfig });
    const before = resolve("G-upsert");
    expect(before.intercept.blacklist).toEqual([]);

    const updated = resolve.upsert("G-upsert", {
      ...before,
      intercept: { ...before.intercept, blacklist: ["blocked-term"] },
    });
    expect(updated.intercept.blacklist).toEqual(["blocked-term"]);
    expect(resolve("G-upsert").intercept.blacklist).toEqual(["blocked-term"]);

    const file = join(assetsDir, "G-upsert", "config.yaml");
    expect(existsSync(file)).toBe(true);
    const onDisk = groupConfigSchema.parse(parse(readFileSync(file, "utf8")));
    expect(onDisk.intercept.blacklist).toEqual(["blocked-term"]);
    expect(onDisk.meta.group_id).toBe("G-upsert");
  });

  it("upsert 落盘后新 resolver 实例可从磁盘重载", () => {
    const global = themisConfigSchema.parse({ rag: { top_k: 9 } });
    const resolver = createGroupConfigResolver({ assetsDir, global });
    const upserted = resolver.upsert("G-roundtrip", {
      ...defaultGroupConfig,
      meta: { ...defaultGroupConfig.meta, group_id: "G-roundtrip", name: "Roundtrip" },
      agent: { ...defaultGroupConfig.agent, max_iterations: 4 },
      intercept: { ...defaultGroupConfig.intercept, blacklist: ["persisted"] },
    });

    const reloaded = createGroupConfigResolver({ assetsDir, global });
    const cfg = reloaded("G-roundtrip");
    expect(cfg.agent.max_iterations).toBe(4);
    expect(cfg.intercept.blacklist).toEqual(["persisted"]);
    expect(cfg.meta.name).toBe("Roundtrip");
    expect(cfg).toEqual(upserted);
  });
});

describe("createInMemoryGroupConfigResolver", () => {
  it("懒加载默认配置并支持 upsert（不写盘）", () => {
    const resolve = createInMemoryGroupConfigResolver();
    const cfg = resolve.upsert("G-mem", {
      ...defaultGroupConfig,
      guard: { ...defaultGroupConfig.guard, blacklist: ["x"] },
    });
    expect(cfg.guard.blacklist).toEqual(["x"]);
    expect(resolve("G-mem").guard.blacklist).toEqual(["x"]);
    expect(existsSync(join(assetsDir, "G-mem", "config.yaml"))).toBe(false);
  });
});
