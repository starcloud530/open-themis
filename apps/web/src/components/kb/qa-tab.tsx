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
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { AdvancedDisclosure } from "@/components/ui/advanced-disclosure";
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
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [importing, setImporting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (tpl) =>
        tpl.family.toLowerCase().includes(q) ||
        tpl.questions.some((x) => x.toLowerCase().includes(q)),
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
    setFormOpen(false);
  }, [groupId]);

  const closeForm = () => {
    setFormOpen(false);
    setEditingFamily(null);
    setForm(emptyForm(groupId));
  };

  const startEdit = (tpl: QaTemplate) => {
    setEditingFamily(tpl.family);
    setForm({ ...tpl });
    setFormOpen(true);
  };

  const startCreate = () => {
    setEditingFamily(null);
    setForm(emptyForm(groupId));
    setFormOpen(true);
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
      closeForm();
      await onReload();
    } catch (err) {
      onError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const hasTemplates = templates.length > 0;

  return (
    <div className="space-y-4">
      {hasTemplates && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("kb.qa.searchPlaceholder")}
            className="max-w-xs"
          />
          <Button type="button" size="sm" onClick={startCreate}>
            <Plus className="h-3.5 w-3.5" />
            {t("kb.addTemplate")}
          </Button>
        </div>
      )}

      {!hasTemplates ? (
        <EmptyState
          icon={<MessageCircle className="h-5 w-5" />}
          title={t("kb.qa.empty.title")}
          description={t("kb.qa.empty.description")}
          action={
            <Button type="button" onClick={startCreate}>
              <Plus className="h-4 w-4" />
              {t("kb.empty.qa.cta")}
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="h-5 w-5" />}
          title={t("kb.qa.empty.title")}
          description={t("kb.qa.empty.description")}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((tpl) => {
            const isEditing = editingFamily === tpl.family && formOpen;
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
          })}
        </div>
      )}

      <AdvancedDisclosure>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={importing}
            onClick={() => document.getElementById("qa-jsonl-input")?.click()}
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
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
      </AdvancedDisclosure>

      <Drawer
        open={formOpen}
        onClose={closeForm}
        title={
          editingFamily
            ? t("kb.qa.form.editTitle", { family: editingFamily })
            : t("kb.qa.form.newTitle")
        }
        description={t("kb.qa.form.description")}
      >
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
      </Drawer>
    </div>
  );
}
