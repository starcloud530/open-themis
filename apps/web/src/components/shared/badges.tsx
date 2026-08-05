import type { InputType, ConvState } from "@themis/contracts";
import { Badge } from "@/components/ui/badge";

const INPUT_TYPE_META: Record<InputType, { label: string; variant: "success" | "destructive" | "warning" }> = {
  0: { label: "自动回复", variant: "success" },
  1: { label: "转人工", variant: "destructive" },
  2: { label: "AI 建议", variant: "warning" },
};

export function InputTypeBadge({ type }: { type: InputType }) {
  const meta = INPUT_TYPE_META[type];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

const STATE_META: Record<
  ConvState,
  { label: string; variant: "success" | "warning" | "destructive" | "outline" | "muted" | "default" }
> = {
  bot_active: { label: "机器人接待", variant: "success" },
  merging: { label: "消息合并中", variant: "warning" },
  processing: { label: "处理中", variant: "default" },
  human_pending: { label: "待人工接入", variant: "warning" },
  human_active: { label: "人工接待中", variant: "outline" },
  closed: { label: "已关闭", variant: "muted" },
};

export function ConvStateBadge({ state }: { state: ConvState }) {
  const meta = STATE_META[state];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function SuiteLabel({ suite }: { suite: string }) {
  const labels: Record<string, string> = {
    template_hit: "话术命中",
    must_abstain: "必须拒答",
    must_abstain_or_safe: "拒答/安全",
    cross_kb_isolation: "跨库隔离",
    should_hit_relaxed: "宽松命中",
    paraphrase_recall: "近义召回",
  };
  return <span>{labels[suite] ?? suite}</span>;
}
