import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ThemisDeps } from "@themis/contracts";
import { loadConfig } from "@themis/core";
import { buildMockDeps } from "@themis/mocks";
import { buildRealDeps, resolveAssetsDir } from "@themis/runtime";
import { createJudge } from "@themis/benchmarker";
import { runSuites } from "../executor.js";
import { createTemplateCapabilityProbe } from "../gap.js";
import { renderSummary, writeReport } from "../report.js";
import { loadSuites, selectSuites } from "../suite.js";
import { packageRoot, reportsDir, suitesDir } from "../paths.js";

/**
 * P0 闸门 CLI。
 *
 * exit code：0 = 全部达线；1 = 有 P0 套件不达线（禁止发版）；2 = 执行错误（数据集/套件坏了）
 */

interface Cli {
  suites: string;
  group: string | null;
  out: string;
  deps: "real" | "mock";
  allowKnownFailures: boolean;
  judge: boolean;
  help: boolean;
}

const usage = `
用法：tsx src/runner/main.ts [options]

  --suites <p0|p1|all|name[,name]>  选套件（默认 p0）
  --suite <name>                    等价于 --suites <name>
  --group <G-demo|G-alt|G-themis>   只跑某业务线
  --out <dir>                       报告目录（默认 evals/reports）
  --deps <real|mock>                被测依赖（默认 real：真实组件 + assets/qa 话术库）
  --allow-known-failures            被测依赖能力缺口不计入闸门分母（安全类套件不豁免）
  --judge                           开启 L2 LLM 裁判断言（advisory，不参与闸门）
  -h, --help                        显示帮助

exit code：0 达线 / 1 闸门失败 / 2 执行错误
`.trim();

function parseArgs(argv: readonly string[]): Cli {
  const cli: Cli = {
    suites: "p0",
    group: null,
    out: reportsDir,
    deps: "real",
    allowKnownFailures: false,
    judge: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    // pnpm run 会原样透传 "--" 分隔符，跳过
    if (arg === "--") continue;
    const next = (): string => {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) throw new Error(`${arg} 缺少取值`);
      i++;
      return v;
    };
    switch (arg) {
      case "--suites":
      case "--suite":
        cli.suites = next();
        break;
      case "--group":
        cli.group = next();
        break;
      case "--out":
        cli.out = next();
        break;
      case "--deps": {
        const v = next();
        if (v !== "real" && v !== "mock") throw new Error(`--deps 只接受 real|mock，收到：${v}`);
        cli.deps = v;
        break;
      }
      case "--allow-known-failures":
        cli.allowKnownFailures = true;
        break;
      case "--judge":
        cli.judge = true;
        break;
      case "-h":
      case "--help":
        cli.help = true;
        break;
      default:
        if (arg !== undefined && arg.length > 0) throw new Error(`未知参数：${arg}`);
    }
  }
  return cli;
}

interface BuiltDeps {
  deps: ThemisDeps;
  label: string;
  cleanup: () => Promise<void>;
}

/**
 * 默认真实依赖组装（@themis/runtime）：真实 agent/harness/rag/guard/intercept +
 * assets/{groupId}/ 资产（qa.jsonl + config.yaml）+ 临时 rag 数据目录；
 * llm/embedding 仍按 config（默认 mock 可离线跑）。
 * --deps mock 回退全 mock 链路（runner 机制回归用）。
 */
async function buildDeps(kind: "real" | "mock"): Promise<BuiltDeps> {
  if (kind === "mock") {
    return {
      deps: buildMockDeps(),
      label: "@themis/mocks buildMockDeps()（全 mock 链路）",
      cleanup: async () => {},
    };
  }
  const workspaceRoot = join(packageRoot, "..");
  const assetsDir = resolveAssetsDir(workspaceRoot);
  const dataDir = mkdtempSync(join(tmpdir(), "themis-eval-"));
  // 读取真实配置（THEMIS_CONFIG > ./config.yaml > 默认），LLM 走 config；
  // 存储强制 memory + 临时目录，保证评测隔离、不污染 Mongo/线上 rag 数据。
  // 显式指向仓库根配置：runner cwd 是 evals/，相对路径解析会静默回退 mock
  const rootLocal = join(workspaceRoot, "config.local.yaml");
  const configPath =
    process.env.THEMIS_CONFIG ??
    (existsSync(rootLocal) ? rootLocal : join(workspaceRoot, "config.yaml"));
  const config = structuredClone(loadConfig(configPath));
  config.storage.driver = "memory";
  config.storage.data_dir = dataDir;
  const runtime = await buildRealDeps(config, { assetsDir, dataDir });
  return {
    deps: runtime.deps,
    label: `@themis/runtime buildRealDeps()（真实组件 + assets/{groupId}/ 资产，llm=${config.llm.provider}/embed=${config.embedding.provider}）`,
    cleanup: async () => {
      await runtime.shutdown();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

async function main(): Promise<number> {
  const cli = parseArgs(process.argv.slice(2));
  if (cli.help) {
    console.log(usage);
    return 0;
  }

  const { suites: allSuites, issues: suiteIssues } = await loadSuites(suitesDir);
  if (suiteIssues.length > 0) {
    for (const i of suiteIssues) console.error(`套件定义错误 ${i.file}: ${i.message}`);
    return 2;
  }
  const selected = selectSuites(allSuites, cli.suites);
  if (selected.length === 0) {
    console.error(`没有匹配的套件：${cli.suites}（可用：${allSuites.map((s) => s.name).join(", ")}）`);
    return 2;
  }

  const { deps, label, cleanup } = await buildDeps(cli.deps);
  let report;
  try {
    report = await runSuites(selected, {
      deps,
      selector: cli.suites,
      depsLabel: label,
      group: cli.group,
      allowKnownFailures: cli.allowKnownFailures,
      // 缺口探测始终跑（报告里标注失败归因），但只有显式 --allow-known-failures 才影响闸门分母
      gapProbe: createTemplateCapabilityProbe(deps),
      judge: cli.judge ? createJudge(deps.llm) : null,
    });
  } finally {
    await cleanup();
  }

  console.log(renderSummary(report));
  const written = await writeReport(report, cli.out);
  console.log(`报告：${written.markdown}`);
  console.log(`明细：${written.json}`);

  if (report.issues.length > 0) {
    for (const i of report.issues) console.error(`数据集错误 ${i.file}:${i.line} ${i.message}`);
    return 2;
  }
  return report.gate.status === "pass" ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error(`执行错误：${err instanceof Error ? err.stack : String(err)}`);
    process.exit(2);
  });
