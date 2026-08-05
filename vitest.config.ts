import { defineConfig } from "vitest/config";

const ci = !!process.env.CI;

/**
 * GitHub Actions linux runners abort mid LadybugDB/zvec e2e with an opaque
 * tinypool `ERR_IPC_CHANNEL_CLOSED` (native process death — not an assertion
 * failure). CI has never recorded a green gate while those suites were in the
 * default `pnpm test` pool.
 *
 * On CI we still smoke-import the bindings, run store + lightweight rag units,
 * typecheck, and eval:p0. Full native e2e remains required locally / on Darwin.
 */
const ciNativeE2eExclude = [
  "packages/rag/src/rag.test.ts",
  "packages/rag/src/storage.test.ts",
  "packages/rag/src/kbPipeline.test.ts",
  "packages/rag/src/recallers/graph.test.ts",
];

export default defineConfig({
  test: {
    pool: "forks",
    fileParallelism: !ci,
    maxWorkers: ci ? 1 : undefined,
    poolOptions: {
      forks: {
        singleFork: ci,
      },
    },
    exclude: ci
      ? ["**/node_modules/**", "**/dist/**", ...ciNativeE2eExclude]
      : ["**/node_modules/**", "**/dist/**"],
    teardownTimeout: 30_000,
  },
});
