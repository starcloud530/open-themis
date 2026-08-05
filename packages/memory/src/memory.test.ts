import { describe, expect, it } from "vitest";
import { createInMemoryMemory } from "./memory.js";

describe("createInMemoryMemory", () => {
  it("getOrCreate 幂等且按组隔离", async () => {
    const mem = createInMemoryMemory();
    const a = await mem.getOrCreate("G-fixture-a", "c1");
    const b = await mem.getOrCreate("G-fixture-a", "c1");
    expect(a).toEqual(b);
    await mem.getOrCreate("G-fixture-b", "c2");
    expect((await mem.list("G-fixture-a")).map((m) => m.conversation_id)).toEqual(["c1"]);
    expect((await mem.list("G-fixture-b")).map((m) => m.conversation_id)).toEqual(["c2"]);
  });

  it("append/getMessages 保序且支持 limit 截尾", async () => {
    const mem = createInMemoryMemory();
    await mem.getOrCreate("G-fixture-a", "c1");
    await mem.append("c1", [
      { role: "user", content: "q1", ts: 1 },
      { role: "assistant", content: "a1", ts: 2 },
      { role: "user", content: "q2", ts: 3 },
    ]);
    const all = await mem.getMessages("c1");
    expect(all.map((m) => m.content)).toEqual(["q1", "a1", "q2"]);
    const tail = await mem.getMessages("c1", { limit: 2 });
    expect(tail.map((m) => m.content)).toEqual(["a1", "q2"]);
  });

  it("delete 清空会话", async () => {
    const mem = createInMemoryMemory();
    await mem.getOrCreate("G-fixture-a", "c1");
    await mem.append("c1", [{ role: "user", content: "q", ts: 1 }]);
    await mem.delete("c1");
    expect(await mem.list("G-fixture-a")).toEqual([]);
    expect(await mem.getMessages("c1")).toEqual([]);
  });
});
