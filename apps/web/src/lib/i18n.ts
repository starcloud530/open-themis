export type Locale = "en" | "zh";

export const LOCALE_STORAGE_KEY = "themis.locale";
export const DEFAULT_LOCALE: Locale = "en";

export type MessageKey =
  | "shell.subtitle"
  | "shell.businessLine"
  | "shell.toggleTheme"
  | "nav.group.knowledge"
  | "nav.group.development"
  | "nav.group.operations"
  | "nav.kb"
  | "nav.playground"
  | "nav.evals"
  | "nav.observability"
  | "nav.sessions"
  | "nav.settings"
  | "settings.title"
  | "settings.description"
  | "settings.tab.connection"
  | "settings.tab.policy"
  | "settings.connection.title"
  | "settings.connection.description"
  | "settings.connection.apiBase"
  | "settings.connection.dataMode"
  | "settings.connection.mock"
  | "settings.connection.realApi"
  | "settings.connection.health"
  | "settings.connection.healthChecking"
  | "settings.connection.healthOk"
  | "settings.connection.healthFail"
  | "settings.switchApi.title"
  | "settings.switchApi.hint"
  | "policy.components.title"
  | "policy.components.description"
  | "policy.components.translate"
  | "policy.components.intercept"
  | "policy.components.guard"
  | "policy.agent.title"
  | "policy.agent.description"
  | "policy.intercept.title"
  | "policy.intercept.description"
  | "policy.guard.title"
  | "policy.guard.description"
  | "policy.guard.blacklistLabel"
  | "policy.reload"
  | "policy.save"
  | "policy.savedToast"
  | "policy.updatedAt"
  | "validation.max_retries.integer"
  | "validation.max_retries.min"
  | "validation.form"
  | "validation.api";

type Messages = Record<MessageKey, string>;

export const messages: Record<Locale, Messages> = {
  en: {
    "shell.subtitle": "Playground / Ops preview",
    "shell.businessLine": "Business line",
    "shell.toggleTheme": "Toggle theme",
    "nav.group.knowledge": "Knowledge",
    "nav.group.development": "Development",
    "nav.group.operations": "Operations",
    "nav.kb": "Knowledge base",
    "nav.playground": "Playground",
    "nav.evals": "Eval dashboard",
    "nav.observability": "Observability",
    "nav.sessions": "Sessions",
    "nav.settings": "Settings",
    "settings.title": "Settings",
    "settings.description":
      "{groupLabel} ({groupId}) — Playground / Ops console preview: connection & group policy",
    "settings.tab.connection": "Connection",
    "settings.tab.policy": "Group policy",
    "settings.connection.title": "API connection",
    "settings.connection.description":
      "On LAN access, uses current host :8080; for local dev set NEXT_PUBLIC_THEMIS_API",
    "settings.connection.apiBase": "Backend URL",
    "settings.connection.dataMode": "Data mode",
    "settings.connection.mock": "Mock (default)",
    "settings.connection.realApi": "Live API",
    "settings.connection.health": "Health check",
    "settings.connection.healthChecking": "Checking…",
    "settings.connection.healthOk": "Healthy",
    "settings.connection.healthFail": "Unavailable",
    "settings.switchApi.title": "Switch to live API",
    "settings.switchApi.hint": "Set in .env.local:",
    "policy.components.title": "Component toggles",
    "policy.components.description": "components.* — disabled steps are skipped in the outer pipeline",
    "policy.components.translate": "Translation component",
    "policy.components.intercept": "Intercept component",
    "policy.components.guard": "Output guard",
    "policy.agent.title": "Agent",
    "policy.agent.description": "system_prompt_suffix and hard gate",
    "policy.intercept.title": "Intercept",
    "policy.intercept.description": "One rule per line; blank lines ignored",
    "policy.guard.title": "Guard",
    "policy.guard.description": "Output commitment ban and blacklist",
    "policy.guard.blacklistLabel": "guard.blacklist (one per line)",
    "policy.reload": "Reload",
    "policy.save": "Save group policy",
    "policy.savedToast": "Group policy saved",
    "policy.updatedAt": "Updated at {time}",
    "validation.max_retries.integer": "Must be a whole number",
    "validation.max_retries.min": "Must be 0 or greater",
    "validation.form": "Fix the highlighted fields before saving",
    "validation.api": "Server rejected the configuration — check field errors",
  },
  zh: {
    "shell.subtitle": "Playground / Ops 预览",
    "shell.businessLine": "业务线",
    "shell.toggleTheme": "切换主题",
    "nav.group.knowledge": "知识",
    "nav.group.development": "开发",
    "nav.group.operations": "运营",
    "nav.kb": "知识库",
    "nav.playground": "Playground",
    "nav.evals": "评测看板",
    "nav.observability": "可观测性",
    "nav.sessions": "会话",
    "nav.settings": "设置",
    "settings.title": "设置",
    "settings.description":
      "{groupLabel}（{groupId}）— Playground / Ops 控制台预览：连接与组策略",
    "settings.tab.connection": "连接",
    "settings.tab.policy": "组策略",
    "settings.connection.title": "API 连接",
    "settings.connection.description":
      "局域网访问时自动使用当前主机 :8080；本机开发可用 NEXT_PUBLIC_THEMIS_API",
    "settings.connection.apiBase": "实际后端地址",
    "settings.connection.dataMode": "数据模式",
    "settings.connection.mock": "Mock（默认）",
    "settings.connection.realApi": "真实 API",
    "settings.connection.health": "健康检查",
    "settings.connection.healthChecking": "检测中…",
    "settings.connection.healthOk": "正常",
    "settings.connection.healthFail": "不可用",
    "settings.switchApi.title": "切换真实 API",
    "settings.switchApi.hint": "在 .env.local 中设置：",
    "policy.components.title": "组件开关",
    "policy.components.description": "components.* — 关闭后外层流水线会跳过该步骤",
    "policy.components.translate": "翻译组件",
    "policy.components.intercept": "拦截组件",
    "policy.components.guard": "输出护栏",
    "policy.agent.title": "Agent",
    "policy.agent.description": "system_prompt_suffix 与 hard gate",
    "policy.intercept.title": "Intercept",
    "policy.intercept.description": "每行一条规则；空行忽略",
    "policy.guard.title": "Guard",
    "policy.guard.description": "输出承诺禁令与黑名单",
    "policy.guard.blacklistLabel": "guard.blacklist（每行一条）",
    "policy.reload": "重新加载",
    "policy.save": "保存组策略",
    "policy.savedToast": "组策略已保存",
    "policy.updatedAt": "更新于 {time}",
    "validation.max_retries.integer": "必须是整数",
    "validation.max_retries.min": "必须 ≥ 0",
    "validation.form": "请先修正标红的字段",
    "validation.api": "服务端拒绝了配置，请检查字段错误",
  },
};

export function getStoredLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
  return saved === "zh" ? "zh" : DEFAULT_LOCALE;
}

export function formatMessage(
  locale: Locale,
  key: MessageKey,
  vars?: Record<string, string>,
): string {
  const template = messages[locale][key] ?? messages.en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? `{${name}}`);
}
