"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity } from "lucide-react";
import { useGroup } from "@/lib/group-context";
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

const columns: DataTableColumn<TraceSummary>[] = [
  {
    id: "time",
    header: "时间",
    sortValue: (t) => t.start,
    cell: (t) => <span className="text-xs tabular-nums text-muted-foreground">{formatTs(t.start)}</span>,
  },
  {
    id: "query",
    header: "Query",
    cell: (t) => (
      <span className="max-w-[280px] truncate block font-mono text-xs">
        {t.query_preview ?? "—"}
      </span>
    ),
  },
  {
    id: "latency",
    header: "延迟",
    sortValue: (t) => t.end - t.start,
    cell: (t) => <span className="tabular-nums">{formatDuration(t.end - t.start)}</span>,
  },
  {
    id: "abstained",
    header: "拒答",
    cell: (t) => (
      <Badge variant={t.abstained ? "warning" : "success"}>{t.abstained ? "是" : "否"}</Badge>
    ),
  },
  {
    id: "tokens",
    header: "Tokens",
    sortValue: (t) => t.total_tokens.prompt_tokens + t.total_tokens.completion_tokens,
    cell: (t) => (
      <span className="font-mono text-xs tabular-nums text-muted-foreground">
        {t.total_tokens.prompt_tokens}+{t.total_tokens.completion_tokens}
      </span>
    ),
  },
  {
    id: "trace",
    header: "Trace ID",
    cell: (t) => (
      <Link
        href={`/traces/${t.trace_id}`}
        className="font-mono text-xs text-primary hover:underline"
        onClick={(e) => e.stopPropagation()}
      >
        {t.trace_id.slice(0, 8)}…
      </Link>
    ),
  },
];

export function ObservabilityPageClient() {
  const router = useRouter();
  const { groupId, groupLabel } = useGroup();
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [agg, setAgg] = useState({
    trace_count: 0,
    abstain_rate: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        title="可观测性"
        description={`${groupLabel}（${groupId}）最近 7 天 Trace 与聚合指标`}
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            刷新
          </Button>
        }
      />

      {error && <ApiErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={<Activity className="h-4 w-4" />} label="Trace 数" value={agg.trace_count} />
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label="拒答率"
              value={`${Math.round(agg.abstain_rate * 100)}%`}
            />
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label="Prompt Tokens"
              value={agg.prompt_tokens}
            />
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label="Completion Tokens"
              value={agg.completion_tokens}
            />
          </div>

          <DataTable
            columns={columns}
            data={traces}
            keyFn={(t) => t.trace_id}
            pageSize={20}
            maxHeight="min(58vh, 560px)"
            onRowClick={(t) => router.push(`/traces/${t.trace_id}`)}
            emptyState={
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title="暂无 Trace"
                description="在 Playground 发送测试消息后将产生可追踪记录"
              />
            }
          />
        </>
      )}
    </div>
  );
}
