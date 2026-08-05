import type { ReplyResponse } from "@themis/contracts";

/** v0.0 / 对外 API 统一信封：HTTP 恒 200，用 code 区分成败 */
export interface ApiEnvelope<T> {
  code: number;
  msg: string;
  data: T;
}

export function apiOk<T>(data: T): ApiEnvelope<T> {
  return { code: 0, msg: "success", data };
}

export function apiFail(msg: string): ApiEnvelope<Record<string, never>> {
  return { code: -1, msg, data: {} };
}

/** Themis 内部 ReplyResponse → /api/v1/reply 的 data 字段 */
export function toReplyApiData(res: ReplyResponse) {
  return {
    input_type: res.input_type,
    trace_id: res.trace_id,
    reply: res.reply,
    matched_type: res.matched_type,
  };
}

/** Themis 内部 ReplyResponse → v0.0 customer_service/responses 的 data 字段 */
export function toV0ResponseData(res: ReplyResponse) {
  return {
    input_id: res.trace_id,
    input_type: res.input_type,
    response: res.reply ?? "",
  };
}
