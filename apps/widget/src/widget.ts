import type { WidgetInitOptions } from "./transport";
import {
  sendMessage,
  formatReplyContent,
  genId,
  genConversationId,
} from "./transport";
import { WidgetUi } from "./ui";

let mounted = false;

function mount(options: WidgetInitOptions): void {
  if (mounted) {
    console.warn("[ThemisWidget] 已初始化，忽略重复调用");
    return;
  }
  mounted = true;

  const apiBase = options.apiBase.replace(/\/$/, "");
  const groupId = options.groupId;
  let conversationId = options.conversationId ?? genConversationId();

  const host = document.createElement("div");
  host.id = "themis-widget-root";
  document.body.appendChild(host);

  const ui = new WidgetUi(
    host,
    {
      primaryColor: options.primaryColor ?? "#4f46e5",
      title: options.title ?? "在线客服",
    },
    (text) => void handleSend(text),
  );

  ui.appendMessage({
    id: genId(),
    role: "assistant",
    content: "您好！我是 AI 客服助手，有什么可以帮您？",
    ts: Date.now(),
  });

  async function handleSend(text: string) {
    ui.appendMessage({ id: genId(), role: "user", content: text, ts: Date.now() });
    ui.setThinking("思考中…", true);

    try {
      const response = await sendMessage(
        apiBase,
        {
          group_id: groupId,
          conversation_id: conversationId,
          message: text,
          ts: Date.now(),
        },
        {
          onThinking: (label) => ui.setThinking(label, true),
          onReply: () => {
            /* 最终展示统一在 stream 结束后处理，避免重复 */
          },
          onError: (msg) => {
            ui.setThinking("", false);
            ui.appendMessage({ id: genId(), role: "system", content: `错误：${msg}`, ts: Date.now() });
          },
        },
      );

      ui.setThinking("", false);
      const { content, hint } = formatReplyContent(response);
      if (hint) {
        ui.appendHint(content, hint);
      } else {
        ui.appendMessage({
          id: genId(),
          role: "assistant",
          content,
          inputType: response.input_type,
          ts: Date.now(),
        });
      }
    } catch (err) {
      ui.setThinking("", false);
      const msg = err instanceof Error ? err.message : "发送失败";
      ui.appendMessage({ id: genId(), role: "system", content: msg, ts: Date.now() });
    }
  }
}

/** 全局 API —— 宿主页面通过 script 标签引入后调用 */
export const ThemisWidget = { init: mount };

// IIFE 构建时挂到 window
declare global {
  interface Window {
    ThemisWidget: { init: typeof mount };
  }
}

if (typeof window !== "undefined") {
  window.ThemisWidget = ThemisWidget;
}

export { mount as init };
