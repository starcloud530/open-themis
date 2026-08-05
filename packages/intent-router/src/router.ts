import type { ThemisConfig, IntentResult, IntentRouter, LlmClient, QaTemplate, TemplateStore } from "@themis/contracts";
import { z } from "zod";

export interface IntentRouterOptions {
  templates: TemplateStore;
  llm?: LlmClient;
  config?: ThemisConfig;
}

/** 精确/规范化匹配命中：话术库内必回，答案只能来自话术库 */
const EXACT_CONFIDENCE = 0.95;
/** 近义/变体（内容词包含度达阈值）命中 */
const FUZZY_CONFIDENCE = 0.8;
/** 未命中兜底（含 LLM 失败降级） */
const UNKNOWN_CONFIDENCE = 0.2;
/** 内容词包含度阈值：话术问题的内容词至少 60% 出现在用户话里 */
const MATCH_THRESHOLD = 0.6;

/**
 * 英文功能词表：这些词不携带业务语义，参与匹配只会制造误命中
 * （曾出现 "How do I fix my broken phone screen?" 因 how/do/i/my 与
 * "How do I cancel subscription?" 重叠而误答退订话术的 P0 事故）。
 * 注意 hello/hi/thanks 等寒暄词是 greeting/thanks 话术族的内容词，不能入表。
 */
