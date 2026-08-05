import { defaultConfig, type KbDoc, type QaTemplate, type Session } from "@themis/contracts";
import { MongoClient } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMongoStore, createStore, MySqlStore } from "./index.js";

const session: Session = {
  conversation_id: "conversation-1",
  group_id: "G-fixture-a",
  state: "human_active",
  pending_messages: ["first", "second"],
  updated_at: 1_721_111_111_111,
};

const template: QaTemplate = {
  group_id: "G-fixture-a",
  family: "greeting",
  questions: ["hello"],
  answers: ["Hello"],
};

const doc: KbDoc = {
  group_id: "G-fixture-a",
  doc_id: "doc-1",
  title: "Limits",
  content: "VIP users have no message limit.",
  source_lang: "en",
  created_at: 1_721_111_111_111,
};

describe("createStore memory driver", () => {
  it("复用 memory store 并完成读写", async () => {
    const store = await createStore({
      ...defaultConfig,
      storage: { ...defaultConfig.storage, driver: "memory" },
    });
    const value = { ...session, conversation_id: "memory-conversation" };

    await store.sessions.save(value);

    await expect(store.sessions.load(value.conversation_id)).resolves.toEqual(value);
    await store.close();
  });
});

describe("MySQL phase 2 skeleton", () => {
  it("所有入口明确报告尚未实现", async () => {
    const store = new MySqlStore();

    await expect(store.sessions.load("conversation")).rejects.toThrow(
      "mysql driver not implemented (phase 2+)",
    );
    await expect(store.templates.byGroup("G-fixture-a")).rejects.toThrow(
      "mysql driver not implemented (phase 2+)",
    );
    await expect(store.docs.list("G-fixture-a")).rejects.toThrow(
      "mysql driver not implemented (phase 2+)",
    );
    await expect(store.close()).rejects.toThrow("mysql driver not implemented (phase 2+)");
  });
});

describe("Mongo store", () => {
  let server: MongoMemoryServer;
  let sequence = 0;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
  }, 120_000);

  afterAll(async () => {
    await server.stop();
  });

  const nextUri = (): string => server.getUri(`themis_store_${sequence++}`);

  it("启动时建立要求的唯一索引和 group_id 索引", async () => {
    const uri = nextUri();
    const store = await createMongoStore(uri);
    const client = new MongoClient(uri);
    await client.connect();

    const [sessionIndexes, templateIndexes, docIndexes] = await Promise.all([
      client.db().collection("sessions").indexes(),
      client.db().collection("templates").indexes(),
      client.db().collection("docs").indexes(),
    ]);

    expect(sessionIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { conversation_id: 1 }, unique: true }),
      ]),
    );
    expect(templateIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { group_id: 1, family: 1 }, unique: true }),
      ]),
    );
    expect(docIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { group_id: 1, doc_id: 1 }, unique: true }),
        expect.objectContaining({ key: { group_id: 1 } }),
      ]),
    );

    await client.close();
    await store.close();
  });

  it("CRUD、replace upsert 幂等且严格隔离 group_id", async () => {
    const store = await createMongoStore(nextUri());

    await store.templates.upsert(template);
    await store.templates.upsert({ ...template, answers: ["Updated"] });
    await expect(store.templates.byGroup("G-fixture-a")).resolves.toEqual([
      { ...template, answers: ["Updated"] },
    ]);
    await expect(store.templates.byGroup("G-fixture-b")).resolves.toEqual([]);

    await store.docs.upsert(doc);
    await store.docs.upsert({ ...doc, title: "Updated limits" });
    await expect(store.docs.list("G-fixture-a")).resolves.toEqual([
      { ...doc, title: "Updated limits" },
    ]);
    await expect(store.docs.list("G-fixture-b")).resolves.toEqual([]);

    await store.docs.remove("G-fixture-b", doc.doc_id);
    await expect(store.docs.list("G-fixture-a")).resolves.toHaveLength(1);
    await store.docs.remove("G-fixture-a", doc.doc_id);
    await expect(store.docs.list("G-fixture-a")).resolves.toEqual([]);

    await store.close();
  });

  it("新连接可恢复完整 Session 状态", async () => {
    const uri = nextUri();
    const writer = await createMongoStore(uri);
    await writer.sessions.save(session);

    const reader = await createMongoStore(uri);
    await writer.close();

    await expect(reader.sessions.load(session.conversation_id)).resolves.toEqual(session);
    await reader.close();
  });

  it("close 后继续操作会报连接已关闭", async () => {
    const store = await createMongoStore(nextUri());
    await store.close();

    await expect(store.sessions.load("closed")).rejects.toThrow();
  });
});
