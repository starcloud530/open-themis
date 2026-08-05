import type { Disposition, Evidence, GateState } from "@themis/contracts";

/**
 * 回合内副作用收集器（参考 storychat harness/collector + auto-role-gen GateState）：
 * 工具执行时写入，Run 边界由硬 gate 读取判定。
 * seen* 记录本轮工具真实返回过的证据 id，submit 的 evidence 必须是其子集——防模型编造证据。
 */
export interface Collector {
  readonly state: GateState;
  /** family → 该话术族的官方答案（quote 原文校验的比对源） */
  seenTemplateFamilies: Map<string, string[]>;
  /** chunk id → 召回内容（quote 原文校验的比对源） */
  seenKbIds: Map<string, string>;
  countToolCall(name: string): void;
  submit(reply: string, evidence: Evidence[], disposition?: Disposition): void;
  escalate(reason: string): void;
  /** gate 重试重开一轮 Run 前清空 submit 状态（seen 证据保留，允许模型直接引用上一轮检索结果） */
  resetRun(): void;
}

export function createCollector(): Collector {
  const state: GateState = {
    submitted: false,
    reply: null,
    evidence: [],
    disposition: null,
    escalated: null,
    toolCalls: {},
  };

  return {
    state,
    seenTemplateFamilies: new Map(),
    seenKbIds: new Map(),
    countToolCall(name) {
      state.toolCalls[name] = (state.toolCalls[name] ?? 0) + 1;
    },
    submit(reply, evidence, disposition) {
      state.submitted = true;
      state.reply = reply;
      state.evidence = evidence;
      state.disposition = disposition ?? null;
    },
    escalate(reason) {
      state.escalated = { reason };
    },
    resetRun() {
      state.submitted = false;
      state.reply = null;
      state.evidence = [];
      state.disposition = null;
      state.escalated = null;
    },
  };
}
