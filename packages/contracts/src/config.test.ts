import { describe, expect, it } from "vitest";
import { defaultGroupConfig, groupConfigSchema } from "./config.js";

describe("groupConfigSchema policy surface", () => {
  it("defaults include tools, max_iterations, rag, conversation", () => {
    expect(defaultGroupConfig.agent.tools).toEqual(["templates", "kb", "escalate"]);
    expect(defaultGroupConfig.agent.max_iterations).toBe(6);
    expect(defaultGroupConfig.rag).toEqual({ top_k: 5, score_threshold: 0.35 });
    expect(defaultGroupConfig.conversation).toEqual({
      merge_window_seconds: 8,
      human_takeover_mutes_ai: true,
    });
  });

  it("accepts web-editable overrides for #40 fields", () => {
    const parsed = groupConfigSchema.parse({
      agent: {
        tools: ["templates", "escalate"],
        max_iterations: 3,
        system_prompt_suffix: "line",
        gate: { max_retries: 1, require_evidence: false },
      },
      rag: { top_k: 2, score_threshold: 0.2 },
      conversation: { merge_window_seconds: 15, human_takeover_mutes_ai: false },
      components: { translate: false, intercept: true, guard: false },
    });
    expect(parsed.agent.tools).toEqual(["templates", "escalate"]);
    expect(parsed.agent.max_iterations).toBe(3);
    expect(parsed.rag.top_k).toBe(2);
    expect(parsed.conversation.merge_window_seconds).toBe(15);
    expect(parsed.components.translate).toBe(false);
  });

  it("rejects non-integer max_iterations", () => {
    const result = groupConfigSchema.safeParse({
      agent: { max_iterations: 2.5 },
    });
    expect(result.success).toBe(false);
  });

  it("rejects rag.score_threshold outside [0, 1]", () => {
    expect(groupConfigSchema.safeParse({ rag: { score_threshold: -0.01 } }).success).toBe(false);
    expect(groupConfigSchema.safeParse({ rag: { score_threshold: 1.01 } }).success).toBe(false);
    expect(groupConfigSchema.safeParse({ rag: { score_threshold: 0 } }).success).toBe(true);
    expect(groupConfigSchema.safeParse({ rag: { score_threshold: 1 } }).success).toBe(true);
  });

  it("rejects form-aligned bounds for top_k, max_iterations, max_retries, merge_window", () => {
    expect(groupConfigSchema.safeParse({ rag: { top_k: 0 } }).success).toBe(false);
    expect(groupConfigSchema.safeParse({ agent: { max_iterations: 0 } }).success).toBe(false);
    expect(groupConfigSchema.safeParse({ agent: { gate: { max_retries: -1 } } }).success).toBe(false);
    expect(groupConfigSchema.safeParse({ conversation: { merge_window_seconds: -1 } }).success).toBe(
      false,
    );
    expect(
      groupConfigSchema.safeParse({
        rag: { top_k: 1 },
        agent: { max_iterations: 1, gate: { max_retries: 0 } },
        conversation: { merge_window_seconds: 0 },
      }).success,
    ).toBe(true);
  });
});
