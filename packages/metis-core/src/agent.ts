import { runAgentLoop } from "./loop.js";
import { defaultTools } from "./tools/index.js";
import type { Agent, AgentConfig } from "./types.js";

export function createAgent(config: AgentConfig): Agent {
  const tools = config.tools ?? defaultTools;
  const fullConfig: AgentConfig = { ...config, tools };

  return {
    async run(task, options) {
      const result = await runAgentLoop(fullConfig, task, options);
      return result.output;
    },
  };
}

export { runAgentLoop };
