import type { ConversationEngine, ThemisConfig } from "@themis/contracts";
import { defaultConfig } from "@themis/contracts";
import { createMachine } from "../core/index.js";
import { buildConversationMachineDef } from "./machine-def.js";

/**
 * 会话状态机工厂：装配通用内核 + 会话转移表，实现 contracts 的 ConversationEngine。
 * dispatch 本身也是纯函数——定时器/persist 只是 Effect 数据，执行权在 channel/集成层。
 */
export function createConversationEngine(config: ThemisConfig = defaultConfig): ConversationEngine {
  const machine = createMachine(buildConversationMachineDef(config));

  return {
    dispatch(session, event) {
      const result = machine.transition(session.state, session, event);
      const nextSession = {
        ...result.ctx,
        state: result.state,
        updated_at: Date.now(),
      };
      return { session: nextSession, effects: result.effects };
    },
  };
}
