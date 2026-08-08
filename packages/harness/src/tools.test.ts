import { describe, expect, it, vi } from "vitest";
import {
  knownOpenToolPackages,
  type QaTemplate,
  type Rag,
  type TemplateStore,
} from "@themis/contracts";
import type { ToolContext } from "@themis/metis-core";
import { createCollector } from "./collector.js";
import { collectTools, knownToolPackages, type HarnessDeps } from "./tools.js";

const templates: QaTemplate[] = [
  {
    family: "cancel_subscription",
    group_id: "G-fixture-a",
    questions: ["How to cancel subscription?", "How do I cancel subscription?"],
    answers: ["Open Settings → Subscriptions (fixture)."],
  },
  {
    family: "greeting",
    group_id: "G-fixture-a",
    questions: ["Hello / Hi"],
    answers: ["Hello! How can I help you?"],
  },
];

const templateStore: TemplateStore = {
  async byGroup(groupId) {
    return templates.filter((t) => t.group_id === groupId);
  },
  async upsert() {},
};

const rag: Rag = {
  async retrieve({ query }) {
    if (query.includes("vip")) {
      return {
        hits: [
          {
            doc_id: "d1",
            chunk_id: "d1#0",
            score: 0.8,
            source: "vector",
            content: "VIP users get 100 messages per day.",
            group_id: "G-fixture-a",
          },
        ],
      };
    }
    return { hits: [] };
  },
};

function buildDeps(): HarnessDeps {
  return {
    groupId: "G-fixture-a",
    templates: templateStore,
    rag,
    collector: createCollector(),
    gate: { require_evidence: true },
  };
}

const toolCtx = {} as ToolContext;

function findTool(deps: HarnessDeps, name: string) {
  const t = collectTools(["templates", "kb", "escalate", "image2text"], deps).find((x) => x.name === name);
  if (!t) throw new Error(`tool ${name} not found`);
  return t;
}

