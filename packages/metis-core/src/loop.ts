import { PROTOCOL_VERSION, type AgentOutput, type MetisEvent } from "@themis/metis-protocol";
import { buildContextStats, shouldRejectLargeResult } from "./context.js";
import { createModelClient, toModelToolDefs } from "./model.js";
import { createEventId } from "./session.js";
import { toolJsonSchema } from "./tool.js";
import type {
  AgentConfig,
  ChatMessage,
  MetisTool,
  ModelToolCall,
  RunBudget,
  RunOptions,
  ToolContext,
} from "./types.js";

const DEFAULT_SYSTEM_PROMPT =
  "You are a capable assistant. Use tools when needed. Be concise and accurate.";

const DEFAULT_BUDGET: Required<RunBudget> = {
  maxTurns: 30,
  maxTokens: 200_000,
  timeoutMs: 600_000,
};

export interface LoopResult {
  output: AgentOutput;
  status: "ok" | "error" | "aborted";
  /** 全 Run 累计 token 用量（仅 provider usage 原值，流式响应无 usage 时不计） */
  usage: { prompt_tokens: number; completion_tokens: number };
  /** Turns consumed (including force-continue rounds) */
  turnsUsed: number;
  /** Message transcript for phase handoff */
  messages: ChatMessage[];
}

export interface LoopContext {
  config: AgentConfig;
  options: RunOptions;
  sessionId: string;
  agentId: string;
  cwd: string;
  task: string;
  tools: Map<string, MetisTool>;
  toolDefs: ReturnType<typeof toModelToolDefs>;
  messages: ChatMessage[];
  eventSeq: number;
  toolFailureCounts: Map<string, number>;
}

function mergeBudget(config: AgentConfig, options?: RunOptions): Required<RunBudget> {
  return {
    maxTurns: options?.budget?.maxTurns ?? config.budget?.maxTurns ?? DEFAULT_BUDGET.maxTurns,
    maxTokens: options?.budget?.maxTokens ?? config.budget?.maxTokens ?? DEFAULT_BUDGET.maxTokens,
    timeoutMs: options?.budget?.timeoutMs ?? config.budget?.timeoutMs ?? DEFAULT_BUDGET.timeoutMs,
  };
}

function emitEvent(ctx: LoopContext, partial: Omit<MetisEvent, "v" | "id" | "ts" | "session" | "agent">): MetisEvent {
  ctx.eventSeq += 1;
  const event: MetisEvent = {
    v: PROTOCOL_VERSION,
    id: createEventId(ctx.eventSeq),
    ts: Date.now(),
    session: ctx.sessionId,
    agent: ctx.agentId,
    ...partial,
  } as MetisEvent;
  ctx.options.onEvent?.(event);
  const sink = ctx.options.eventSink;
  if (sink) {
    void Promise.resolve(sink(event)).catch(() => {
      // sink 故障不阻塞主链路
    });
  }
  return event;
}

function parseToolArgs(tool: MetisTool, raw: string): unknown {
  const parsed = JSON.parse(raw || "{}");
  return tool.schema.parse(parsed);
}

async function requestApproval(
  ctx: LoopContext,
  tool: MetisTool,
  args: unknown,
  callId: string,
): Promise<boolean> {
  const requestId = `apr_${callId}`;
  const req = {
    requestId,
    action: `Execute ${tool.name}`,
    risk: "high" as const,
    tool: tool.name,
    args,
  };

  emitEvent(ctx, {
    type: "approval_request",
    data: {
      request_id: requestId,
      action: req.action,
      risk: req.risk,
      tool: tool.name,
      args,
    },
  });

  let approved = false;
  if (ctx.options.onApproval) {
    approved = await ctx.options.onApproval(req);
  } else if (ctx.options.autoApprove) {
    approved = true;
  } else {
    approved = false;
  }

  emitEvent(ctx, {
    type: "approval_response",
    data: { request_id: requestId, approved },
  });

  return approved;
}

