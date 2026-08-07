import { isAbsolute, join, resolve } from "node:path";

/** Env override for the business-assets root (outside the public repo is fine). */
export const THEMIS_ASSETS_DIR_ENV = "THEMIS_ASSETS_DIR";

/**
 * Resolve the assets root used by discoverAssetGroups / group config / QA seed / KB seed.
 *
 * - When `THEMIS_ASSETS_DIR` is set (non-empty after trim): that path wins.
 *   Absolute paths are kept; relative paths resolve against `process.cwd()`.
 * - Otherwise: `{workspaceRoot}/assets` (unchanged default for clone + CI).
 */
export function resolveAssetsDir(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env[THEMIS_ASSETS_DIR_ENV]?.trim();
  if (override) {
    return isAbsolute(override) ? override : resolve(override);
  }
  return join(workspaceRoot, "assets");
}
