import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockEmbed, mockTranslator, createMemoryStore } from "@themis/mocks";
import type { EmbedClient, Store } from "@themis/contracts";
import { createRagStorage, type RagStorage } from "./storage.js";
import { createKbPipeline } from "./kbPipeline.js";
import { createRag } from "./rag.js";

const VIP_CONTENT = "Non-VIP users have a daily limit of 30 messages, while VIP users have no limit.";

describe("createRag 集成测试", () => {
  let dataDir: string;
  let storages: RagStorage[];
  let store: Store;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), "themis-rag-e2e-"));
    storages = [];
    store = createMemoryStore([]);
  });

  afterEach(async () => {
    for (const s of storages) await s.closeAll();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function newStorage(): RagStorage {
    const s = createRagStorage({ dataDir, dimension: mockEmbed.dimension });
    storages.push(s);
    return s;
  }

  it("入库后用相同内容检索能命中，且 group_id 与请求一致", async () => {
    const storage = newStorage();
    const pipeline = createKbPipeline({ storage, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });
    await pipeline.ingest({ groupId: "G-fixture-a", title: "VIP Limits", content: VIP_CONTENT });

    const rag = createRag({ storage, embedClient: mockEmbed, docStore: store.docs });
    const { hits } = await rag.retrieve({ groupId: "G-fixture-a", query: VIP_CONTENT });

    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) expect(hit.group_id).toBe("G-fixture-a");
    expect(hits[0]?.content).toContain("VIP");
  });

  it("跨库隔离：G-fixture-a 入库的内容用 G-fixture-b 查询必须 0 命中", async () => {
    const storage = newStorage();
    const pipeline = createKbPipeline({ storage, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });
    await pipeline.ingest({ groupId: "G-fixture-a", title: "VIP Limits", content: VIP_CONTENT });

    const rag = createRag({ storage, embedClient: mockEmbed, docStore: store.docs });
    const { hits } = await rag.retrieve({ groupId: "G-fixture-b", query: VIP_CONTENT });

    expect(hits).toHaveLength(0);
  });

  it("阈值过滤：仅弱路（wiki）命中的低分证据被 score_threshold 挡掉，调低阈值后能看到", async () => {
    // 只写入 docStore（不走 ingest），模拟只有 wiki 路能看到、向量/全文/图三路都看不到的弱证据
    await store.docs.upsert({
      doc_id: "wiki-only-doc",
      group_id: "G-fixture-a",
      title: "Refund Policy",
      content: "Refund requests are reviewed by the finance team within five business days.",
      source_lang: "en",
      created_at: Date.now(),
    });

    const storage = newStorage();
    const ragDefault = createRag({ storage, embedClient: mockEmbed, docStore: store.docs });
    const { hits: defaultHits } = await ragDefault.retrieve({ groupId: "G-fixture-a", query: "refund policy review" });
    expect(defaultHits).toHaveLength(0); // 单独 wiki 权重 0.15 < 默认阈值 0.35

    const ragLoose = createRag({ storage, embedClient: mockEmbed, docStore: store.docs, scoreThreshold: 0 });
    const { hits: looseHits } = await ragLoose.retrieve({ groupId: "G-fixture-a", query: "refund policy review" });
    expect(looseHits.length).toBeGreaterThan(0);
    expect(looseHits[0]?.source).toBe("wiki");
  });

  it("单路故障降级：embedClient 抛错时向量路失败，其余路仍能返回结果，retrieve 不抛错", async () => {
    const storage = newStorage();
    const pipeline = createKbPipeline({ storage, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });
    await pipeline.ingest({ groupId: "G-fixture-a", title: "VIP Limits", content: VIP_CONTENT });

    const brokenEmbed: EmbedClient = {
      dimension: mockEmbed.dimension,
      async embed() {
        throw new Error("embedding service down");
      },
    };
    const rag = createRag({ storage, embedClient: brokenEmbed, docStore: store.docs, scoreThreshold: 0.3 });

    const { hits } = await rag.retrieve({ groupId: "G-fixture-a", query: VIP_CONTENT });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.source !== "vector")).toBe(true);
  });

  it("remove 之后同样的查询不再命中", async () => {
    const storage = newStorage();
    const pipeline = createKbPipeline({ storage, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });
    const { docId } = await pipeline.ingest({ groupId: "G-fixture-a", title: "VIP Limits", content: VIP_CONTENT });

    const rag = createRag({ storage, embedClient: mockEmbed, docStore: store.docs });
    expect((await rag.retrieve({ groupId: "G-fixture-a", query: VIP_CONTENT })).hits.length).toBeGreaterThan(0);

    await pipeline.remove({ groupId: "G-fixture-a", docId });

    const { hits } = await rag.retrieve({ groupId: "G-fixture-a", query: VIP_CONTENT });
    expect(hits).toHaveLength(0);
  });

  it("进程内重开库（模拟重启）仍能召回之前入库的内容", async () => {
    const storageA = newStorage();
    const pipelineA = createKbPipeline({ storage: storageA, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });
    await pipelineA.ingest({ groupId: "G-fixture-a", title: "VIP Limits", content: VIP_CONTENT });
    await storageA.closeAll();

    // 模拟进程重启：新建一个指向同一 dataDir 的 storage 实例
    const storageB = newStorage();
    const ragB = createRag({ storage: storageB, embedClient: mockEmbed, docStore: store.docs });
    const { hits } = await ragB.retrieve({ groupId: "G-fixture-a", query: VIP_CONTENT });

    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.group_id).toBe("G-fixture-a");
  });
});
