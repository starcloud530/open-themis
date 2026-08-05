"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, MessageCircle, PencilLine, Plus, Upload } from "lucide-react";
import type { QaTemplate } from "@themis/contracts";
import { formatApiError, upsertQaTemplate } from "@/lib/api";
import { useI18n } from "@/lib/i18n-provider";
import type { GroupId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";

const emptyForm = (groupId: GroupId): QaTemplate => ({
  family: "",
  group_id: groupId,
  questions: [""],
  answers: [""],
});

export function QaTab({
  groupId,
  templates,
  onReload,
  onError,
}: {
  groupId: GroupId;
  templates: QaTemplate[];
  onReload: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<QaTemplate>(() => emptyForm(groupId));
  const [editingFamily, setEditingFamily] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [importing, setImporting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.family.toLowerCase().includes(q) ||
        t.questions.some((x) => x.toLowerCase().includes(q)),
    );
  }, [templates, search]);

  const handleJsonlImport = async (file: File) => {
    setImporting(true);
    onError(null);
    try {
      const text = await file.text();
      const byFamily = new Map<string, { questions: Set<string>; answers: Set<string> }>();
      for (const line of text.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const row = JSON.parse(trimmed) as {
          question?: string;
          type?: string;
          answer?: string[];
          family?: string;
          questions?: string[];
          answers?: string[];
        };
        const family = row.type ?? row.family;
        if (!family) continue;
        const bucket = byFamily.get(family) ?? { questions: new Set(), answers: new Set() };
        if (row.question) bucket.questions.add(row.question);
        (row.questions ?? []).forEach((q) => bucket.questions.add(q));
        (row.answer ?? row.answers ?? []).forEach((a) => bucket.answers.add(a));
        byFamily.set(family, bucket);
      }
      for (const [family, bucket] of byFamily) {
        const questions = [...bucket.questions];
        const answers = [...bucket.answers];
        if (questions.length === 0 || answers.length === 0) continue;
        await upsertQaTemplate({ family, group_id: groupId, questions, answers });
      }
      await onReload();
    } catch (err) {
      onError(formatApiError(err));
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => {
    setForm(emptyForm(groupId));
    setEditingFamily(null);
  }, [groupId]);

  const startEdit = (t: QaTemplate) => {
    setEditingFamily(t.family);
    setForm({ ...t });
  };

  const startCreate = () => {
    setEditingFamily(null);
    setForm(emptyForm(groupId));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: QaTemplate = {
      ...form,
      group_id: groupId,
      family: form.family.trim(),
      questions: form.questions.map((q) => q.trim()).filter(Boolean),
      answers: form.answers.map((a) => a.trim()).filter(Boolean),
    };
    if (!payload.family || payload.answers.length === 0) return;
    setSaving(true);
    onError(null);
    try {
      await upsertQaTemplate(payload);
      startCreate();
      await onReload();
    } catch (err) {
      onError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("kb.qa.searchPlaceholder")}
          className="max-w-xs"
        />
          <Button variant="outline" size="sm" type="button" disabled={importing} onClick={() => document.getElementById("qa-jsonl-input")?.click()}>
            {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {t("kb.qa.importJsonl")}
          </Button>
          <input
            id="qa-jsonl-input"
            type="file"
            accept=".jsonl"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleJsonlImport(f);
              e.target.value = "";
            }}
          />
      </div>
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 pt-12 text-center">
              <div className="rounded-xl border border-border bg-muted p-3 text-muted-foreground">
                <MessageCircle className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium">{t("kb.qa.empty.title")}</p>
              <p className="text-xs text-muted-foreground">{t("kb.qa.empty.description")}</p>
            </CardContent>
          </Card>
        ) : (
          filtered.map((tpl) => {
            const isEditing = editingFamily === tpl.family;
            return (
              <div
                key={tpl.family}
                className={cn(
                  "group rounded-xl border bg-card p-4 transition-all",
                  isEditing
                    ? "border-primary/50 ring-2 ring-primary/15"
                    : "border-border hover:border-primary/30",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <Badge variant="outline" className="font-mono">
                    {tpl.family}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="opacity-0 transition-opacity group-hover:opacity-100"
                    onClick={() => startEdit(tpl)}
                  >
                    <PencilLine className="h-3.5 w-3.5" /> {t("kb.qa.edit")}
                  </Button>
                </div>
                <p className="mt-2 truncate text-sm">{tpl.questions.join(" · ")}</p>
                <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                  {tpl.answers[0]}
                </p>
                <p className="mt-2 text-xs tabular-nums text-muted-foreground">
                  {t("kb.qa.stats", {
                    questions: String(tpl.questions.length),
                    answers: String(tpl.answers.length),
                  })}
                </p>
              </div>
            );
          })
        )}
      </div>

      <Card className="h-fit lg:sticky lg:top-4">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="font-mono text-sm">
              {editingFamily ? t("kb.qa.form.editTitle", { family: editingFamily }) : t("kb.qa.form.newTitle")}
            </CardTitle>
            {editingFamily && (
              <Button variant="ghost" size="sm" onClick={startCreate}>
                <Plus className="h-3.5 w-3.5" /> {t("kb.qa.form.new")}
              </Button>
            )}
          </div>
          <CardDescription>{t("kb.qa.form.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>family</Label>
              <Input
                required
                disabled={!!editingFamily}
                value={form.family}
                onChange={(e) => setForm({ ...form, family: e.target.value })}
                placeholder="greeting"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("kb.qa.form.questions")}</Label>
              <Textarea
                rows={5}
                value={form.questions.join("\n")}
                onChange={(e) => setForm({ ...form, questions: e.target.value.split("\n") })}
                placeholder={t("kb.qa.placeholder.questions")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("kb.qa.form.answers")}</Label>
              <Textarea
                rows={5}
                value={form.answers.join("\n")}
                onChange={(e) => setForm({ ...form, answers: e.target.value.split("\n") })}
                placeholder="Hello, how can I help you?"
              />
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingFamily ? t("kb.qa.form.save") : t("kb.qa.form.create")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
    </div>
  );
}
