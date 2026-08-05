import {
  kbDocSchema,
  qaTemplateSchema,
  sessionSchema,
  type KbDoc,
  type QaTemplate,
  type Session,
  type Store,
} from "@themis/contracts";
import { type Collection, type Document, MongoClient, type WithId } from "mongodb";

type StoredSession = Session & { _id: string };
type StoredTemplate = QaTemplate & Document;
type StoredDoc = KbDoc & Document;

/**
 * 只暴露自动注入 group_id 的查询，租户数据读取和删除无法绕过隔离条件。
 */
class GroupScope<T extends Document> {
  constructor(
    private readonly collection: Collection<T>,
    private readonly groupId: string,
  ) {}

  async findMany(): Promise<WithId<T>[]> {
    return this.collection.find({ group_id: this.groupId } as never).toArray();
  }

  async removeOne(identity: Document): Promise<void> {
    await this.collection.deleteOne({ group_id: this.groupId, ...identity } as never);
  }
}

function scoped<T extends Document>(collection: Collection<T>, groupId: string): GroupScope<T> {
  return new GroupScope(collection, groupId);
}

export async function createMongoStore(uri: string): Promise<Store> {
  const client = new MongoClient(uri);
  await client.connect();

  try {
    const db = client.db();
    const sessions = db.collection<StoredSession>("sessions");
    const templates = db.collection<StoredTemplate>("templates");
    const docs = db.collection<StoredDoc>("docs");

    await Promise.all([
      sessions.createIndex({ conversation_id: 1 }, { unique: true }),
      templates.createIndex({ group_id: 1, family: 1 }, { unique: true }),
      docs.createIndex({ group_id: 1, doc_id: 1 }, { unique: true }),
      docs.createIndex({ group_id: 1 }),
    ]);

    return {
      sessions: {
        async load(conversationId) {
          const record = await sessions.findOne({ _id: conversationId });
          return record === null ? null : sessionSchema.parse(record);
        },
        async save(session) {
          const value = sessionSchema.parse(session);
          await sessions.replaceOne(
            { _id: value.conversation_id },
            value,
            { upsert: true },
          );
        },
      },
      templates: {
        async byGroup(groupId) {
          const records = await scoped(templates, groupId).findMany();
          return records.map((record) => qaTemplateSchema.parse(record));
        },
        async upsert(template) {
          const value = qaTemplateSchema.parse(template);
          await templates.replaceOne(
            { group_id: value.group_id, family: value.family },
            value,
            { upsert: true },
          );
        },
      },
      docs: {
        async upsert(doc) {
          const value = kbDocSchema.parse(doc);
          await docs.replaceOne(
            { group_id: value.group_id, doc_id: value.doc_id },
            value,
            { upsert: true },
          );
        },
        async list(groupId) {
          const records = await scoped(docs, groupId).findMany();
          return records.map((record) => kbDocSchema.parse(record));
        },
        async remove(groupId, docId) {
          await scoped(docs, groupId).removeOne({ doc_id: docId });
        },
      },
      async close() {
        await client.close();
      },
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}
