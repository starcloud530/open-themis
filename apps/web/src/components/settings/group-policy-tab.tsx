"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Loader2, Save } from "lucide-react";
import type { GroupConfig } from "@themis/contracts";
import {
  ApiRequestError,
  formatApiError,
  getGroupConfig,
  updateGroupConfig,
} from "@/lib/api";
import {
  applyForm,
  configToForm,
  hasTool,
  mapApiIssuesToFieldErrors,
  PIPELINE_STAGE_ORDER,
  setToolEnabled,
  stagesWithErrors,
  type FieldErrors,
  type KnownToolPackage,
  type PipelineStageId,
  type PolicyFormState,
  validatePolicyForm,
  validatePolicyPayload,
} from "@/lib/group-config-validation";
import { markOnboardingStep } from "@/lib/onboarding";
import { notifyOnboardingChanged } from "@/components/shared/ops-checklist";
import { useI18n } from "@/lib/i18n-provider";
import type { MessageKey } from "@/lib/i18n";
import type { GroupId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
        checked ? "border-primary/40 bg-accent/60" : "border-border hover:bg-muted/50",
      )}
    >
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-primary"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          {checked && <Check className="h-3.5 w-3.5 text-primary" />}
          {label}
        </span>
        {description && <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}

function EnableSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <label
      className={cn(
        "inline-flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium",
        disabled ? "cursor-default opacity-70" : "cursor-pointer",
        checked ? "border-primary/40 bg-accent/60 text-foreground" : "border-border text-muted-foreground",
      )}
      title={label}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        type="checkbox"
        className="h-3.5 w-3.5 accent-primary"
        checked={checked}
        disabled={disabled || !onChange}
        onChange={(e) => onChange?.(e.target.checked)}
        aria-label={label}
      />
      <span>{label}</span>
    </label>
  );
}

function countLines(text: string): number {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean).length;
}

const STAGE_TITLE_KEY: Record<PipelineStageId, MessageKey> = {
  conversation: "policy.stage.conversation.title",
  intercept: "policy.stage.intercept.title",
  translate: "policy.stage.translate.title",
  agent: "policy.stage.agent.title",
  rag: "policy.stage.rag.title",
  guard: "policy.stage.guard.title",
  escalate: "policy.stage.escalate.title",
};

const STAGE_SUMMARY_KEY: Record<PipelineStageId, MessageKey> = {
  conversation: "policy.stage.conversation.summary",
  intercept: "policy.stage.intercept.summary",
  translate: "policy.stage.translate.summary",
  agent: "policy.stage.agent.summary",
  rag: "policy.stage.rag.summary",
  guard: "policy.stage.guard.summary",
  escalate: "policy.stage.escalate.summary",
};

const BUSINESS_TOOLS: KnownToolPackage[] = ["templates", "image2text"];

function clearFieldError(prev: FieldErrors, field: string): FieldErrors {
  if (!prev[field]) return prev;
  const next = { ...prev };
  delete next[field];
  return next;
}

function stageEnabled(stage: PipelineStageId, form: PolicyFormState): boolean {
  switch (stage) {
    case "conversation":
    case "agent":
      return true;
    case "intercept":
      return form.intercept;
    case "translate":
      return form.translate;
    case "rag":
      return hasTool(form.tools, "kb");
    case "guard":
      return form.guard;
    case "escalate":
      return hasTool(form.tools, "escalate");
  }
}

