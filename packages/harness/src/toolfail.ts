/**
 * 工具回包协议（参考 storychat harness/toolfail）：
 * - OK：执行成功，data 为结果
 * - REJECTED：业务校验不通过，模型应按 message 修正参数后重试
 * - FAIL：内部错误，模型应换路（重试同一参数无意义）
 * 统一结构化对象（metis 会 JSON 序列化回给模型），业务校验不抛 error。
 */

export interface ToolOk<T = unknown> {
  status: "OK";
  data: T;
  hint?: string;
}

export interface ToolRejected {
  status: "REJECTED";
  message: string;
}

export interface ToolFail {
  status: "FAIL";
  message: string;
}

export function ok<T>(data: T, hint?: string): ToolOk<T> {
  return hint === undefined ? { status: "OK", data } : { status: "OK", data, hint };
}

export function rejected(message: string): ToolRejected {
  return { status: "REJECTED", message };
}

export function fail(message: string): ToolFail {
  return { status: "FAIL", message };
}
