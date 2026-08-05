import { defineConfig } from "vitest/config";

const ci = !!process.env.CI;

/**
 * GitHub Actions runners flake with default Vitest thread pool + native addons
 * (LadybugDB / zvec) and mongodb-memory-server: workers die mid-run and tinypool
 * surfaces Unhandled Rejection `ERR_IPC_CHANNEL_CLOSED` even when assertions passed.
 * Forks + fewer workers is the stable preview CI setup.
 */
export default defineConfig({
  test: {
    pool: "forks",
    fileParallelism: !ci,
    maxWorkers: ci ? 2 : undefined,
  },
});
