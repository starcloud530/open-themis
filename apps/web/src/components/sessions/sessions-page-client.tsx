"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";
import { listSessions, formatApiError } from "@/lib/api";
import type { SessionDetail } from "@/lib/types";
import { formatTs } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ConvStateBadge } from "@/components/shared/badges";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";

export function SessionsPageClient() {
  const { groupId } = useGroup();
  const { t } = useI18n();
  const [sessions, setSessions] = useState<SessionDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const columns: DataTableColumn<SessionDetail>[] = useMemo(
    () => [
      {
        id: "id",
        header: t("sessions.col.id"),
        sortValue: (s) => s.conversation_id,
        cell: (s) => (
          <Link
            href={`/sessions/${s.conversation_id}`}
            className="font-mono text-xs text-primary hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {s.conversation_id}
          </Link>
        ),
      },
      {
        id: "state",
        header: t("sessions.col.state"),
        cell: (s) => <ConvStateBadge state={s.state} />,
      },
      {
        id: "messages",
        header: t("sessions.col.messages"),
        sortValue: (s) => s.messages.length,
        cell: (s) => <span className="tabular-nums">{s.messages.length}</span>,
        className: "text-muted-foreground",
      },
      {
        id: "updated",
        header: t("sessions.col.updated"),
        sortValue: (s) => s.updated_at,
        cell: (s) => (
          <span className="text-xs text-muted-foreground tabular-nums">{formatTs(s.updated_at)}</span>
        ),
      },
    ],
    [t],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSessions(await listSessions(groupId));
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
        title={t("sessions.title")}
        description={t("sessions.description", { groupId })}
      />

      {error && <ApiErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : (
        <DataTable
          columns={columns}
          data={sessions}
          keyFn={(s) => s.conversation_id}
          pageSize={20}
          maxHeight="min(60vh, 560px)"
          onRowClick={(s) => {
            window.location.href = `/sessions/${s.conversation_id}`;
          }}
          emptyState={
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" />}
              title={t("sessions.empty.title")}
              description={t("sessions.empty.description")}
            />
          }
        />
      )}
    </div>
  );
}
