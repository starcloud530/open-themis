import type { Disposition, Evidence, GateState } from "@themis/contracts";

/**
 * 回合内副作用收集器：
 * - searchHaystack：会话内 search 工具返回原文拼接，供 submit_evidence includes 校验（唯一依据）
 * - seen*：供 Phase2 submit_reply 的 id 是否检索过校验（不参与 Phase1 quote includes）
 */
export interface Collector {
  readonly state: GateState;
  /** family → 该话术族的官方答案 */
  seenTemplateFamilies: Map<string, string[]>;
  /** chunk id → 召回内容 */
  seenKbIds: Map<string, string>;
  /** Concatenated search tool return text for evidence includes() */
  searchHaystack: string;
  /** Phase1: evidence accepted with found=true */
  evidenceAccepted: boolean;
  /** Phase1: found=false accepted */
  noEvidence: boolean;
  appendSearchText(text: string): void;
  countToolCall(name: string): void;
  acceptEvidence(evidence: Evidence[]): void;
  acceptNoEvidence(): void;
  submit(reply: string, evidence: Evidence[], disposition?: Disposition): void;
  escalate(reason: string): void;
  /** gate 重试重开一轮 Run 前清空 submit 状态（seen / haystack 保留） */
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

  let searchHaystack = "";
  let evidenceAccepted = false;
  let noEvidence = false;

  return {
    state,
    seenTemplateFamilies: new Map(),
    seenKbIds: new Map(),
    get searchHaystack() {
      return searchHaystack;
    },
    get evidenceAccepted() {
      return evidenceAccepted;
    },
    get noEvidence() {
      return noEvidence;
    },
    appendSearchText(text) {
      searchHaystack = searchHaystack ? `${searchHaystack}\n${text}` : text;
    },
    countToolCall(name) {
      state.toolCalls[name] = (state.toolCalls[name] ?? 0) + 1;
    },
    acceptEvidence(evidence) {
      evidenceAccepted = true;
      noEvidence = false;
      state.evidence = evidence;
    },
    acceptNoEvidence() {
      noEvidence = true;
      evidenceAccepted = false;
      state.evidence = [];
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
      evidenceAccepted = false;
      noEvidence = false;
    },
  };
}
