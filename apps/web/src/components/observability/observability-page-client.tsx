"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity } from "lucide-react";
import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";
import { formatApiError, getTraceAggregate, listTraces } from "@/lib/api";
import type { TraceSummary } from "@/lib/types";
import { formatDuration, formatTs } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";
import { Button } from "@/components/ui/button";

const RANGE_MS = 7 * 24 * 60 * 60 * 1000;

export function ObservabilityPageClient() {
  const router = useRouter();
  const { groupId, groupLabel } = useGroup();
  const { t } = useI18n();
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [agg, setAgg] = useState({
    trace_count: 0,
    abstain_rate: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const columns: DataTableColumn<TraceSummary>[] = useMemo(
    () => [
      {
        id: "time",
        header: t("observability.col.time"),
        sortValue: (tr) => tr.start,
        cell: (tr) => (
          <span className="text-xs tabular-nums text-muted-foreground">{formatTs(tr.start)}</span>
        ),
      },
      {
        id: "query",
        header: t("observability.col.query"),
        cell: (tr) => (
          <span className="max-w-[280px] truncate block font-mono text-xs">
            {tr.query_preview ?? "—"}
          </span>
        ),
      },
      {
        id: "latency",
        header: t("observability.col.latency"),
        sortValue: (tr) => tr.end - tr.start,
        cell: (tr) => <span className="tabular-nums">{formatDuration(tr.end - tr.start)}</span>,
      },
      {
        id: "abstained",
        header: t("observability.col.abstained"),
        cell: (tr) => (
          <Badge variant={tr.abstained ? "warning" : "success"}>
            {tr.abstained ? t("common.yes") : t("common.no")}
          </Badge>
        ),
      },
      {
        id: "tokens",
        header: t("observability.col.tokens"),
        sortValue: (tr) => tr.total_tokens.prompt_tokens + tr.total_tokens.completion_tokens,
        cell: (tr) => (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {tr.total_tokens.prompt_tokens}+{tr.total_tokens.completion_tokens}
          </span>
        ),
      },
      {
        id: "trace",
        header: t("observability.col.traceId"),
        cell: (tr) => (
          <Link
            href={`/traces/${tr.trace_id}`}
            className="font-mono text-xs text-primary hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {tr.trace_id.slice(0, 8)}…
          </Link>
        ),
      },
    ],
    [t],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const to = Date.now();
    const from = to - RANGE_MS;
    try {
      const [list, aggregate] = await Promise.all([
        listTraces(groupId, from, to),
        getTraceAggregate(groupId, from, to),
      ]);
      setTraces(list);
      setAgg(aggregate);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={t("observability.title")}
        description={t("observability.description", { groupLabel, groupId })}
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            {t("observability.refresh")}
          </Button>
        }
      />

      {error && <ApiErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label={t("observability.stat.traceCount")}
              value={agg.trace_count}
            />
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label={t("observability.stat.abstainRate")}
              value={`${Math.round(agg.abstain_rate * 100)}%`}
            />
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label={t("observability.stat.promptTokens")}
              value={agg.prompt_tokens}
            />
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label={t("observability.stat.completionTokens")}
              value={agg.completion_tokens}
            />
          </div>

          <DataTable
            columns={columns}
            data={traces}
            keyFn={(tr) => tr.trace_id}
            pageSize={20}
            maxHeight="min(58vh, 560px)"
            onRowClick={(tr) => router.push(`/traces/${tr.trace_id}`)}
            emptyState={
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title={t("observability.empty.title")}
                description={t("observability.empty.description")}
                action={
                  <Link
                    href="/playground"
                    className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-muted"
                  >
                    {t("nav.tryChat")}
                  </Link>
                }
              />
            }
          />
        </>
      )}
    </div>
  );
}
