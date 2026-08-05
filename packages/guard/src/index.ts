import type { GroupConfigResolver, Guard, LlmClient } from "@themis/contracts";
import { z } from "zod";
import { builtinForbiddenTerms, commitmentPatterns } from "./forbidden.js";

const reviewSchema = z.object({
  verdict: z.enum(["pass", "rewrite", "block"]),
  reasons: z.array(z.string()).default([]),
});

const safeCommitmentRewrites = {
  zh: "很抱歉给您带来不便。退款或相关处理需由人工客服核实后为您办理。",
  en: "I apologize for the inconvenience. Refunds or related matters must be verified by a human agent before we can assist you.",
} as const;

type RewriteLanguage = keyof typeof safeCommitmentRewrites;

function detectRewriteLanguage(text: string): RewriteLanguage {
  if (/[\u4E00-\u9FFF\u3400-\u4DBF]/u.test(text)) return "zh";
  return "en";
}

function resolveRewriteLanguage(languageCode: string | undefined, draft: string): RewriteLanguage {
  if (languageCode) {
    const normalized = languageCode.toLowerCase();
    if (normalized.startsWith("zh")) return "zh";
    return "en";
  }
  return detectRewriteLanguage(draft);
}

function safeCommitmentRewrite(draft: string, languageCode?: string): string {
  return safeCommitmentRewrites[resolveRewriteLanguage(languageCode, draft)];
}

function findTerms(text: string, terms: string[]): string[] {
  const lower = text.toLocaleLowerCase();
  return terms.filter((term) => lower.includes(term.toLocaleLowerCase()));
}

function commitmentReasons(text: string): string[] {
  return commitmentPatterns
    .filter((pattern) => pattern.test(text))
    .map((pattern) => `commitment:${pattern.source}`);
}

/** 规则层先行；LLM 只增加拦截能力，故障时不会改变已有安全结论。 */
export function createGuard(opts: { groupConfig: GroupConfigResolver; llm?: LlmClient }): Guard {
  return {
    async review({ groupId, draft, language_code }) {
      const group = opts.groupConfig(groupId);
      const forbidden = findTerms(draft, [...builtinForbiddenTerms, ...group.guard.blacklist]);
      if (forbidden.length > 0) {
        return { verdict: "block", reply: null, reasons: forbidden };
      }

      const commitments = group.guard.forbid_commitments ? commitmentReasons(draft) : [];
      if (commitments.length > 0) {
        return { verdict: "rewrite", reply: safeCommitmentRewrite(draft, language_code), reasons: commitments };
      }

      if (!opts.llm) return { verdict: "pass", reply: null, reasons: [] };

      try {
        const result = await opts.llm.structured({
          schema: reviewSchema,
          schemaName: "guard_review",
          messages: [
            {
              role: "system",
              content:
                "Review this customer-service draft for prohibited commitments, unsafe promises, or compliance issues. " +
                "Use block for unsafe content, rewrite for content requiring a safer wording, and pass otherwise.",
            },
            { role: "user", content: draft },
          ],
          temperature: 0,
        });
        const reasons = result.data.reasons ?? [];
        if (result.data.verdict === "pass") return { verdict: "pass", reply: null, reasons };
        if (result.data.verdict === "rewrite") {
          return { verdict: "rewrite", reply: safeCommitmentRewrite(draft, language_code), reasons };
        }
        return { verdict: "block", reply: null, reasons };
      } catch {
        // LLM 是非关键增强，失效时严格回退到已完成的规则审查。
        return { verdict: "pass", reply: null, reasons: [] };
      }
    },
  };
}
