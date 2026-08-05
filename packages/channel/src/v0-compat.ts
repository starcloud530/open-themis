import { z } from "zod";
import type { ReplyRequest } from "@themis/contracts";

const v0TextPart = z.object({ type: z.literal("text"), text: z.string() });
const v0ImagePart = z.object({
  type: z.literal("image_url"),
  image_url: z.object({ url: z.string() }),
});
const v0FilePart = z.object({
  type: z.literal("input_file"),
  file: z
    .object({
      file_data: z.string().optional(),
      file_url: z.string().optional(),
      file_id: z.string().optional(),
      filename: z.string().optional(),
    })
    .optional(),
});

export const v0CustomerServiceRequestSchema = z.object({
  input: z.array(z.union([v0TextPart, v0ImagePart, v0FilePart])).min(1),
  language_code: z.string().optional(),
  group_id: z.string().min(1),
  user_id: z.string().min(1),
  pkg: z.string().optional(),
});

export type V0CustomerServiceRequest = z.infer<typeof v0CustomerServiceRequestSchema>;

/** 多模态 input 压成单条 message（图片/文件先占位，后续可接 multi-processor） */
export function flattenV0Input(
  input: V0CustomerServiceRequest["input"],
): { message: string; hadImage: boolean } {
  const parts: string[] = [];
  let hadImage = false;
  for (const item of input) {
    if (item.type === "text" && item.text.trim()) {
      parts.push(item.text.trim());
    } else if (item.type === "image_url") {
      hadImage = true;
      parts.push(`[Image: ${item.image_url.url}]`);
    } else if (item.type === "input_file") {
      const label = item.file?.filename ?? item.file?.file_id ?? "attachment";
      parts.push(`[File: ${label}]`);
    }
  }
  return { message: parts.join("\n"), hadImage };
}

/** v0.0 请求 → 内部 runReply 契约；会话键用 user_id（v0 无 conversation_id） */
export function v0ToReplyRequest(body: V0CustomerServiceRequest): ReplyRequest {
  const { message } = flattenV0Input(body.input);
  return {
    group_id: body.group_id,
    conversation_id: body.user_id,
    message,
    user_id: body.user_id,
    language_code: body.language_code,
    ts: Date.now(),
  };
}
