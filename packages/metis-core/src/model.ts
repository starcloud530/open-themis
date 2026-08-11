import type {
  ChatMessage,
  ModelClient,
  ModelConfig,
  ModelResponse,
  ModelToolCall,
  ModelToolDef,
} from "./types.js";
import { normalizeModelCallOptions } from "./types.js";

interface OpenAiResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    delta?: {
      content?: string | null;
      tool_calls?: Array<{
        index?: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

function parseToolCalls(raw: OpenAiResponse["choices"]): ModelToolCall[] {
  const message = raw?.[0]?.message;
  if (!message?.tool_calls) return [];
  return message.tool_calls
    .filter((tc) => tc.function?.name)
    .map((tc) => ({
      id: tc.id ?? `call_${Math.random().toString(36).slice(2)}`,
      name: tc.function!.name!,
      arguments: tc.function!.arguments ?? "{}",
    }));
}

function createMockClient(config: ModelConfig): ModelClient {
  return {
    async chat(messages) {
      const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
      const lower = lastUser.toLowerCase();

      if (lower.includes("read") && lower.includes("file")) {
        return {
          text: "",
          toolCalls: [
            {
              id: "mock_call_1",
              name: "read_file",
              arguments: JSON.stringify({ path: "README.md" }),
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        };
      }

      if (lower.includes("write") || lower.includes("create")) {
        return {
          text: "",
          toolCalls: [
            {
              id: "mock_call_2",
              name: "write_file",
              arguments: JSON.stringify({ path: "output.txt", content: "done" }),
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        };
      }

      if (lower.includes("run") && lower.includes("command")) {
        return {
          text: "",
          toolCalls: [
            {
              id: "mock_call_3",
              name: "run_command",
              arguments: JSON.stringify({ command: "echo hello" }),
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        };
      }

      return {
        text: `MOCK: completed task — ${lastUser}`,
        toolCalls: [],
        usage: { prompt_tokens: 10, completion_tokens: 8 },
      };
    },
  };
}

/** OpenAI wire 格式序列化：assistant 的 tool_calls 与 tool 的 tool_call_id 必须保留，否则多轮工具对话非法（400） */
function toWireMessages(messages: ChatMessage[]): Array<Record<string, unknown>> {
  return messages.map((m) => {
    if (m.role === "assistant" && m.tool_calls?.length) {
      return {
        role: "assistant",
        content: m.content || null,
        tool_calls: m.tool_calls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: tc.arguments },
        })),
      };
    }
    if (m.role === "tool") {
      return { role: "tool", tool_call_id: m.tool_call_id, content: m.content };
    }
    return { role: m.role, content: m.content };
  });
}

function createOpenAiClient(config: ModelConfig): ModelClient {
  const baseUrl = config.baseUrl ?? "https://api.openai.com/v1";
  const apiKey = config.apiKey ?? "";

  async function request(body: Record<string, unknown>, signal?: AbortSignal): Promise<OpenAiResponse> {
    const response = await fetch(endpoint(baseUrl, "/chat/completions"), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) {
      throw new Error(`Model request failed: ${response.status} ${await response.text()}`);
    }
    return (await response.json()) as OpenAiResponse;
  }

  return {
    async chat(messages, tools, options) {
      const opts = normalizeModelCallOptions(options);
      const body: Record<string, unknown> = {
        model: config.model,
        messages: toWireMessages(messages),
      };
      if (tools.length > 0) {
        body.tools = tools;
        if (opts.toolChoice !== undefined) body.tool_choice = opts.toolChoice;
        if (opts.parallelToolCalls !== undefined) body.parallel_tool_calls = opts.parallelToolCalls;
      }

      const data = await request(body, opts.signal);
      const message = data.choices?.[0]?.message;
      return {
        text: message?.content ?? "",
        toolCalls: parseToolCalls(data.choices),
        usage: {
          prompt_tokens: data.usage?.prompt_tokens ?? 0,
          completion_tokens: data.usage?.completion_tokens ?? 0,
        },
      };
    },

    async stream(messages, tools, onDelta, options) {
      const opts = normalizeModelCallOptions(options);
      const body: Record<string, unknown> = {
        model: config.model,
        messages: toWireMessages(messages),
        stream: true,
        stream_options: { include_usage: true },
      };
      if (tools.length > 0) {
        body.tools = tools;
        if (opts.toolChoice !== undefined) body.tool_choice = opts.toolChoice;
        if (opts.parallelToolCalls !== undefined) body.parallel_tool_calls = opts.parallelToolCalls;
      }

      const response = await fetch(endpoint(baseUrl, "/chat/completions"), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify(body),
        signal: opts.signal,
      });
      if (!response.ok) {
        throw new Error(`Model stream failed: ${response.status} ${await response.text()}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";
      let usage: ModelResponse["usage"];
      const toolCalls = new Map<number, ModelToolCall>();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) continue;
          const payload = trimmed.slice(6);
          if (payload === "[DONE]") continue;
          try {
            const chunk = JSON.parse(payload) as OpenAiResponse;
            if (chunk.usage) {
              usage = {
                prompt_tokens: chunk.usage.prompt_tokens ?? 0,
                completion_tokens: chunk.usage.completion_tokens ?? 0,
              };
            }
            const delta = chunk.choices?.[0]?.delta;
            if (delta?.content) {
              text += delta.content;
              onDelta(delta.content);
            }
            if (delta?.tool_calls) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                const existing = toolCalls.get(idx) ?? {
                  id: tc.id ?? `call_${idx}`,
                  name: "",
                  arguments: "",
                };
                if (tc.id) existing.id = tc.id;
                if (tc.function?.name) existing.name = tc.function.name;
                if (tc.function?.arguments) existing.arguments += tc.function.arguments;
                toolCalls.set(idx, existing);
              }
            }
          } catch {
            // skip malformed SSE chunk
          }
        }
      }

      return { text, toolCalls: [...toolCalls.values()], usage };
    },
  };
}

export function createModelClient(config: ModelConfig): ModelClient {
  if (config.provider === "mock") return createMockClient(config);
  return createOpenAiClient(config);
}

/**
 * 脚本化模型客户端：按序回放预设响应（评测/单测用，宿主可精确控制工具调用序列）。
 * step 也可以是函数，按当前消息动态决定响应；脚本耗尽后回放 fallback（默认空文本自然终止）。
 */
export function createScriptedModelClient(
  script: Array<ModelResponse | ((messages: ChatMessage[]) => ModelResponse)>,
  fallback?: ModelResponse | ((messages: ChatMessage[]) => ModelResponse),
): ModelClient {
  let cursor = 0;
  const resolve = (
    step: ModelResponse | ((messages: ChatMessage[]) => ModelResponse),
    messages: ChatMessage[],
  ): ModelResponse => (typeof step === "function" ? step(messages) : step);

  return {
    async chat(messages) {
      const step = script[cursor];
      if (step !== undefined) {
        cursor += 1;
        return resolve(step, messages);
      }
      if (fallback) return resolve(fallback, messages);
      return { text: "", toolCalls: [], usage: { prompt_tokens: 0, completion_tokens: 0 } };
    },
  };
}

export function toModelToolDefs(
  tools: Array<{ name: string; description: string; schema: Record<string, unknown> }>,
): ModelToolDef[] {
  return tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.schema,
    },
  }));
}

export type { ModelToolDef };