export function GroupPolicyTab({
  groupId,
  onError,
}: {
  groupId: GroupId;
  onError: (message: string | null) => void;
}) {
  const { toast } = useToast();
  const { t, locale } = useI18n();
  const [loaded, setLoaded] = useState<GroupConfig | null>(null);
  const [form, setForm] = useState<PolicyFormState | null>(null);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [openStage, setOpenStage] = useState<PipelineStageId | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const errorStages = useMemo(() => stagesWithErrors(fieldErrors), [fieldErrors]);
  const dirty = Boolean(form && baseline && JSON.stringify(form) !== baseline);

  const formatSavedTime = (date: Date) =>
    date.toLocaleString(locale === "zh" ? "zh-CN" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  const load = useCallback(async () => {
    setLoading(true);
    onError(null);
    setFieldErrors({});
    try {
      const cfg = await getGroupConfig(groupId);
      const nextForm = configToForm(cfg);
      setLoaded(cfg);
      setForm(nextForm);
      setBaseline(JSON.stringify(nextForm));
      setOpenStage(null);
      setRulesOpen(false);
    } catch (err) {
      setLoaded(null);
      setForm(null);
      setBaseline(null);
      onError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [groupId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (errorStages.size === 0) return;
    const first = PIPELINE_STAGE_ORDER.find((s) => errorStages.has(s));
    if (first) setOpenStage(first);
  }, [errorStages]);

  const patchForm = (patch: Partial<PolicyFormState>, clearFields?: string[]) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
    if (clearFields?.length) {
      setFieldErrors((prev) => {
        let next = prev;
        for (const field of clearFields) next = clearFieldError(next, field);
        return next;
      });
    }
  };

  const handleReload = () => {
    if (dirty && !window.confirm(t("policy.dirtyConfirm"))) return;
    void load();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loaded || !form) return;

    const clientErrors = validatePolicyForm(form, t);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      onError(t("validation.form"));
      toast(t("validation.form"), "error");
      return;
    }

    const payload = applyForm(loaded, form, groupId);
    const schemaErrors = validatePolicyPayload(payload, t);
    if (Object.keys(schemaErrors).length > 0) {
      setFieldErrors(schemaErrors);
      onError(t("validation.form"));
      toast(t("validation.form"), "error");
      return;
    }

    setSaving(true);
    onError(null);
    setFieldErrors({});
    try {
      const saved = await updateGroupConfig(groupId, payload);
      const nextForm = configToForm(saved);
      setLoaded(saved);
      setForm(nextForm);
      setBaseline(JSON.stringify(nextForm));
      setLastSavedAt(new Date());
      setOpenStage(null);
      toast(t("policy.savedToast"), "success");
      markOnboardingStep("workflow");
      notifyOnboardingChanged();
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 400) {
        const body = err.body;
        if (
          typeof body === "object" &&
          body !== null &&
          "issues" in body &&
          Array.isArray((body as { issues: unknown }).issues)
        ) {
          const apiFieldErrors = mapApiIssuesToFieldErrors(
            (body as { issues: Array<{ path?: (string | number)[]; message?: string }> }).issues,
            t,
          );
          if (Object.keys(apiFieldErrors).length > 0) {
            setFieldErrors(apiFieldErrors);
          }
        }
        onError(t("validation.api"));
        toast(t("validation.api"), "error");
      } else {
        onError(formatApiError(err));
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) {
    return <TableSkeleton rows={5} cols={2} />;
  }

  const enableLabel = (on: boolean) => (on ? t("policy.enable.on") : t("policy.enable.off"));
  const alwaysOnLabel = t("policy.enable.alwaysOn");

  const setStageEnabled = (stage: PipelineStageId, enabled: boolean) => {
    switch (stage) {
      case "intercept":
        patchForm({ intercept: enabled });
        break;
      case "translate":
        patchForm({ translate: enabled });
        break;
      case "rag":
        patchForm({ tools: setToolEnabled(form.tools, "kb", enabled) }, ["tools"]);
        break;
      case "guard":
        patchForm({ guard: enabled });
        break;
      case "escalate":
        patchForm({ tools: setToolEnabled(form.tools, "escalate", enabled) }, ["tools"]);
        break;
      default:
        break;
    }
  };

  const ruleCount =
    countLines(form.intercept_blacklist) +
    countLines(form.intercept_whitelist) +
    countLines(form.to_human_patterns);

  const renderStageBody = (stage: PipelineStageId) => {
    const enabled = stageEnabled(stage, form);
    if (!enabled && stage !== "conversation" && stage !== "agent") {
      return <p className="text-sm text-muted-foreground">{t("policy.stage.disabled")}</p>;
    }

    switch (stage) {
      case "conversation":
        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <ToggleRow
              label={t("policy.field.human_takeover")}
              description={t("policy.field.human_takeover.hint")}
              checked={form.human_takeover_mutes_ai}
              onChange={(v) => patchForm({ human_takeover_mutes_ai: v })}
            />
            <div className="space-y-1.5">
              <Label htmlFor="merge_window_seconds">{t("policy.field.merge_window")}</Label>
              <Input
                id="merge_window_seconds"
                type="number"
                min={0}
                step={1}
                value={form.merge_window_seconds}
                onChange={(e) => patchForm({ merge_window_seconds: e.target.value }, ["merge_window_seconds"])}
                className={cn(fieldErrors.merge_window_seconds && "border-destructive ring-destructive/30")}
              />
              <p className="text-xs text-muted-foreground">{t("policy.field.merge_window.hint")}</p>
              <FieldError message={fieldErrors.merge_window_seconds} />
            </div>
          </div>
        );

      case "intercept":
        return (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("policy.rulesCount", { count: String(ruleCount) })}
            </p>
            <button
              type="button"
              onClick={() => setRulesOpen((v) => !v)}
              className="flex items-center gap-1 text-sm text-primary hover:underline"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", rulesOpen && "rotate-180")} />
              {t("disclosure.editRules")}
            </button>
            {rulesOpen && (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">{t("policy.intercept.rulesHint")}</p>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="intercept_blacklist">{t("policy.field.blacklist")}</Label>
                    <Textarea
                      id="intercept_blacklist"
                      rows={4}
                      value={form.intercept_blacklist}
                      onChange={(e) => patchForm({ intercept_blacklist: e.target.value }, ["intercept_blacklist"])}
                      className="font-mono text-xs"
                    />
                    <FieldError message={fieldErrors.intercept_blacklist} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="intercept_whitelist">{t("policy.field.whitelist")}</Label>
                    <Textarea
                      id="intercept_whitelist"
                      rows={4}
                      value={form.intercept_whitelist}
                      onChange={(e) => patchForm({ intercept_whitelist: e.target.value }, ["intercept_whitelist"])}
                      className="font-mono text-xs"
                    />
                    <FieldError message={fieldErrors.intercept_whitelist} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="to_human_patterns">{t("policy.field.to_human")}</Label>
                    <Textarea
                      id="to_human_patterns"
                      rows={4}
                      value={form.to_human_patterns}
                      onChange={(e) => patchForm({ to_human_patterns: e.target.value }, ["to_human_patterns"])}
                      className="font-mono text-xs"
                    />
                    <FieldError message={fieldErrors.to_human_patterns} />
                  </div>
                </div>
              </div>
            )}
          </div>
        );

      case "translate":
        return <p className="text-sm text-muted-foreground">{t("policy.stage.translate.body")}</p>;

      case "agent":
        return (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="system_prompt_suffix">{t("policy.field.system_prompt")}</Label>
              <Textarea
                id="system_prompt_suffix"
                rows={5}
                value={form.system_prompt_suffix}
                onChange={(e) => patchForm({ system_prompt_suffix: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">{t("policy.field.system_prompt.hint")}</p>
            </div>
            <div className="space-y-2">
              <Label>{t("policy.field.tools")}</Label>
              <p className="text-xs text-muted-foreground">{t("policy.field.tools.hint")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {BUSINESS_TOOLS.map((pkg) => (
                  <ToggleRow
                    key={pkg}
                    label={t(`policy.tool.${pkg}` as MessageKey)}
                    description={t(`policy.tool.${pkg}.hint` as MessageKey)}
                    checked={hasTool(form.tools, pkg)}
                    onChange={(v) => patchForm({ tools: setToolEnabled(form.tools, pkg, v) }, ["tools"])}
                  />
                ))}
              </div>
              <FieldError message={fieldErrors.tools} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="max_iterations">{t("policy.field.max_iterations")}</Label>
                <Input
                  id="max_iterations"
                  type="number"
                  min={1}
                  step={1}
                  value={form.max_iterations}
                  onChange={(e) => patchForm({ max_iterations: e.target.value }, ["max_iterations"])}
                  className={cn(fieldErrors.max_iterations && "border-destructive ring-destructive/30")}
                />
                <FieldError message={fieldErrors.max_iterations} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="max_retries">{t("policy.field.max_retries")}</Label>
                <Input
                  id="max_retries"
                  type="number"
                  min={0}
                  step={1}
                  value={form.max_retries}
                  onChange={(e) => patchForm({ max_retries: e.target.value }, ["max_retries"])}
                  className={cn(fieldErrors.max_retries && "border-destructive ring-destructive/30")}
                />
                <FieldError message={fieldErrors.max_retries} />
              </div>
            </div>
            <ToggleRow
              label={t("policy.field.require_evidence")}
              description={t("policy.field.require_evidence.hint")}
              checked={form.require_evidence}
              onChange={(v) => patchForm({ require_evidence: v })}
            />
          </div>
        );

      case "rag":
        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rag_top_k">{t("policy.field.rag_top_k")}</Label>
              <Input
                id="rag_top_k"
                type="number"
                min={1}
                step={1}
                value={form.rag_top_k}
                onChange={(e) => patchForm({ rag_top_k: e.target.value }, ["rag_top_k"])}
                className={cn(fieldErrors.rag_top_k && "border-destructive ring-destructive/30")}
              />
              <p className="text-xs text-muted-foreground">{t("policy.field.rag_top_k.hint")}</p>
              <FieldError message={fieldErrors.rag_top_k} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rag_score_threshold">{t("policy.field.rag_score")}</Label>
              <Input
                id="rag_score_threshold"
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={form.rag_score_threshold}
                onChange={(e) => patchForm({ rag_score_threshold: e.target.value }, ["rag_score_threshold"])}
                className={cn(fieldErrors.rag_score_threshold && "border-destructive ring-destructive/30")}
              />
              <p className="text-xs text-muted-foreground">{t("policy.field.rag_score.hint")}</p>
              <FieldError message={fieldErrors.rag_score_threshold} />
            </div>
          </div>
        );

      case "guard":
        return (
          <div className="space-y-4">
            <ToggleRow
              label={t("policy.field.forbid_commitments")}
              description={t("policy.field.forbid_commitments.hint")}
              checked={form.forbid_commitments}
              onChange={(v) => patchForm({ forbid_commitments: v })}
            />
            <div className="space-y-1.5">
              <Label htmlFor="guard_blacklist">{t("policy.field.guard_blacklist")}</Label>
              <Textarea
                id="guard_blacklist"
                rows={4}
                value={form.guard_blacklist}
                onChange={(e) => patchForm({ guard_blacklist: e.target.value }, ["guard_blacklist"])}
                className="font-mono text-xs"
              />
              <FieldError message={fieldErrors.guard_blacklist} />
            </div>
          </div>
        );

      case "escalate":
        return <p className="text-sm text-muted-foreground">{t("policy.stage.escalate.body")}</p>;

      default:
        return null;
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("policy.pipeline.description")}</p>

      <div className="space-y-2">
        {PIPELINE_STAGE_ORDER.map((stage, i) => {
          const enabled = stageEnabled(stage, form);
          const locked = stage === "conversation" || stage === "agent";
          const open = openStage === stage;
          const hasError = errorStages.has(stage);
          return (
            <Card key={stage} className={cn(hasError && "border-destructive/50")}>
              <CardHeader className="gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setOpenStage((prev) => (prev === stage ? null : stage));
                    if (stage !== "intercept") setRulesOpen(false);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  aria-expanded={open}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      {t(STAGE_TITLE_KEY[stage])}
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                          open && "rotate-180",
                        )}
                      />
                    </CardTitle>
                    {!open && (
                      <CardDescription className="mt-0.5 line-clamp-1">
                        {t(STAGE_SUMMARY_KEY[stage])}
                      </CardDescription>
                    )}
                  </span>
                </button>
                <EnableSwitch
                  checked={enabled}
                  onChange={locked ? undefined : (v) => setStageEnabled(stage, v)}
                  disabled={locked}
                  label={locked ? alwaysOnLabel : enableLabel(enabled)}
                />
              </CardHeader>
              {open && <CardContent className="pt-0">{renderStageBody(stage)}</CardContent>}
            </Card>
          );
        })}
      </div>

      <div className="sticky bottom-0 z-10 flex flex-col items-end gap-2 border-t border-border bg-background/95 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-end">
        <p className="text-xs text-muted-foreground sm:mr-auto">
          {dirty
            ? t("policy.unsaved")
            : lastSavedAt
              ? t("policy.updatedAt", { time: formatSavedTime(lastSavedAt) })
              : null}
        </p>
        <Button type="button" variant="outline" onClick={handleReload} disabled={saving}>
          {t("policy.reload")}
        </Button>
        <Button type="submit" disabled={saving || !dirty}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {t("policy.save")}
        </Button>
      </div>
    </form>
  );
}
