"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  CornerDownLeft,
  ExternalLink,
  FlaskConical,
  Languages,
  Loader2,
  RotateCcw,
  Send,
} from "lucide-react";
import type { InputType, ReplyResponse, SpanKind } from "@themis/contracts";
import { formatApiError, sendReply, sendReplyStream } from "@/lib/api";
import { useConsoleMode } from "@/lib/console-mode";
import { useI18n } from "@/lib/i18n-provider";
import type { MessageKey } from "@/lib/i18n";
import { markOnboardingStep } from "@/lib/onboarding";
import type { GroupId } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";
import { notifyOnboardingChanged } from "@/components/shared/ops-checklist";
import { AdvancedDisclosure } from "@/components/ui/advanced-disclosure";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { MenuSelect } from "@/components/ui/menu-select";
import { useToast } from "@/components/ui/toast";
import { PipelineTimeline } from "@/components/shared/pipeline-timeline";
import type { DatasetPrefill } from "./dataset-tab";

const STREAM_STORAGE_KEY = "themis.playground.stream";

const LANGUAGE_OPTION_KEYS = [
  { value: "", key: "kb.playground.lang.auto" as MessageKey },
  { value: "zh-CN", key: "kb.playground.lang.zhCN" as MessageKey },
  { value: "zh", key: "kb.playground.lang.zh" as MessageKey },
  { value: "en", key: "kb.playground.lang.en" as MessageKey },
] as const;

const INPUT_TYPE_KEYS: Record<InputType, MessageKey> = {
  0: "badge.inputType.auto",
  1: "badge.inputType.transfer",
  2: "badge.inputType.suggest",
};

const INPUT_TYPE_CLASS: Record<InputType, string> = {
  0: "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400",
  1: "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-400",
  2: "bg-blue-500/15 text-blue-700 ring-1 ring-blue-500/30 dark:text-blue-400",
};

function readStreamPref(): boolean {
  if (typeof window === "undefined") return true;
  const raw = localStorage.getItem(STREAM_STORAGE_KEY);
  if (raw === "0") return false;
  return true; // default on ("1" or unset)
}

function BusinessHandoffBadge({ type }: { type: InputType }) {
  const { t } = useI18n();
  const isAutoReply = type === 0;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        isAutoReply ? INPUT_TYPE_CLASS[0] : INPUT_TYPE_CLASS[1],
      )}
    >
      {t(isAutoReply ? "kb.playground.autoReply" : "kb.playground.handoff")}
    </span>
  );
}

function InputTypePill({ type }: { type: InputType }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        INPUT_TYPE_CLASS[type],
      )}
    >
      {t(INPUT_TYPE_KEYS[type])}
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

