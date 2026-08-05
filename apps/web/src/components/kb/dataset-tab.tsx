"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Download, FlaskConical, Trash2 } from "lucide-react";
import type { EvalCase, InputType } from "@themis/contracts";
import {
  SUITE_PRESETS,
  downloadJsonl,
  makeCaseId,
  makeCaseSource,
  slugifyQuery,
} from "@/lib/eval-store";
import { deleteEvalCase, formatApiError, saveEvalCase } from "@/lib/api";
import { useI18n } from "@/lib/i18n-provider";
import type { MessageKey } from "@/lib/i18n";
import type { GroupId } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { SuiteLabel } from "@/components/shared/badges";

/** Playground「加入测试集」时传入的预填内容 */
export type DatasetPrefill = {
  query: string;
  suite: string;
  inputTypes: InputType[];
  replyFamily: string | null;
  goldAnswer?: string | null;
};

const INPUT_TYPE_OPTIONS: { value: InputType; key: MessageKey }[] = [
  { value: 0, key: "kb.dataset.inputType.auto" },
  { value: 1, key: "kb.dataset.inputType.transfer" },
  { value: 2, key: "kb.dataset.inputType.suggest" },
];

const CUSTOM_SUITE = "__custom__";

type FormState = {
  query: string;
  suite: string;
  customSuite: string;
  inputTypes: InputType[];
  replyFamily: string;
  goldAnswers: string;
  forbiddenPatterns: string;
  notes: string;
};

const emptyForm = (): FormState => ({
  query: "",
  suite: "template_hit",
  customSuite: "",
  inputTypes: [0],
  replyFamily: "",
  goldAnswers: "",
  forbiddenPatterns: "",
  notes: "",
});

function splitLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

