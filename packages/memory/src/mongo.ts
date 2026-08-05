import { MongoClient, type Collection } from "mongodb";
import type { ConversationMeta, Memory, MemoryMessage } from "@themis/contracts";

interface MessageDoc extends MemoryMessage {
  conversation_id: string;
  seq: number;
}

/**
 * Mongo 会话记忆：memory_conversations（元信息）+ memory_messages（追加式消息流）。
 * seq 单调递增保证读取有序；按 conversation_id 建索引。
 */
export async function createMongoMemory(uri: string): Promise<Memory> {
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db();
  const metas: Collection<ConversationMeta> = db.collection("memory_conversations");
  const msgs: Collection<MessageDoc> = db.collection("memory_messages");
  await metas.createIndex({ conversation_id: 1 }, { unique: true });
  await metas.createIndex({ group_id: 1, updated_at: -1 });
  await msgs.createIndex({ conversation_id: 1, seq: 1 });

  async function nextSeq(conversationId: string): Promise<number> {
    const last = await msgs
      .find({ conversation_id: conversationId })
      .sort({ seq: -1 })
      .limit(1)
      .toArray();
    return (last[0]?.seq ?? 0) + 1;
  }

  return {
    async getOrCreate(groupId, conversationId) {
      const now = Date.now();
      const result = await metas.findOneAndUpdate(
        { conversation_id: conversationId },
        {
          $setOnInsert: {
            conversation_id: conversationId,
            group_id: groupId,
            created_at: now,
            updated_at: now,
          },
        },
        { upsert: true, returnDocument: "after" },
      );
      if (!result) throw new Error(`memory: failed to upsert conversation ${conversationId}`);
      const { conversation_id, group_id, created_at, updated_at } = result;
      return { conversation_id, group_id, created_at, updated_at };
    },

    async get(conversationId) {
      const doc = await metas.findOne({ conversation_id: conversationId });
      if (!doc) return null;
      const { conversation_id, group_id, created_at, updated_at } = doc;
      return { conversation_id, group_id, created_at, updated_at };
    },

    async append(conversationId, messages) {
      if (messages.length === 0) return;
      const base = await nextSeq(conversationId);
      await msgs.insertMany(
        messages.map((m, i) => ({ ...m, conversation_id: conversationId, seq: base + i })),
      );
      await metas.updateOne(
        { conversation_id: conversationId },
        { $set: { updated_at: Date.now() } },
      );
    },

    async getMessages(conversationId, opts) {
      const cursor = msgs.find({ conversation_id: conversationId }).sort({ seq: 1 });
      let docs = await cursor.toArray();
      if (opts?.limit !== undefined && docs.length > opts.limit) {
        docs = docs.slice(docs.length - opts.limit);
      }
      return docs.map(({ conversation_id: _c, seq: _s, _id: _i, ...m }) => m as MemoryMessage);
    },

    async list(groupId) {
      const docs = await metas
        .find({ group_id: groupId })
        .sort({ updated_at: -1 })
        .toArray();
      return docs.map(({ conversation_id, group_id, created_at, updated_at }) => ({
        conversation_id,
        group_id,
        created_at,
        updated_at,
      }));
    },

    async delete(conversationId) {
      await msgs.deleteMany({ conversation_id: conversationId });
      await metas.deleteOne({ conversation_id: conversationId });
    },

    async close() {
      await client.close();
    },
  };
}
