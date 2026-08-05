import { groupConfigSchema, type GroupConfig } from "@themis/contracts";
import type { GroupId } from "./types";
import type { MessageKey } from "./i18n";

export type PolicyFormState = {
  translate: boolean;
  intercept: boolean;
  guard: boolean;
  system_prompt_suffix: string;
  max_retries: string;
  require_evidence: boolean;
  intercept_blacklist: string;
  intercept_whitelist: string;
  to_human_patterns: string;
  forbid_commitments: boolean;
  guard_blacklist: string;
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

export function configToForm(cfg: GroupConfig): PolicyFormState {
  return {
    translate: cfg.components.translate,
    intercept: cfg.components.intercept,
    guard: cfg.components.guard,
    system_prompt_suffix: cfg.agent.system_prompt_suffix ?? "",
    max_retries: String(cfg.agent.gate.max_retries),
    require_evidence: cfg.agent.gate.require_evidence,
    intercept_blacklist: arrayToLines(cfg.intercept.blacklist),
    intercept_whitelist: arrayToLines(cfg.intercept.whitelist),
    to_human_patterns: arrayToLines(cfg.intercept.to_human_patterns),
    forbid_commitments: cfg.guard.forbid_commitments,
    guard_blacklist: arrayToLines(cfg.guard.blacklist),
  };
}

export function applyForm(base: GroupConfig, form: PolicyFormState, groupId: GroupId): GroupConfig {
  const maxRetries = Number.parseInt(form.max_retries, 10);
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
    guard: {
      ...base.guard,
      forbid_commitments: form.forbid_commitments,
      blacklist: linesToArray(form.guard_blacklist),
    },
  };
}

export function validatePolicyForm(form: PolicyFormState, t: TFn): FieldErrors {
  const errors: FieldErrors = {};
  const raw = form.max_retries.trim();
  if (raw === "") {
    errors.max_retries = t("validation.max_retries.integer");
  } else {
    const parsed = Number(form.max_retries);
    if (!Number.isInteger(parsed)) {
      errors.max_retries = t("validation.max_retries.integer");
    } else if (parsed < 0) {
      errors.max_retries = t("validation.max_retries.min");
    }
  }
  return errors;
}

const ZOD_PATH_TO_FIELD: Record<string, string> = {
  "agent.gate.max_retries": "max_retries",
};

export function validatePolicyPayload(payload: GroupConfig, t: TFn): FieldErrors {
  const result = groupConfigSchema.safeParse(payload);
  if (result.success) return {};
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const pathKey = issue.path.join(".");
    const field = ZOD_PATH_TO_FIELD[pathKey] ?? pathKey;
    if (!errors[field]) {
      errors[field] =
        pathKey === "agent.gate.max_retries"
          ? t("validation.max_retries.integer")
          : issue.message;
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
      errors[field] =
        pathKey === "agent.gate.max_retries"
          ? t("validation.max_retries.integer")
          : (issue.message ?? t("validation.api"));
    }
  }
  return errors;
}
