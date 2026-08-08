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
  KNOWN_TOOL_PACKAGES,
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

function StageCard({
  index,
  title,
  summary,
  enabled,
  onEnabledChange,
  enableLocked,
  enableLabel,
  open,
  onToggleOpen,
  hasError,
  children,
}: {
  index: number;
  title: string;
  summary: string;
  enabled: boolean;
  onEnabledChange?: (v: boolean) => void;
  enableLocked?: boolean;
  enableLabel: string;
  open: boolean;
  onToggleOpen: () => void;
  hasError?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn(hasError && "border-destructive/50")}>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <button
          type="button"
          onClick={onToggleOpen}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
          aria-expanded={open}
        >
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">
            {index}
          </span>
          <span className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2">
              {title}
              <ChevronDown
                className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
              />
            </CardTitle>
            <CardDescription className="mt-1">{summary}</CardDescription>
          </span>
        </button>
        <EnableSwitch
          checked={enabled}
          onChange={enableLocked ? undefined : onEnabledChange}
          disabled={enableLocked}
          label={enableLabel}
        />
      </CardHeader>
      {open && (
        <CardContent className={cn("space-y-4", !enabled && "opacity-50")}>
          {children}
        </CardContent>
      )}
    </Card>
  );
}

const TOOL_LABEL_KEY: Record<KnownToolPackage, MessageKey> = {
  templates: "policy.tool.templates",
  kb: "policy.tool.kb",
  escalate: "policy.tool.escalate",
  image2text: "policy.tool.image2text",
};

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

