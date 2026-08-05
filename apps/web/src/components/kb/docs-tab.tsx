"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  PenLine,
  Trash2,
} from "lucide-react";
import { createKbDoc, deleteKbDoc, formatApiError } from "@/lib/api";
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

/** 后端 POST 为同步长调用，阶段进度在客户端按计时器推进，入库以真实返回为准 */
const STAGES = ["解析", "翻译", "向量化", "入库"] as const;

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
  return (
    <div className="mt-2.5 flex items-center gap-1.5">
      {STAGES.map((label, i) => {
        const isDone =
          item.status === "done" || (item.status === "processing" && i < item.stage);
        const isActive = item.status === "processing" && i === item.stage;
        return (
          <div key={label} className="flex items-center gap-1.5">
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
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const pendingRef = useRef<QueueItem[]>([]);
  const runningRef = useRef(false);

  const [manualForm, setManualForm] = useState({ title: "", content: "", source_lang: "en" });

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
        patchItem(item.id, { status: "done", stage: STAGES.length - 1, chunks: res.chunks });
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
        filename: "手动录入",
        title: manualForm.title.trim(),
        content: manualForm.content,
        sourceLang: manualForm.source_lang,
      },
    ]);
    setManualForm({ title: "", content: "", source_lang: "en" });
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

  const docColumns: DataTableColumn<KbDocView>[] = [
    {
      id: "title",
      header: "标题",
      sortValue: (d) => d.title,
      cell: (d) => (
        <button type="button" className="font-medium hover:text-primary" onClick={() => setViewDoc(d)}>
          {d.title}
        </button>
      ),
    },
    {
      id: "lang",
      header: "语言",
      cell: (d) => (
        <Badge variant="outline" className="font-mono uppercase">
          {d.source_lang}
        </Badge>
      ),
    },
    {
      id: "chunks",
      header: "Chunks",
      sortValue: (d) => d.chunk_count,
      cell: (d) => <span className="tabular-nums text-muted-foreground">{d.chunk_count}</span>,
    },
    {
      id: "status",
      header: "索引",
      cell: (d) => (
        <Badge variant={d.index_status === "failed" ? "destructive" : "success"}>
          {d.index_status ?? "ready"}
        </Badge>
      ),
    },
    {
      id: "created",
      header: "创建时间",
      sortValue: (d) => d.created_at,
      cell: (d) => (
        <span className="text-xs tabular-nums text-muted-foreground">{formatTs(d.created_at)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <Dropzone
          accept=".md,.txt"
          extensions={["md", "txt"]}
          onFiles={(files) => void handleFiles(files)}
          hint="支持 .md / .txt，多文件依次入库"
          className="h-full min-h-[200px] py-8"
        />

        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <PenLine className="h-4 w-4 text-muted-foreground" />
              手动录入
            </CardTitle>
            <CardDescription>粘贴标题与正文，加入导入队列</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <form onSubmit={handleManualSubmit} className="flex flex-1 flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
                <div className="space-y-1.5">
                  <Label>标题</Label>
                  <Input
                    required
                    value={manualForm.title}
                    onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                    placeholder="如：取消订阅指南"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>源语言</Label>
                  <Select
                    className="w-full"
                    value={manualForm.source_lang}
                    onChange={(e) => setManualForm({ ...manualForm, source_lang: e.target.value })}
                  >
                    <option value="en">EN</option>
                    <option value="zh">中文</option>
                  </Select>
                </div>
              </div>
              <div className="flex min-h-0 flex-1 flex-col space-y-1.5">
                <Label>内容</Label>
                <Textarea
                  required
                  rows={5}
                  className="min-h-[100px] flex-1 resize-none"
                  value={manualForm.content}
                  onChange={(e) => setManualForm({ ...manualForm, content: e.target.value })}
                  placeholder="粘贴文档内容…"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm">
                  加入导入队列
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {queue.length > 0 && (
        <Card className="animate-fade-in">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">导入队列</CardTitle>
              <div className="flex items-center gap-3">
                <span className="text-xs tabular-nums text-muted-foreground">
                  {finished}/{queue.length}
                </span>
                {!queueActive && (
                  <Button variant="ghost" size="sm" onClick={() => setQueue([])}>
                    清空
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
                      {item.chunks} chunks
                    </Badge>
                  )}
                  {item.status === "queued" && (
                    <Badge variant="muted" className="shrink-0">
                      排队中
                    </Badge>
                  )}
                  {item.status === "error" && (
                    <span className="flex shrink-0 items-center gap-1 text-xs text-red-500">
                      <AlertCircle className="h-3.5 w-3.5" /> 失败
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

      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-medium">文档列表</h3>
          <span className="text-xs text-muted-foreground">{docs.length} 篇 · 入库统一翻译为英语索引</span>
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
                  确认
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
                  取消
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
          emptyState={
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="暂无文档"
              description="拖拽 .md / .txt 文件到左侧区域，或使用右侧手动录入"
            />
          }
        />
      </div>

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
