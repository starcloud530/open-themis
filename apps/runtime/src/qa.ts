import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { qaTemplateSchema, type QaTemplate, type Store } from "@themis/contracts";

/** v0.0 qa.jsonl 行格式（运营维护的话术库原始形态） */
interface QaRow {
  question: string;
  type: string;
  answer: string[];
}

/**
 * 把一线的 qa.jsonl 聚合为 QaTemplate[]：同 type（话术族）合并 questions 与 answers。
 * "Hello / Hi" 形式的问法拆成独立变体，提高 intent-router 的精确命中率。
 */
export function loadQaTemplates(file: string, groupId: string): QaTemplate[] {
  const byFamily = new Map<string, { questions: string[]; answers: string[] }>();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const row = JSON.parse(trimmed) as QaRow;
    const fam = byFamily.get(row.type) ?? { questions: [], answers: [] };
    for (const q of row.question.split(" / ")) {
      const v = q.trim();
      if (v && !fam.questions.includes(v)) fam.questions.push(v);
    }
    for (const a of row.answer) {
      if (!fam.answers.includes(a)) fam.answers.push(a);
    }
    byFamily.set(row.type, fam);
  }
  return [...byFamily].map(([family, v]) =>
    qaTemplateSchema.parse({
      family,
      group_id: groupId,
      questions: v.questions,
      answers: v.answers,
    }),
  );
}

/** 从 {assetsDir}/{groupId}/qa.jsonl 逐线导入话术库；文件缺失的线跳过。返回导入的话术族数。 */
export async function seedQaTemplates(
  store: Store,
  assetsDir: string,
  groups: readonly string[],
): Promise<number> {
  let count = 0;
  for (const groupId of groups) {
    const file = join(assetsDir, groupId, "qa.jsonl");
    if (!existsSync(file)) continue;
    for (const template of loadQaTemplates(file, groupId)) {
      await store.templates.upsert(template);
      count++;
    }
  }
  return count;
}