function clearFieldError(prev: FieldErrors, field: string): FieldErrors {
  if (!prev[field]) return prev;
  const next = { ...prev };
  delete next[field];
  return next;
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [openStages, setOpenStages] = useState<Record<PipelineStageId, boolean>>(() =>
    Object.fromEntries(PIPELINE_STAGE_ORDER.map((id) => [id, true])) as Record<PipelineStageId, boolean>,
  );

  const errorStages = useMemo(() => stagesWithErrors(fieldErrors), [fieldErrors]);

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
      setLoaded(cfg);
      setForm(configToForm(cfg));
    } catch (err) {
      setLoaded(null);
      setForm(null);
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
    setOpenStages((prev) => {
      const next = { ...prev };
      for (const stage of errorStages) next[stage] = true;
      return next;
    });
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
      setLoaded(saved);
      setForm(configToForm(saved));
      setLastSavedAt(new Date());
      toast(t("policy.savedToast"), "success");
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

  const renderStage = (stage: PipelineStageId, index: number) => {
    const open = openStages[stage];
    const toggleOpen = () => setOpenStages((prev) => ({ ...prev, [stage]: !prev[stage] }));
    const common = {
      index,
      title: t(STAGE_TITLE_KEY[stage]),
      summary: t(STAGE_SUMMARY_KEY[stage]),
      open,
      onToggleOpen: toggleOpen,
      hasError: errorStages.has(stage),
      enableLabel: alwaysOnLabel,
    };

    switch (stage) {
      case "conversation":
        return (
          <StageCard key={stage} {...common} enabled enableLocked>
            <div className="grid gap-4 sm:grid-cols-2">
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
                  aria-invalid={fieldErrors.merge_window_seconds ? true : undefined}
                />
                <p className="text-xs text-muted-foreground">{t("policy.field.merge_window.hint")}</p>
                <FieldError message={fieldErrors.merge_window_seconds} />
              </div>
              <ToggleRow
                label={t("policy.field.human_takeover")}
                description={t("policy.field.human_takeover.hint")}
                checked={form.human_takeover_mutes_ai}
                onChange={(v) => patchForm({ human_takeover_mutes_ai: v })}
              />
            </div>
          </StageCard>
        );

      case "intercept":
        return (
          <StageCard
            key={stage}
            {...common}
            enabled={form.intercept}
            onEnabledChange={(v) => patchForm({ intercept: v })}
            enableLabel={enableLabel(form.intercept)}
            enableLocked={false}
          >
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
                  disabled={!form.intercept}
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
                  disabled={!form.intercept}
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
                  disabled={!form.intercept}
                />
                <FieldError message={fieldErrors.to_human_patterns} />
              </div>
            </div>
          </StageCard>
        );

      case "translate":
        return (
          <StageCard
            key={stage}
            {...common}
            enabled={form.translate}
            onEnabledChange={(v) => patchForm({ translate: v })}
            enableLabel={enableLabel(form.translate)}
            enableLocked={false}
          >
            <p className="text-sm text-muted-foreground">{t("policy.stage.translate.body")}</p>
          </StageCard>
        );

      case "agent":
        return (
          <StageCard key={stage} {...common} enabled enableLocked>
            <div className="space-y-1.5">
              <Label htmlFor="system_prompt_suffix">{t("policy.field.system_prompt")}</Label>
              <Textarea
                id="system_prompt_suffix"
                rows={6}
                value={form.system_prompt_suffix}
                onChange={(e) => patchForm({ system_prompt_suffix: e.target.value })}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">{t("policy.field.system_prompt.hint")}</p>
            </div>
            <div className="space-y-2">
              <Label>{t("policy.field.tools")}</Label>
              <p className="text-xs text-muted-foreground">{t("policy.field.tools.hint")}</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {KNOWN_TOOL_PACKAGES.map((pkg) => (
                  <ToggleRow
                    key={pkg}
                    label={t(TOOL_LABEL_KEY[pkg])}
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
                  aria-invalid={fieldErrors.max_iterations ? true : undefined}
                />
                <p className="text-xs text-muted-foreground">{t("policy.field.max_iterations.hint")}</p>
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
                  aria-invalid={fieldErrors.max_retries ? true : undefined}
                />
                <p className="text-xs text-muted-foreground">{t("policy.field.max_retries.hint")}</p>
                <FieldError message={fieldErrors.max_retries} />
              </div>
            </div>
            <ToggleRow
              label={t("policy.field.require_evidence")}
              description={t("policy.field.require_evidence.hint")}
              checked={form.require_evidence}
              onChange={(v) => patchForm({ require_evidence: v })}
            />
          </StageCard>
        );

      case "rag": {
        const ragOn = hasTool(form.tools, "kb");
        return (
          <StageCard
            key={stage}
            {...common}
            enabled={ragOn}
            onEnabledChange={(v) => patchForm({ tools: setToolEnabled(form.tools, "kb", v) }, ["tools"])}
            enableLabel={enableLabel(ragOn)}
            enableLocked={false}
          >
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
                  aria-invalid={fieldErrors.rag_top_k ? true : undefined}
                  disabled={!ragOn}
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
                  aria-invalid={fieldErrors.rag_score_threshold ? true : undefined}
                  disabled={!ragOn}
                />
                <p className="text-xs text-muted-foreground">{t("policy.field.rag_score.hint")}</p>
                <FieldError message={fieldErrors.rag_score_threshold} />
              </div>
            </div>
          </StageCard>
        );
      }

      case "guard":
        return (
          <StageCard
            key={stage}
            {...common}
            enabled={form.guard}
            onEnabledChange={(v) => patchForm({ guard: v })}
            enableLabel={enableLabel(form.guard)}
            enableLocked={false}
          >
            <ToggleRow
              label={t("policy.field.forbid_commitments")}
              description={t("policy.field.forbid_commitments.hint")}
              checked={form.forbid_commitments}
              onChange={(v) => patchForm({ forbid_commitments: v })}
              disabled={!form.guard}
            />
            <div className="space-y-1.5">
              <Label htmlFor="guard_blacklist">{t("policy.field.guard_blacklist")}</Label>
              <Textarea
                id="guard_blacklist"
                rows={4}
                value={form.guard_blacklist}
                onChange={(e) => patchForm({ guard_blacklist: e.target.value }, ["guard_blacklist"])}
                className="font-mono text-xs"
                disabled={!form.guard}
              />
              <FieldError message={fieldErrors.guard_blacklist} />
            </div>
          </StageCard>
        );

      case "escalate": {
        const escalateOn = hasTool(form.tools, "escalate");
        return (
          <StageCard
            key={stage}
            {...common}
            enabled={escalateOn}
            onEnabledChange={(v) => patchForm({ tools: setToolEnabled(form.tools, "escalate", v) }, ["tools"])}
            enableLabel={enableLabel(escalateOn)}
            enableLocked={false}
          >
            <p className="text-sm text-muted-foreground">{t("policy.stage.escalate.body")}</p>
          </StageCard>
        );
      }

      default:
        return null;
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("policy.pipeline.title")}</CardTitle>
          <CardDescription>{t("policy.pipeline.description")}</CardDescription>
        </CardHeader>
      </Card>

      {PIPELINE_STAGE_ORDER.map((stage, i) => renderStage(stage, i + 1))}

      <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:justify-end">
        {lastSavedAt && (
          <p className="text-xs text-muted-foreground sm:mr-auto">
            {t("policy.updatedAt", { time: formatSavedTime(lastSavedAt) })}
          </p>
        )}
        <Button type="button" variant="outline" onClick={() => void load()} disabled={saving}>
          {t("policy.reload")}
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {t("policy.save")}
        </Button>
      </div>
    </form>
  );
}
