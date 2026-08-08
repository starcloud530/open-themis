import { describe, expect, it } from "vitest";
import {
  defaultGroupConfig,
  groupConfigSchema,
  knownOpenToolPackages,
  type GroupConfig,
} from "@themis/contracts";
import type { MessageKey } from "./i18n";
import {
  applyForm,
  configToForm,
  hasTool,
  KNOWN_TOOL_PACKAGES,
  setToolEnabled,
  stagesWithErrors,
  validatePolicyForm,
  validatePolicyPayload,
  type PolicyFormState,
} from "./group-config-validation";

const t = (key: MessageKey) => key;

function baseForm(overrides: Partial<PolicyFormState> = {}): PolicyFormState {
  return {
    ...configToForm(defaultGroupConfig),
    ...overrides,
  };
}

describe("KNOWN_TOOL_PACKAGES", () => {
  it("re-exports contracts open-source packages (incl. image2text)", () => {
    expect(KNOWN_TOOL_PACKAGES).toEqual(["templates", "kb", "escalate", "image2text"]);
    expect([...KNOWN_TOOL_PACKAGES]).toEqual([...knownOpenToolPackages()]);
    // Defaults stay lean; image2text is opt-in via Settings / YAML.
    expect(defaultGroupConfig.agent.tools).toEqual(["templates", "kb", "escalate"]);
  });
});

describe("configToForm / applyForm", () => {
  it("round-trips tools, max_iterations, rag, and conversation", () => {
    const cfg: GroupConfig = {
      ...defaultGroupConfig,
      meta: { ...defaultGroupConfig.meta, group_id: "G-demo" },
      agent: {
        ...defaultGroupConfig.agent,
        tools: ["templates", "escalate"],
        max_iterations: 4,
        system_prompt_suffix: "hello",
      },
      rag: { top_k: 3, score_threshold: 0.5 },
      conversation: { merge_window_seconds: 12, human_takeover_mutes_ai: false },
    };
    const form = configToForm(cfg);
    expect(form.tools).toEqual(["templates", "escalate"]);
    expect(form.max_iterations).toBe("4");
    expect(form.rag_top_k).toBe("3");
    expect(form.rag_score_threshold).toBe("0.5");
    expect(form.merge_window_seconds).toBe("12");
    expect(form.human_takeover_mutes_ai).toBe(false);

    const next = applyForm(cfg, form, "G-demo");
    expect(groupConfigSchema.safeParse(next).success).toBe(true);
    expect(next.agent.tools).toEqual(["templates", "escalate"]);
    expect(next.agent.max_iterations).toBe(4);
    expect(next.rag).toEqual({ top_k: 3, score_threshold: 0.5 });
    expect(next.conversation).toEqual({
      merge_window_seconds: 12,
      human_takeover_mutes_ai: false,
    });
  });

  it("keeps image2text through form save round-trip", () => {
    const cfg: GroupConfig = {
      ...defaultGroupConfig,
      agent: {
        ...defaultGroupConfig.agent,
        tools: ["templates", "kb", "escalate", "image2text"],
      },
    };
    const form = configToForm(cfg);
    expect(form.tools).toEqual(["templates", "kb", "escalate", "image2text"]);
    // Simulate Settings toggle that does not touch image2text (UI may omit it).
    const nextForm = { ...form, tools: setToolEnabled(form.tools, "kb", true) };
    const next = applyForm(cfg, nextForm, "G1");
    expect(next.agent.tools).toEqual(["templates", "kb", "escalate", "image2text"]);
  });

  it("loads known packages into form and union-preserves unknown on applyForm", () => {
    const cfg: GroupConfig = {
      ...defaultGroupConfig,
      agent: {
        ...defaultGroupConfig.agent,
        tools: ["templates", "future-tool", "kb", "image2text"],
      },
    };
    const form = configToForm(cfg);
    expect(form.tools).toEqual(["templates", "kb", "image2text"]);
    const next = applyForm(cfg, form, "G1");
    expect(next.agent.tools).toEqual(["templates", "kb", "image2text", "future-tool"]);
  });
});

describe("setToolEnabled / hasTool", () => {
  it("toggles kb/escalate/image2text while preserving package order", () => {
    let tools = setToolEnabled(["templates"], "kb", true);
    expect(tools).toEqual(["templates", "kb"]);
    tools = setToolEnabled(tools, "escalate", true);
    expect(tools).toEqual(["templates", "kb", "escalate"]);
    tools = setToolEnabled(tools, "image2text", true);
    expect(tools).toEqual(["templates", "kb", "escalate", "image2text"]);
    tools = setToolEnabled(tools, "kb", false);
    expect(hasTool(tools, "kb")).toBe(false);
    expect(tools).toEqual(["templates", "escalate", "image2text"]);
  });
});

describe("validatePolicyForm", () => {
  it("accepts a complete valid form", () => {
    expect(validatePolicyForm(baseForm(), t)).toEqual({});
  });

  it("rejects bad max_iterations / rag / merge_window", () => {
    const errors = validatePolicyForm(
      baseForm({
        max_iterations: "0",
        rag_top_k: "1.5",
        rag_score_threshold: "1.2",
        merge_window_seconds: "-1",
        max_retries: "x",
      }),
      t,
    );
    expect(errors.max_iterations).toBe("validation.max_iterations.min");
    expect(errors.rag_top_k).toBe("validation.rag_top_k.integer");
    expect(errors.rag_score_threshold).toBe("validation.rag_score_threshold.max");
    expect(errors.merge_window_seconds).toBe("validation.merge_window.min");
    expect(errors.max_retries).toBe("validation.max_retries.integer");
  });
});

describe("validatePolicyPayload", () => {
  it("accepts schema-valid GroupConfig including new fields", () => {
    const payload = applyForm(defaultGroupConfig, baseForm({ max_iterations: "8", rag_top_k: "7" }), "G1");
    expect(validatePolicyPayload(payload, t)).toEqual({});
  });

  it("maps schema path agent.max_iterations to form field", () => {
    const bad = {
      ...defaultGroupConfig,
      agent: { ...defaultGroupConfig.agent, max_iterations: 1.5 as unknown as number },
    };
    const errors = validatePolicyPayload(bad, t);
    expect(errors.max_iterations).toBe("validation.max_iterations.integer");
  });
});

describe("stagesWithErrors", () => {
  it("groups field errors onto pipeline stages", () => {
    const stages = stagesWithErrors({
      max_iterations: "x",
      rag_top_k: "y",
      merge_window_seconds: "z",
      intercept_blacklist: "a",
    });
    expect([...stages].sort()).toEqual(["agent", "conversation", "intercept", "rag"]);
  });
});
