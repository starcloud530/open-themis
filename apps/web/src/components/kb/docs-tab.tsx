"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  PenLine,
  Plus,
  Trash2,
} from "lucide-react";
import { createKbDoc, deleteKbDoc, formatApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n-provider";
import type { MessageKey } from "@/lib/i18n";
import type { GroupId, KbDocView } from "@/lib/types";
import { cn, formatTs } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { Dropzone } from "@/components/ui/dropzone";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

/** Backend POST is a long sync call; stage progress is client-side until the real response. */
const STAGE_KEYS = [
  "kb.docs.stage.parse",
  "kb.docs.stage.translate",
  "kb.docs.stage.vectorize",
  "kb.docs.stage.ingest",
] as const satisfies readonly MessageKey[];

type QueueItem = {
  id: string;
  filename: string;
  title: string;
  content: string;
  sourceLang: string;
  status: "queued" | "processing" | "done" | "error";
  stage: number;
  chunks?: number;
  error?: string;
};

function detectLang(content: string): string {
  return /[\u4e00-\u9fff]/.test(content) ? "zh" : "en";
}

function titleFromFile(filename: string, content: string): string {
  const heading = content.match(/^#\s+(.+)$/m);
  if (heading?.[1]) return heading[1].trim();
  return filename.replace(/\.(md|txt)$/i, "");
}

function StageSteps({ item }: { item: QueueItem }) {
  const { t } = useI18n();
  return (
    <div className="mt-2.5 flex items-center gap-1.5">
      {STAGE_KEYS.map((key, i) => {
        const label = t(key);
        const isDone =
          item.status === "done" || (item.status === "processing" && i < item.stage);
        const isActive = item.status === "processing" && i === item.stage;
        return (
          <div key={key} className="flex items-center gap-1.5">
            {i > 0 && (
              <span
                className={cn(
                  "h-px w-4 sm:w-6",
                  isDone || isActive ? "bg-primary/50" : "bg-border",
                )}
              />
            )}
            <span
              className={cn(
                "flex items-center gap-1 text-xs transition-colors",
                isDone ? "text-primary" : isActive ? "font-medium text-foreground" : "text-muted-foreground/70",
              )}
            >
              {isDone ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : isActive ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-border" />
              )}
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function DocsTab({
  groupId,
  docs,
  onReload,
  onError,
}: {
  groupId: GroupId;
  docs: KbDocView[];
  onReload: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const { t } = useI18n();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const pendingRef = useRef<QueueItem[]>([]);
  const runningRef = useRef(false);

  const [manualForm, setManualForm] = useState({ title: "", content: "", source_lang: "en" });
  const [addOpen, setAddOpen] = useState(false);

  const [viewDoc, setViewDoc] = useState<KbDocView | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const patchItem = (id: string, patch: Partial<QueueItem>) => {
    setQueue((q) => q.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  };

  const runQueue = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    while (pendingRef.current.length > 0) {
      const item = pendingRef.current.shift()!;
      patchItem(item.id, { status: "processing", stage: 0 });
      const started = performance.now();
      const stageTimer = setInterval(() => {
        const elapsed = performance.now() - started;
        const stage = elapsed < 600 ? 0 : elapsed < 1200 ? 1 : 2;
        patchItem(item.id, { status: "processing", stage });
      }, 200);
      try {
        const res = await createKbDoc({
          group_id: groupId,
          title: item.title,
          content: item.content,
          source_lang: item.sourceLang,
        });
        patchItem(item.id, { status: "done", stage: STAGE_KEYS.length - 1, chunks: res.chunks });
      } catch (err) {
        patchItem(item.id, { status: "error", error: formatApiError(err) });
      } finally {
        clearInterval(stageTimer);
      }
    }
    runningRef.current = false;
    await onReload();
  };

  const enqueue = (items: Omit<QueueItem, "id" | "status" | "stage">[]) => {
    const queued: QueueItem[] = items.map((item, i) => ({
      ...item,
      id: `up_${Date.now()}_${i}`,
      status: "queued",
      stage: 0,
    }));
    pendingRef.current.push(...queued);
    setQueue((q) => [...q, ...queued]);
    void runQueue();
  };

  const handleFiles = async (files: File[]) => {
    onError(null);
    const items = await Promise.all(
      files.map(async (file) => {
        const content = await file.text();
        return {
          filename: file.name,
          title: titleFromFile(file.name, content),
          content,
          sourceLang: detectLang(content),
        };
      }),
    );
    enqueue(items.filter((i) => i.content.trim().length > 0));
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.title.trim() || !manualForm.content.trim()) return;
    onError(null);
    enqueue([
      {
        filename: t("kb.docs.manualFilename"),
        title: manualForm.title.trim(),
        content: manualForm.content,
        sourceLang: manualForm.source_lang,
      },
    ]);
    setManualForm({ title: "", content: "", source_lang: "en" });
    setAddOpen(false);
  };

  const handleDelete = async (docId: string) => {
    setDeletingId(docId);
    try {
      await deleteKbDoc(groupId, docId);
      setConfirmDeleteId(null);
      await onReload();
    } catch (err) {
      onError(formatApiError(err));
    } finally {
      setDeletingId(null);
    }
  };

  const finished = queue.filter((i) => i.status === "done" || i.status === "error").length;
  const queueActive = queue.length > 0 && finished < queue.length;
  const hasDocs = docs.length > 0;

  const docColumns: DataTableColumn<KbDocView>[] = [
    {
      id: "title",
      header: t("kb.docs.col.title"),
      sortValue: (d) => d.title,
      cell: (d) => (
        <button type="button" className="font-medium hover:text-primary" onClick={() => setViewDoc(d)}>
          {d.title}
        </button>
      ),
    },
    {
      id: "lang",
      header: t("kb.docs.col.lang"),
      cell: (d) => (
        <Badge variant="outline" className="font-mono uppercase">
          {d.source_lang}
        </Badge>
      ),
    },
    {
      id: "chunks",
      header: t("kb.docs.col.chunks"),
      sortValue: (d) => d.chunk_count,
      cell: (d) => <span className="tabular-nums text-muted-foreground">{d.chunk_count}</span>,
    },
    {
      id: "status",
      header: t("kb.docs.col.index"),
      cell: (d) => (
        <Badge variant={d.index_status === "failed" ? "destructive" : "success"}>
          {d.index_status ?? "ready"}
        </Badge>
      ),
    },
    {
      id: "created",
      header: t("kb.docs.col.created"),
      sortValue: (d) => d.created_at,
      cell: (d) => (
        <span className="text-xs tabular-nums text-muted-foreground">{formatTs(d.created_at)}</span>
      ),
    },
  ];

  const addForm = (
    <div className="space-y-5">
      <Dropzone
        accept=".md,.txt"
        extensions={["md", "txt"]}
        onFiles={(files) => {
          void handleFiles(files);
          setAddOpen(false);
        }}
        hint={t("kb.docs.dropzoneHint")}
        className="min-h-[140px] py-6"
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <PenLine className="h-4 w-4 text-muted-foreground" />
            {t("kb.docs.manualEntry")}
          </CardTitle>
          <CardDescription>{t("kb.docs.manualEntryDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleManualSubmit} className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
              <div className="space-y-1.5">
                <Label>{t("kb.docs.title")}</Label>
                <Input
                  required
                  value={manualForm.title}
                  onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                  placeholder={t("kb.docs.placeholder.title")}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("kb.docs.sourceLang")}</Label>
                <Select
                  className="w-full"
                  value={manualForm.source_lang}
                  onChange={(e) => setManualForm({ ...manualForm, source_lang: e.target.value })}
                >
                  <option value="en">EN</option>
                  <option value="zh">{t("kb.docs.lang.zh")}</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t("kb.docs.content")}</Label>
              <Textarea
                required
                rows={8}
                className="resize-none"
                value={manualForm.content}
                onChange={(e) => setManualForm({ ...manualForm, content: e.target.value })}
                placeholder={t("kb.docs.placeholder.content")}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm">
                {t("kb.docs.enqueue")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="space-y-5">
      {queue.length > 0 && (
        <Card className="animate-fade-in">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">{t("kb.docs.importQueue")}</CardTitle>
              <div className="flex items-center gap-3">
                <span className="text-xs tabular-nums text-muted-foreground">
                  {finished}/{queue.length}
                </span>
                {!queueActive && (
                  <Button variant="ghost" size="sm" onClick={() => setQueue([])}>
                    {t("kb.docs.clear")}
                  </Button>
                )}
              </div>
            </div>
            <Progress value={(finished / queue.length) * 100} className="mt-2" />
          </CardHeader>
          <CardContent className="space-y-2">
            {queue.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "animate-fade-in rounded-lg border border-border px-3 py-2.5",
                  item.status === "error" && "border-red-500/50 bg-red-500/5",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.filename} · {item.sourceLang}
                    </p>
                  </div>
                  {item.status === "done" && (
                    <Badge variant="success" className="shrink-0 tabular-nums">
                      {t("common.chunks", { count: String(item.chunks ?? 0) })}
                    </Badge>
                  )}
                  {item.status === "queued" && (
                    <Badge variant="muted" className="shrink-0">
                      {t("kb.docs.queued")}
                    </Badge>
                  )}
                  {item.status === "error" && (
                    <span className="flex shrink-0 items-center gap-1 text-xs text-red-500">
                      <AlertCircle className="h-3.5 w-3.5" /> {t("kb.docs.failed")}
                    </span>
                  )}
                </div>
                {item.status === "error" ? (
                  <p className="mt-1.5 text-xs text-red-500/90">{item.error}</p>
                ) : (
                  item.status !== "queued" && <StageSteps item={item} />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!hasDocs ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title={t("kb.docs.empty.title")}
          description={t("kb.docs.empty.description")}
          action={
            <Button type="button" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" />
              {t("kb.empty.docs.cta")}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <h3 className="text-sm font-medium">{t("kb.docs.listTitle")}</h3>
              <span className="text-xs text-muted-foreground">
                {t("kb.docs.listSubtitle", { count: String(docs.length) })}
              </span>
            </div>
            <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {t("kb.addDoc")}
            </Button>
          </div>
          <DataTable
            columns={docColumns}
            data={docs}
            keyFn={(d) => d.doc_id}
            pageSize={10}
            maxHeight="min(50vh, 420px)"
            rowActions={(doc) =>
              confirmDeleteId === doc.doc_id ? (
                <div className="flex items-center gap-1">
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={deletingId === doc.doc_id}
                    onClick={() => void handleDelete(doc.doc_id)}
                  >
                    {t("common.confirm")}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
                    {t("common.cancel")}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setViewDoc(doc)}>
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(doc.doc_id)}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              )
            }
          />
        </div>
      )}

      <Drawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t("kb.addDoc")}
        description={t("kb.docs.manualEntryDesc")}
        widthClassName="max-w-2xl"
      >
        {addForm}
      </Drawer>

      <Drawer
        open={viewDoc !== null}
        onClose={() => setViewDoc(null)}
        title={viewDoc?.title ?? ""}
        description={
          viewDoc && (
            <span className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono uppercase">
                {viewDoc.source_lang}
              </Badge>
              {viewDoc.chunk_count !== undefined && (
                <Badge variant="muted" className="tabular-nums">
                  {viewDoc.chunk_count} chunks
                </Badge>
              )}
              <span className="text-xs tabular-nums">{formatTs(viewDoc.created_at)}</span>
            </span>
          )
        }
      >
        <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-4 font-sans text-sm leading-relaxed">
          {viewDoc?.content}
        </pre>
      </Drawer>
    </div>
  );
}
