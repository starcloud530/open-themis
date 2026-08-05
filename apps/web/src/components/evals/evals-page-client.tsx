"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Loader2, Play } from "lucide-react";
import { useGroup } from "@/lib/group-context";
import {
  listEvalResults,
  listEvalSuiteSummaries,
  formatApiError,
  startEvalRun,
  getEvalRun,
} from "@/lib/api";
import { SUITE_PRESETS } from "@/lib/eval-store";
import type { EvalCaseResult, EvalSuiteSummary } from "@/lib/types";
import { formatTs } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { CardGridSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { InputTypeBadge, SuiteLabel } from "@/components/shared/badges";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

function PassRateBar({ rate }: { rate: number }) {
  const pct = Math.round(rate * 100);
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>通过率</span>
        <span className="tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

const resultColumns: DataTableColumn<EvalCaseResult>[] = [
  {
    id: "id",
    header: "用例 ID",
    sortValue: (r) => r.case.id,
    cell: (r) => <span className="font-mono text-xs">{r.case.id}</span>,
  },
  {
    id: "suite",
    header: "套件",
    sortValue: (r) => r.case.suite,
    cell: (r) => <SuiteLabel suite={r.case.suite} />,
  },
  {
    id: "query",
    header: "Query",
    sortValue: (r) => r.case.query ?? "",
    cell: (r) => <span className="max-w-[200px] truncate block">{r.case.query}</span>,
  },
  {
    id: "result",
    header: "结果",
    sortValue: (r) => (r.passed ? 1 : 0),
    cell: (r) => (
      <Badge variant={r.passed ? "success" : "destructive"}>
        {r.passed ? "通过" : "失败"}
      </Badge>
    ),
  },
  {
    id: "input_type",
    header: "input_type",
    cell: (r) =>
      r.actual_input_type !== undefined && r.actual_input_type !== null ? (
        <InputTypeBadge type={r.actual_input_type} />
      ) : (
        "—"
      ),
  },
  {
    id: "reason",
    header: "原因",
    cell: (r) => <span className="text-muted-foreground">{r.reason}</span>,
  },
];

export function EvalsPageClient() {
  const { groupId, groupLabel } = useGroup();
  const { toast } = useToast();
  const [summaries, setSummaries] = useState<EvalSuiteSummary[]>([]);
  const [results, setResults] = useState<EvalCaseResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runSuite, setRunSuite] = useState<string>(SUITE_PRESETS[0]);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, r] = await Promise.all([
        listEvalSuiteSummaries(groupId),
        listEvalResults(groupId),
      ]);
      setSummaries(s);
      setResults(r);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRun = async () => {
    setRunning(true);
    try {
      const { run_id } = await startEvalRun(groupId, runSuite);
      toast(`已启动评测：${runSuite}`, "default");
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const run = await getEvalRun(run_id);
        if (run.status === "done" || run.status === "error") {
          if (run.status === "error") toast(run.error ?? "评测失败", "error");
          else toast("评测完成", "success");
          await load();
          break;
        }
      }
    } catch (err) {
      toast(formatApiError(err), "error");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="评测看板"
        description={`${groupId} · ${groupLabel} — 套件数据按业务线隔离展示，禁止跨线合并`}
        actions={
          <div className="flex items-center gap-2">
            <Select
              value={runSuite}
              onChange={(e) => setRunSuite(e.target.value)}
              className="min-w-[160px] font-mono text-xs"
            >
              {SUITE_PRESETS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <Button size="sm" onClick={() => void handleRun()} disabled={running}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              运行套件
            </Button>
          </div>
        }
      />

      {error && <ApiErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <>
          <CardGridSkeleton count={3} />
          <TableSkeleton rows={5} cols={6} />
        </>
      ) : (
        <>
          {summaries.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title="暂无评测数据"
              description="运行评测套件后，通过率与用例明细将在此展示"
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {summaries.map((s) => (
                <Card key={s.suite} className="shadow-none">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">
                      <SuiteLabel suite={s.suite} />
                    </CardTitle>
                    <CardDescription className="font-mono text-xs">{s.suite}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex gap-4 text-xs">
                      <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                        通过 {s.passed}
                      </span>
                      <span className="text-red-600 dark:text-red-400 tabular-nums">
                        失败 {s.failed}
                      </span>
                      <span className="text-muted-foreground tabular-nums">共 {s.total}</span>
                    </div>
                    <PassRateBar rate={s.pass_rate} />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-medium">用例明细</h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {results.length} 条 · 最近运行 {results[0] ? formatTs(results[0].ran_at) : "—"}
              </span>
            </div>
            <DataTable
              columns={resultColumns}
              data={results}
              keyFn={(r) => r.case.id}
              emptyState={
                <EmptyState
                  icon={<BarChart3 className="h-5 w-5" />}
                  title="暂无用例结果"
                  description="在知识库测试集构建用例并运行评测后查看"
                />
              }
            />
          </div>
        </>
      )}
    </div>
  );
}
