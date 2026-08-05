"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Save } from "lucide-react";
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
  mapApiIssuesToFieldErrors,
  type FieldErrors,
  type PolicyFormState,
  validatePolicyForm,
  validatePolicyPayload,
} from "@/lib/group-config-validation";
import { useI18n } from "@/lib/i18n-provider";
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
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors",
        checked ? "border-primary/40 bg-accent/60" : "border-border hover:bg-muted/50",
      )}
    >
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-primary"
        checked={checked}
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

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("policy.components.title")}</CardTitle>
          <CardDescription>{t("policy.components.description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-3">
          <ToggleRow
            label="translate"
            description={t("policy.components.translate")}
            checked={form.translate}
            onChange={(v) => setForm({ ...form, translate: v })}
          />
          <ToggleRow
            label="intercept"
            description={t("policy.components.intercept")}
            checked={form.intercept}
            onChange={(v) => setForm({ ...form, intercept: v })}
          />
          <ToggleRow
            label="guard"
            description={t("policy.components.guard")}
            checked={form.guard}
            onChange={(v) => setForm({ ...form, guard: v })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("policy.agent.title")}</CardTitle>
          <CardDescription>{t("policy.agent.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="system_prompt_suffix">agent.system_prompt_suffix</Label>
            <Textarea
              id="system_prompt_suffix"
              rows={6}
              value={form.system_prompt_suffix}
              onChange={(e) => setForm({ ...form, system_prompt_suffix: e.target.value })}
              className="font-mono text-xs"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="max_retries">agent.gate.max_retries</Label>
              <Input
                id="max_retries"
                type="number"
                min={0}
                step={1}
                value={form.max_retries}
                onChange={(e) => {
                  setForm({ ...form, max_retries: e.target.value });
                  if (fieldErrors.max_retries) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.max_retries;
                      return next;
                    });
                  }
                }}
                className={cn(fieldErrors.max_retries && "border-destructive ring-destructive/30")}
                aria-invalid={fieldErrors.max_retries ? true : undefined}
              />
              <FieldError message={fieldErrors.max_retries} />
            </div>
            <ToggleRow
              label="require_evidence"
              description="agent.gate.require_evidence"
              checked={form.require_evidence}
              onChange={(v) => setForm({ ...form, require_evidence: v })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("policy.intercept.title")}</CardTitle>
          <CardDescription>{t("policy.intercept.description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="intercept_blacklist">blacklist</Label>
            <Textarea
              id="intercept_blacklist"
              rows={4}
              value={form.intercept_blacklist}
              onChange={(e) => setForm({ ...form, intercept_blacklist: e.target.value })}
              className="font-mono text-xs"
            />
            <FieldError message={fieldErrors.intercept_blacklist} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="intercept_whitelist">whitelist</Label>
            <Textarea
              id="intercept_whitelist"
              rows={4}
              value={form.intercept_whitelist}
              onChange={(e) => setForm({ ...form, intercept_whitelist: e.target.value })}
              className="font-mono text-xs"
            />
            <FieldError message={fieldErrors.intercept_whitelist} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="to_human_patterns">to_human_patterns</Label>
            <Textarea
              id="to_human_patterns"
              rows={4}
              value={form.to_human_patterns}
              onChange={(e) => setForm({ ...form, to_human_patterns: e.target.value })}
              className="font-mono text-xs"
            />
            <FieldError message={fieldErrors.to_human_patterns} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("policy.guard.title")}</CardTitle>
          <CardDescription>{t("policy.guard.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleRow
            label="forbid_commitments"
            description="guard.forbid_commitments"
            checked={form.forbid_commitments}
            onChange={(v) => setForm({ ...form, forbid_commitments: v })}
          />
          <div className="space-y-1.5">
            <Label htmlFor="guard_blacklist">{t("policy.guard.blacklistLabel")}</Label>
            <Textarea
              id="guard_blacklist"
              rows={4}
              value={form.guard_blacklist}
              onChange={(e) => setForm({ ...form, guard_blacklist: e.target.value })}
              className="font-mono text-xs"
            />
            <FieldError message={fieldErrors.guard_blacklist} />
          </div>
        </CardContent>
      </Card>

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