export function DatasetTab({
  groupId,
  cases,
  onCasesChange,
  prefill,
  onPrefillConsumed,
}: {
  groupId: GroupId;
  cases: EvalCase[];
  onCasesChange: (cases: EvalCase[]) => void;
  prefill: DatasetPrefill | null;
  onPrefillConsumed: () => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [savedFlash, setSavedFlash] = useState(false);
  const [exportSuite, setExportSuite] = useState("all");

  useEffect(() => {
    if (!prefill) return;
    const isPreset = (SUITE_PRESETS as readonly string[]).includes(prefill.suite);
    setForm({
      query: prefill.query,
      suite: isPreset ? prefill.suite : CUSTOM_SUITE,
      customSuite: isPreset ? "" : prefill.suite,
      inputTypes: prefill.inputTypes.length > 0 ? prefill.inputTypes : [0],
      replyFamily: prefill.replyFamily ?? "",
      goldAnswers: prefill.goldAnswer ?? "",
      forbiddenPatterns: "",
      notes: "",
    });
    onPrefillConsumed();
  }, [prefill, onPrefillConsumed]);

  const effectiveSuite =
    form.suite === CUSTOM_SUITE ? form.customSuite.trim() : form.suite;

  const previewId = useMemo(() => {
    if (!form.query.trim() || !effectiveSuite) return null;
    return `${groupId}__${effectiveSuite}__${slugifyQuery(form.query)}`;
  }, [groupId, effectiveSuite, form.query]);

  const toggleInputType = (value: InputType) => {
    setForm((f) => ({
      ...f,
      inputTypes: f.inputTypes.includes(value)
        ? f.inputTypes.filter((t) => t !== value)
        : [...f.inputTypes, value],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = form.query.trim();
    if (!query || !effectiveSuite || form.inputTypes.length === 0) return;
    const gold = splitLines(form.goldAnswers);
    const forbidden = splitLines(form.forbiddenPatterns);
    const item: EvalCase = {
      id: makeCaseId(groupId, effectiveSuite, query, cases.map((c) => c.id)),
      suite: effectiveSuite,
      group_id: groupId,
      query,
      expect: {
        input_type_in: [...form.inputTypes].sort((a, b) => a - b),
        ...(form.replyFamily.trim() ? { reply_family: form.replyFamily.trim() } : {}),
        ...(gold.length > 0 ? { gold_answers_any: gold } : {}),
        ...(forbidden.length > 0 ? { forbidden_patterns: forbidden } : {}),
      },
      ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      source: makeCaseSource(),
    };
    try {
      await saveEvalCase(item);
      onCasesChange([...cases, item]);
      setForm(emptyForm());
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1600);
    } catch (err) {
      console.error(formatApiError(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteEvalCase(groupId, id);
      onCasesChange(cases.filter((c) => c.id !== id));
    } catch (err) {
      console.error(formatApiError(err));
    }
  };

  const suites = useMemo(() => [...new Set(cases.map((c) => c.suite))], [cases]);
  const exportable = exportSuite === "all" ? cases : cases.filter((c) => c.suite === exportSuite);

  const handleExport = () => {
    if (exportable.length === 0) return;
    const name = exportSuite === "all" ? `all-suites.${groupId}.jsonl` : `${exportSuite}.${groupId}.jsonl`;
    downloadJsonl(name, exportable);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <Card className="h-fit lg:col-span-2 lg:sticky lg:top-4">
        <CardHeader>
          <CardTitle className="text-sm">{t("kb.dataset.newCase")}</CardTitle>
          <CardDescription>{t("kb.dataset.newCaseDesc", { groupId })}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>{t("kb.dataset.field.query")}</Label>
              <Textarea
                required
                rows={2}
                value={form.query}
                onChange={(e) => setForm({ ...form, query: e.target.value })}
                placeholder="How to cancel subscription?"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>suite</Label>
                <Select
                  className="w-full"
                  value={form.suite}
                  onChange={(e) => setForm({ ...form, suite: e.target.value })}
                >
                  {SUITE_PRESETS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option value={CUSTOM_SUITE}>{t("kb.dataset.customSuite")}</option>
                </Select>
              </div>
              {form.suite === CUSTOM_SUITE ? (
                <div className="space-y-1.5">
                  <Label>{t("kb.dataset.customSuiteLabel")}</Label>
                  <Input
                    required
                    value={form.customSuite}
                    onChange={(e) => setForm({ ...form, customSuite: e.target.value })}
                    placeholder="my_suite"
                    className="font-mono"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>{t("kb.dataset.field.replyFamily")}</Label>
                  <Input
                    value={form.replyFamily}
                    onChange={(e) => setForm({ ...form, replyFamily: e.target.value })}
                    placeholder="cancel_subscription"
                    className="font-mono"
                  />
                </div>
              )}
            </div>
            {form.suite === CUSTOM_SUITE && (
              <div className="space-y-1.5">
                <Label>{t("kb.dataset.field.replyFamily")}</Label>
                <Input
                  value={form.replyFamily}
                  onChange={(e) => setForm({ ...form, replyFamily: e.target.value })}
                  placeholder="cancel_subscription"
                  className="font-mono"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{t("kb.dataset.field.inputTypeIn")}</Label>
              <div className="flex gap-2">
                {INPUT_TYPE_OPTIONS.map((opt) => {
                  const checked = form.inputTypes.includes(opt.value);
                  return (
                    <label
                      key={opt.value}
                      className={
                        checked
                          ? "flex cursor-pointer items-center gap-1.5 rounded-lg border border-primary/50 bg-accent px-2.5 py-1.5 text-xs font-medium text-primary transition-colors"
                          : "flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted"
                      }
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() => toggleInputType(opt.value)}
                      />
                      {checked && <Check className="h-3 w-3" />}
                      {t(opt.key)}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t("kb.dataset.field.goldAnswers")}</Label>
              <Textarea
                rows={3}
                value={form.goldAnswers}
                onChange={(e) => setForm({ ...form, goldAnswers: e.target.value })}
                placeholder={t("kb.dataset.placeholder.gold")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("kb.dataset.field.forbiddenPatterns")}</Label>
              <Textarea
                rows={2}
                value={form.forbiddenPatterns}
                onChange={(e) => setForm({ ...form, forbiddenPatterns: e.target.value })}
                placeholder={t("kb.dataset.placeholder.forbidden")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("kb.dataset.field.notes")}</Label>
              <Input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder={t("kb.dataset.placeholder.notes")}
              />
            </div>
            {previewId && (
              <p className="rounded-lg bg-muted px-3 py-2 font-mono text-[11px] text-muted-foreground">
                id: {previewId}
                <br />
                source: {makeCaseSource()}
              </p>
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={!form.query.trim() || !effectiveSuite || form.inputTypes.length === 0}
            >
              {savedFlash ? (
                <>
                  <Check className="h-4 w-4" /> {t("kb.dataset.saved")}
                </>
              ) : (
                t("kb.dataset.saveCase")
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="h-fit lg:col-span-3">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm">{t("kb.dataset.listTitle")}</CardTitle>
              <CardDescription className="mt-1 tabular-nums">
                {t("kb.dataset.listDesc", { count: String(cases.length) })}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Select value={exportSuite} onChange={(e) => setExportSuite(e.target.value)} className="h-8 text-xs">
                <option value="all">{t("kb.dataset.exportAll")}</option>
                {suites.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
              <Button variant="outline" size="sm" onClick={handleExport} disabled={exportable.length === 0}>
                <Download className="h-3.5 w-3.5" /> {t("kb.dataset.exportJsonl")}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {cases.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <div className="rounded-xl border border-border bg-muted p-3 text-muted-foreground">
                <FlaskConical className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium">{t("kb.dataset.empty.title")}</p>
              <p className="text-xs text-muted-foreground">{t("kb.dataset.empty.description")}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {cases.map((c) => (
                <div
                  key={c.id}
                  className="animate-fade-in group rounded-lg border border-border p-3 transition-colors hover:border-primary/30"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono">
                        <SuiteLabel suite={c.suite} />
                      </Badge>
                      {c.expect.input_type_in.map((t) => (
                        <Badge key={t} variant="muted" className="tabular-nums">
                          type {t}
                        </Badge>
                      ))}
                      {c.expect.reply_family && (
                        <span className="font-mono text-xs text-muted-foreground">
                          {c.expect.reply_family}
                        </span>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="opacity-0 transition-opacity group-hover:opacity-100"
                      onClick={() => handleDelete(c.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                  <p className="mt-1.5 text-sm">{c.query}</p>
                  <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{c.id}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
