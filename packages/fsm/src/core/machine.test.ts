import { describe, expect, it } from "vitest";
import { createMachine, type MachineDef } from "./machine.js";

type S = "a" | "b" | "c";
type E = { type: "go"; payload?: number } | { type: "guarded" } | { type: "noop" };
interface Ctx {
  count: number;
}

function buildDef(): MachineDef<S, E, Ctx, { kind: string; data?: unknown }> {
  return {
    initial: "a",
    onUnhandled: (state, event) => [{ kind: "emit", data: { state, eventType: event.type } }],
    states: {
      a: {
        on: {
          go: {
            target: "b",
            assign: (ctx, event) => ({ count: ctx.count + (event.payload ?? 1) }),
            effects: (ctx, event) => [{ kind: "persist", data: { before: ctx.count, payload: event.payload } }],
          },
          guarded: {
            target: "c",
            guard: (ctx) => ctx.count > 10,
            effects: () => [{ kind: "guarded_pass" }],
          },
        },
      },
      b: {
        on: {
          go: {
            // 目标依赖 ctx/event：函数式 target
            target: (ctx) => (ctx.count > 5 ? "c" : "a"),
            effects: () => [{ kind: "back_or_forward" }],
          },
        },
      },
      c: {},
    },
  };
}

describe("core/createMachine", () => {
  it("按声明的转移表迁移状态、更新 ctx、产出 effects", () => {
    const machine = createMachine(buildDef());
    const result = machine.transition("a", { count: 0 }, { type: "go", payload: 3 });
    expect(result.state).toBe("b");
    expect(result.ctx).toEqual({ count: 3 });
    expect(result.effects).toEqual([{ kind: "persist", data: { before: 0, payload: 3 } }]);
  });

  it("未声明的 (state, event) 组合返回原状态 + onUnhandled 效果，不抛错", () => {
    const machine = createMachine(buildDef());
    const result = machine.transition("c", { count: 0 }, { type: "go", payload: 1 });
    expect(result.state).toBe("c");
    expect(result.ctx).toEqual({ count: 0 });
    expect(result.effects).toEqual([{ kind: "emit", data: { state: "c", eventType: "go" } }]);
  });

  it("不提供 onUnhandled 时兜底为空数组，仍不抛错", () => {
    const def: MachineDef<S, E, Ctx, never> = {
      initial: "a",
      states: { a: {}, b: {}, c: {} },
    };
    const machine = createMachine(def);
    expect(() => machine.transition("a", { count: 0 }, { type: "noop" })).not.toThrow();
    const result = machine.transition("a", { count: 0 }, { type: "noop" });
    expect(result).toEqual({ state: "a", ctx: { count: 0 }, effects: [] });
  });

  it("guard 未通过时按 unhandled 处理", () => {
    const machine = createMachine(buildDef());
    const result = machine.transition("a", { count: 1 }, { type: "guarded" });
    expect(result.state).toBe("a");
    expect(result.effects[0]).toEqual({ kind: "emit", data: { state: "a", eventType: "guarded" } });
  });

  it("guard 通过时正常迁移", () => {
    const machine = createMachine(buildDef());
    const result = machine.transition("a", { count: 20 }, { type: "guarded" });
    expect(result.state).toBe("c");
    expect(result.effects).toEqual([{ kind: "guarded_pass" }]);
  });

  it("target 支持函数，按 ctx 分流", () => {
    const machine = createMachine(buildDef());
    expect(machine.transition("b", { count: 10 }, { type: "go" }).state).toBe("c");
    expect(machine.transition("b", { count: 1 }, { type: "go" }).state).toBe("a");
  });

  it("transition 是纯函数：不修改传入的 ctx 对象", () => {
    const machine = createMachine(buildDef());
    const ctx = { count: 0 };
    machine.transition("a", ctx, { type: "go", payload: 5 });
    expect(ctx).toEqual({ count: 0 });
  });

  it("effects 基于转移前的 ctx 计算（assign 不影响同一次 effects 求值）", () => {
    const machine = createMachine(buildDef());
    const result = machine.transition("a", { count: 100 }, { type: "go", payload: 1 });
    // effects 里的 before 必须是转移前的 count(100)，而不是 assign 后的 101
    expect(result.effects).toEqual([{ kind: "persist", data: { before: 100, payload: 1 } }]);
    expect(result.ctx).toEqual({ count: 101 });
  });
});