export function PlaygroundTab({
  groupId,
  onAddToDataset,
}: {
  groupId: GroupId;
  onAddToDataset: (prefill: DatasetPrefill) => void;
}) {
  const { t } = useI18n();
  const { toast } = useToast();
  const { isPro } = useConsoleMode();
  const [conversationId, setConversationId] = useState("");
  const [input, setInput] = useState("");
  const [languageCode, setLanguageCode] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [sending, setSending] = useState(false);
  const [streamEvents, setStreamEvents] = useState(true);

  useEffect(() => {
    setConversationId(makeConvId());
    setStreamEvents(readStreamPref());
  }, []);

  useEffect(() => {
    setTurns([]);
    setConversationId(makeConvId());
  }, [groupId]);

  const setStreamEventsPref = (on: boolean) => {
    setStreamEvents(on);
    localStorage.setItem(STREAM_STORAGE_KEY, on ? "1" : "0");
  };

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
    const useStream = streamEvents;
    setTurns((ts) => [
      { id, query: message, status: "running", streamed: useStream, spans: [] },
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
      if (useStream) {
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
          toast(t("kb.playground.streamFailed"), "error");
          // SSE 失败降级为同步 /api/v1/reply（信封）；同样会落盘 Trace
          patchTurn(id, { streamed: false, spans: [] });
          result = await sendReply(req);
        }
      } else {
        result = await sendReply(req);
      }
      patchTurn(id, {
        status: "done",
        result,
        latencyMs: Math.round(performance.now() - startedAt),
      });
      markOnboardingStep("tryChat");
      notifyOnboardingChanged();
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
            <CardTitle className="text-sm">{t("kb.playground.sendTitle")}</CardTitle>
            <Button variant="ghost" size="sm" onClick={resetConversation}>
              <RotateCcw className="h-3.5 w-3.5" /> {t("kb.playground.resetConversation")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <MenuSelect
              value={languageCode}
              onChange={setLanguageCode}
              ariaLabel={t("kb.playground.replyLanguage")}
              label={
                <>
                  <Languages className="h-3.5 w-3.5" />
                  {t("kb.playground.replyLanguage")}
                </>
              }
              options={LANGUAGE_OPTION_KEYS.map((o) => ({
                value: o.value,
                label: t(o.key),
              }))}
            />
            <label
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                streamEvents
                  ? "border-primary/40 bg-accent/60 text-foreground"
                  : "border-border text-muted-foreground",
              )}
              title={t("kb.playground.streamEvents.hint")}
            >
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-primary"
                checked={streamEvents}
                onChange={(e) => setStreamEventsPref(e.target.checked)}
                aria-label={t("kb.playground.streamEvents")}
              />
              <span>{t("kb.playground.streamEvents")}</span>
            </label>
            {isPro && (
              <p className="text-xs text-muted-foreground">{t("kb.playground.traceHint")}</p>
            )}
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
            placeholder={t("kb.playground.placeholder", { groupId })}
          />
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <CornerDownLeft className="h-3 w-3" /> {t("kb.playground.sendShortcut")}
            </p>
            <Button onClick={() => void send()} disabled={sending || !input.trim()}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t("kb.playground.send")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {turns.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-14 text-center">
          <div className="rounded-xl border border-border bg-muted p-3 text-muted-foreground">
            <FlaskConical className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium">{t("kb.playground.empty.title")}</p>
          <p className="text-xs text-muted-foreground">{t("kb.playground.empty.description")}</p>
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
                      {t("kb.playground.nonStreaming")}
                    </Badge>
                  )}
                </div>

                {turn.status === "running" && (
                  <div className="space-y-2">
                    {!turn.streamed && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {t("kb.playground.pipeline")}
                      </div>
                    )}
                    {turn.streamed && (
                      <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          {t("kb.playground.pipeline")}
                        </p>
                        <PipelineTimeline spans={turn.spans} running layout="horizontal" />
                      </div>
                    )}
                  </div>
                )}

                {turn.status === "done" && turn.result && (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-border bg-muted/40 p-3.5">
                      <BusinessHandoffBadge type={turn.result.input_type} />
                      <p className="mt-2.5 text-sm leading-relaxed">
                        {turn.result.reply ?? (
                          <span className="text-muted-foreground">{t("kb.playground.noAutoReply")}</span>
                        )}
                      </p>
                    </div>

                    {turn.streamed && turn.spans.length > 0 && (
                      <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          {t("kb.playground.pipeline")}
                        </p>
                        <PipelineTimeline spans={turn.spans} layout="horizontal" />
                      </div>
                    )}

                    <AdvancedDisclosure
                      key={`debug-${isPro}`}
                      title={t("kb.playground.debug")}
                      defaultOpen={isPro}
                    >
                      <div>
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          {t("kb.playground.pipeline")}
                        </p>
                        <PipelineTimeline spans={turn.spans} layout="vertical" />
                      </div>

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
                          title={t("kb.playground.traceTitle")}
                        >
                          Trace {turn.result.trace_id.slice(0, 8)}…
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>

                      <p className="font-mono text-xs text-muted-foreground">
                        conversation_id: {conversationId || "…"}
                      </p>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Link
                          href="/observability"
                          className="inline-flex h-8 items-center rounded-lg px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {t("kb.playground.observabilityLink")}
                        </Link>
                        <Button variant="outline" size="sm" onClick={() => handleAddToDataset(turn)}>
                          <FlaskConical className="h-3.5 w-3.5" /> {t("kb.playground.addToDataset")}
                        </Button>
                      </div>

                      <JsonToggle label="result" data={turn.result} />
                      <JsonToggle label="spans" data={turn.spans} />
                    </AdvancedDisclosure>
                  </div>
                )}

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
