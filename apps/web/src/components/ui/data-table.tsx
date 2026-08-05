"use client";

import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n-provider";
import { Button } from "@/components/ui/button";

export type DataTableColumn<T> = {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  className?: string;
  headerClassName?: string;
};

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export function DataTable<T>({
  columns,
  data,
  keyFn,
  onRowClick,
  rowActions,
  emptyState,
  className,
  /** 表体最大高度；超出内部滚动，表头 sticky */
  maxHeight = "min(60vh, 520px)",
  /** 每页条数；设为 0 关闭分页 */
  pageSize: pageSizeProp = 20,
}: {
  columns: DataTableColumn<T>[];
  data: T[];
  keyFn: (row: T) => string;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  emptyState?: ReactNode;
  className?: string;
  maxHeight?: string;
  pageSize?: number;
}) {
  const { t } = useI18n();
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(pageSizeProp);

  useEffect(() => {
    setPage(1);
  }, [data, pageSize, sortCol, sortDir]);

  const sorted = useMemo(() => {
    if (!sortCol) return data;
    const col = columns.find((c) => c.id === sortCol);
    if (!col?.sortValue) return data;
    const get = col.sortValue;
    return [...data].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [data, columns, sortCol, sortDir]);

  const paginated = pageSize > 0;
  const totalPages = paginated ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);
  const pageRows = paginated
    ? sorted.slice((safePage - 1) * pageSize, safePage * pageSize)
    : sorted;
  const from = sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = paginated ? Math.min(safePage * pageSize, sorted.length) : sorted.length;

  const toggleSort = (col: DataTableColumn<T>) => {
    if (!col.sortValue) return;
    if (sortCol === col.id) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col.id);
      setSortDir("asc");
    }
  };

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-border bg-muted/80 backdrop-blur-sm">
              {columns.map((col) => {
                const sortable = !!col.sortValue;
                const active = sortCol === col.id;
                return (
                  <th
                    key={col.id}
                    className={cn(
                      "px-4 py-2.5 text-left text-xs font-medium text-muted-foreground",
                      sortable && "cursor-pointer select-none hover:text-foreground",
                      col.headerClassName,
                    )}
                    onClick={() => toggleSort(col)}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.header}
                      {sortable &&
                        (active ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="h-3 w-3" />
                          ) : (
                            <ArrowDown className="h-3 w-3" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40" />
                        ))}
                    </span>
                  </th>
                );
              })}
              {rowActions && <th className="w-24 px-4 py-2.5" />}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr
                key={keyFn(row)}
                className={cn(
                  "group border-b border-border/60 transition-colors last:border-0",
                  onRowClick && "cursor-pointer hover:bg-muted/40",
                )}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map((col) => (
                  <td key={col.id} className={cn("px-4 py-3", col.className)}>
                    {col.cell(row)}
                  </td>
                ))}
                {rowActions && (
                  <td className="px-4 py-3 text-right opacity-0 transition-opacity group-hover:opacity-100">
                    {rowActions(row)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {paginated && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-2.5">
          <p className="text-xs tabular-nums text-muted-foreground">
            {sorted.length === 0
              ? t("ui.dataTable.pageInfo.empty")
              : t("ui.dataTable.pageInfo.range", {
                  from: String(from),
                  to: String(to),
                  total: String(sorted.length),
                })}
          </p>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {t("ui.dataTable.perPage")}
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-7 rounded-md border border-border bg-background px-1.5 text-xs outline-none focus:ring-2 focus:ring-primary/30"
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label={t("ui.dataTable.prevPage")}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="min-w-[4.5rem] text-center text-xs tabular-nums text-muted-foreground">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label={t("ui.dataTable.nextPage")}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
