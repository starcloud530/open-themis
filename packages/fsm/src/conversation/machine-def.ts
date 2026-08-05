import type { ConvEffect, ConvEvent, ConvState, ThemisConfig, InputType, Session } from "@themis/contracts";
import type { MachineDef } from "../core/index.js";

/** 会话状态机的 ctx 就是 Session 本体（不含 state 字段变化，由内核的 target 单独驱动） */
export type ConvCtx = Session;

const persist = (): ConvEffect => ({ kind: "persist" });
const setTimer = (ms: number): ConvEffect => ({ kind: "set_timer", ms });
const clearTimer = (): ConvEffect => ({ kind: "clear_timer" });
const runPipeline = (mergedMessage: string): ConvEffect => ({ kind: "run_pipeline", mergedMessage });
const deliverReply = (
  inputType: InputType,
  reply: string | null,
  matchedType: string | null,
): ConvEffect => ({ kind: "deliver_reply", inputType, reply, matchedType });
const emitUnhandled = (state: ConvState, event: ConvEvent): ConvEffect => ({
  kind: "emit",
  event: "unhandled",
  data: { state, eventType: event.type },
});

/**
 * merging 窗口内暂存消息 → 单条 pipeline 输入。用换行拼接，足够可读；
 * 如果 channel/集成层需要更复杂的合并策略（如加时间戳前缀），在消费 run_pipeline
 * effect 处理即可，不需要改这里的纯函数。
 */
const mergeMessages = (messages: string[]): string => messages.join("\n");

/**
 * 六状态 × 六事件转移表。
 *
 * processing 期间收到 user_message 的策略：暂存进 pending_messages（复用 merging
 * 窗口的同一个字段），自身停留在 processing，只 persist 不 run_pipeline。等
 * ai_reply 落地时，如果 input_type=0（可直接自动发出）且这期间确实攒了新消息，
 * 就再次进入 merging 并重开一次合并窗口（set_timer）去处理这些新消息；如果
 * input_type=0 且没有新消息，直接回 bot_active。若 input_type=1/2（转人工），
 * 则无论是否攒了新消息都直接进 human_pending——人工接管后 AI 链路整体旁路，
 * 这些暂存消息只是留痕，不会再触发 run_pipeline（不变量 #1 的延伸）。
 *
 * 离开 merging（无论是 merge_timeout 还是 session_close）必发 clear_timer（不变量 #2）。
 * 所有会改变状态或业务字段（pending_messages）的转移都发 persist（不变量 #3：
 * 任意时刻重启都能从存储恢复到正确状态）。
 * closed 是终态，不声明任何 on handler——six 事件全部落入 onUnhandled，天然满足
 * "非法转移记录 trace 并丢弃，不抛错"（不变量 #5），包括重复的 session_close。
 */
export function buildConversationMachineDef(
  config: ThemisConfig,
): MachineDef<ConvState, ConvEvent, ConvCtx, ConvEffect> {
  const mergeWindowMs = config.conversation.merge_window_seconds * 1000;

  return {
    initial: "bot_active",
    onUnhandled: (state, event) => [emitUnhandled(state, event)],
    states: {
      bot_active: {
        on: {
          user_message: {
            target: "merging",
            assign: (ctx, event) => ({ ...ctx, pending_messages: [event.message] }),
            effects: () => [persist(), setTimer(mergeWindowMs)],
          },
          session_close: {
            target: "closed",
            effects: () => [persist()],
          },
        },
      },

      merging: {
        on: {
          user_message: {
            // 追加消息 + 重置定时器：clear_timer 停掉旧的，set_timer 重开一个新窗口
            target: "merging",
            assign: (ctx, event) => ({ ...ctx, pending_messages: [...ctx.pending_messages, event.message] }),
            effects: () => [clearTimer(), persist(), setTimer(mergeWindowMs)],
          },
          merge_timeout: {
            target: "processing",
            // 消息已被合并进 run_pipeline effect 的 payload，ctx 里的暂存清空
            assign: (ctx) => ({ ...ctx, pending_messages: [] }),
            effects: (ctx) => [clearTimer(), persist(), runPipeline(mergeMessages(ctx.pending_messages))],
          },
          session_close: {
            target: "closed",
            effects: () => [clearTimer(), persist()],
          },
        },
      },

      processing: {
        on: {
          user_message: {
            // 暂存等 ai_reply 落地后再决定是否重新进入 merging（见函数顶部注释）
            target: "processing",
            assign: (ctx, event) => ({ ...ctx, pending_messages: [...ctx.pending_messages, event.message] }),
            effects: () => [persist()],
          },
          ai_reply: {
            target: (ctx, event) => {
              if (event.input_type === 0) {
                return ctx.pending_messages.length > 0 ? "merging" : "bot_active";
              }
              return "human_pending";
            },
            effects: (ctx, event) => {
              const deliver = deliverReply(event.input_type, event.reply, event.matched_type);
              if (event.input_type === 0 && ctx.pending_messages.length > 0) {
                return [deliver, persist(), setTimer(mergeWindowMs)];
              }
              return [deliver, persist()];
            },
          },
          session_close: {
            target: "closed",
            effects: () => [persist()],
          },
        },
      },

      human_pending: {
        on: {
          // 坐席尚未认领，AI 已不再处理；消息只留痕，不触发 pipeline
          user_message: {
            target: "human_pending",
            effects: () => [persist()],
          },
          human_claim: {
            target: "human_active",
            effects: () => [persist()],
          },
          session_close: {
            target: "closed",
            effects: () => [persist()],
          },
        },
      },

      human_active: {
        on: {
          user_message: {
            // 不变量 #1：human_active 下任何 user_message 不得触发 AI 链路
            target: "human_active",
            effects: () => [persist()],
          },
          human_release: {
            target: "bot_active",
            effects: () => [persist()],
          },
          session_close: {
            target: "closed",
            effects: () => [persist()],
          },
        },
      },

      closed: {},
    },
  };
}
