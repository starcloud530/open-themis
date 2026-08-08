import {
  groupConfigSchema,
  OPEN_TOOL_PACKAGES,
  type GroupConfig,
  type OpenToolPackage,
} from "@themis/contracts";
import type { GroupId } from "./types";
import type { MessageKey } from "./i18n";

/** Open-source harness tool packages; re-exported from `@themis/contracts`. */
export const KNOWN_TOOL_PACKAGES = OPEN_TOOL_PACKAGES;
export type KnownToolPackage = OpenToolPackage;

export type PolicyFormState = {
  translate: boolean;
  intercept: boolean;
  guard: boolean;
  system_prompt_suffix: string;
  tools: KnownToolPackage[];
  max_iterations: string;
  max_retries: string;
  require_evidence: boolean;
  intercept_blacklist: string;
  intercept_whitelist: string;
  to_human_patterns: string;
  forbid_commitments: boolean;
  guard_blacklist: string;
  rag_top_k: string;
  rag_score_threshold: string;
  merge_window_seconds: string;
  human_takeover_mutes_ai: boolean;
};

export type FieldErrors = Partial<Record<string, string>>;

type TFn = (key: MessageKey, vars?: Record<string, string>) => string;

function linesToArray(text: string): string[] {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

function arrayToLines(arr: string[] | undefined): string {
  return (arr ?? []).join("\n");
}

function normalizeTools(tools: readonly string[] | undefined): KnownToolPackage[] {
  const set = new Set(tools ?? []);
  return KNOWN_TOOL_PACKAGES.filter((name) => set.has(name));
}

/**
 * Form is source of truth for open-source known packages; union-preserve anything else
 * already present on `base` (private packs, or known packs the UI did not surface).
 */
function mergeAgentTools(
  baseTools: readonly string[] | undefined,
  formTools: readonly KnownToolPackage[],
): string[] {
  const openSet = new Set<string>(KNOWN_TOOL_PACKAGES);
  const formSet = new Set<string>(formTools);
  const fromForm = KNOWN_TOOL_PACKAGES.filter((pkg) => formSet.has(pkg));
  const preserved = (baseTools ?? []).filter((name) => !openSet.has(name));
  return [...fromForm, ...preserved];
}

export function hasTool(tools: readonly string[], name: KnownToolPackage): boolean {
  return tools.includes(name);
}

export function setToolEnabled(
  tools: readonly KnownToolPackage[],
  name: KnownToolPackage,
  enabled: boolean,
): KnownToolPackage[] {
  const set = new Set(tools);
  if (enabled) set.add(name);
  else set.delete(name);
  return KNOWN_TOOL_PACKAGES.filter((pkg) => set.has(pkg));
}

export function configToForm(cfg: GroupConfig): PolicyFormState {
  return {
    translate: cfg.components.translate,
    intercept: cfg.components.intercept,
    guard: cfg.components.guard,
    system_prompt_suffix: cfg.agent.system_prompt_suffix ?? "",
    tools: normalizeTools(cfg.agent.tools),
    max_iterations: String(cfg.agent.max_iterations),
    max_retries: String(cfg.agent.gate.max_retries),
    require_evidence: cfg.agent.gate.require_evidence,
    intercept_blacklist: arrayToLines(cfg.intercept.blacklist),
    intercept_whitelist: arrayToLines(cfg.intercept.whitelist),
    to_human_patterns: arrayToLines(cfg.intercept.to_human_patterns),
    forbid_commitments: cfg.guard.forbid_commitments,
    guard_blacklist: arrayToLines(cfg.guard.blacklist),
    rag_top_k: String(cfg.rag.top_k),
    rag_score_threshold: String(cfg.rag.score_threshold),
    merge_window_seconds: String(cfg.conversation.merge_window_seconds),
    human_takeover_mutes_ai: cfg.conversation.human_takeover_mutes_ai,
  };
}

export function applyForm(base: GroupConfig, form: PolicyFormState, groupId: GroupId): GroupConfig {
  const maxRetries = Number.parseInt(form.max_retries, 10);
  const maxIterations = Number.parseInt(form.max_iterations, 10);
  const topK = Number.parseInt(form.rag_top_k, 10);
  const scoreThreshold = Number.parseFloat(form.rag_score_threshold);
  const mergeWindow = Number.parseFloat(form.merge_window_seconds);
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
      tools: mergeAgentTools(base.agent.tools, form.tools),
      max_iterations: maxIterations,
      gate: {
        ...base.agent.gate,
        max_retries: maxRetries,
        require_evidence: form.require_evidence,
      },
    },
    intercept: {
      ...base.intercept,
      blacklist: linesToArray(form.intercept_blacklist),
      whitelist: linesToArray(form.intercept_whitelist),
      to_human_patterns: linesToArray(form.to_human_patterns),
    },
    rag: {
      ...base.rag,
      top_k: topK,
      score_threshold: scoreThreshold,
    },
    guard: {
      ...base.guard,
      forbid_commitments: form.forbid_commitments,
      blacklist: linesToArray(form.guard_blacklist),
    },
    conversation: {
      ...base.conversation,
      merge_window_seconds: mergeWindow,
      human_takeover_mutes_ai: form.human_takeover_mutes_ai,
    },
  };
}

function validateNonNegInt(raw: string, emptyOrBad: string, minMsg: string): string | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return emptyOrBad;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed)) return emptyOrBad;
  if (parsed < 0) return minMsg;
  return undefined;
}

