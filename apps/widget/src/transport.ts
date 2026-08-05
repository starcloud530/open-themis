import type { InputType, ReplyRequest, ReplyResponse, WireEvent } from "@themis/contracts";

export type WidgetInitOptions = {
  apiBase: string;
  groupId: string;
  conversationId?: string;
  /** 主题色，默认 indigo */
  primaryColor?: string;
  /** 面板标题 */
  title?: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  inputType?: InputType;
  ts: number;
};

export type TransportCallbacks = {
  onThinking: (text: string) => void;
  onReply: (response: ReplyResponse) => void;
  onError: (message: string) => void;
};

const SPAN_LABELS: Record<string, string> = {
  intercept: "预处理中…",
  translate: "翻译中…",
  router: "意图识别中…",
  recall: "检索知识库…",
  gate: "可答性判断…",
  generate: "生成回复中…",
  guard: "安全审核中…",
  fallback: "降级处理中…",
};

export function spanKindToLabel(kind: string): string {
  return SPAN_LABELS[kind] ?? "思考中…";
}

/** 解析 SSE 文本块 */
export function parseSseBlock(block: string): { event: string; data: string } | null {
  let event = "message";
  let data = "";
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data += line.slice(5).trim();
  }
  if (!data) return null;
  return { event, data };
}

/** POST /v1/reply/stream SSE，失败降级 POST /v1/reply */
export async function sendMessage(
  apiBase: string,
  request: ReplyRequest,
  callbacks: TransportCallbacks,
): Promise<ReplyResponse> {
  try {
    return await sendViaSse(apiBase, request, callbacks);
  } catch {
    callbacks.onThinking("连接降级，等待回复…");
    return sendViaJson(apiBase, request);
  }
}

async function sendViaSse(
  apiBase: string,
  request: ReplyRequest,
  callbacks: TransportCallbacks,
): Promise<ReplyResponse> {
  const res = await fetch(`${apiBase.replace(/\/$/, "")}/v1/reply/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!res.ok || !res.body) {
    throw new Error(`SSE failed: ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: ReplyResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      const parsed = parseSseBlock(part.trim());
      if (!parsed) continue;

      if (parsed.event === "result") {
        finalResult = JSON.parse(parsed.data) as ReplyResponse;
        continue;
      }

      let event: WireEvent;
      try {
        event = JSON.parse(parsed.data) as WireEvent;
      } catch {
        continue;
      }

      if (event.type === "span") {
        callbacks.onThinking(spanKindToLabel(event.kind));
      } else if (event.type === "reply") {
        callbacks.onReply({
          input_type: event.input_type,
          reply: event.reply,
          matched_type: event.matched_type,
          trace_id: event.trace_id,
        });
      } else if (event.type === "error") {
        callbacks.onError(event.message);
      }
    }
  }

  if (!finalResult) throw new Error("SSE stream ended without result");
  return finalResult;
}

async function sendViaJson(apiBase: string, request: ReplyRequest): Promise<ReplyResponse> {
  const res = await fetch(`${apiBase.replace(/\/$/, "")}/v1/reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!res.ok) throw new Error(`API failed: ${res.status}`);
  return res.json() as Promise<ReplyResponse>;
}

/** 根据 input_type 格式化展示文案 */
export function formatReplyContent(response: ReplyResponse): { content: string; hint?: string } {
  if (response.input_type === 1) {
    return { content: "已为您转接人工客服，请稍候。" };
  }
  if (response.input_type === 2) {
    return {
      content: response.reply ?? "—",
      hint: "人工客服稍后跟进",
    };
  }
  return { content: response.reply ?? "—" };
}

export function genId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function genConversationId(): string {
  return `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
