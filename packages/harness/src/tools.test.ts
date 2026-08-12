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
    questions: ["Hello / Hi", "hello"],
    answers: ["Hello! How can I help you?"],
  },
];

const templateStore: TemplateStore = {
  async byGroup(groupId) {
    return templates.filter((t) => t.group_id === groupId);
  },
  async upsert() {},
  async searchByKeywords(groupId, keywordsText, limit) {
    const group = templates.filter((t) => t.group_id === groupId);
    const kws = keywordsText.toLowerCase().split(/\s+/).filter(Boolean);
    return group
      .map((t) => {
        const blob = [...t.questions, ...t.answers].join("\n").toLowerCase();
        const score = kws.filter((k) => blob.includes(k)).length;
        return {
          family: t.family,
          score,
          matched_snippets: score > 0 ? t.answers.slice(0, 1) : [],
          example_questions: t.questions.slice(0, 3),
          approved_answers: t.answers,
        };
      })
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  },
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
  const phase = ["search_templates", "search_kb", "submit_evidence", "image2text"].includes(name)
    ? "evidence"
    : "reply";
  const names =
    phase === "evidence" ? ["templates", "kb", "image2text"] : ["escalate"];
  const t = collectTools(names, deps, { phase }).find((x) => x.name === name);
  if (!t) throw new Error(`tool ${name} not found`);
  return t;
}

describe("harness tools", () => {
  it("search_templates keywords 命中并写入 haystack", async () => {
    const deps = buildDeps();
    const t = findTool(deps, "search_templates");
    const res = (await t.execute(
      { keywords_text: "cancel subscription", limit: 20 },
      toolCtx,
    )) as { status: string; data: Array<{ family: string }> };
    expect(res.status).toBe("OK");
    expect(res.data[0]?.family).toBe("cancel_subscription");
    expect(deps.collector.searchHaystack).toContain("cancel_subscription");
    expect(deps.collector.seenTemplateFamilies.has("cancel_subscription")).toBe(true);
  });

  it("submit_evidence includes 校验：原样摘抄通过，胡编拒绝", async () => {
    const deps = buildDeps();
    await findTool(deps, "search_templates").execute(
      { keywords_text: "cancel subscription", limit: 20 },
      toolCtx,
    );
    const submit = findTool(deps, "submit_evidence");
    const bad = (await submit.execute(
      {
        found: true,
        evidence: [{ kind: "template", id: "cancel_subscription", quote: "NOT REAL" }],
      },
      toolCtx,
    )) as { status: string };
    expect(bad.status).toBe("REJECTED");
    expect(deps.collector.evidenceAccepted).toBe(false);

    const quote = "Open Settings → Subscriptions (fixture).";
    const okRes = (await submit.execute(
      {
        found: true,
        evidence: [{ kind: "template", id: "cancel_subscription", quote }],
      },
      toolCtx,
    )) as { status: string };
    expect(okRes.status).toBe("OK");
    expect(deps.collector.evidenceAccepted).toBe(true);
  });

  it("submit_evidence 不接受 seen* 回退：仅 haystack.includes", async () => {
    const deps = buildDeps();
    deps.collector.seenTemplateFamilies.set("cancel_subscription", [
      "Open Settings → Subscriptions (fixture).",
    ]);
    const res = (await findTool(deps, "submit_evidence").execute(
      {
        found: true,
        evidence: [
          {
            kind: "template",
            id: "cancel_subscription",
            quote: "Open Settings → Subscriptions (fixture).",
          },
        ],
      },
      toolCtx,
    )) as { status: string };
    expect(res.status).toBe("REJECTED");
    expect(deps.collector.evidenceAccepted).toBe(false);
  });

  it("submit_evidence found=false 允许空 list", async () => {
    const deps = buildDeps();
    const res = (await findTool(deps, "submit_evidence").execute(
      { found: false, evidence: [] },
      toolCtx,
    )) as { status: string };
    expect(res.status).toBe("OK");
    expect(deps.collector.noEvidence).toBe(true);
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
  });

  it("Phase1 工具集不含 submit_reply", () => {
    const tools = collectTools(["templates", "kb", "escalate"], buildDeps(), { phase: "evidence" });
    expect(tools.map((t) => t.name).sort()).toEqual(["search_kb", "search_templates", "submit_evidence"]);
  });

  it("Phase2 工具集不含 search", () => {
    const tools = collectTools(["templates", "kb", "escalate"], buildDeps(), { phase: "reply" });
    expect(tools.map((t) => t.name).sort()).toEqual(["escalate_to_human", "submit_reply"]);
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

  it("knownToolPackages 与 contracts 对齐", () => {
    expect(knownToolPackages()).toEqual([...knownOpenToolPackages()]);
  });

  it("strict:false 时未知工具包 warn + skip", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tools = collectTools(["templates", "nope"], buildDeps(), { strict: false, phase: "evidence" });
    expect(tools.map((t) => t.name)).toEqual(["search_templates", "submit_evidence"]);
    warn.mockRestore();
  });
});