function validatePositiveInt(raw: string, emptyOrBad: string, minMsg: string): string | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return emptyOrBad;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed)) return emptyOrBad;
  if (parsed < 1) return minMsg;
  return undefined;
}

function validateNonNegNumber(raw: string, emptyOrBad: string, minMsg: string): string | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return emptyOrBad;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return emptyOrBad;
  if (parsed < 0) return minMsg;
  return undefined;
}

export function validatePolicyForm(form: PolicyFormState, t: TFn): FieldErrors {
  const errors: FieldErrors = {};

  const maxRetriesErr = validateNonNegInt(
    form.max_retries,
    t("validation.max_retries.integer"),
    t("validation.max_retries.min"),
  );
  if (maxRetriesErr) errors.max_retries = maxRetriesErr;

  const maxIterErr = validatePositiveInt(
    form.max_iterations,
    t("validation.max_iterations.integer"),
    t("validation.max_iterations.min"),
  );
  if (maxIterErr) errors.max_iterations = maxIterErr;

  const topKErr = validatePositiveInt(
    form.rag_top_k,
    t("validation.rag_top_k.integer"),
    t("validation.rag_top_k.min"),
  );
  if (topKErr) errors.rag_top_k = topKErr;

  const scoreErr = validateNonNegNumber(
    form.rag_score_threshold,
    t("validation.rag_score_threshold.number"),
    t("validation.rag_score_threshold.min"),
  );
  if (scoreErr) errors.rag_score_threshold = scoreErr;
  else {
    const score = Number(form.rag_score_threshold);
    if (score > 1) errors.rag_score_threshold = t("validation.rag_score_threshold.max");
  }

  const mergeErr = validateNonNegNumber(
    form.merge_window_seconds,
    t("validation.merge_window.number"),
    t("validation.merge_window.min"),
  );
  if (mergeErr) errors.merge_window_seconds = mergeErr;

  return errors;
}

const ZOD_PATH_TO_FIELD: Record<string, string> = {
  "agent.gate.max_retries": "max_retries",
  "agent.max_iterations": "max_iterations",
  "agent.tools": "tools",
  "rag.top_k": "rag_top_k",
  "rag.score_threshold": "rag_score_threshold",
  "conversation.merge_window_seconds": "merge_window_seconds",
  "conversation.human_takeover_mutes_ai": "human_takeover_mutes_ai",
};

const PATH_MESSAGE: Partial<Record<string, MessageKey>> = {
  "agent.gate.max_retries": "validation.max_retries.integer",
  "agent.max_iterations": "validation.max_iterations.integer",
  "rag.top_k": "validation.rag_top_k.integer",
  "rag.score_threshold": "validation.rag_score_threshold.number",
  "conversation.merge_window_seconds": "validation.merge_window.number",
};

export function validatePolicyPayload(payload: GroupConfig, t: TFn): FieldErrors {
  const result = groupConfigSchema.safeParse(payload);
  if (result.success) return {};
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const pathKey = issue.path.join(".");
    const field = ZOD_PATH_TO_FIELD[pathKey] ?? pathKey;
    if (!errors[field]) {
      const msgKey = PATH_MESSAGE[pathKey];
      errors[field] = msgKey ? t(msgKey) : issue.message;
    }
  }
  return errors;
}

export function mapApiIssuesToFieldErrors(
  issues: Array<{ path?: (string | number)[]; message?: string }>,
  t: TFn,
): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const pathKey = (issue.path ?? []).map(String).join(".");
    const field = ZOD_PATH_TO_FIELD[pathKey] ?? pathKey;
    if (!errors[field]) {
      const msgKey = PATH_MESSAGE[pathKey];
      errors[field] = msgKey ? t(msgKey) : (issue.message ?? t("validation.api"));
    }
  }
  return errors;
}

/** Map a form field key to the pipeline stage that owns it (for error surfacing). */
export type PipelineStageId =
  | "conversation"
  | "intercept"
  | "translate"
  | "agent"
  | "rag"
  | "guard"
  | "escalate";

export const PIPELINE_STAGE_ORDER: PipelineStageId[] = [
  "conversation",
  "intercept",
  "translate",
  "agent",
  "rag",
  "guard",
  "escalate",
];

const FIELD_TO_STAGE: Record<string, PipelineStageId> = {
  merge_window_seconds: "conversation",
  human_takeover_mutes_ai: "conversation",
  intercept: "intercept",
  intercept_blacklist: "intercept",
  intercept_whitelist: "intercept",
  to_human_patterns: "intercept",
  translate: "translate",
  system_prompt_suffix: "agent",
  tools: "agent",
  max_iterations: "agent",
  max_retries: "agent",
  require_evidence: "agent",
  rag_top_k: "rag",
  rag_score_threshold: "rag",
  guard: "guard",
  forbid_commitments: "guard",
  guard_blacklist: "guard",
};

export function stageForField(field: string): PipelineStageId | undefined {
  return FIELD_TO_STAGE[field];
}

export function stagesWithErrors(errors: FieldErrors): Set<PipelineStageId> {
  const stages = new Set<PipelineStageId>();
  for (const field of Object.keys(errors)) {
    const stage = stageForField(field);
    if (stage) stages.add(stage);
  }
  return stages;
}
