import type { AgentOutput, MetisEvent } from "@themis/metis-protocol";
import type { ZodType } from "zod";

export interface ModelConfig {
  provider: "openai" | "mock";
  baseUrl?: string;
  apiKey?: string;
  model: string;
}

export interface RunBudget {
  maxTurns?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface ToolContext {
  cwd: string;
  sessionId: string;
  emit: (event: Omit<MetisEvent, "v" | "id" | "ts" | "session" | "agent">) => void;
  requestApproval: (req: {
    requestId: string;
    action: string;
    risk: "low" | "medium" | "high";
    tool: string;
    args: unknown;
  }) => Promise<boolean>;
}

export interface MetisTool {
  name: string;
  description: string;
  schema: ZodType;
  /** 直返工具：执行成功后终止 Run，以该工具调用作为 AgentOutput */
  returnDirectly?: boolean;
  /**
   * 直返守门：returnDirectly 工具执行后，返回 false 表示业务校验未过——
   * 结果回灌给模型自纠、Run 继续。缺省执行成功即终止。
   */
  shouldReturn?: (result: unknown) => boolean;
  requiresApproval?: boolean;
  execute: (args: unknown, ctx: ToolContext) => Promise<unknown>;
}

export interface AgentConfig {
  model: ModelConfig;
  /** 注入自定义模型客户端（评测脚本化 mock / 复用宿主 llm 封装）；缺省按 model 配置创建 */
  modelClient?: ModelClient;
  tools?: MetisTool[];
  systemPrompt?: string;
  cwd?: string;
  budget?: RunBudget;
}

export interface RunOptions {
  onEvent?: (event: MetisEvent) => void;
  /** 事件持久化 sink；缺省不落盘（文件持久化可用 session.appendEvent 自行接入） */
  eventSink?: (event: MetisEvent) => void | Promise<void>;
  /** 注入会话历史（system 之后、本次 task 之前），由宿主 memory 提供 */
  history?: ChatMessage[];
  signal?: AbortSignal;
  budget?: RunBudget;
  sessionId?: string;
  agentId?: string;
  autoApprove?: boolean;
  onApproval?: (req: {
    requestId: string;
    action: string;
    risk: "low" | "medium" | "high";
    tool: string;
    args: unknown;
  }) => Promise<boolean>;
}

export interface Agent {
  run(task: string, options?: RunOptions): Promise<AgentOutput>;
}

export type ChatRole = "system" | "user" | "assistant" | "tool";

export interface ChatMessage {
  role: ChatRole;
  content: string;
  tool_call_id?: string;
  tool_calls?: ModelToolCall[];
}

export interface ModelToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface ModelToolDef {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ModelResponse {
  text: string;
  toolCalls: ModelToolCall[];
  usage?: { prompt_tokens: number; completion_tokens: number };
}

export interface ModelClient {
  chat(messages: ChatMessage[], tools: ModelToolDef[], signal?: AbortSignal): Promise<ModelResponse>;
  stream?(
    messages: ChatMessage[],
    tools: ModelToolDef[],
    onDelta: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<ModelResponse>;
}
