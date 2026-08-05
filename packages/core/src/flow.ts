import type {
  ThemisDeps,
  MemoryMessage,
  ReplyRequest,
  ReplyResponse,
  SpanKind,
  Usage,
  WireEventHandler,
} from "@themis/contracts";

/**
 * 外层控制流（v1.2 Agent 化，单次请求）：
 * intercept →（组开关）translate → memory 历史 → CS Agent 节点（内层工具循环 + 硬 gate 重试）→ finish
 *
 * 组件启停由 assets/{groupId}/config.yaml 驱动（deps.groupConfig 解析）。
 * 会话层（8s 合并、人工接管）由 fsm/conversation 在 channel 入口处包裹本函数；
 * evals runner 也直接驱动本函数。
 */
export async function runReply(
  deps: ThemisDeps,
  req: ReplyRequest,
  onEvent?: WireEventHandler,
): Promise<ReplyResponse> {
  const group = deps.groupConfig(req.group_id);
  const trace = deps.tracer.startTrace("reply", req.group_id, { message: req.message });
  const traceId = trace.traceId;
  const emit = (e: Parameters<WireEventHandler>[0]) => onEvent?.(e);
  const now = () => Date.now();

  emit({ type: "trace_start", trace_id: traceId, group_id: req.group_id, input: req.message, ts: now() });

  /** 包一层 span：trace-record 埋点 + NDJSON 事件双写 */
  async function step<T>(
    kind: SpanKind,
    input: unknown,
    fn: () => Promise<T>,
    tokensOf?: (output: T) => Usage | undefined,
  ): Promise<T> {
    const span = trace.startSpan(kind, input);
    const started = now();
    try {
      const output = await fn();
      span.end(output, { tokens: tokensOf?.(output) });
      emit({ type: "span", trace_id: traceId, kind, input, output, ms: now() - started, ts: now() });
      return output;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      span.end(undefined, { error: message });
      emit({ type: "span", trace_id: traceId, kind, input, ms: now() - started, error: message, ts: now() });
      throw err;
    }
  }

  const finish = (res: Omit<ReplyResponse, "trace_id">, abstained: boolean): ReplyResponse => {
    trace.end(res, { abstained });
    const full: ReplyResponse = { ...res, trace_id: traceId };
    emit({ type: "reply", trace_id: traceId, ...res, ts: now() });
    emit({ type: "done", trace_id: traceId, ts: now() });
    return full;
  };

  const transferHuman = async (reason: string): Promise<ReplyResponse> => {
    await step("fallback", { reason }, async () => ({ reason }));
    return finish({ input_type: 1, reply: null, matched_type: null }, true);
  };

  try {
    // 1. intercept：LLM 判断 + 黑白名单（组开关可关）
    if (group.components.intercept) {
      const intercepted = await step("intercept", { message: req.message }, () =>
        deps.intercept.check({ groupId: req.group_id, message: req.message }),
      );
      if (intercepted.action === "block") {
        return finish({ input_type: 1, reply: null, matched_type: null }, true);
      }
      if (intercepted.action === "to_human") {
        return transferHuman(intercepted.reason ?? "intercept_to_human");
      }
    }

    // 2. translate：对齐库内语言（英语话术库；组开关可关，省 token）
    let query = req.message;
    if (group.components.translate) {
      const translated = await step("translate", { text: req.message }, () =>
        deps.translator.toEnglish(req.message),
      );
      query = translated.text;
    }

    // 3. memory：统一会话历史注入 Agent
    await deps.memory.getOrCreate(req.group_id, req.conversation_id);
    const history = await deps.memory.getMessages(req.conversation_id, { limit: 20 });

    // 4. CS Agent 节点：内层工具循环，硬 gate 验收 + 重试都在节点内完成；
    //    agent_run / tool / gate_retry 明细 span 由节点直接挂到 trace
    const started = now();
    const result = await deps.csAgent.run({
      groupId: req.group_id,
      conversationId: req.conversation_id,
      query,
      originalMessage: req.message,
      languageCode: req.language_code,
      history,
      trace,
      onEvent,
    });
    emit({
      type: "span",
      trace_id: traceId,
      kind: "agent_run",
      input: { query },
      output: {
        outcome: result.outcome,
        attempts: result.attempts,
        evidence: result.evidence,
        gate_reason: result.gateReason ?? null,
      },
      ms: now() - started,
      ts: now(),
    });

    // 5. memory 追加：user 原文恒记；有最终回复才记 assistant
    const memoryAppend: MemoryMessage[] = [{ role: "user", content: req.message, ts: now() }];
    if (result.outcome === "reply" && result.reply !== null) {
      memoryAppend.push({ role: "assistant", content: result.reply, ts: now() });
    }
    await deps.memory.append(req.conversation_id, memoryAppend);

    // 6. finish：转人工（弃答/gate 重试用尽）或按证据类型回复
    if (result.outcome === "escalate") {
      return transferHuman(result.gateReason ?? "gate_failed");
    }
    return finish(
      { input_type: result.inputType, reply: result.reply, matched_type: result.matchedType },
      false,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    emit({ type: "error", trace_id: traceId, message, ts: now() });
    trace.end(undefined, { abstained: true, error: message });
    // 故障兜底：宁可转人工，绝不裸抛给用户
    return { input_type: 1, reply: null, matched_type: null, trace_id: traceId };
  }
}