async function executeTool(
  ctx: LoopContext,
  tool: MetisTool,
  call: ModelToolCall,
): Promise<{ result: string; isError: boolean }> {
  const started = Date.now();
  let args: unknown;
  try {
    args = parseToolArgs(tool, call.arguments);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    emitEvent(ctx, {
      type: "tool_result",
      data: {
        call_id: call.id,
        result: { error: `Invalid arguments: ${message}` },
        duration_ms: Date.now() - started,
        is_error: true,
      },
    });
    return { result: JSON.stringify({ error: `Invalid arguments: ${message}` }), isError: true };
  }

  emitEvent(ctx, {
    type: "tool_call",
    data: { call_id: call.id, name: tool.name, args },
  });

  if (tool.requiresApproval) {
    const approved = await requestApproval(ctx, tool, args, call.id);
    if (!approved) {
      const blocked = { error: "Approval denied" };
      emitEvent(ctx, {
        type: "tool_result",
        data: { call_id: call.id, result: blocked, duration_ms: Date.now() - started, is_error: true },
      });
      return { result: JSON.stringify(blocked), isError: true };
    }
  }

  const toolCtx: ToolContext = {
    cwd: ctx.cwd,
    sessionId: ctx.sessionId,
    emit: (e) => {
      emitEvent(ctx, e);
    },
    requestApproval: async (req) => {
      if (ctx.options.onApproval) return ctx.options.onApproval(req);
      return ctx.options.autoApprove ?? false;
    },
  };

  try {
    const raw = await tool.execute(args, toolCtx);
    const serialized = JSON.stringify(raw);
    const budget = mergeBudget(ctx.config, ctx.options);

    if (shouldRejectLargeResult(ctx.messages, budget.maxTokens, serialized.length)) {
      const rejected = {
        error: "Context nearly full — result too large. Converge to a conclusion.",
      };
      emitEvent(ctx, {
        type: "tool_result",
        data: {
          call_id: call.id,
          result: rejected,
          duration_ms: Date.now() - started,
          is_error: true,
          truncated: true,
        },
      });
      return { result: JSON.stringify(rejected), isError: true };
    }

    emitEvent(ctx, {
      type: "tool_result",
      data: {
        call_id: call.id,
        result: raw,
        duration_ms: Date.now() - started,
        is_error: false,
      },
    });
    return { result: serialized, isError: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const failKey = `${tool.name}:${message}`;
    const count = (ctx.toolFailureCounts.get(failKey) ?? 0) + 1;
    ctx.toolFailureCounts.set(failKey, count);

    const payload =
      count >= 3
        ? { error: message, hint: "Stop retrying this path — try a different approach." }
        : { error: message };

    emitEvent(ctx, {
      type: "tool_result",
      data: {
        call_id: call.id,
        result: payload,
        duration_ms: Date.now() - started,
        is_error: true,
      },
    });
    return { result: JSON.stringify(payload), isError: true };
  }
}

export async function runAgentLoop(
  config: AgentConfig,
  task: string,
  options: RunOptions = {},
): Promise<LoopResult> {
  const budget = mergeBudget(config, options);
  const sessionId = options.sessionId ?? `ses_${Date.now().toString(36)}`;
  const agentId = options.agentId ?? "main";
  const cwd = config.cwd ?? process.cwd();
  const tools = config.tools ?? [];
  const toolMap = new Map(tools.map((t) => [t.name, t]));
  const toolDefs = toModelToolDefs(
    tools.map((t) => ({
      name: t.name,
      description: t.description,
      schema: toolJsonSchema(t.schema),
    })),
  );

  const ctx: LoopContext = {
    config,
    options,
    sessionId,
    agentId,
    cwd,
    task,
    tools: toolMap,
    toolDefs,
    messages: [
      { role: "system", content: config.systemPrompt ?? DEFAULT_SYSTEM_PROMPT },
      ...(options.history ?? []),
      { role: "user", content: task },
    ],
    eventSeq: 0,
    toolFailureCounts: new Map(),
  };

  const model = config.modelClient ?? createModelClient(config.model);
  const deadline = Date.now() + budget.timeoutMs;
  const usage = { prompt_tokens: 0, completion_tokens: 0 };
  const exitTool = config.requiredExitTool;
  let exitSucceeded = false;
  let pinExitNext = false;
  let turnsUsed = 0;

  emitEvent(ctx, {
    type: "session_start",
    data: {
      task,
      cwd,
      model: config.model.model,
      config: { provider: config.model.provider },
    },
  });

  const checkAbort = () => {
    if (options.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    if (Date.now() > deadline) {
      throw new Error("Safety valve: timeout exceeded");
    }
  };

  const finish = (
    output: AgentOutput,
    status: LoopResult["status"],
  ): LoopResult => ({
    output,
    status,
    usage,
    turnsUsed,
    messages: ctx.messages,
  });

  try {
    for (let turn = 0; turn < budget.maxTurns; turn += 1) {
      checkAbort();
      turnsUsed = turn + 1;

      const stats = buildContextStats(ctx.messages, budget.maxTokens);
      emitEvent(ctx, { type: "context_stats", data: stats });

      const forcePin = Boolean(exitTool && pinExitNext && !exitSucceeded);
      const callOpts = {
        signal: options.signal,
        toolChoice: forcePin
          ? ({ type: "function", function: { name: exitTool! } } as const)
          : (config.defaultToolChoice ?? "auto"),
        parallelToolCalls: forcePin
          ? false
          : (config.defaultParallelToolCalls ?? true),
      };
      pinExitNext = false;

      let response;
      if (model.stream) {
        let accumulated = "";
        response = await model.stream(ctx.messages, ctx.toolDefs, (delta) => {
          accumulated += delta;
          emitEvent(ctx, { type: "assistant_delta", data: { text: delta } });
        }, callOpts);
        if (!accumulated && response.text) {
          emitEvent(ctx, { type: "assistant_delta", data: { text: response.text } });
        }
      } else {
        response = await model.chat(ctx.messages, ctx.toolDefs, callOpts);
        if (response.text) {
          emitEvent(ctx, { type: "assistant_delta", data: { text: response.text } });
        }
      }
      if (response.usage) {
        usage.prompt_tokens += response.usage.prompt_tokens;
        usage.completion_tokens += response.usage.completion_tokens;
      }

      // 零 tool_calls：若尚未完成阶段退出工具 → 强制重续（禁止自然结束）
      if (response.toolCalls.length === 0) {
        if (exitTool && !exitSucceeded) {
          ctx.messages.push({ role: "assistant", content: response.text || "" });
          ctx.messages.push({
            role: "user",
            content: `⚠️ You must call the tool \`${exitTool}\` to finish this phase. Do not end with plain text.`,
          });
          pinExitNext = true;
          continue;
        }
        const output: AgentOutput = { kind: "text", text: response.text };
        emitEvent(ctx, { type: "session_end", data: { status: "ok", output } });
        return finish(output, "ok");
      }

      // 记录 assistant tool_calls
      ctx.messages.push({
        role: "assistant",
        content: response.text,
        tool_calls: response.toolCalls,
      });

      // 执行工具；直返工具执行成功且通过 shouldReturn 守门后终止 Run
      let directOutput: AgentOutput | null = null;
      for (const call of response.toolCalls) {
        checkAbort();
        const tool = toolMap.get(call.name);
        if (!tool) {
          const err = JSON.stringify({ error: `Unknown tool: ${call.name}` });
          ctx.messages.push({ role: "tool", content: err, tool_call_id: call.id });
          continue;
        }
        const { result, isError } = await executeTool(ctx, tool, call);
        ctx.messages.push({ role: "tool", content: result, tool_call_id: call.id });

        if (tool.returnDirectly && !isError && directOutput === null) {
          let parsed: unknown;
          try {
            parsed = JSON.parse(result);
          } catch {
            parsed = result;
          }
          if (!tool.shouldReturn || tool.shouldReturn(parsed)) {
            let args: unknown;
            try {
              args = parseToolArgs(tool, call.arguments);
            } catch {
              args = {};
            }
            directOutput = { kind: "tool", name: tool.name, args };
            if (!exitTool || tool.name === exitTool) {
              exitSucceeded = true;
            }
          }
        }
      }
      if (directOutput) {
        emitEvent(ctx, { type: "session_end", data: { status: "ok", output: directOutput } });
        return finish(directOutput, "ok");
      }
    }

    throw new Error("Safety valve: max turns exceeded");
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    const message = err instanceof Error ? err.message : String(err);
    emitEvent(ctx, {
      type: "error",
      data: { code: aborted ? "aborted" : "runtime_error", message, recoverable: aborted },
    });
    const partial: AgentOutput = { kind: "text", text: `Partial progress before error: ${message}` };
    emitEvent(ctx, {
      type: "session_end",
      data: { status: aborted ? "aborted" : "error", output: partial },
    });
    return finish(partial, aborted ? "aborted" : "error");
  }
}
