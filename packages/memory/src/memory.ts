import type { ConversationMeta, Memory, MemoryMessage } from "@themis/contracts";

/**
 * 进程内会话记忆：测试 / 评测 / 单机调试用。
 * 与 Mongo 实现同一契约，运行期可互换（storage.driver 决定）。
 */
export function createInMemoryMemory(): Memory {
  const metas = new Map<string, ConversationMeta>();
  const messages = new Map<string, MemoryMessage[]>();

  return {
    async getOrCreate(groupId, conversationId) {
      const existing = metas.get(conversationId);
      if (existing) return existing;
      const now = Date.now();
      const meta: ConversationMeta = {
        conversation_id: conversationId,
        group_id: groupId,
        created_at: now,
        updated_at: now,
      };
      metas.set(conversationId, meta);
      messages.set(conversationId, []);
      return meta;
    },

    async get(conversationId) {
      return metas.get(conversationId) ?? null;
    },

    async append(conversationId, msgs) {
      const list = messages.get(conversationId);
      if (!list) throw new Error(`memory: unknown conversation ${conversationId}`);
      list.push(...msgs);
      const meta = metas.get(conversationId);
      if (meta) metas.set(conversationId, { ...meta, updated_at: Date.now() });
    },

    async getMessages(conversationId, opts) {
      const list = messages.get(conversationId) ?? [];
      if (opts?.limit !== undefined && list.length > opts.limit) {
        return list.slice(list.length - opts.limit);
      }
      return [...list];
    },

    async list(groupId) {
      return [...metas.values()]
        .filter((m) => m.group_id === groupId)
        .sort((a, b) => b.updated_at - a.updated_at);
    },

    async delete(conversationId) {
      metas.delete(conversationId);
      messages.delete(conversationId);
    },

    async close() {
      metas.clear();
      messages.clear();
    },
  };
}
