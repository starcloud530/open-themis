import type { ThemisDeps, QaTemplate } from "@themis/contracts";
import type { CapabilityGap, ThemisEvalCase } from "./types.js";

export type CapabilityGapProbe = (
  testCase: ThemisEvalCase,
  turns: readonly string[],
) => Promise<CapabilityGap | null>;

/**
 * 依赖能力缺口探测（只用于「链路机制验证」阶段，例如全 mock 依赖）。
 *
 * 判定依据完全来自被测依赖自身的话术库，不写死任何用例白名单：
 * 1. 期望话术族在该 group 的话术库里不存在 → 无论如何都不可能命中；
 * 2. 该话术族存在，但没有任何示例问法是 query 的子串 → 字面匹配的路由器不可能命中。
 *
 * 第 2 条只对「字面/子串匹配」的路由器成立（mock 就是这种）。真实语义路由必须能命中近义问法，
 * 因此正式闸门默认不启用本探测（需显式 --allow-known-failures），否则会把真实召回回归误判为缺口。
 */
export function createTemplateCapabilityProbe(deps: ThemisDeps): CapabilityGapProbe {
  const cache = new Map<string, QaTemplate[]>();

  const templatesOf = async (groupId: string): Promise<QaTemplate[] | null> => {
    const cached = cache.get(groupId);
    if (cached) return cached;
    try {
      const templates = await deps.store.templates.byGroup(groupId);
      cache.set(groupId, templates);
      return templates;
    } catch {
      return null;
    }
  };

  return async (testCase, turns) => {
    const family = testCase.expect.reply_family ?? null;
    if (family === null) return null;

    const templates = await templatesOf(testCase.group_id);
    if (templates === null) return null;

    const matched = templates.filter((t) => t.family === family);
    if (matched.length === 0) {
      return {
        reason: "family_missing_in_template_store",
        detail: `话术库(${testCase.group_id})不含话术族 ${family}，共 ${templates.length} 族：${templates
          .map((t) => t.family)
          .join("/")}`,
      };
    }

    const queries = turns.map((q) => q.toLowerCase());
    const questions = matched.flatMap((t) => t.questions);
    const literalHit = questions.some((q) => {
      const needle = q.toLowerCase().trim();
      return needle.length > 0 && queries.some((query) => query.includes(needle));
    });
    if (!literalHit) {
      return {
        reason: "literal_matcher_cannot_hit",
        detail: `话术族 ${family} 的示例问法均非 query 子串，字面匹配路由无法命中：${questions.join(" | ")}`,
      };
    }
    return null;
  };
}
