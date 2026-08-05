import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bucketByDatasetFile, convertSeedJsonl } from "../convert.js";
import { serializeDataset } from "../dataset.js";
import { datasetsDir, seedCasesFile } from "../paths.js";

/**
 * 种子集导入：evals/fixtures/eval_cases_seed.jsonl（扁平字段）→ datasets/*.jsonl（契约 evalCaseSchema）。
 * 幂等：重跑覆盖同名文件；用例是验收资产，改动要走 Git diff 审阅。
 */
async function main(): Promise<number> {
  const text = await readFile(seedCasesFile, "utf8");
  const { cases, errors } = convertSeedJsonl(text);
  if (errors.length > 0) {
    for (const e of errors) console.error(`种子第 ${e.line} 行转换失败：${e.message}`);
    return 2;
  }

  await mkdir(datasetsDir, { recursive: true });
  const buckets = bucketByDatasetFile(cases);
  for (const [file, bucket] of buckets) {
    const sorted = [...bucket].sort((a, b) => a.id.localeCompare(b.id));
    await writeFile(join(datasetsDir, file), serializeDataset(sorted), "utf8");
    console.log(`${file.padEnd(34)} ${String(sorted.length).padStart(3)} 条`);
  }
  console.log(`\n共导入 ${cases.length} 条，落 ${buckets.size} 个数据集文件 → ${datasetsDir}`);
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.stack : String(err));
    process.exit(2);
  });
