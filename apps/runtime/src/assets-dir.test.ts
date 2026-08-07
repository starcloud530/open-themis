import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveAssetsDir, THEMIS_ASSETS_DIR_ENV } from "./assets-dir.js";
import { discoverAssetGroups } from "./deps.js";

describe("resolveAssetsDir", () => {
  const workspaceRoot = "/tmp/open-themis-fixture";
  const prev = process.env[THEMIS_ASSETS_DIR_ENV];

  afterEach(() => {
    if (prev === undefined) delete process.env[THEMIS_ASSETS_DIR_ENV];
    else process.env[THEMIS_ASSETS_DIR_ENV] = prev;
  });

  it("defaults to {workspaceRoot}/assets when env unset", () => {
    delete process.env[THEMIS_ASSETS_DIR_ENV];
    expect(resolveAssetsDir(workspaceRoot, {})).toBe(join(workspaceRoot, "assets"));
  });

  it("defaults when env is empty or whitespace", () => {
    expect(resolveAssetsDir(workspaceRoot, { [THEMIS_ASSETS_DIR_ENV]: "" })).toBe(
      join(workspaceRoot, "assets"),
    );
    expect(resolveAssetsDir(workspaceRoot, { [THEMIS_ASSETS_DIR_ENV]: "  \t" })).toBe(
      join(workspaceRoot, "assets"),
    );
  });

  it("uses absolute THEMIS_ASSETS_DIR as-is", () => {
    const abs = "/private/business-assets";
    expect(resolveAssetsDir(workspaceRoot, { [THEMIS_ASSETS_DIR_ENV]: abs })).toBe(abs);
    expect(
      resolveAssetsDir(workspaceRoot, { [THEMIS_ASSETS_DIR_ENV]: `  ${abs}  ` }),
    ).toBe(abs);
  });

  it("resolves relative THEMIS_ASSETS_DIR against cwd", () => {
    const rel = "custom-assets";
    expect(resolveAssetsDir(workspaceRoot, { [THEMIS_ASSETS_DIR_ENV]: rel })).toBe(
      resolve(rel),
    );
  });

  it("reads process.env when env arg omitted", () => {
    process.env[THEMIS_ASSETS_DIR_ENV] = "/from-process-env";
    expect(resolveAssetsDir(workspaceRoot)).toBe("/from-process-env");
  });
});

describe("discoverAssetGroups with private mount layout", () => {
  it("lists real dirs and symlink-to-dir groups under resolved assets root", () => {
    const root = mkdtempSync(join(tmpdir(), "themis-assets-discover-"));
    const target = mkdtempSync(join(tmpdir(), "themis-assets-target-"));
    try {
      mkdirSync(join(root, "G-demo"));
      writeFileSync(join(root, "readme.txt"), "skip");
      mkdirSync(join(target, "kb"));
      symlinkSync(target, join(root, "G-private"));

      const assetsDir = resolveAssetsDir("/unused", { [THEMIS_ASSETS_DIR_ENV]: root });
      expect(discoverAssetGroups(assetsDir)).toEqual(["G-demo", "G-private"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
      rmSync(target, { recursive: true, force: true });
    }
  });
});
