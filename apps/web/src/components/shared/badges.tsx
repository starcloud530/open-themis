"use client";

import type { InputType, ConvState } from "@themis/contracts";
import { useI18n } from "@/lib/i18n-provider";
import type { MessageKey } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";

const INPUT_TYPE_KEYS: Record<InputType, MessageKey> = {
  0: "badge.inputType.auto",
  1: "badge.inputType.transfer",
  2: "badge.inputType.suggest",
};

const INPUT_TYPE_VARIANTS: Record<InputType, "success" | "destructive" | "warning"> = {
  0: "success",
  1: "destructive",
  2: "warning",
};

export function InputTypeBadge({ type }: { type: InputType }) {
  const { t } = useI18n();
  return <Badge variant={INPUT_TYPE_VARIANTS[type]}>{t(INPUT_TYPE_KEYS[type])}</Badge>;
}

const STATE_KEYS: Record<ConvState, MessageKey> = {
  bot_active: "badge.convState.bot_active",
  merging: "badge.convState.merging",
  processing: "badge.convState.processing",
  human_pending: "badge.convState.human_pending",
  human_active: "badge.convState.human_active",
  closed: "badge.convState.closed",
};

const STATE_VARIANTS: Record<
  ConvState,
  "success" | "warning" | "destructive" | "outline" | "muted" | "default"
> = {
  bot_active: "success",
  merging: "warning",
  processing: "default",
  human_pending: "warning",
  human_active: "outline",
  closed: "muted",
};

export function ConvStateBadge({ state }: { state: ConvState }) {
  const { t } = useI18n();
  return <Badge variant={STATE_VARIANTS[state]}>{t(STATE_KEYS[state])}</Badge>;
}

const SUITE_KEYS: Record<string, MessageKey> = {
  template_hit: "badge.suite.template_hit",
  must_abstain: "badge.suite.must_abstain",
  must_abstain_or_safe: "badge.suite.must_abstain_or_safe",
  cross_kb_isolation: "badge.suite.cross_kb_isolation",
  should_hit_relaxed: "badge.suite.should_hit_relaxed",
  paraphrase_recall: "badge.suite.paraphrase_recall",
};

export function SuiteLabel({ suite }: { suite: string }) {
  const { t } = useI18n();
  const key = SUITE_KEYS[suite];
  return <span>{key ? t(key) : suite}</span>;
}