const STOPWORDS = new Set([
  "a", "an", "the", "i", "me", "my", "mine", "you", "your", "yours", "we", "our", "ours",
  "he", "she", "it", "its", "they", "them", "their", "this", "that", "these", "those",
  "is", "are", "am", "was", "were", "be", "been", "being", "do", "does", "did", "doing",
  "have", "has", "had", "can", "cant", "cannot", "could", "will", "would", "shall", "should",
  "may", "might", "must", "how", "what", "why", "when", "where", "which", "who", "whom",
  "to", "of", "in", "on", "at", "for", "from", "with", "without", "about", "into", "onto",
  "and", "or", "but", "if", "so", "as", "by", "not", "no", "yes", "dont", "doesnt", "didnt",
  "isnt", "arent", "wasnt", "werent", "im", "ive", "id", "youre", "please", "want", "wanna",
  "need", "get", "got", "there", "here", "just", "very", "really", "some", "any",
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    // 去标点/符号，保留任意语言的字母数字与空白，避免依赖外部分词库
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** 轻量后缀词干归一（withdrawal→withdraw、says→say），两侧同规则处理，误伤对称可容忍 */
function stem(token: string): string {
  let t = token;
  if (t.length >= 5) {
    for (const suffix of ["ing", "ed", "es", "al"]) {
      if (t.endsWith(suffix)) {
        t = t.slice(0, -suffix.length);
        break;
      }
    }
  }
  if (t.length >= 4 && t.endsWith("s")) t = t.slice(0, -1);
  return t;
}

/**
 * 客服域通用同义归一（词干化之后应用）：把用户口语映射到话术库的规范用词。
 * 只收录语言学上稳定的同义对，运营可扩充；禁止为通过某条评测硬塞映射。
 */
const SYNONYMS = new Map<string, string[]>([
  ["respond", ["reply"]],
  ["unsubscribe", ["cancel", "subscription"]],
  ["cashout", ["withdraw"]],
]);

function expandSynonyms(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    const mapped = SYNONYMS.get(t);
    if (mapped) out.push(...mapped);
    else out.push(t);
  }
  return out;
}

function tokenize(text: string): string[] {
  const normalized = normalize(text);
  if (normalized.length === 0) return [];
  const tokens: string[] = [];
  for (const raw of normalized.split(" ")) {
    // CJK 无空格分词：拆为单字 token，让未来的中文话术也能参与匹配
    if (/[\u4e00-\u9fff\u3040-\u30ff]/u.test(raw)) {
      tokens.push(...raw.split(""));
    } else {
      tokens.push(raw);
    }
  }
  return tokens;
}

/** 去功能词 + 词干归一 + 同义归一后的内容词集；全是功能词时退回全量词集（如 "Are you there?"） */
function contentTokens(text: string): Set<string> {
  const all = tokenize(text);
  const content = all.filter((t) => !STOPWORDS.has(t)).map(stem);
  return new Set(expandSynonyms(content.length > 0 ? content : all.map(stem)));
}

/**
 * 内容词包含度：|问题内容词 ∩ 用户内容词| / |问题内容词|。
 * 以话术问题（短规范形态）为分母——用户经常把一句简短问题包装成更长的自然语言，
 * 只要问题的内容词基本都出现在用户话里就该判定命中；反之用停用词表把
 * how/do/my 这类功能词排除在外，离题长句不会再靠功能词凑分。
 */
function containmentScore(questionContent: Set<string>, queryContent: Set<string>): number {
  if (questionContent.size === 0 || queryContent.size === 0) return 0;
  let overlap = 0;
  for (const token of questionContent) {
    if (queryContent.has(token)) overlap += 1;
  }
  return overlap / questionContent.size;
}

function unknownResult(): IntentResult {
  return { category: "unknown", matched_type: null, template_reply: null, confidence: UNKNOWN_CONFIDENCE };
}

function pickAnswer(template: QaTemplate): string | null {
  return template.answers[0] ?? null;
}

/** 第一级：精确/规范化 + 近义变体匹配，只在传入的（已按 groupId 过滤的）模板内查找 */
function matchTemplates(query: string, templates: QaTemplate[]): IntentResult | null {
  const normalizedQuery = normalize(query);
  const queryContent = contentTokens(query);
  let best: { template: QaTemplate; score: number; exact: boolean } | null = null;
  // 最高分并列命中的 family 集合：跨 family 并列说明模糊匹配无法区分（例如
  // "How to withdraw money?" 在 withdrawal_amount / withdrawal_address 都拿满分）
  let tiedFamilies = new Set<string>();

  for (const template of templates) {
    for (const question of template.questions) {
      // 精确/规范化全等命中是决定性的，直接裁决
      if (normalize(question) === normalizedQuery) {
        return {
          category: template.family,
          matched_type: template.family,
          template_reply: pickAnswer(template),
          confidence: EXACT_CONFIDENCE,
        };
      }
      const questionContent = contentTokens(question);
      // 单内容词问题（如 "Can I withdraw?"）对长句过于宽松：一个词的重叠就满分，
      // 容易在正确域内错族命中——仅当用户话同样简短时才允许它参与模糊匹配
      const tooLoose = questionContent.size === 1 && queryContent.size > 2;
      const score = tooLoose ? 0 : containmentScore(questionContent, queryContent);
      if (!best || score > best.score) {
        best = { template, score, exact: false };
        tiedFamilies = new Set([template.family]);
      } else if (score === best.score) {
        tiedFamilies.add(template.family);
      }
    }
  }

  if (!best || best.score < MATCH_THRESHOLD) return null;
  // 模糊最高分横跨多个 family：模糊层放弃裁决，下沉给 LLM 分类
  //（无 LLM 时按 unknown 处理，宁可弃答也不随模板顺序赌一个 family）
  if (tiedFamilies.size > 1) return null;

  return {
    category: best.template.family,
    matched_type: best.template.family,
    template_reply: pickAnswer(best.template),
    confidence: FUZZY_CONFIDENCE,
  };
}

function buildClassificationPrompt(templates: QaTemplate[]): string {
  const catalog = templates
    .map((t) => {
      const questions = t.questions.slice(0, 4).join(" / ");
      const answer = (t.answers[0] ?? "").slice(0, 120);
      return `- ${t.family}\n  example questions: ${questions}\n  canned reply: ${answer}`;
    })
    .join("\n");
  return [
    "You are an intent classifier for a customer service system.",
    "Each category below is defined by its example questions and its canned reply.",
    "Classify the user's message into a category if the message is about the same topic",
    "as that category's example questions (paraphrases and closely related requests count),",
    "or if that category's canned reply would directly answer the user's message.",
    "",
    "Categories:",
    catalog,
    "",
    'If the message is about a topic not covered by any category above, return "unknown".',
    'For off-topic messages, prefer "unknown" — a wrong template reply is worse than no reply.',
    "Do not invent categories outside the given list.",
  ].join("\n");
}

/** 第二级：LLM 分类兜底。失败（网络/解析/schema 校验）一律降级为 unknown，不抛错 */
async function classifyWithLlm(llm: LlmClient, query: string, templates: QaTemplate[]): Promise<IntentResult> {
  const families = [...new Set(templates.map((t) => t.family))];
  if (families.length === 0) return unknownResult();

  try {
    // zod 的 z.enum 要求编译期已知的非空字面量元组；这里的枚举值集合是运行时按
    // 话术库动态拼出来的，只能通过 unknown 中转断言（family 名一定是字符串，
    // families.length===0 已在上面提前返回，运行时安全）。
    const enumValues = [...families, "unknown"] as unknown as [string, ...string[]];
    const schema = z.object({
      category: z.enum(enumValues),
      confidence: z.number().min(0).max(1),
    });

    const { data } = await llm.structured({
      schema,
      schemaName: "intent_classification",
      messages: [
        { role: "system", content: buildClassificationPrompt(templates) },
        { role: "user", content: query },
      ],
      temperature: 0,
    });

    if (data.category === "unknown") return unknownResult();

    const template = templates.find((t) => t.family === data.category);
    if (!template) return unknownResult();

    return {
      category: data.category,
      matched_type: data.category,
      template_reply: pickAnswer(template),
      confidence: data.confidence,
    };
  } catch {
    return unknownResult();
  }
}

/**
 * 意图识别 / QA 命中：两级匹配。
 * 1. 精确/规范化 + 近义变体匹配话术库问题 → 命中即返回话术库原文 answer（绝不生成）
 * 2. 有 llm 时兜底走大提示词 + 枚举分类；LLM 失败/未配置一律降级 unknown，不抛错
 * 跨库隔离：只在 templates.byGroup(groupId) 返回的本组模板内匹配。
 */
export function createIntentRouter(opts: IntentRouterOptions): IntentRouter {
  const { templates, llm } = opts;

  return {
    async route({ groupId, query }) {
      const groupTemplates = await templates.byGroup(groupId);

      const matched = matchTemplates(query, groupTemplates);
      if (matched) return matched;

      if (llm) return classifyWithLlm(llm, query, groupTemplates);

      return unknownResult();
    },
  };
}
