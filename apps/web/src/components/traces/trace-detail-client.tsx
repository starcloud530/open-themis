"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, AlertCircle, FlaskConical } from "lucide-react";
import type { TraceSpan } from "@themis/contracts";
import { getTrace } from "@/lib/api";
import { useI18n } from "@/lib/i18n-provider";
import type { TraceDetail } from "@/lib/types";
import { formatDuration, formatTs, cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import { TableSkeleton } from "@/components/ui/skeleton";
import { TraceGantt } from "@/components/shared/pipeline-timeline";

function SpanRow({ span, depth, all }: { span: TraceSpan; depth: number; all: TraceSpan[] }) {
  const children = all.filter((s) => s.parent_id === span.span_id);
  const duration = span.end - span.start;

  return (
    <div className="border-l border-border/80" style={{ marginLeft: depth * 16 }}>
      <div
        className={cn(
          "mb-2 rounded-lg border border-border p-3",
          span.error && "border-red-500/50 bg-red-500/5",
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono">
            {span.kind}
          </Badge>
          <span className="text-xs tabular-nums text-muted-foreground">{formatDuration(duration)}</span>
          {span.tokens && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {span.tokens.prompt_tokens}+{span.tokens.completion_tokens} tokens
            </span>
          )}
          {span.error && (
            <span className="flex items-center gap-1 text-xs text-red-500">
              <AlertCircle className="h-3 w-3" /> {span.error}
            </span>
          )}
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Input</div>
            <CodeBlock data={span.input} maxHeight="10rem" />
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Output</div>
            <CodeBlock data={span.output} maxHeight="10rem" />
          </div>
        </div>
      </div>
      {children.map((child) => (
        <SpanRow key={child.span_id} span={child} depth={depth + 1} all={all} />
      ))}
    </div>
  );
}

export function TraceDetailClient({ traceId }: { traceId: string }) {
  const { t } = useI18n();
  const [trace, setTrace] = useState<TraceDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void getTrace(traceId).then((t) => {
      setTrace(t);
      setLoading(false);
    });
  }, [traceId]);

  const roots = useMemo(() => trace?.spans.filter((s) => !s.parent_id) ?? [], [trace]);

  if (loading) return <TableSkeleton rows={4} cols={3} />;
  if (!trace) return <p className="text-sm text-red-500">{t("trace.notFound")}</p>;

  const totalMs = trace.end - trace.start;
  const queryPreview =
    typeof trace.input === "object" && trace.input && "message" in (trace.input as object)
      ? String((trace.input as { message: string }).message)
      : null;

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/observability">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" /> {t("common.back")}
          </Button>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-mono text-lg font-semibold">{trace.trace_id}</h1>
          <p className="text-sm text-muted-foreground">
            {trace.group_id} · {formatDuration(totalMs)} · {formatTs(trace.start)}
          </p>
        </div>
        {queryPreview && (
          <Link href={`/evals#dataset`}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                sessionStorage.setItem(
                  `themis-dataset-prefill-${trace.group_id}`,
                  JSON.stringify({
                    query: queryPreview,
                    suite: "template_hit",
                    inputTypes: [0],
                    replyFamily: null,
                  }),
                );
              }}
            >
              <FlaskConical className="h-3.5 w-3.5" /> {t("kb.playground.addToDataset")}
            </Button>
          </Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardDescription>{t("trace.totalDuration")}</CardDescription>
            <CardTitle className="text-lg tabular-nums">{formatDuration(totalMs)}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardDescription>Prompt Tokens</CardDescription>
            <CardTitle className="text-lg tabular-nums">{trace.total_tokens.prompt_tokens}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardDescription>Completion Tokens</CardDescription>
            <CardTitle className="text-lg tabular-nums">{trace.total_tokens.completion_tokens}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardDescription>Abstained</CardDescription>
            <CardTitle className="text-lg">{trace.abstained ? t("common.yes") : t("common.no")}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{t("trace.timeline")}</CardTitle>
        </CardHeader>
        <CardContent>
          <TraceGantt spans={trace.spans} traceStart={trace.start} traceEnd={trace.end} />
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-sm">{t("trace.spanTree")}</CardTitle>
          <CardDescription>{t("trace.spanCount", { count: String(trace.spans.length) })}</CardDescription>
        </CardHeader>
        <CardContent>
          {roots.map((span) => (
            <SpanRow key={span.span_id} span={span} depth={0} all={trace.spans} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
