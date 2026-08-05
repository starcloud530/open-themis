import { defaultConfig } from "@themis/contracts";
import type { ConvEffect, ConvEvent, ConvState, Session } from "@themis/contracts";
import { describe, expect, it } from "vitest";
import { createConversationEngine } from "./engine.js";

const CONV_STATES: ConvState[] = [
  "bot_active",
  "merging",
  "processing",
  "human_pending",
  "human_active",
  "closed",
];

const EVENT_TYPES = [
  "user_message",
  "merge_timeout",
  "ai_reply",
  "human_claim",
  "human_release",
  "session_close",
] as const satisfies readonly ConvEvent["type"][];

/** 每种事件类型的代表性样本；ai_reply 用 input_type=1 作为矩阵测试的默认样本，
 * input_type 的分流逻辑在专门的 "processing + ai_reply" 用例组里单独覆盖。 */
function sampleEvent(type: (typeof EVENT_TYPES)[number]): ConvEvent {
  switch (type) {
    case "user_message":
      return { type: "user_message", message: "hello", ts: 1000 };
    case "merge_timeout":
      return { type: "merge_timeout" };
    case "ai_reply":
      return { type: "ai_reply", input_type: 1, reply: null, matched_type: null };
    case "human_claim":
      return { type: "human_claim", agent_id: "agent-1" };
    case "human_release":
      return { type: "human_release" };
    case "session_close":
      return { type: "session_close" };
  }
}

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    conversation_id: "conv-1",
    group_id: "G-fixture-a",
    state: "bot_active",
    pending_messages: [],
    updated_at: 0,
    ...overrides,
  };
}

/** 状态 × 事件矩阵的期望目标状态；未列出的组合视为 unhandled（原状态不变） */
const EXPECTED_TARGET: Record<ConvState, Partial<Record<ConvEvent["type"], ConvState>>> = {
  bot_active: {
    user_message: "merging",
    session_close: "closed",
  },
  merging: {
    user_message: "merging",
    merge_timeout: "processing",
    session_close: "closed",
  },
  processing: {
    user_message: "processing",
    ai_reply: "human_pending", // 样本 input_type=1；0 的分流单独测试
    session_close: "closed",
  },
  human_pending: {
    user_message: "human_pending",
    human_claim: "human_active",
    session_close: "closed",
  },
  human_active: {
    user_message: "human_active",
    human_release: "bot_active",
    session_close: "closed",
  },
  closed: {},
};

function isUnhandledEmit(effect: ConvEffect): boolean {
  return effect.kind === "emit" && effect.event === "unhandled";
}

describe("conversation engine：状态 × 事件穷举矩阵（36 组合）", () => {
  const engine = createConversationEngine(defaultConfig);

  for (const state of CONV_STATES) {
    for (const eventType of EVENT_TYPES) {
      it(`${state} + ${eventType}`, () => {
        const session = makeSession({ state, pending_messages: state === "processing" ? [] : [] });
        const event = sampleEvent(eventType);
        const { session: next, effects } = engine.dispatch(session, event);

        const expectedTarget = EXPECTED_TARGET[state][eventType];
        if (expectedTarget) {
          expect(next.state).toBe(expectedTarget);
          expect(effects.some(isUnhandledEmit)).toBe(false);
        } else {
          expect(next.state).toBe(state);
          expect(effects.some(isUnhandledEmit)).toBe(true);
        }
      });
    }
  }

  it("覆盖了全部 36 个 (状态, 事件) 组合", () => {
    expect(CONV_STATES.length * EVENT_TYPES.length).toBe(36);
  });
});

