import type { ChatMessage } from "./types.js";

const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function estimateMessagesTokens(messages: ChatMessage[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content) + 4, 0);
}

export interface ContextWindow {
  messages: ChatMessage[];
  maxTokens: number;
}

export function buildContextStats(messages: ChatMessage[], maxTokens: number) {
  const used = estimateMessagesTokens(messages);
  return {
    used_tokens: used,
    max_tokens: maxTokens,
    breakdown: {
      messages: used,
    },
  };
}

/** 达到 90% 时拒绝大额工具结果回填。 */
export function shouldRejectLargeResult(messages: ChatMessage[], maxTokens: number, resultSize: number): boolean {
  const used = estimateMessagesTokens(messages);
  const projected = used + estimateTokens(String(resultSize));
  return projected > maxTokens * 0.9;
}
