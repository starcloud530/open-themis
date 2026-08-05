"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  CornerDownLeft,
  ExternalLink,
  Filter,
  FlaskConical,
  GitBranch,
  Languages,
  LifeBuoy,
  Loader2,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { InputType, ReplyResponse, SpanKind } from "@themis/contracts";
import { formatApiError, sendReply, sendReplyStream } from "@/lib/api";
import type { GroupId } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { PipelineTimeline } from "@/components/shared/pipeline-timeline";
import type { DatasetPrefill } from "./dataset-tab";

const LANGUAGE_OPTIONS = [
  { value: "", label: "跟随消息语言" },
  { value: "zh-CN", label: "中文 (zh-CN)" },
  { value: "zh", label: "中文 (zh)" },
  { value: "en", label: "English (en)" },
] as const;

const SPAN_META: Partial<Record<SpanKind, { label: string; icon: ReactNode }>> = {
  intercept: { label: "拦截", icon: <Filter className="h-3.5 w-3.5" /> },
  translate: { label: "翻译", icon: <Languages className="h-3.5 w-3.5" /> },
  router: { label: "意图路由", icon: <GitBranch className="h-3.5 w-3.5" /> },
  recall: { label: "召回", icon: <Search className="h-3.5 w-3.5" /> },
  gate: { label: "门控", icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
  generate: { label: "生成", icon: <Sparkles className="h-3.5 w-3.5" /> },
  guard: { label: "审核", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  fallback: { label: "兜底", icon: <LifeBuoy className="h-3.5 w-3.5" /> },
};

const INPUT_TYPE_META: Record<InputType, { label: string; className: string }> = {
  0: {
    label: "自动回复",
    className: "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400",
  },
  1: {
    label: "转人工",
    className: "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-400",
  },
  2: {
    label: "AI 建议",
    className: "bg-blue-500/15 text-blue-700 ring-1 ring-blue-500/30 dark:text-blue-400",
  },
};

function InputTypePill({ type }: { type: InputType }) {
  const meta = INPUT_TYPE_META[type];
  return (
    <span
      className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium", meta.className)}
    >
      {meta.label}
    </span>
  );
}

function JsonToggle({ label, data }: { label: string; data: unknown }) {
  const [open, setOpen] = useState(false);
  if (data === undefined || data === null) return null;
  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-xs text-primary hover:underline"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        {label}
      </button>
      {open && (
        <pre className="animate-fade-in mt-1.5 max-h-44 overflow-auto rounded-lg bg-muted p-2.5 text-xs leading-relaxed">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}

type TurnSpan = { kind: SpanKind; input?: unknown; output?: unknown; ms: number; ts: number };

type Turn = {
  id: string;
  query: string;
  status: "running" | "done" | "error";
  streamed: boolean;
  spans: TurnSpan[];
  result?: ReplyResponse;
  latencyMs?: number;
  error?: string;
};

function makeConvId(): string {
  return `playground-${Math.random().toString(36).slice(2, 10)}`;
}

function SpanTimeline({ turn }: { turn: Turn }) {
  return (
    <PipelineTimeline
      spans={turn.spans}
      running={turn.status === "running"}
      layout="horizontal"
    />
  );
}

export function PlaygroundTab({
  groupId,
  onAddToDataset,
}: {
  groupId: GroupId;
  onAddToDataset: (prefill: DatasetPrefill) => void;
}) {
  const [conversationId, setConversationId] = useState("");
  const [input, setInput] = useState("");
  const [languageCode, setLanguageCode] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setConversationId(makeConvId());
  }, []);

  useEffect(() => {
    setTurns([]);
    setConversationId(makeConvId());
  }, [groupId]);

  const resetConversation = () => {
    setConversationId(makeConvId());
    setTurns([]);
  };

  const patchTurn = (id: string, patch: Partial<Turn> | ((t: Turn) => Partial<Turn>)) => {
    setTurns((ts) =>
      ts.map((t) => (t.id === id ? { ...t, ...(typeof patch === "function" ? patch(t) : patch) } : t)),
    );
  };

  const send = async () => {
    const message = input.trim();
    if (!message || sending || !conversationId) return;
    setInput("");
    setSending(true);
    const id = `turn_${Date.now()}`;
    const startedAt = performance.now();
    setTurns((ts) => [
      { id, query: message, status: "running", streamed: true, spans: [] },
      ...ts,
    ]);
    const req = {
      group_id: groupId,
      conversation_id: conversationId,
      message,
      ...(languageCode ? { language_code: languageCode } : {}),
    };
    try {
      let result: ReplyResponse;
      try {
        result = await sendReplyStream(req, (event) => {
          if (event.type === "span") {
            const span: TurnSpan = {
              kind: event.kind,
              input: event.input,
              output: event.output,
              ms: event.ms,
              ts: event.ts,
            };
            patchTurn(id, (t) => ({ spans: [...t.spans, span] }));
          }
        });
      } catch {
        // SSE 失败降级为同步 /api/v1/reply（信封）；同样会落盘 Trace
        patchTurn(id, { streamed: false, spans: [] });
        result = await sendReply(req);
      }
      patchTurn(id, {
        status: "done",
        result,
        latencyMs: Math.round(performance.now() - startedAt),
      });
    } catch (err) {
      patchTurn(id, { status: "error", error: formatApiError(err) });
    } finally {
      setSending(false);
    }
  };

  const handleAddToDataset = (turn: Turn) => {
    if (!turn.result) return;
    const r = turn.result;
    const suite =
      r.input_type === 1 ? "must_abstain" : r.matched_type ? "template_hit" : "paraphrase_recall";
    onAddToDataset({
      query: turn.query,
      suite,
      inputTypes: [r.input_type],
      replyFamily: r.matched_type,
      goldAnswer: r.reply,
    });
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm">发送测试消息</CardTitle>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {conversationId || "…"}
              </span>
              <Button variant="ghost" size="sm" onClick={resetConversation}>
                <RotateCcw className="h-3.5 w-3.5" /> 重置会话
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Languages className="h-3.5 w-3.5" />
              回复语言
              <Select
                className="h-8 w-[160px] text-xs"
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
              >
                {LANGUAGE_OPTIONS.map((o) => (
                  <option key={o.value || "auto"} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </label>
            <p className="text-xs text-muted-foreground">
              每次发送都会写入 Trace，可在结果中跳转详情 / 可观测性
            </p>
          </div>
          <Textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void send();
              }
            }}
            placeholder={`以用户身份向 ${groupId} 提问，如 "How to cancel subscription?"`}
          />
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <CornerDownLeft className="h-3 w-3" /> Cmd + Enter 发送
            </p>
            <Button onClick={() => void send()} disabled={sending || !input.trim()}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              发送
            </Button>
          </div>
        </CardContent>
      </Card>

      {turns.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-14 text-center">
          <div className="rounded-xl border border-border bg-muted p-3 text-muted-foreground">
            <FlaskConical className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium">还没有测试记录</p>
          <p className="text-xs text-muted-foreground">
            发送一条消息，实时观察 拦截 → 翻译 → 路由 → 召回 → 门控 → 生成 → 审核 管线
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {turns.map((turn) => (
            <Card key={turn.id} className="animate-fade-in overflow-hidden">
              <CardContent className="space-y-3 p-4 pt-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium leading-relaxed">{turn.query}</p>
                  {!turn.streamed && turn.status !== "error" && (
                    <Badge variant="muted" className="shrink-0">
                      非流式
                    </Badge>
                  )}
                </div>

                {turn.status === "done" && turn.result && (
                  <div className="grid gap-3 lg:grid-cols-2">
                    <div>
                      <p className="mb-2 text-xs font-medium text-muted-foreground">管线</p>
                      <PipelineTimeline spans={turn.spans} layout="vertical" />
                    </div>
                    <div className="rounded-lg border border-border bg-muted/40 p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <InputTypePill type={turn.result.input_type} />
                      {turn.result.matched_type && (
                        <Badge variant="outline" className="font-mono">
                          {turn.result.matched_type}
                        </Badge>
                      )}
                      {turn.latencyMs !== undefined && (
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {formatDuration(turn.latencyMs)}
                        </span>
                      )}
                      <Link
                        href={`/traces/${turn.result.trace_id}`}
                        className="ml-auto flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                        title="查看本次 Trace 详情（含 span）"
                      >
                        Trace {turn.result.trace_id.slice(0, 8)}…
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed">
                      {turn.result.reply ?? (
                        <span className="text-muted-foreground">（转人工，无自动回复）</span>
                      )}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      <Link
                        href="/observability"
                        className="inline-flex h-8 items-center rounded-lg px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        可观测性列表
                      </Link>
                      <Button variant="outline" size="sm" onClick={() => handleAddToDataset(turn)}>
                        <FlaskConical className="h-3.5 w-3.5" /> 加入测试集
                      </Button>
                    </div>
                    </div>
                  </div>
                )}

                {turn.status !== "done" && <SpanTimeline turn={turn} />}

                {turn.status === "error" && (
                  <p className="rounded-lg border border-red-500/40 bg-red-500/5 px-3 py-2 text-xs text-red-500">
                    {turn.error}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