describe("会话不变量 P0", () => {
  const engine = createConversationEngine(defaultConfig);

  it("不变量 1：human_active 下任何 user_message 不触发 AI 链路（不含 run_pipeline）", () => {
    const session = makeSession({ state: "human_active" });
    const { session: next, effects } = engine.dispatch(session, {
      type: "user_message",
      message: "still talking",
      ts: 1,
    });
    expect(next.state).toBe("human_active");
    expect(effects.some((e) => e.kind === "run_pipeline")).toBe(false);
    expect(effects).toEqual([{ kind: "persist" }]);
  });

  it("不变量 2：离开 merging 必发 clear_timer（merge_timeout 路径）", () => {
    const session = makeSession({ state: "merging", pending_messages: ["a", "b"] });
    const { effects } = engine.dispatch(session, { type: "merge_timeout" });
    expect(effects.some((e) => e.kind === "clear_timer")).toBe(true);
  });

  it("不变量 2：离开 merging 必发 clear_timer（session_close 路径）", () => {
    const session = makeSession({ state: "merging", pending_messages: ["a"] });
    const { effects } = engine.dispatch(session, { type: "session_close" });
    expect(effects.some((e) => e.kind === "clear_timer")).toBe(true);
  });

  it("不变量 3：任何改变状态/pending_messages 的转移都携带 persist（可从存储恢复）", () => {
    const cases: Array<{ state: ConvState; event: ConvEvent }> = [
      { state: "bot_active", event: { type: "user_message", message: "hi", ts: 1 } },
      { state: "merging", event: { type: "user_message", message: "hi2", ts: 2 } },
      { state: "merging", event: { type: "merge_timeout" } },
      { state: "processing", event: { type: "ai_reply", input_type: 0, reply: "ok", matched_type: "greeting" } },
      { state: "human_pending", event: { type: "human_claim", agent_id: "a1" } },
      { state: "human_active", event: { type: "human_release" } },
    ];
    for (const { state, event } of cases) {
      const { effects } = engine.dispatch(makeSession({ state }), event);
      expect(effects.some((e) => e.kind === "persist")).toBe(true);
    }
  });

  it("不变量 4：processing 的 ai_reply 由本层依据 input_type 决定 0/1/2 的落地状态", () => {
    // input_type=0 且无新消息 → bot_active，自动发出
    const r0 = engine.dispatch(makeSession({ state: "processing" }), {
      type: "ai_reply",
      input_type: 0,
      reply: "auto reply",
      matched_type: "greeting",
    });
    expect(r0.session.state).toBe("bot_active");
    expect(r0.effects).toContainEqual({
      kind: "deliver_reply",
      inputType: 0,
      reply: "auto reply",
      matchedType: "greeting",
    });
    expect(r0.effects.some((e) => e.kind === "set_timer")).toBe(false);

    // input_type=1 → human_pending，无 AI 建议
    const r1 = engine.dispatch(makeSession({ state: "processing" }), {
      type: "ai_reply",
      input_type: 1,
      reply: null,
      matched_type: null,
    });
    expect(r1.session.state).toBe("human_pending");
    expect(r1.effects).toContainEqual({ kind: "deliver_reply", inputType: 1, reply: null, matchedType: null });

    // input_type=2 → human_pending，附 AI 建议
    const r2 = engine.dispatch(makeSession({ state: "processing" }), {
      type: "ai_reply",
      input_type: 2,
      reply: "suggested reply",
      matched_type: null,
    });
    expect(r2.session.state).toBe("human_pending");
    expect(r2.effects).toContainEqual({
      kind: "deliver_reply",
      inputType: 2,
      reply: "suggested reply",
      matchedType: null,
    });
  });

  it("processing 期间收到 user_message：暂存，不 run_pipeline，等 ai_reply 落地后按策略处理", () => {
    const staged = engine.dispatch(makeSession({ state: "processing", pending_messages: [] }), {
      type: "user_message",
      message: "还有个问题",
      ts: 5,
    });
    expect(staged.session.state).toBe("processing");
    expect(staged.session.pending_messages).toEqual(["还有个问题"]);
    expect(staged.effects).toEqual([{ kind: "persist" }]);

    // ai_reply 落地时 input_type=0 且期间攒了新消息 → 重新进入 merging 并重开定时器
    const followUp = engine.dispatch(staged.session, {
      type: "ai_reply",
      input_type: 0,
      reply: "first answer",
      matched_type: "greeting",
    });
    expect(followUp.session.state).toBe("merging");
    expect(followUp.effects.some((e) => e.kind === "set_timer")).toBe(true);
    expect(followUp.session.pending_messages).toEqual(["还有个问题"]);
  });

  it("不变量 5：非法转移（closed 收到 ai_reply）记录 unhandled 并丢弃，不抛错", () => {
    const session = makeSession({ state: "closed" });
    expect(() =>
      engine.dispatch(session, { type: "ai_reply", input_type: 0, reply: "x", matched_type: null }),
    ).not.toThrow();
    const { session: next, effects } = engine.dispatch(session, {
      type: "ai_reply",
      input_type: 0,
      reply: "x",
      matched_type: null,
    });
    expect(next.state).toBe("closed");
    expect(effects).toEqual([
      { kind: "emit", event: "unhandled", data: { state: "closed", eventType: "ai_reply" } },
    ]);
  });
});

