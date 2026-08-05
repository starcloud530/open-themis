import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockEmbed, mockTranslator, createMemoryStore } from "@themis/mocks";
import type { Store } from "@themis/contracts";
import { createRagStorage, type RagStorage } from "../storage.js";
import { createKbPipeline } from "../kbPipeline.js";
import { createGraphRecaller } from "./graph.js";

describe("createGraphRecaller", () => {
  let dataDir: string;
  let storage: RagStorage;
  let store: Store;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), "themis-rag-graph-"));
    storage = createRagStorage({ dataDir, dimension: mockEmbed.dimension });
    store = createMemoryStore([]);
  });

  afterEach(async () => {
    await storage.closeAll();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("两组入库相同关键词时，图召回各自命中本组 chunk", async () => {
    const pipeline = createKbPipeline({ storage, translator: mockTranslator, embedClient: mockEmbed, docStore: store.docs });
    const groupA = "G-fixture-a";
    const groupB = "G-fixture-b";
    const sharedKeyword = "refund";

    const { docId: docA } = await pipeline.ingest({
      groupId: groupA,
      title: "Group A Refund",
      content: "Refund requests for group A are processed within three business days.",
    });
    const { docId: docB } = await pipeline.ingest({
      groupId: groupB,
      title: "Group B Refund",
      content: "Refund requests for group B are processed within seven business days.",
    });

    const recaller = createGraphRecaller(storage);
    const query = `${sharedKeyword} requests processed`;

    const hitsA = await recaller.recall({ groupId: groupA, query, topK: 5 });
    const hitsB = await recaller.recall({ groupId: groupB, query, topK: 5 });

    expect(hitsA.length).toBeGreaterThan(0);
    expect(hitsB.length).toBeGreaterThan(0);
    expect(hitsA.every((h) => h.group_id === groupA)).toBe(true);
    expect(hitsB.every((h) => h.group_id === groupB)).toBe(true);
    expect(hitsA[0]?.content).toContain("group A");
    expect(hitsB[0]?.content).toContain("group B");
    expect(hitsA[0]?.doc_id).toBe(docA);
    expect(hitsB[0]?.doc_id).toBe(docB);
  });
});
