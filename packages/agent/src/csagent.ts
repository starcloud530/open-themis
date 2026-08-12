import type {
  CsAgent,
  CsAgentResult,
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
  /** Vision captioner for image2text tool; omit when vision is disabled */
  vision?: VisionClient | null;
}

const PHASE1_SYSTEM_PROMPT = `You are a customer service agent in Phase 1 (evidence gathering).

Rules:
- Search the template library (and KB when appropriate) for usable canned answers.
- You MUST end this phase by calling submit_evidence exactly once successfully.
- Do NOT call submit_reply in this phase (it is not available).
- When you have usable text from search results: found=true and copy verbatim contiguous substrings into evidence quotes.
- When nothing usable exists after searching: found=false with evidence=[].
- Never invent quotes. Never end with plain text without submit_evidence.`;

const PHASE2_SYSTEM_PROMPT = `You are a customer service agent in Phase 2 (reply).

Rules:
- Evidence is already locked from Phase 1. Do NOT search again.
- Ground your reply only in the submitted evidence. Never invent facts beyond it.
- You MUST end by calling submit_reply (or escalate_to_human when configured and necessary).
- Reply in the user's language.
- Delivery judgment (submit_reply disposition): auto_send only when a template fully covers the question and quotes are verbatim; otherwise needs_human_review.`;

function toMetisHistory(history: MemoryMessage[]): MetisChatMessage[] {
  return history
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role, content: m.content }));
}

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
      const maxTurnsTotal = agentCfg.max_iterations;

      for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
        if (attempt > 1) collector.resetRun();

        const runSpan = input.trace?.startSpan("agent_run", {
          attempt,
          group_id: input.groupId,
          tools: agentCfg.tools,
        });
        const bridge = createTraceBridge(input.trace);

        const phase1Prompt = agentCfg.system_prompt_suffix
          ? `${PHASE1_SYSTEM_PROMPT}\n\nBusiness context:\n${agentCfg.system_prompt_suffix}`
          : PHASE1_SYSTEM_PROMPT;

        const phase1Tools = collectTools(agentCfg.tools, {
          groupId: input.groupId,
          templates: opts.templates,
          rag: opts.rag,
          collector,
          gate: { require_evidence: agentCfg.gate.require_evidence },
          vision: opts.vision,
        }, { phase: "evidence" });

        const phase1 = await runAgentLoop(
          {
            model,
            modelClient: opts.modelClient,
            tools: phase1Tools,
            systemPrompt: phase1Prompt,
            budget: { maxTurns: maxTurnsTotal },
            requiredExitTool: "submit_evidence",
            defaultToolChoice: "auto",
            defaultParallelToolCalls: true,
          },
          task,
          {
            sessionId: `${input.conversationId}_a${attempt}_p1`,
            autoApprove: true,
            history: [...baseHistory, ...retryHistory],
            onEvent: bridge.onEvent,
          },
        );
        usage.prompt_tokens += phase1.usage.prompt_tokens;
        usage.completion_tokens += phase1.usage.completion_tokens;

        if (phase1.status !== "ok") {
          lastReason = `run_${phase1.status}:${bridge.lastError() ?? "unknown"}`;
          runSpan?.end({ status: phase1.status, phase: 1 }, { tokens: phase1.usage, error: lastReason });
          if (attempt <= maxRetries) {
            recordRetry(input.trace, attempt, lastReason);
            retryHistory = buildRetryHistory(
              retryHistory,
              phase1.output.kind === "text" ? phase1.output.text : null,
              "⚠️ Previous run failed. Search once, then submit_evidence.",
            );
            continue;
          }
          break;
        }

        if (collector.noEvidence) {
          runSpan?.end(
            { gate_ok: true, no_evidence: true, tool_calls: collector.state.toolCalls },
            { tokens: phase1.usage },
          );
          return {
            outcome: "escalate",
            reply: null,
            evidence: [],
            matchedType: null,
            inputType: 1,
            attempts: attempt,
            usage,
            gateReason: "no_evidence_found",
          };
        }

        if (!collector.evidenceAccepted) {
          lastReason = "phase1_no_evidence_submit";
          runSpan?.end({ gate_ok: false, gate_reason: lastReason }, { tokens: phase1.usage, error: lastReason });
          if (attempt <= maxRetries) {
            recordRetry(input.trace, attempt, lastReason);
            retryHistory = buildRetryHistory(retryHistory, null, "⚠️ You must call submit_evidence successfully.");
            continue;
          }
          break;
        }

        const turnsLeft = maxTurnsTotal - phase1.turnsUsed;
        if (turnsLeft <= 0) {
          lastReason = "shared_max_iterations_exhausted";
          runSpan?.end(
            { gate_ok: false, gate_reason: lastReason, phase1_turns: phase1.turnsUsed },
            { tokens: phase1.usage, error: lastReason },
          );
          if (attempt <= maxRetries) {
            recordRetry(input.trace, attempt, lastReason);
            retryHistory = buildRetryHistory(
              retryHistory,
              null,
              "⚠️ Shared tool-iteration budget exhausted before reply. Be more concise: search then submit_evidence sooner.",
            );
            continue;
          }
          break;
        }

        const phase2Tools = collectTools(agentCfg.tools, {
          groupId: input.groupId,
          templates: opts.templates,
          rag: opts.rag,
          collector,
          gate: { require_evidence: agentCfg.gate.require_evidence },
          vision: opts.vision,
        }, { phase: "reply" });

        const phase2History = phase1.messages.filter((m) => m.role !== "system");
        const phase2 = await runAgentLoop(
          {
            model,
            modelClient: opts.modelClient,
            tools: phase2Tools,
            systemPrompt: PHASE2_SYSTEM_PROMPT,
            budget: { maxTurns: turnsLeft },
            requiredExitTool: "submit_reply",
            defaultToolChoice: "auto",
            defaultParallelToolCalls: false,
          },
          "Evidence is locked. Based only on the submitted evidence, call submit_reply (or escalate_to_human if configured and needed).",
          {
            sessionId: `${input.conversationId}_a${attempt}_p2`,
            autoApprove: true,
            history: phase2History,
            onEvent: bridge.onEvent,
          },
        );
        usage.prompt_tokens += phase2.usage.prompt_tokens;
        usage.completion_tokens += phase2.usage.completion_tokens;

        if (phase2.status !== "ok") {
          lastReason = `run_${phase2.status}:${bridge.lastError() ?? "unknown"}`;
          runSpan?.end({ status: phase2.status, phase: 2 }, { tokens: phase2.usage, error: lastReason });
          if (attempt <= maxRetries) {
            recordRetry(input.trace, attempt, lastReason);
            retryHistory = buildRetryHistory(
              retryHistory,
              phase2.output.kind === "text" ? phase2.output.text : null,
              "⚠️ Previous reply phase failed. Call submit_reply based on locked evidence.",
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
            turns_phase1: phase1.turnsUsed,
            turns_phase2: phase2.turnsUsed,
          },
          { tokens: { prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens }, error: verdict.ok ? undefined : verdict.reason },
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