describe("harness tools", () => {
  it("search_templates 命中并登记 seen 证据", async () => {
    const deps = buildDeps();
    const t = findTool(deps, "search_templates");
    const res = (await t.execute({ query: "how to cancel my subscription" }, toolCtx)) as {
      status: string;
      data: Array<{ family: string }>;
    };
    expect(res.status).toBe("OK");
    expect(res.data[0]?.family).toBe("cancel_subscription");
    expect(deps.collector.seenTemplateFamilies.has("cancel_subscription")).toBe(true);
  });

  it("search_kb 无结果时提示换路", async () => {
    const deps = buildDeps();
    const t = findTool(deps, "search_kb");
    const res = (await t.execute({ query: "unrelated topic" }, toolCtx)) as {
      status: string;
      data: unknown[];
      hint?: string;
    };
    expect(res.status).toBe("OK");
    expect(res.data).toEqual([]);
    expect(res.hint).toContain("escalate");
  });

  it("submit_reply 拒绝空证据与编造证据", async () => {
    const deps = buildDeps();
    const t = findTool(deps, "submit_reply");
    const empty = (await t.execute({ reply: "hi", evidence: [] }, toolCtx)) as { status: string };
    expect(empty.status).toBe("REJECTED");

    const forged = (await t.execute(
      { reply: "hi", evidence: [{ kind: "template", id: "not_seen" }] },
      toolCtx,
    )) as { status: string };
    expect(forged.status).toBe("REJECTED");
    expect(deps.collector.state.submitted).toBe(false);
  });

  it("submit_reply 接受本轮检索过的证据并写入 GateState", async () => {
    const deps = buildDeps();
    await findTool(deps, "search_templates").execute({ query: "cancel subscription" }, toolCtx);
    const res = (await findTool(deps, "submit_reply").execute(
      {
        reply: "You can cancel here: ...",
        evidence: [{ kind: "template", id: "cancel_subscription" }],
      },
      toolCtx,
    )) as { status: string };
    expect(res.status).toBe("OK");
    expect(deps.collector.state.submitted).toBe(true);
    expect(deps.collector.state.evidence[0]?.id).toBe("cancel_subscription");
  });

  it("quote 必须是本轮召回内容的逐字摘录：改写/伪造被拒，原文通过", async () => {
    const deps = buildDeps();
    await findTool(deps, "search_templates").execute({ query: "cancel subscription" }, toolCtx);
    const submit = findTool(deps, "submit_reply");

    // 改写过的 quote（非逐字）→ REJECTED，submitted 不翻 true
    const paraphrased = (await submit.execute(
      {
        reply: "Cancel here.",
        evidence: [
          { kind: "template", id: "cancel_subscription", quote: "Just open Google Play and cancel it" },
        ],
      },
      toolCtx,
    )) as { status: string };
    expect(paraphrased.status).toBe("REJECTED");
    expect(deps.collector.state.submitted).toBe(false);

    // 逐字摘录（大小写/空白差异容忍）→ OK
    const verbatim = (await submit.execute(
      {
        reply: "Cancel here.",
        evidence: [
          {
            kind: "template",
            id: "cancel_subscription",
            quote: "open Settings → Subscriptions",
          },
        ],
      },
      toolCtx,
    )) as { status: string };
    expect(verbatim.status).toBe("OK");
    expect(deps.collector.state.submitted).toBe(true);
    expect(deps.collector.state.evidence[0]?.quote).toBeDefined();
  });

  it("auto_send：无关 quote + 跑偏回复降级为 needs_human_review", async () => {
    const deps = buildDeps();
    await findTool(deps, "search_templates").execute({ query: "cancel subscription" }, toolCtx);
    const res = (await findTool(deps, "submit_reply").execute(
      {
        reply: "We cannot refund this purchase.",
        evidence: [
          {
            kind: "template",
            id: "cancel_subscription",
            quote: "Open Settings → Subscriptions",
          },
        ],
        disposition: "auto_send",
      },
      toolCtx,
    )) as { status: string };
    expect(res.status).toBe("OK");
    expect(deps.collector.state.submitted).toBe(true);
    expect(deps.collector.state.disposition).toBe("needs_human_review");
  });

  it("auto_send：忠实 paraphrase + 对应 quote 保留 auto_send", async () => {
    const deps = buildDeps();
    await findTool(deps, "search_templates").execute({ query: "cancel subscription" }, toolCtx);
    const res = (await findTool(deps, "submit_reply").execute(
      {
        reply: "Please open Settings and go to Subscriptions to cancel.",
        evidence: [
          {
            kind: "template",
            id: "cancel_subscription",
            quote: "Open Settings → Subscriptions (fixture).",
          },
        ],
        disposition: "auto_send",
      },
      toolCtx,
    )) as { status: string };
    expect(res.status).toBe("OK");
    expect(deps.collector.state.disposition).toBe("auto_send");
  });

  it("escalate_to_human 写入 GateState", async () => {
    const deps = buildDeps();
    const res = (await findTool(deps, "escalate_to_human").execute(
      { reason: "out_of_scope" },
      toolCtx,
    )) as { status: string };
    expect(res.status).toBe("OK");
    expect(deps.collector.state.escalated?.reason).toBe("out_of_scope");
  });

  it("未知工具包报错", () => {
    expect(() => collectTools(["nope"], buildDeps())).toThrow(/unknown tool package/);
  });

  it("knownToolPackages 与 contracts OPEN_TOOL_PACKAGES 对齐（含 image2text）", () => {
    expect(knownToolPackages()).toEqual(["templates", "kb", "escalate", "image2text"]);
    expect(knownToolPackages()).toEqual([...knownOpenToolPackages()]);
  });

  it("strict:false 时未知工具包 warn + skip，不崩溃", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tools = collectTools(["templates", "nope", "escalate"], buildDeps(), { strict: false });
    expect(tools.map((t) => t.name)).toEqual([
      "search_templates",
      "escalate_to_human",
      "submit_reply",
    ]);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/unknown tool package "nope"/));
    warn.mockRestore();
  });

  it("image2text 校验非 http URL", async () => {
    const deps = buildDeps();
    const t = findTool(deps, "image2text");
    const res = (await t.execute({ image_url: "ftp://x" }, toolCtx)) as { status: string; message?: string };
    expect(res.status).toBe("REJECTED");
    expect(res.message).toMatch(/http/i);
  });

  it("image2text 无 vision 客户端时返回失败文案（OK）", async () => {
    const deps = buildDeps();
    const t = findTool(deps, "image2text");
    const res = (await t.execute({ image_url: "https://cdn.example.com/a.png" }, toolCtx)) as {
      status: string;
      data: { description: string; ok: boolean };
    };
    expect(res.status).toBe("OK");
    expect(res.data.ok).toBe(false);
    expect(res.data.description).toMatch(/vision client not configured/i);
    expect(res.data.description).toMatch(/escalate_to_human/);
    expect(deps.collector.state.toolCalls.image2text).toBe(1);
  });

  it("image2text 成功返回描述；vision throw 仍 OK+失败文案", async () => {
    const deps: HarnessDeps = {
      ...buildDeps(),
      vision: {
        async describeImage() {
          return { text: "Withdraw screen with red error text." };
        },
      },
    };
    const okRes = (await findTool(deps, "image2text").execute(
      { image_url: "https://cdn.example.com/a.png" },
      toolCtx,
    )) as { status: string; data: { description: string; ok: boolean } };
    expect(okRes.status).toBe("OK");
    expect(okRes.data.ok).toBe(true);
    expect(okRes.data.description).toContain("Withdraw screen");

    const failDeps: HarnessDeps = {
      ...buildDeps(),
      vision: {
        async describeImage() {
          throw new Error("upstream 503");
        },
      },
    };
    const failRes = (await findTool(failDeps, "image2text").execute(
      { image_url: "https://cdn.example.com/a.png" },
      toolCtx,
    )) as { status: string; data: { description: string; ok: boolean } };
    expect(failRes.status).toBe("OK");
    expect(failRes.data.ok).toBe(false);
    expect(failRes.data.description).toContain("upstream 503");
    expect(failRes.data.description).toMatch(/Tool error/i);
    expect(failRes.data.description).toMatch(/escalate_to_human/);
  });
});
