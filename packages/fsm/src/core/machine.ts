/**
 * 通用状态机内核——零业务语义，~100 行量级，不引 XState。
 *
 * 设计取舍：
 * - `transition` 是纯函数：只读 (state, ctx, event)，只写返回值，绝不碰 IO。
 * - 副作用（persist / 定时器 / 生成回复……）只声明为数据（`Eff[]`），执行权完全交给
 *   使用方 runtime（本包不提供 runtime 执行器）。
 * - `target` 允许是函数：当目标状态依赖事件负载（例如 ai_reply 的 input_type）时，
 *   不需要引入"多候选转移 + guard 优先级"这类复杂机制，直接用函数分流即可。
 * - `onUnhandled` 由使用方注入：内核不知道 `Eff` 的具体形状（它可能是任意业务定义的
 *   可判别联合），因此不能替调用方构造一个 "emit" 变体；调用方通过 `onUnhandled`
 *   钩子自行构造 trace effect。不提供则兜底为空数组——绝不抛错。
 * - 刻意不做：层级状态、并行状态、actor（README 内核不变量 #4）。
 */

export interface BaseEvent {
  type: string;
}

export interface TransitionConfig<S extends string, E extends BaseEvent, Ctx, Eff> {
  /** 目标状态；依赖事件/上下文数据时可传函数（如按 input_type 分流） */
  target: S | ((ctx: Ctx, event: E) => S);
  /** 命中条件；不满足时按 unhandled 处理（原状态 + onUnhandled 效果） */
  guard?: (ctx: Ctx, event: E) => boolean;
  /** 声明式 context 更新（纯函数），不提供则 ctx 原样透传 */
  assign?: (ctx: Ctx, event: E) => Ctx;
  /** 只声明副作用，不执行；基于转移前的 ctx 计算 */
  effects?: (ctx: Ctx, event: E) => Eff[];
}

/** 按事件类型做键控，值按该类型做窄化（Extract），转移回调里可直接用具体事件字段 */
export type StateOn<S extends string, E extends BaseEvent, Ctx, Eff> = {
  [K in E["type"]]?: TransitionConfig<S, Extract<E, { type: K }>, Ctx, Eff>;
};

export interface StateDef<S extends string, E extends BaseEvent, Ctx, Eff> {
  on?: StateOn<S, E, Ctx, Eff>;
}

export interface MachineDef<S extends string, E extends BaseEvent, Ctx, Eff> {
  initial: S;
  states: Record<S, StateDef<S, E, Ctx, Eff>>;
  /**
   * 未声明的 (state, event) 组合，以及 guard 未通过的组合，统一走这里兜底：
   * 返回原状态、原 ctx，effects 由此钩子构造（通常是一条 emit 类 trace effect）。
   * 不提供则 effects 为空数组。内核不变量 #3：绝不抛错。
   */
  onUnhandled?: (state: S, event: E, ctx: Ctx) => Eff[];
}

export interface TransitionResult<S, Ctx, Eff> {
  state: S;
  ctx: Ctx;
  effects: Eff[];
}

export interface Machine<S extends string, E extends BaseEvent, Ctx, Eff> {
  /** 纯函数：不碰 IO，返回新状态 + 新 ctx + 待执行副作用清单 */
  transition(state: S, ctx: Ctx, event: E): TransitionResult<S, Ctx, Eff>;
}

export function createMachine<S extends string, E extends BaseEvent, Ctx, Eff>(
  def: MachineDef<S, E, Ctx, Eff>,
): Machine<S, E, Ctx, Eff> {
  return {
    transition(state, ctx, event) {
      // StateOn 是按 E["type"] 做的映射类型，运行时用字符串索引，交回窄化后的类型给外部调用方
      const on = def.states[state]?.on as
        | Record<string, TransitionConfig<S, E, Ctx, Eff>>
        | undefined;
      const cfg = on?.[event.type];

      if (!cfg || (cfg.guard && !cfg.guard(ctx, event))) {
        return { state, ctx, effects: def.onUnhandled?.(state, event, ctx) ?? [] };
      }

      const target = typeof cfg.target === "function" ? cfg.target(ctx, event) : cfg.target;
      const effects = cfg.effects ? cfg.effects(ctx, event) : [];
      const nextCtx = cfg.assign ? cfg.assign(ctx, event) : ctx;
      return { state: target, ctx: nextCtx, effects };
    },
  };
}
