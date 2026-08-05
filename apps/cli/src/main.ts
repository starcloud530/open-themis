import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createNdjsonWriter } from "@themis/channel";
import { loadConfig, runReply } from "@themis/core";
import { buildMockDeps } from "@themis/mocks";
import { buildRealDeps } from "@themis/runtime";

/**
 * themis CLI：与服务共用同一套 core，NDJSON 事件流输出到 stdout。
 * 用法：
 *   pnpm cli --group G-themis --message "How do I get started?" --mock
 *   pnpm cli --group G-themis "What is Themis?" --mock
 * 默认真实依赖组装（assets/qa 话术库）；--mock 回退全 mock 链路。
 */
const argv = process.argv.slice(2);
// 根脚本 `pnpm --filter … start --` 会插入裸 `--`，若不剥掉则后续选项全变 positional
while (argv[0] === "--") argv.shift();

const { values, positionals } = parseArgs({
  args: argv,
  allowPositionals: true,
  options: {
    group: { type: "string", short: "g", default: "G-themis" },
    conversation: { type: "string", short: "c", default: "cli-session" },
    message: { type: "string", short: "m" },
    config: { type: "string" },
    mock: { type: "boolean", default: false },
  },
});

const message = values.message ?? positionals.find((p) => p.length > 0 && p !== "--") ?? "";
if (!message) {
  process.stderr.write(
    'usage: themis --group G-themis --message "How do I get started?" [--mock]\n' +
      '   or: themis --group G-themis "What is Themis?" [--mock]\n',
  );
  process.exit(2);
}

const emit = createNdjsonWriter(process.stdout);

// cli → apps → themis 根
const workspaceRoot = fileURLToPath(new URL("../../..", import.meta.url));
const config = loadConfig(values.config, workspaceRoot);

const runtime = values.mock
  ? null
  : await buildRealDeps(config, { assetsDir: join(workspaceRoot, "assets") });
const deps = runtime?.deps ?? buildMockDeps(config);

await runReply(
  deps,
  {
    group_id: values.group!,
    conversation_id: values.conversation!,
    message,
  },
  emit,
);

await runtime?.shutdown();
