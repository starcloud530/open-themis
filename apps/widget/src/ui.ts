import type { InputType } from "@themis/contracts";
import type { ChatMessage } from "./transport";

export type WidgetUiOptions = {
  primaryColor: string;
  title: string;
};

export class WidgetUi {
  private shadow: ShadowRoot;
  private panel: HTMLElement;
  private messagesEl: HTMLElement;
  private inputEl: HTMLTextAreaElement;
  private sendBtn: HTMLButtonElement;
  private thinkingEl: HTMLElement;
  private open = false;
  private onSend: (text: string) => void;

  constructor(host: HTMLElement, options: WidgetUiOptions, onSend: (text: string) => void) {
    this.onSend = onSend;
    this.shadow = host.attachShadow({ mode: "open" });
    this.shadow.innerHTML = this.template(options);
    this.panel = this.shadow.querySelector(".panel")!;
    this.messagesEl = this.shadow.querySelector(".messages")!;
    this.inputEl = this.shadow.querySelector(".input") as HTMLTextAreaElement;
    this.sendBtn = this.shadow.querySelector(".send-btn") as HTMLButtonElement;
    this.thinkingEl = this.shadow.querySelector(".thinking")!;

    this.shadow.querySelector(".bubble")!.addEventListener("click", () => this.toggle());
    this.shadow.querySelector(".close-btn")!.addEventListener("click", () => this.toggle(false));
    this.sendBtn.addEventListener("click", () => this.handleSend());
    this.inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this.handleSend();
      }
    });
  }

  private template({ primaryColor, title }: WidgetUiOptions): string {
    return `
<style>
  :host, * { box-sizing: border-box; margin: 0; padding: 0; }
  .root {
    position: fixed; right: 20px; bottom: 20px; z-index: 2147483646;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    font-size: 14px; line-height: 1.5; color: #18181b;
  }
  .bubble {
    width: 56px; height: 56px; border-radius: 50%;
    background: ${primaryColor}; color: #fff;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,.18);
    transition: transform .2s;
  }
  .bubble:hover { transform: scale(1.05); }
  .bubble svg { width: 28px; height: 28px; }
  .panel {
    display: none; position: absolute; right: 0; bottom: 68px;
    width: 380px; max-width: calc(100vw - 40px); height: 520px; max-height: calc(100vh - 100px);
    background: #fff; border-radius: 16px;
    box-shadow: 0 16px 48px rgba(0,0,0,.16);
    flex-direction: column; overflow: hidden;
    border: 1px solid #e4e4e7;
  }
  .panel.open { display: flex; animation: slideUp .25s ease; }
  @keyframes slideUp {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .header {
    padding: 14px 16px; background: ${primaryColor}; color: #fff;
    display: flex; align-items: center; justify-content: space-between;
  }
  .header h3 { font-size: 15px; font-weight: 600; }
  .close-btn {
    background: rgba(255,255,255,.2); border: none; color: #fff;
    width: 28px; height: 28px; border-radius: 8px; cursor: pointer; font-size: 16px;
  }
  .messages {
    flex: 1; overflow-y: auto; padding: 16px;
    display: flex; flex-direction: column; gap: 12px; background: #fafafa;
  }
  .msg { max-width: 85%; padding: 10px 14px; border-radius: 14px; word-break: break-word; }
  .msg.user {
    align-self: flex-end; background: ${primaryColor}; color: #fff;
    border-bottom-right-radius: 4px;
  }
  .msg.assistant {
    align-self: flex-start; background: #fff; border: 1px solid #e4e4e7;
    border-bottom-left-radius: 4px;
  }
  .msg.system { align-self: center; font-size: 12px; color: #71717a; background: transparent; padding: 4px; }
  .msg-hint { font-size: 11px; color: #eab308; margin-top: 6px; font-weight: 500; }
  .msg-badge {
    display: inline-block; font-size: 10px; padding: 1px 6px; border-radius: 4px;
    margin-bottom: 4px; font-weight: 600;
  }
  .badge-auto { background: #dcfce7; color: #166534; }
  .badge-human { background: #fee2e2; color: #991b1b; }
  .badge-suggest { background: #fef9c3; color: #854d0e; }
  .thinking {
    padding: 0 16px 8px; font-size: 12px; color: #71717a;
    display: none; align-items: center; gap: 6px;
  }
  .thinking.show { display: flex; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: ${primaryColor};
    animation: pulse 1.2s infinite; }
  .dot:nth-child(2) { animation-delay: .2s; }
  .dot:nth-child(3) { animation-delay: .4s; }
  @keyframes pulse { 0%,80%,100%{opacity:.3} 40%{opacity:1} }
  .footer {
    padding: 12px; border-top: 1px solid #e4e4e7; background: #fff;
    display: flex; gap: 8px; align-items: flex-end;
  }
  .input {
    flex: 1; resize: none; border: 1px solid #e4e4e7; border-radius: 10px;
    padding: 10px 12px; font-size: 14px; font-family: inherit;
    outline: none; max-height: 100px; min-height: 40px;
  }
  .input:focus { border-color: ${primaryColor}; box-shadow: 0 0 0 2px ${primaryColor}33; }
  .send-btn {
    background: ${primaryColor}; color: #fff; border: none;
    width: 40px; height: 40px; border-radius: 10px; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
  }
  .send-btn:disabled { opacity: .5; cursor: not-allowed; }
</style>
<div class="root">
  <div class="panel">
    <div class="header">
      <h3>${title}</h3>
      <button class="close-btn" aria-label="关闭">×</button>
    </div>
    <div class="messages"></div>
    <div class="thinking">
      <span class="dot"></span><span class="dot"></span><span class="dot"></span>
      <span class="thinking-text">思考中…</span>
    </div>
    <div class="footer">
      <textarea class="input" rows="1" placeholder="输入消息，Enter 发送"></textarea>
      <button class="send-btn" aria-label="发送">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>
        </svg>
      </button>
    </div>
  </div>
  <div class="bubble" aria-label="打开客服">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
    </svg>
  </div>
</div>`;
  }

  toggle(force?: boolean) {
    this.open = force ?? !this.open;
    this.panel.classList.toggle("open", this.open);
  }

  private handleSend() {
    const text = this.inputEl.value.trim();
    if (!text) return;
    this.inputEl.value = "";
    this.onSend(text);
  }

  appendMessage(msg: ChatMessage) {
    const el = document.createElement("div");
    el.className = `msg ${msg.role}`;

    if (msg.role === "assistant" && msg.inputType !== undefined) {
      const badge = document.createElement("div");
      badge.className = `msg-badge ${inputTypeBadgeClass(msg.inputType)}`;
      badge.textContent = inputTypeLabel(msg.inputType);
      el.appendChild(badge);
    }

    const text = document.createElement("div");
    text.textContent = msg.content;
    el.appendChild(text);

    this.messagesEl.appendChild(el);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  appendHint(content: string, hint: string) {
    const el = document.createElement("div");
    el.className = "msg assistant";
    el.innerHTML = `<div>${escapeHtml(content)}</div><div class="msg-hint">${escapeHtml(hint)}</div>`;
    this.messagesEl.appendChild(el);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  setThinking(text: string, show: boolean) {
    this.thinkingEl.classList.toggle("show", show);
    const label = this.thinkingEl.querySelector(".thinking-text");
    if (label) label.textContent = text;
    this.sendBtn.disabled = show;
    this.inputEl.disabled = show;
  }
}

function inputTypeLabel(t: InputType): string {
  if (t === 0) return "自动回复";
  if (t === 1) return "转人工";
  return "AI 建议";
}

function inputTypeBadgeClass(t: InputType): string {
  if (t === 0) return "badge-auto";
  if (t === 1) return "badge-human";
  return "badge-suggest";
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
