import type {
  CsAgent,
  CsAgentResult,
  EmbedClient,
  GateState,
  GroupConfigResolver,
  Guard,
  ThemisConfig,
  InputType,
  MemoryMessage,
  Rag,
  SpanHandle,
  TemplateStore,
  TraceHandle,
  Usage,
  VisionClient,
} from "@themis/contracts";
import type { MetisEvent } from "@themis/metis-protocol";
import {
  runAgentLoop,
  type ChatMessage as MetisChatMessage,
  type ModelClient,
  type ModelConfig,
} from "@themis/metis-core";
import { collectTools, createCollector } from "@themis/harness";
import { evaluateHardGate } from "./gate.js";

export interface CsAgentOptions {
  llm: ThemisConfig["llm"];
  groupConfig: GroupConfigResolver;
  templates: TemplateStore;
  rag: Rag;
  /** 硬 gate 的出口审核；组配置 components.guard=false 时传 null */
  guard: Guard | null;
  /** 注入模型客户端（评测脚本化 mock）；缺省按 llm 配置创建 OpenAI 兼容客户端 */
  modelClient?: ModelClient;
  /** 可选：话术库语义检索 */
  embedClient?: EmbedClient;
  /** Vision captioner for image2text tool; omit when vision is disabled */
  vision?: VisionClient | null;
}

// Tool call order is model-chosen; the hard evidence gate is the safety lever.
const BASE_SYSTEM_PROMPT = `You are a customer service agent. Handle the user's message end-to-end.

Rules:
- Prefer the template library when the question looks FAQ-like or policy-related — it contains canned
  replies even for image-only, empty, or seemingly meaningless messages.
- search_kb is appropriate when the question is clearly knowledge-base oriented; cite what you retrieve.
- Do not escalate without searching for usable evidence (templates and/or KB as appropriate).
- Ground every answer in evidence: cite template families and/or KB chunks you actually retrieved.
- You may rephrase approved template answers naturally, but NEVER invent facts, prices, links, or policies beyond the evidence.
- If both template and KB searches turn up nothing usable, call escalate_to_human. Never guess.
- Never promise refunds, compensation, or account changes.
- Reply in the user's language.
- You MUST end the run by calling submit_reply (with evidence) or escalate_to_human.

Delivery judgment (submit_reply "disposition"):
- Set "auto_send" when a template fully covers the question and your reply stays within its approved
  answers (rephrasing/translation is fine) — even if you also cite KB chunks for extra confidence.
- Set "needs_human_review" when you are unsure, or the reply meaningfully goes beyond canned answers.
- Your judgment is verified by the system: "auto_send" only takes effect with template evidence, and
  ONLY when every evidence entry carries a "quote" — a verbatim excerpt copied exactly from the search
  results backing your reply. The system checks quotes against what was actually retrieved; a missing
  or altered quote sends the reply to human review instead.`;

function toMetisHistory(history: MemoryMessage[]): MetisChatMessage[] {
  return history
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role, content: m.content }));
}

/**
 * 处置判定：Agent 的交付判断（disposition）保守方向恒采纳、激进方向须验证，
 * 不表态时回退证据规则。到这里 guard 已过（硬 gate 在前）。
 *
 * 判 0（自动发出）是三重门槛的交集：
 * 1. 每条证据都带 quote —— 原文摘录已在工具层通过"逐字在召回内容里"校验，能出现即已验证；
 * 2. 话术证据背书 —— auto_send 至少一条话术证据；不表态则须全为话术证据；
 * 3. Agent 未自降级（needs_human_review 恒判 2）。
 */
function deriveInputType(state: GateState): InputType {
  if (state.disposition === "needs_human_review") return 2;
  const fullyQuoted =
    state.evidence.length > 0 && state.evidence.every((e) => e.quote !== undefined);
  const templateBacked =
    state.disposition === "auto_send"
      ? state.evidence.some((e) => e.kind === "template")
      : state.evidence.every((e) => e.kind === "template");
  return fullyQuoted && templateBacked ? 0 : 2;
}

