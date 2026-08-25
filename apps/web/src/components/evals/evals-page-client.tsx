"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, FlaskConical, Loader2, Play } from "lucide-react";
import type { EvalCase } from "@themis/contracts";
import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";
import {
  listEvalResults,
  listEvalSuiteSummaries,
  listEvalCases,
  formatApiError,
  startEvalRun,
  getEvalRun,
} from "@/lib/api";
import { SUITE_PRESETS, loadEvalCases, saveEvalCases } from "@/lib/eval-store";
import type { EvalCaseResult, EvalSuiteSummary } from "@/lib/types";
import { cn, formatTs } from "@/lib/utils";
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
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { DatasetTab, type DatasetPrefill } from "@/components/kb/dataset-tab";

const TAB_IDS = ["runs", "dataset"] as const;
type TabId = (typeof TAB_IDS)[number];

function isTabId(value: string): value is TabId {
  return (TAB_IDS as readonly string[]).includes(value);
}

function PassRateBar({ rate }: { rate: number }) {
  const { t } = useI18n();
  const pct = Math.round(rate * 100);
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{t("evals.passRate")}</span>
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

export function EvalsPageClient() {
  const { groupId, groupLabel } = useGroup();
  const { t } = useI18n();
  const { toast } = useToast();
  const [tab, setTab] = useState<TabId>("runs");
  const [summaries, setSummaries] = useState<EvalSuiteSummary[]>([]);
  const [results, setResults] = useState<EvalCaseResult[]>([]);
  const [cases, setCases] = useState<EvalCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runSuite, setRunSuite] = useState<string>(SUITE_PRESETS[0]);
  const [running, setRunning] = useState(false);
  const [datasetPrefill, setDatasetPrefill] = useState<DatasetPrefill | null>(null);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (isTabId(hash)) setTab(hash);
    const raw = sessionStorage.getItem(`themis-dataset-prefill-${groupId}`);
    if (raw) {
      try {
        setDatasetPrefill(JSON.parse(raw) as DatasetPrefill);
        setTab("dataset");
        window.history.replaceState(null, "", "#dataset");
      } catch {
        /* ignore */
      }
      sessionStorage.removeItem(`themis-dataset-prefill-${groupId}`);
    }
  }, [groupId]);

  const switchTab = (next: TabId) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  };

  const resultColumns: DataTableColumn<EvalCaseResult>[] = useMemo(
    () => [
      {
        id: "id",
        header: t("evals.col.caseId"),
        sortValue: (r) => r.case.id,
        cell: (r) => <span className="font-mono text-xs">{r.case.id}</span>,
      },
      {
        id: "suite",
        header: t("evals.col.suite"),
        sortValue: (r) => r.case.suite,
        cell: (r) => <SuiteLabel suite={r.case.suite} />,
      },
      {
        id: "query",
        header: t("evals.col.query"),
        sortValue: (r) => r.case.query ?? "",
        cell: (r) => <span className="max-w-[200px] truncate block">{r.case.query}</span>,
      },
      {
        id: "result",
        header: t("evals.col.result"),
        sortValue: (r) => (r.passed ? 1 : 0),
        cell: (r) => (
          <Badge variant={r.passed ? "success" : "destructive"}>
            {r.passed ? t("evals.result.pass") : t("evals.result.fail")}
          </Badge>
        ),
      },
      {
        id: "input_type",
        header: t("evals.col.inputType"),
        cell: (r) =>
          r.actual_input_type !== undefined && r.actual_input_type !== null ? (
            <InputTypeBadge type={r.actual_input_type} />
          ) : (
            "—"
          ),
      },
      {
        id: "reason",
        header: t("evals.col.reason"),
        cell: (r) => <span className="text-muted-foreground">{r.reason}</span>,
      },
    ],
    [t],
  );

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
    void listEvalCases(groupId)
      .then((serverCases) => {
        if (serverCases.length > 0) {
          setCases(serverCases);
          saveEvalCases(groupId, serverCases);
        } else {
          setCases(loadEvalCases(groupId));
        }
      })
      .catch(() => setCases(loadEvalCases(groupId)));
  }, [groupId, load]);

  const handleCasesChange = (next: EvalCase[]) => {
    setCases(next);
    saveEvalCases(groupId, next);
  };

  const handleRun = async () => {
    setRunning(true);
    try {
      const { run_id } = await startEvalRun(groupId, runSuite);
      toast(t("evals.toast.started", { suite: runSuite }), "default");
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const run = await getEvalRun(run_id);
        if (run.status === "done" || run.status === "error") {
          if (run.status === "error") toast(run.error ?? t("evals.toast.failed"), "error");
          else toast(t("evals.toast.done"), "success");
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

  const tabs: TabItem<TabId>[] = [
    { id: "runs", label: t("evals.tab.runs"), icon: <BarChart3 className="h-4 w-4" /> },
    {
      id: "dataset",
      label: t("evals.tab.dataset"),
      icon: <FlaskConical className="h-4 w-4" />,
      count: cases.length,
    },
  ];

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={t("evals.title")}
        description={t("evals.description", { groupId, groupLabel })}
        actions={
          tab === "runs" ? (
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
                {t("evals.runSuite")}
              </Button>
            </div>
          ) : undefined
        }
      />

      <TabNav tabs={tabs} active={tab} onChange={switchTab} />

      <div className={cn(tab === "runs" ? "animate-fade-in space-y-6" : "hidden")}>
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
                title={t("evals.empty.title")}
                description={t("evals.empty.description")}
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
                          {t("evals.passed", { count: String(s.passed) })}
                        </span>
                        <span className="text-red-600 dark:text-red-400 tabular-nums">
                          {t("evals.failed", { count: String(s.failed) })}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {t("evals.total", { count: String(s.total) })}
                        </span>
                      </div>
                      <PassRateBar rate={s.pass_rate} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-medium">{t("evals.caseDetails")}</h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t("evals.caseDetailsSubtitle", {
                    count: String(results.length),
                    time: results[0] ? formatTs(results[0].ran_at) : "—",
                  })}
                </span>
              </div>
              <DataTable
                columns={resultColumns}
                data={results}
                keyFn={(r) => r.case.id}
                emptyState={
                  <EmptyState
                    icon={<BarChart3 className="h-5 w-5" />}
                    title={t("evals.resultsEmpty.title")}
                    description={t("evals.resultsEmpty.description")}
                  />
                }
              />
            </div>
          </>
        )}
      </div>

      <div className={cn(tab === "dataset" ? "animate-fade-in" : "hidden")}>
        <DatasetTab
          groupId={groupId}
          cases={cases}
          onCasesChange={handleCasesChange}
          prefill={datasetPrefill}
          onPrefillConsumed={() => setDatasetPrefill(null)}
        />
      </div>
    </div>
  );
}
