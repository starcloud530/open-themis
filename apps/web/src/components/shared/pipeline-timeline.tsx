"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import type { SpanKind } from "@themis/contracts";
import { useI18n } from "@/lib/i18n-provider";
import { spanKindLabel } from "@/lib/i18n";
import { cn, formatDuration } from "@/lib/utils";
import { CodeBlock } from "@/components/ui/code-block";

export type PipelineSpan = {
  kind: SpanKind | string;
  input?: unknown;
  output?: unknown;
  ms: number;
  ts?: number;
};

const KIND_COLORS: Record<string, string> = {
  intercept: "bg-zinc-400",
  translate: "bg-blue-500",
  router: "bg-violet-500",
  recall: "bg-emerald-500",
  gate: "bg-amber-500",
  generate: "bg-orange-500",
  guard: "bg-red-500",
  fallback: "bg-slate-400",
};

export function PipelineTimeline({
  spans,
  running,
  meta,
  layout = "vertical",
}: {
  spans: PipelineSpan[];
  running?: boolean;
  meta?: Partial<Record<string, { label: string; icon?: ReactNode }>>;
  layout?: "vertical" | "horizontal";
}) {
  const { t } = useI18n();
  const labelFor = (kind: string) => meta?.[kind]?.label ?? spanKindLabel(t, kind);

  if (spans.length === 0 && !running) return null;

  if (layout === "horizontal") {
    const totalMs = spans.reduce((s, x) => s + x.ms, 0) || 1;
    return (
      <div className="space-y-3">
        <div className="flex h-2 overflow-hidden rounded-full bg-muted">
          {spans.map((span, i) => (
            <div
              key={`${span.kind}_${i}`}
              className={cn("h-full transition-all", KIND_COLORS[span.kind] ?? "bg-primary")}
              style={{ width: `${Math.max((span.ms / totalMs) * 100, 4)}%` }}
              title={`${labelFor(span.kind)} ${formatDuration(span.ms)}`}
            />
          ))}
          {running && spans.length === 0 && (
            <div className="h-full w-1/5 animate-pulse bg-primary/40" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {spans.map((span, i) => (
            <span key={`${span.kind}_${i}`} className="inline-flex items-center gap-1.5 text-xs">
              <span className={cn("h-2 w-2 rounded-full", KIND_COLORS[span.kind] ?? "bg-primary")} />
              {labelFor(span.kind)}
              <span className="tabular-nums text-muted-foreground">{formatDuration(span.ms)}</span>
            </span>
          ))}
          {running && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              {t("span.running")}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {spans.map((span, i) => (
        <div
          key={`${span.kind}_${i}`}
          className="animate-fade-in rounded-lg border border-border/70 bg-background px-3 py-2"
        >
          <div className="flex items-center gap-2">
            <span className={cn("h-2 w-2 rounded-full", KIND_COLORS[span.kind] ?? "bg-primary")} />
            <span className="text-xs font-medium">
              {labelFor(span.kind)}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{span.kind}</span>
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">
              {formatDuration(span.ms)}
            </span>
          </div>
          {(span.input !== undefined || span.output !== undefined) && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {span.input !== undefined && (
                <div>
                  <p className="mb-1 text-[11px] font-medium text-muted-foreground">Input</p>
                  <CodeBlock data={span.input} maxHeight="8rem" />
                </div>
              )}
              {span.output !== undefined && (
                <div>
                  <p className="mb-1 text-[11px] font-medium text-muted-foreground">Output</p>
                  <CodeBlock data={span.output} maxHeight="8rem" />
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      {running && (
        <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          {t("span.running")}
        </div>
      )}
    </div>
  );
}

export function TraceGantt({ spans, traceStart, traceEnd }: {
  spans: Array<{ kind: string; start: number; end: number }>;
  traceStart: number;
  traceEnd: number;
}) {
  const total = Math.max(traceEnd - traceStart, 1);
  return (
    <div className="relative h-10 rounded-lg border border-border bg-muted/30">
      {spans.map((span, i) => {
        const left = ((span.start - traceStart) / total) * 100;
        const width = Math.max(((span.end - span.start) / total) * 100, 1);
        return (
          <div
            key={`${span.kind}_${i}`}
            className={cn(
              "absolute top-2 h-6 rounded-md opacity-90",
              KIND_COLORS[span.kind] ?? "bg-primary",
            )}
            style={{ left: `${left}%`, width: `${width}%` }}
            title={`${span.kind} ${formatDuration(span.end - span.start)}`}
          />
        );
      })}
    </div>
  );
}