export function createCsAgent(opts: CsAgentOptions): CsAgent {
  return {
    async run(input) {
      const group = opts.groupConfig(input.groupId);
      const agentCfg = group.agent;
      const collector = createCollector();
      const tools = collectTools(agentCfg.tools, {
        groupId: input.groupId,
        templates: opts.templates,
        rag: opts.rag,
        collector,
        gate: { require_evidence: agentCfg.gate.require_evidence },
        embedClient: opts.embedClient,
        vision: opts.vision,
      });

      const systemPrompt = agentCfg.system_prompt_suffix
        ? `${BASE_SYSTEM_PROMPT}\n\nBusiness context:\n${agentCfg.system_prompt_suffix}`
        : BASE_SYSTEM_PROMPT;

      const model: ModelConfig = {
        provider: opts.llm.provider === "mock" ? "mock" : "openai",
        baseUrl: opts.llm.base_url,
        apiKey: opts.llm.api_key,
        model: agentCfg.model ?? opts.llm.model,
      };

      const taskLines = [
        input.originalMessage === input.query
          ? `User message: ${input.query}`
          : `User message: ${input.originalMessage}\n(English translation: ${input.query})`,
      ];
      if (input.languageCode) {
        taskLines.push(`Required reply language (client language_code): ${input.languageCode}`);
      }
      const task = taskLines.join("\n");

      const baseHistory = toMetisHistory(input.history ?? []);
      const usage: Usage = { prompt_tokens: 0, completion_tokens: 0 };
      const maxRetries = agentCfg.gate.max_retries;
      let retryHistory: MetisChatMessage[] = [];
      let lastReason = "unknown";

      for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
        if (attempt > 1) collector.resetRun();

        const runSpan = input.trace?.startSpan("agent_run", {
          attempt,
          group_id: input.groupId,
          tools: agentCfg.tools,
        });
        const bridge = createTraceBridge(input.trace);

        const result = await runAgentLoop(
          {
            model,
            modelClient: opts.modelClient,
            tools,
            systemPrompt,
            budget: { maxTurns: agentCfg.max_iterations },
          },
          task,
          {
            sessionId: `${input.conversationId}_a${attempt}`,
            autoApprove: true,
            history: [...baseHistory, ...retryHistory],
            onEvent: bridge.onEvent,
          },
        );
        usage.prompt_tokens += result.usage.prompt_tokens;
        usage.completion_tokens += result.usage.completion_tokens;

        if (result.status !== "ok") {
          lastReason = `run_${result.status}:${bridge.lastError() ?? "unknown"}`;
          runSpan?.end({ status: result.status }, { tokens: result.usage, error: lastReason });
          if (attempt <= maxRetries) {
            recordRetry(input.trace, attempt, lastReason);
            retryHistory = buildRetryHistory(
              retryHistory,
              result.output.kind === "text" ? result.output.text : null,
              "⚠️ Your previous run failed to finish (budget or model error). Be concise: search once, then submit_reply or escalate_to_human.",
            );
            continue;
          }
          break;
        }

        const verdict = await evaluateHardGate({
          groupId: input.groupId,
          query: input.query,
          state: collector.state,
          gate: agentCfg.gate,
          guard: group.components.guard ? opts.guard : null,
          languageCode: input.languageCode,
        });
        runSpan?.end(
          {
            gate_ok: verdict.ok,
            gate_reason: verdict.reason ?? null,
            submitted: collector.state.submitted,
            escalated: collector.state.escalated,
            evidence: collector.state.evidence,
            disposition: collector.state.disposition,
            tool_calls: collector.state.toolCalls,
          },
          { tokens: result.usage, error: verdict.ok ? undefined : verdict.reason },
        );

        if (verdict.ok) {
          if (collector.state.escalated) {
            return {
              outcome: "escalate",
              reply: null,
              evidence: [],
              matchedType: null,
              inputType: 1,
              attempts: attempt,
              usage,
              gateReason: `escalated:${collector.state.escalated.reason}`,
            };
          }
          const evidence = collector.state.evidence;
          const templateEvidence = evidence.find((e) => e.kind === "template");
          return {
            outcome: "reply",
            reply: verdict.finalReply ?? collector.state.reply,
            evidence,
            matchedType: templateEvidence?.id ?? null,
            inputType: deriveInputType(collector.state),
            attempts: attempt,
            usage,
          };
        }

        lastReason = verdict.reason ?? "gate_failed";
        if (attempt <= maxRetries) {
          recordRetry(input.trace, attempt, lastReason);
          retryHistory = buildRetryHistory(
            retryHistory,
            collector.state.reply,
            verdict.warning ?? "⚠️ Your previous attempt failed the quality gate. Try again.",
          );
        }
      }

      // 重试用尽仍不过硬 gate：兜底转人工
      return {
        outcome: "escalate",
        reply: null,
        evidence: [],
        matchedType: null,
        inputType: 1,
        attempts: maxRetries + 1,
        usage,
        gateReason: lastReason,
      };
    },
  };
}

/** gate 不过关：把上一轮产出 + UserWarning 注入下一轮历史（auto-role-gen 模式） */
function buildRetryHistory(
  prev: MetisChatMessage[],
  lastReply: string | null,
  warning: string,
): MetisChatMessage[] {
  return [
    ...prev,
    { role: "assistant", content: lastReply ?? "(run ended without a submitted reply)" },
    { role: "user", content: warning },
  ];
}

function recordRetry(trace: TraceHandle | undefined, attempt: number, reason: string): void {
  trace?.startSpan("gate_retry", { attempt, reason }).end({ injected_warning: true });
}

/** MetisEvent → trace span 桥接：tool_call/tool_result 配对为 kind=tool 的 span；error 事件留存供诊断 */
function createTraceBridge(trace: TraceHandle | undefined): {
  onEvent: (event: MetisEvent) => void;
  lastError: () => string | null;
} {
  const pending = new Map<string, SpanHandle>();
  let lastError: string | null = null;
  return {
    lastError: () => lastError,
    onEvent(event) {
      if (event.type === "error") {
        lastError = event.data.message;
      }
      if (!trace) return;
      if (event.type === "tool_call") {
        pending.set(event.data.call_id, trace.startSpan("tool", {
          name: event.data.name,
          args: event.data.args,
        }));
      } else if (event.type === "tool_result") {
        const span = pending.get(event.data.call_id);
        if (span) {
          pending.delete(event.data.call_id);
          span.end(
            { result: event.data.result, duration_ms: event.data.duration_ms },
            { error: event.data.is_error ? "tool_error" : undefined },
          );
        }
      }
    },
  };
}
