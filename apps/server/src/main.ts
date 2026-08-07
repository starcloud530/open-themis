import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { loadConfig } from "@themis/core";
import {
  buildRealDeps,
  discoverAssetGroups,
  resolveAssetsDir,
  seedDemoKb,
} from "@themis/runtime";
import { suitesDir } from "@themis/evals";
import { createApp } from "./app.js";

const workspaceRoot = fileURLToPath(new URL("../../..", import.meta.url));
const config = loadConfig(undefined, workspaceRoot);
const assetsDir = resolveAssetsDir(workspaceRoot);
const runtime = await buildRealDeps(config, { assetsDir });
await seedDemoKb(runtime.kbPipeline, runtime.store, assetsDir);

const dataDir = config.storage.data_dir ?? join(workspaceRoot, "data");

const app = createApp(runtime.deps, {
  traceQuery: runtime.traceQuery,
  admin: runtime,
  groupConfigAdmin: runtime.groupConfig,
  webToken: process.env.THEMIS_WEB_TOKEN?.trim() || undefined,
  listGroups: () =>
    discoverAssetGroups(assetsDir).map((id) => {
      const meta = runtime.groupConfig(id).meta;
      const displayName =
        (meta as { display_name?: string }).display_name?.trim() ||
        meta.name?.trim() ||
        (meta as { product?: string }).product?.trim();
      return displayName ? { id, label: displayName } : { id };
    }),
  ragStorage: runtime.ragStorage,
  eval: {
    casesDir: join(dataDir, "eval-web-cases"),
    suitesDir,
  },
});

serve({ fetch: app.fetch, port: config.server.port }, (info) => {
  console.log(
    `themis server listening on :${info.port} (deps: real, llm=${config.llm.provider}, storage=${config.storage.driver})`,
  );
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void runtime.shutdown().finally(() => process.exit(0));
  });
}
