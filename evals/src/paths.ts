import { fileURLToPath } from "node:url";
import { join } from "node:path";

/** 所有路径以包根为基准，不依赖 cwd（p0 script 与 CI 的工作目录不一定相同） */
export const packageRoot = fileURLToPath(new URL("..", import.meta.url));

export const datasetsDir = join(packageRoot, "datasets");
export const suitesDir = join(packageRoot, "suites");
export const reportsDir = join(packageRoot, "reports");

/** 种子用例（扁平字段）相对包根：evals/fixtures/eval_cases_seed.jsonl */
export const seedCasesFile = join(packageRoot, "fixtures", "eval_cases_seed.jsonl");
