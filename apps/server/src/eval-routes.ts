import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { Hono, MiddlewareHandler } from "hono";
import { evalCaseSchema, type EvalCase, type ThemisDeps } from "@themis/contracts";
import {
  runCase,
  runSuite,
  loadSuites,
  type CaseResult,
  type SuiteRunResult,
} from "@themis/evals";

export interface EvalAdminOpts {
  casesDir: string;
  suitesDir: string;
}

type EvalRunRecord = {
  run_id: string;
  group_id: string;
  suite: string;
  status: "running" | "done" | "error";
  started_at: number;
  finished_at?: number;
  result?: SuiteRunResult;
  error?: string;
};

const runs = new Map<string, EvalRunRecord>();
const latestResults = new Map<
  string,
  Array<{
    case: EvalCase;
    passed: boolean;
    reason: string;
    actual_input_type: number | null;
    actual_reply: string | null;
    ran_at: number;
  }>
>();
const latestSummaries = new Map<
  string,
  Array<{
    suite: string;
    group_id: string;
    total: number;
    passed: number;
    failed: number;
    pass_rate: number;
  }>
>();

function casesPath(dir: string, groupId: string): string {
  return join(dir, `${groupId}.jsonl`);
}

async function loadCases(dir: string, groupId: string, suite?: string): Promise<EvalCase[]> {
  try {
    const raw = await readFile(casesPath(dir, groupId), "utf8");
    const cases: EvalCase[] = [];
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parsed = evalCaseSchema.safeParse(JSON.parse(trimmed));
      if (parsed.success && (!suite || parsed.data.suite === suite)) {
        cases.push(parsed.data);
      }
    }
    return cases;
  } catch {
    return [];
  }
}

async function saveCases(dir: string, groupId: string, cases: EvalCase[]): Promise<void> {
  await mkdir(dir, { recursive: true });
  const body = cases.map((c) => JSON.stringify(c)).join("\n") + (cases.length ? "\n" : "");
  await writeFile(casesPath(dir, groupId), body, "utf8");
}

function persistRun(groupId: string, result: SuiteRunResult): void {
  const ranAt = Date.now();
  latestResults.set(
    groupId,
    result.cases
      .filter((c) => c.group_id === groupId)
      .map((c) => ({
        case: {
          id: c.case_id,
          suite: c.suite,
          group_id: c.group_id,
          query: c.turns[0]?.query ?? "",
          expect: { input_type_in: [0, 1, 2] },
          source: "eval-run",
        },
        passed: c.passed,
        reason:
          c.assertions.find((a) => a.status === "fail")?.detail ?? (c.passed ? "ok" : "failed"),
        actual_input_type: c.actual.input_type,
        actual_reply: c.actual.reply,
        ran_at: ranAt,
      })),
  );
  const g = result.groups.find((x) => x.group_id === groupId);
  if (g) {
    latestSummaries.set(groupId, [
      {
        suite: result.name,
        group_id: groupId,
        total: g.total,
        passed: g.passed,
        failed: g.failed,
        pass_rate: g.rate ?? 0,
      },
    ]);
  }
}

export function registerEvalRoutes(
  app: Hono,
  opts: EvalAdminOpts,
  deps: ThemisDeps,
  webAuth?: MiddlewareHandler,
): void {
  const guard = webAuth ?? (async (_c, next) => next());

  app.get("/v1/evals/cases", guard, async (c) => {
    const groupId = c.req.query("group_id");
    const suite = c.req.query("suite") ?? undefined;
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    return c.json({ cases: await loadCases(opts.casesDir, groupId, suite) });
  });

  app.post("/v1/evals/cases", guard, async (c) => {
    const parsed = evalCaseSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "invalid_request", issues: parsed.error.issues }, 400);
    }
    const item = parsed.data;
    const existing = await loadCases(opts.casesDir, item.group_id);
    await saveCases(opts.casesDir, item.group_id, [...existing.filter((x) => x.id !== item.id), item]);
    return c.json({ ok: true, case: item }, 201);
  });

  app.delete("/v1/evals/cases/:id", guard, async (c) => {
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    const existing = await loadCases(opts.casesDir, groupId);
    await saveCases(
      opts.casesDir,
      groupId,
      existing.filter((x) => x.id !== c.req.param("id")),
    );
    return c.json({ ok: true });
  });

  app.get("/v1/evals/results", guard, async (c) => {
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    return c.json(latestResults.get(groupId) ?? []);
  });

  app.get("/v1/evals/summaries", guard, async (c) => {
    const groupId = c.req.query("group_id");
    if (!groupId) return c.json({ error: "invalid_request", message: "group_id required" }, 400);
    return c.json(latestSummaries.get(groupId) ?? []);
  });

  app.post("/v1/evals/runs", guard, async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { group_id?: string; suite?: string };
    if (!body.group_id || !body.suite) {
      return c.json({ error: "invalid_request", message: "group_id and suite required" }, 400);
    }

    const { suites } = await loadSuites(opts.suitesDir);
    const suiteDef = suites.find((s) => s.name === body.suite);
    if (!suiteDef) return c.json({ error: "not_found", message: `suite ${body.suite}` }, 404);

    const runId = randomUUID();
    const record: EvalRunRecord = {
      run_id: runId,
      group_id: body.group_id,
      suite: body.suite,
      status: "running",
      started_at: Date.now(),
    };
    runs.set(runId, record);

    void (async () => {
      try {
        const webCases = await loadCases(opts.casesDir, body.group_id!, body.suite);
        let result: SuiteRunResult;

        if (webCases.length > 0) {
          const caseResults: CaseResult[] = [];
          for (const testCase of webCases) {
            caseResults.push(
              await runCase(testCase, { deps, asserters: suiteDef.asserters, goldSimilarity: 0.6 }),
            );
          }
          const passed = caseResults.filter((r) => r.passed).length;
          const total = caseResults.length;
          result = {
            name: suiteDef.name,
            level: suiteDef.level,
            hard_gate: suiteDef.hard_gate,
            threshold: suiteDef.pass_threshold,
            asserters: suiteDef.asserters,
            datasets: [`web://${body.group_id}/${body.suite}`],
            groups: [
              {
                group_id: body.group_id!,
                product:
                  body.group_id === "G-themis"
                    ? "Themis"
                    : body.group_id === "G-demo"
                      ? "Demo"
                      : body.group_id === "G-alt"
                        ? "Alt"
                        : body.group_id!,
                total,
                passed,
                failed: total - passed,
                gaps: 0,
                denominator: total,
                rate: total === 0 ? null : Math.round((passed / total) * 1e4) / 1e4,
                threshold: suiteDef.pass_threshold,
                status: total === 0 ? "skipped" : passed / total >= suiteDef.pass_threshold ? "pass" : "fail",
              },
            ],
            cases: caseResults,
            status: caseResults.every((r) => r.passed) ? "pass" : "fail",
          };
        } else {
          const run = await runSuite(suiteDef, {
            deps,
            group: body.group_id,
            allowKnownFailures: true,
          });
          result = run.result;
        }

        record.status = "done";
        record.finished_at = Date.now();
        record.result = result;
        persistRun(body.group_id!, result);
      } catch (err) {
        record.status = "error";
        record.finished_at = Date.now();
        record.error = err instanceof Error ? err.message : String(err);
      }
    })();

    return c.json({ run_id: runId, status: "running" }, 202);
  });

  app.get("/v1/evals/runs/:runId", guard, async (c) => {
    const run = runs.get(c.req.param("runId"));
    if (!run) return c.json({ error: "not_found" }, 404);
    return c.json(run);
  });
}
