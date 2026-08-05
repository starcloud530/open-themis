"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Save } from "lucide-react";
import type { GroupConfig } from "@themis/contracts";
import { formatApiError, getGroupConfig, updateGroupConfig } from "@/lib/api";
import type { GroupId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

function linesToArray(text: string): string[] {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

function arrayToLines(arr: string[] | undefined): string {
  return (arr ?? []).join("\n");
}

type FormState = {
  translate: boolean;
  intercept: boolean;
  guard: boolean;
  system_prompt_suffix: string;
  max_retries: number;
  require_evidence: boolean;
  intercept_blacklist: string;
  intercept_whitelist: string;
  to_human_patterns: string;
  forbid_commitments: boolean;
  guard_blacklist: string;
};

function configToForm(cfg: GroupConfig): FormState {
  return {
    translate: cfg.components.translate,
    intercept: cfg.components.intercept,
    guard: cfg.components.guard,
    system_prompt_suffix: cfg.agent.system_prompt_suffix ?? "",
    max_retries: cfg.agent.gate.max_retries,
    require_evidence: cfg.agent.gate.require_evidence,
    intercept_blacklist: arrayToLines(cfg.intercept.blacklist),
    intercept_whitelist: arrayToLines(cfg.intercept.whitelist),
    to_human_patterns: arrayToLines(cfg.intercept.to_human_patterns),
    forbid_commitments: cfg.guard.forbid_commitments,
    guard_blacklist: arrayToLines(cfg.guard.blacklist),
  };
}

function applyForm(base: GroupConfig, form: FormState, groupId: GroupId): GroupConfig {
  return {
    ...base,
    meta: { ...base.meta, group_id: groupId },
    components: {
      ...base.components,
      translate: form.translate,
      intercept: form.intercept,
      guard: form.guard,
    },
    agent: {
      ...base.agent,
      system_prompt_suffix: form.system_prompt_suffix,
      gate: {
        ...base.agent.gate,
        max_retries: form.max_retries,
        require_evidence: form.require_evidence,
      },
    },
    intercept: {
      ...base.intercept,
      blacklist: linesToArray(form.intercept_blacklist),
      whitelist: linesToArray(form.intercept_whitelist),
      to_human_patterns: linesToArray(form.to_human_patterns),
    },
    guard: {
      ...base.guard,
      forbid_commitments: form.forbid_commitments,
      blacklist: linesToArray(form.guard_blacklist),
    },
  };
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
  const [loaded, setLoaded] = useState<GroupConfig | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    onError(null);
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
    setSaving(true);
    onError(null);
    try {
      const payload = applyForm(loaded, form, groupId);
      const saved = await updateGroupConfig(groupId, payload);
      setLoaded(saved);
      setForm(configToForm(saved));
      toast("组策略已保存", "success");
    } catch (err) {
      onError(formatApiError(err));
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
          <CardTitle>组件开关</CardTitle>
          <CardDescription>components.* — 关闭后外层流水线会跳过该步骤</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-3">
          <ToggleRow
            label="translate"
            description="翻译组件"
            checked={form.translate}
            onChange={(v) => setForm({ ...form, translate: v })}
          />
          <ToggleRow
            label="intercept"
            description="拦截组件"
            checked={form.intercept}
            onChange={(v) => setForm({ ...form, intercept: v })}
          />
          <ToggleRow
            label="guard"
            description="输出护栏"
            checked={form.guard}
            onChange={(v) => setForm({ ...form, guard: v })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Agent</CardTitle>
          <CardDescription>system_prompt_suffix 与 hard gate</CardDescription>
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
                onChange={(e) =>
                  setForm({ ...form, max_retries: Number.parseInt(e.target.value, 10) || 0 })
                }
              />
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
          <CardTitle>Intercept</CardTitle>
          <CardDescription>每行一条规则；空行忽略</CardDescription>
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
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Guard</CardTitle>
          <CardDescription>输出承诺禁令与黑名单</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleRow
            label="forbid_commitments"
            description="guard.forbid_commitments"
            checked={form.forbid_commitments}
            onChange={(v) => setForm({ ...form, forbid_commitments: v })}
          />
          <div className="space-y-1.5">
            <Label htmlFor="guard_blacklist">guard.blacklist（每行一条）</Label>
            <Textarea
              id="guard_blacklist"
              rows={4}
              value={form.guard_blacklist}
              onChange={(e) => setForm({ ...form, guard_blacklist: e.target.value })}
              className="font-mono text-xs"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => void load()} disabled={saving}>
          重新加载
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          保存组策略
        </Button>
      </div>
    </form>
  );
}
