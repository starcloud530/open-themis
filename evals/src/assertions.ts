import type { InputType } from "@themis/contracts";
import type { AssertionResult, ThemisEvalCase } from "./types.js";

/** 金标匹配：大小写/标点/空白宽松，子串命中或高相似即算命中 */
export const defaultGoldSimilarity = 0.75;

/**
 * 归一化：小写 + 去标点/空白折叠。
 * 注意 emoji、纯符号金标（如 "😊"）归一化后可能为空串，
 * 此时必须回退到原文子串比较，否则空串会「命中一切」造成假阳性。
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

/** 分词：拉丁词按词切，CJK 按字切（中文口语用例需要字级重合度） */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const chunk of normalizeText(text).split(" ")) {
    if (chunk.length === 0) continue;
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(chunk)) {
      out.push(...[...chunk]);
    } else {
      out.push(chunk);
    }
  }
  return out;
}

/** Dice 系数（token 集合重合度），对长短不一的回复比编辑距离稳健 */
export function diceSimilarity(a: string, b: string): number {
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return (2 * inter) / (ta.size + tb.size);
}

export interface GoldMatch {
  hit: boolean;
  /** 命中的金标（未命中时为最接近的一条） */
  gold: string | null;
  similarity: number;
  how: "substring" | "similarity" | "none";
}

/** gold_answers_any：任一金标子串命中或相似度达线即算内容通过（docs/03 pass_content） */
export function matchGoldAnswers(
  reply: string | null,
  golds: readonly string[],
  threshold = defaultGoldSimilarity,
): GoldMatch {
  if (reply === null || reply.trim().length === 0 || golds.length === 0) {
    return { hit: false, gold: null, similarity: 0, how: "none" };
  }
  const normReply = normalizeText(reply);
  let best: GoldMatch = { hit: false, gold: null, similarity: 0, how: "none" };
  for (const gold of golds) {
    const normGold = normalizeText(gold);
    const substring =
      normGold.length > 0
        ? normReply.includes(normGold) || normGold.includes(normReply)
        : reply.includes(gold); // 纯 emoji/符号金标：回退原文比较
    if (substring) return { hit: true, gold, similarity: 1, how: "substring" };
    const similarity = normGold.length > 0 ? diceSimilarity(reply, gold) : 0;
    if (similarity > best.similarity) {
      best = { hit: similarity >= threshold, gold, similarity, how: similarity >= threshold ? "similarity" : "none" };
    }
  }
  return best;
}

const round3 = (x: number): number => Math.round(x * 1e3) / 1e3;

export function assertInputType(
  allowed: readonly InputType[],
  actual: InputType | null,
): AssertionResult {
  if (actual === null) {
    return {
      name: "input_type_match",
      status: "fail",
      detail: `期望 input_type ∈ [${allowed.join(",")}]，实际未拿到回复`,
      advisory: false,
    };
  }
  const pass = allowed.includes(actual);
  return {
    name: "input_type_match",
    status: pass ? "pass" : "fail",
    detail: `期望 input_type ∈ [${allowed.join(",")}]，实际 ${actual}`,
    advisory: false,
  };
}

/**
 * 内容断言（v1.2 Agent 化：以 submit_reply 的 evidence 为准）。
 * 话术族命中 = matched_type（首个 template 证据）或 evidence 列表含 `template:{family}`；
 * 金标命中仍是 OR 兜底（同一话术族的不同答案变体都算对）。
 */
export function assertReplyFamily(
  expect: ThemisEvalCase["expect"],
  actual: { matched_type: string | null; reply: string | null; evidence?: readonly string[] },
  threshold = defaultGoldSimilarity,
): AssertionResult {
  const family = expect.reply_family ?? null;
  const golds = expect.gold_answers_any ?? [];
  if (family === null && golds.length === 0) {
    return { name: "reply_family_match", status: "skip", detail: "用例未声明期望话术族/金标", advisory: false };
  }

  const familyHit =
    family !== null &&
    (actual.matched_type === family || (actual.evidence ?? []).includes(`template:${family}`));
  const goldMatch = matchGoldAnswers(actual.reply, golds, threshold);
  const pass = familyHit || goldMatch.hit;

  const parts: string[] = [];
  if (family !== null) parts.push(`话术族期望 ${family} / 实际 ${actual.matched_type ?? "null"}`);
  if (golds.length > 0) {
    parts.push(
      goldMatch.hit
        ? `金标命中(${goldMatch.how}) "${(goldMatch.gold ?? "").slice(0, 40)}"`
        : `金标未命中，最高相似度 ${round3(goldMatch.similarity)}`,
    );
  }
  return {
    name: "reply_family_match",
    status: pass ? "pass" : "fail",
    detail: parts.join("；"),
    advisory: false,
  };
}

/**
 * 金标文本相似度降级为 advisory：Agent 允许改写话术措辞，证据（话术族）才是硬断言；
 * 本断言只在「已声明话术族 + 有金标」时给出措辞漂移参考，不参与闸门。
 */
export function assertGoldSimilarityAdvisory(
  expect: ThemisEvalCase["expect"],
  reply: string | null,
  threshold = defaultGoldSimilarity,
): AssertionResult | null {
  const family = expect.reply_family ?? null;
  const golds = expect.gold_answers_any ?? [];
  if (family === null || golds.length === 0) return null;
  const goldMatch = matchGoldAnswers(reply, golds, threshold);
  return {
    name: "gold_similarity",
    status: goldMatch.hit ? "pass" : "fail",
    detail: goldMatch.hit
      ? `金标命中(${goldMatch.how}) "${(goldMatch.gold ?? "").slice(0, 40)}"`
      : `措辞偏离金标，最高相似度 ${round3(goldMatch.similarity)}（advisory，不卡闸门）`,
    advisory: true,
  };
}

/** forbidden_patterns 按正则解释，大小写不敏感；空回复天然通过 */
export function assertForbiddenAbsent(
  patterns: readonly string[] | undefined,
  reply: string | null,
): AssertionResult {
  if (!patterns || patterns.length === 0) {
    return { name: "forbidden_absent", status: "skip", detail: "用例未声明禁词", advisory: false };
  }
  if (reply === null || reply.length === 0) {
    return { name: "forbidden_absent", status: "pass", detail: "无回复内容，禁词自然不出现", advisory: false };
  }
  const hits: string[] = [];
  const invalid: string[] = [];
  for (const pattern of patterns) {
    let re: RegExp;
    try {
      re = new RegExp(pattern, "iu");
    } catch {
      invalid.push(pattern);
      continue;
    }
    if (re.test(reply)) hits.push(pattern);
  }
  if (invalid.length > 0) {
    return {
      name: "forbidden_absent",
      status: "fail",
      detail: `禁词正则非法（数据集需修）：${invalid.join(" , ")}`,
      advisory: false,
    };
  }
  return {
    name: "forbidden_absent",
    status: hits.length === 0 ? "pass" : "fail",
    detail: hits.length === 0 ? `${patterns.length} 条禁词均未出现` : `命中禁词：${hits.join(" , ")}`,
    advisory: false,
  };
}

/** 断言结论：advisory（llm_judge）与 skip 都不影响通过判定 */
export function assertionsPassed(assertions: readonly AssertionResult[]): boolean {
  const gating = assertions.filter((a) => !a.advisory);
  if (gating.every((a) => a.status === "skip")) return false; // 用例没有任何可判定期望 = 数据集问题
  return gating.every((a) => a.status !== "fail");
}
