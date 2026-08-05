import { defineConfig } from "vitest/config";

const ci = !!process.env.CI;

/**
 * GitHub Actions has never had a green gate: Vitest's default pool tears down
 * while LadybugDB / zvec / mongodb-memory-server workers are still alive, which
 * surfaces as tinypool `ERR_IPC_CHANNEL_CLOSED` (no assertion failure).
 *
 * On CI: one forked process, no file parallelism. Locally keep parallel forks.
 */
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
    // Native addon crashes otherwise become an opaque "Channel closed".
    teardownTimeout: 30_000,
  },
});
