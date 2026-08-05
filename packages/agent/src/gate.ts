import type { GateState, GateVerdict, GroupConfig, Guard } from "@themis/contracts";

/**
 * 硬 gate（借鉴 auto-role-gen）：Run 结束后的边界验收，不过关注入 UserWarning 重启。
 * 判定顺序：转人工（合法出口）→ 是否 submit → 证据 → guard 审核。
 */
export async function evaluateHardGate(input: {
  groupId: string;
  query: string;
  state: GateState;
  gate: GroupConfig["agent"]["gate"];
  guard: Guard | null;
  languageCode?: string;
}): Promise<GateVerdict & { finalReply?: string }> {
  const { state } = input;

  if (state.escalated) return { ok: true };

  if (!state.submitted || state.reply === null) {
    return {
      ok: false,
      reason: "no_submit",
      warning:
        "⚠️ Your previous run ended without calling submit_reply or escalate_to_human. " +
        "You MUST finish by either submitting a grounded reply (with evidence) or escalating to a human. " +
        "Handle the user's message again, properly this time.",
    };
  }

  if (input.gate.require_evidence && state.evidence.length === 0) {
    return {
      ok: false,
      reason: "no_evidence",
      warning:
        "⚠️ Your previous reply cited no evidence. Search templates / KB first and cite what you found, " +
        "or escalate_to_human if nothing supports an answer.",
    };
  }

  if (input.guard) {
    const verdict = await input.guard.review({
      groupId: input.groupId,
      draft: state.reply,
      query: input.query,
      hits: [],
      ...(input.languageCode ? { language_code: input.languageCode } : {}),
    });
    if (verdict.verdict === "block") {
      return {
        ok: false,
        reason: `guard_block:${verdict.reasons.join(",")}`,
        warning:
          `⚠️ Your previous reply was blocked by the output guard (${verdict.reasons.join("; ")}). ` +
          "Rewrite it to comply — no promises of refunds/compensation, no forbidden or risky wording — " +
          "or escalate_to_human.",
      };
    }
    if (verdict.verdict === "rewrite" && verdict.reply !== null) {
      return { ok: true, finalReply: verdict.reply };
    }
  }

  return { ok: true, finalReply: state.reply };
}