describe("会话状态机：merging 合并窗口细节", () => {
  const engine = createConversationEngine(defaultConfig);

  it("bot_active + user_message：暂存消息 + persist + set_timer(8000ms)", () => {
    const { session, effects } = engine.dispatch(makeSession({ state: "bot_active" }), {
      type: "user_message",
      message: "first",
      ts: 1,
    });
    expect(session.state).toBe("merging");
    expect(session.pending_messages).toEqual(["first"]);
    expect(effects).toEqual([{ kind: "persist" }, { kind: "set_timer", ms: 8000 }]);
  });

  it("merging + user_message：追加消息 + 重置定时器（clear_timer + set_timer）", () => {
    const { session, effects } = engine.dispatch(
      makeSession({ state: "merging", pending_messages: ["first"] }),
      { type: "user_message", message: "second", ts: 2 },
    );
    expect(session.state).toBe("merging");
    expect(session.pending_messages).toEqual(["first", "second"]);
    expect(effects).toEqual([{ kind: "clear_timer" }, { kind: "persist" }, { kind: "set_timer", ms: 8000 }]);
  });

  it("merging + merge_timeout：合并为一条 run_pipeline 并清空暂存", () => {
    const { session, effects } = engine.dispatch(
      makeSession({ state: "merging", pending_messages: ["first", "second"] }),
      { type: "merge_timeout" },
    );
    expect(session.state).toBe("processing");
    expect(session.pending_messages).toEqual([]);
    expect(effects).toEqual([
      { kind: "clear_timer" },
      { kind: "persist" },
      { kind: "run_pipeline", mergedMessage: "first\nsecond" },
    ]);
  });
});

describe("会话状态机：跨状态完整回放", () => {
  it("bot_active → merging → processing → bot_active（话术命中，input_type=0）", () => {
    const engine = createConversationEngine(defaultConfig);
    let session = makeSession({ state: "bot_active" });

    ({ session } = engine.dispatch(session, { type: "user_message", message: "hi", ts: 1 }));
    expect(session.state).toBe("merging");

    ({ session } = engine.dispatch(session, { type: "merge_timeout" }));
    expect(session.state).toBe("processing");

    ({ session } = engine.dispatch(session, {
      type: "ai_reply",
      input_type: 0,
      reply: "Hello, how can I help you?",
      matched_type: "greeting",
    }));
    expect(session.state).toBe("bot_active");
    expect(session.pending_messages).toEqual([]);
  });

  it("bot_active → merging → processing → human_pending → human_active → bot_active", () => {
    const engine = createConversationEngine(defaultConfig);
    let session = makeSession({ state: "bot_active" });

    ({ session } = engine.dispatch(session, { type: "user_message", message: "help me", ts: 1 }));
    ({ session } = engine.dispatch(session, { type: "merge_timeout" }));
    ({ session } = engine.dispatch(session, {
      type: "ai_reply",
      input_type: 2,
      reply: "suggested",
      matched_type: null,
    }));
    expect(session.state).toBe("human_pending");

    ({ session } = engine.dispatch(session, { type: "human_claim", agent_id: "agent-9" }));
    expect(session.state).toBe("human_active");

    const midConv = engine.dispatch(session, { type: "user_message", message: "还在吗", ts: 2 });
    expect(midConv.effects.some((e) => e.kind === "run_pipeline")).toBe(false);
    session = midConv.session;

    ({ session } = engine.dispatch(session, { type: "human_release" }));
    expect(session.state).toBe("bot_active");

    ({ session } = engine.dispatch(session, { type: "session_close" }));
    expect(session.state).toBe("closed");
  });
});
