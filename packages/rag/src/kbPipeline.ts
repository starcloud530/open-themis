import { randomUUID } from "node:crypto";
import type { DocStore, EmbedClient, KbPipeline, Translator } from "@themis/contracts";
import type { RagStorage } from "./storage.js";
import { chunkText, type ChunkOptions } from "./chunking.js";
import { extractKeywords } from "./keywords.js";

export interface CreateKbPipelineOptions {
  storage: RagStorage;
  translator: Translator;
  embedClient: EmbedClient;
  docStore: DocStore;
  chunking?: ChunkOptions;
}

/** 转义 Cypher/zvec filter 字符串字面量里的单引号，避免注入/语法错误。 */
function escapeQuote(s: string): string {
  return s.replace(/'/g, "\\'");
}

/**
 * KbPipeline：ingest = chunking（原文按段落/句子切，带 overlap）→ translator.toEnglish
 * （逐 chunk 翻译，库内统一英语）→ embedClient.embed 批量 → 写入 zvec（向量+全文）
 * + ladybug（doc→chunk→keyword 图，LLM-free 规则抽取）+ store.docs.upsert（原文档元数据）。
 *
 * 图写入失败不阻塞 ingest 的主要产出（向量/全文可用即可满足 P0 检索），只记录日志降级。
 */
export function createKbPipeline(opts: CreateKbPipelineOptions): KbPipeline {
  const { storage, translator, embedClient, docStore } = opts;

  return {
    async ingest(doc) {
      const docId = randomUUID();
      const rawChunks = chunkText(doc.content, opts.chunking);
      if (rawChunks.length === 0) {
        return { docId, chunks: 0 };
      }

      const translatedChunks = await Promise.all(rawChunks.map((c) => translator.toEnglish(c)));
      const chunkTexts = translatedChunks.map((t) => t.text);
      const vectors = await embedClient.embed(chunkTexts);

      const collection = storage.getVectorCollection(doc.groupId);
      const chunkIds = chunkTexts.map((_, i) => `${docId}-${i}`);
      collection.insertSync(
        chunkTexts.map((content, i) => ({
          id: chunkIds[i] as string,
          vectors: { embedding: vectors[i] as number[] },
          fields: { doc_id: docId, group_id: doc.groupId, content },
        })),
      );

      const translatedTitle = await translator.toEnglish(doc.title);
      const sourceLang = doc.sourceLang ?? translatedTitle.sourceLang ?? "en";
      await docStore.upsert({
        doc_id: docId,
        group_id: doc.groupId,
        title: translatedTitle.text,
        content: chunkTexts.join("\n"),
        source_lang: sourceLang,
        created_at: Date.now(),
        chunk_count: chunkTexts.length,
        index_status: "ready",
      });

      try {
        await writeGraph(storage, doc.groupId, docId, translatedTitle.text, chunkIds, chunkTexts);
      } catch (err) {
        console.error(`[rag/kbPipeline] group=${doc.groupId} doc=${docId} 图写入失败，已忽略（不影响向量/全文检索）:`, err);
      }

      return { docId, chunks: chunkTexts.length };
    },

    async remove({ groupId, docId }) {
      const collection = storage.getVectorCollection(groupId);
      collection.deleteByFilterSync(`doc_id = '${escapeQuote(docId)}'`);

      try {
        const conn = await storage.getGraphConn(groupId);
        const stmt = await conn.prepare(
          `MATCH (d:Doc {id: $docId, group_id: $groupId})-[:HAS_CHUNK]->(c:Chunk) DETACH DELETE c;`,
        );
        await conn.execute(stmt, { docId, groupId });
        const stmt2 = await conn.prepare(`MATCH (d:Doc {id: $docId, group_id: $groupId}) DETACH DELETE d;`);
        await conn.execute(stmt2, { docId, groupId });
      } catch (err) {
        console.error(`[rag/kbPipeline] group=${groupId} doc=${docId} 图清理失败，已忽略:`, err);
      }

      await docStore.remove(groupId, docId);
    },
  };
}

async function writeGraph(
  storage: RagStorage,
  groupId: string,
  docId: string,
  title: string,
  chunkIds: string[],
  chunkTexts: string[],
): Promise<void> {
  const conn = await storage.getGraphConn(groupId);

  const createDoc = await conn.prepare(`CREATE (:Doc {id: $id, group_id: $groupId, title: $title});`);
  await conn.execute(createDoc, { id: docId, groupId, title });

  const createChunk = await conn.prepare(
    `CREATE (:Chunk {id: $id, group_id: $groupId, doc_id: $docId, content: $content});`,
  );
  const linkDocChunk = await conn.prepare(
    `MATCH (d:Doc {id: $docId, group_id: $groupId}), (c:Chunk {id: $chunkId, group_id: $groupId}) CREATE (d)-[:HAS_CHUNK]->(c);`,
  );
  const mergeKeyword = await conn.prepare(`MERGE (k:Keyword {id: $keywordId, group_id: $groupId});`);
  const linkChunkKeyword = await conn.prepare(
    `MATCH (c:Chunk {id: $chunkId, group_id: $groupId}), (k:Keyword {id: $keywordId, group_id: $groupId}) CREATE (c)-[:HAS_KEYWORD]->(k);`,
  );

  for (let i = 0; i < chunkIds.length; i++) {
    const chunkId = chunkIds[i] as string;
    const content = chunkTexts[i] as string;
    await conn.execute(createChunk, { id: chunkId, groupId, docId, content });
    await conn.execute(linkDocChunk, { docId, groupId, chunkId });

    const keywords = extractKeywords(content);
    for (const keywordId of keywords) {
      await conn.execute(mergeKeyword, { keywordId, groupId });
      await conn.execute(linkChunkKeyword, { chunkId, groupId, keywordId });
    }
  }
}
