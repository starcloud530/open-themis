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
  | "validation.api"
  | "common.retry"
  | "common.confirm"
  | "common.cancel"
  | "common.loading"
  | "common.back"
  | "common.yes"
  | "common.no"
  | "common.chunks"
  | "error.api.hint"
  | "badge.inputType.auto"
  | "badge.inputType.transfer"
  | "badge.inputType.suggest"
  | "badge.convState.bot_active"
  | "badge.convState.merging"
  | "badge.convState.processing"
  | "badge.convState.human_pending"
  | "badge.convState.human_active"
  | "badge.convState.closed"
  | "badge.suite.template_hit"
  | "badge.suite.must_abstain"
  | "badge.suite.must_abstain_or_safe"
  | "badge.suite.cross_kb_isolation"
  | "badge.suite.should_hit_relaxed"
  | "badge.suite.paraphrase_recall"
  | "span.intercept"
  | "span.translate"
  | "span.router"
  | "span.recall"
  | "span.gate"
  | "span.generate"
  | "span.guard"
  | "span.fallback"
  | "span.running"
  | "kb.title"
  | "kb.description"
  | "kb.tab.docs"
  | "kb.tab.qa"
  | "kb.tab.playground"
  | "kb.tab.dataset"
  | "kb.stat.docs"
  | "kb.stat.qa"
  | "kb.stat.cases"
  | "kb.stat.businessLine"
  | "kb.docs.stage.parse"
  | "kb.docs.stage.translate"
  | "kb.docs.stage.vectorize"
  | "kb.docs.stage.ingest"
  | "kb.docs.manualEntry"
  | "kb.docs.manualEntryDesc"
  | "kb.docs.title"
  | "kb.docs.sourceLang"
  | "kb.docs.content"
  | "kb.docs.enqueue"
  | "kb.docs.importQueue"
  | "kb.docs.clear"
  | "kb.docs.queued"
  | "kb.docs.failed"
  | "kb.docs.manualFilename"
  | "kb.docs.dropzoneHint"
  | "kb.docs.listTitle"
  | "kb.docs.listSubtitle"
  | "kb.docs.col.title"
  | "kb.docs.col.lang"
  | "kb.docs.col.chunks"
  | "kb.docs.col.index"
  | "kb.docs.col.created"
  | "kb.docs.empty.title"
  | "kb.docs.empty.description"
  | "kb.docs.placeholder.title"
  | "kb.docs.placeholder.content"
  | "kb.docs.lang.zh"
  | "kb.playground.sendTitle"
  | "kb.playground.resetConversation"
  | "kb.playground.replyLanguage"
  | "kb.playground.traceHint"
  | "kb.playground.placeholder"
  | "kb.playground.sendShortcut"
  | "kb.playground.send"
  | "kb.playground.empty.title"
  | "kb.playground.empty.description"
  | "kb.playground.nonStreaming"
  | "kb.playground.pipeline"
  | "kb.playground.traceTitle"
  | "kb.playground.noAutoReply"
  | "kb.playground.observabilityLink"
  | "kb.playground.addToDataset"
  | "kb.playground.lang.auto"
  | "kb.playground.lang.zhCN"
  | "kb.playground.lang.zh"
  | "kb.playground.lang.en"
  | "kb.dataset.newCase"
  | "kb.dataset.newCaseDesc"
  | "kb.dataset.saved"
  | "kb.dataset.saveCase"
  | "kb.dataset.listTitle"
  | "kb.dataset.listDesc"
  | "kb.dataset.exportAll"
  | "kb.dataset.exportJsonl"
  | "kb.dataset.empty.title"
  | "kb.dataset.empty.description"
  | "kb.dataset.customSuite"
  | "kb.dataset.customSuiteLabel"
  | "kb.dataset.inputType.auto"
  | "kb.dataset.inputType.transfer"
  | "kb.dataset.inputType.suggest"
  | "kb.dataset.placeholder.gold"
  | "kb.dataset.placeholder.forbidden"
  | "kb.dataset.placeholder.notes"
  | "playgroundPage.title"
  | "playgroundPage.description"
  | "sessions.title"
  | "sessions.description"
  | "sessions.col.id"
  | "sessions.col.state"
  | "sessions.col.messages"
  | "sessions.col.updated"
  | "sessions.empty.title"
  | "sessions.empty.description"
  | "sessionDetail.loading"
  | "sessionDetail.notFound"
  | "sessionDetail.timeline"
  | "sessionDetail.transferred"
  | "observability.title"
  | "observability.description"
  | "observability.refresh"
  | "observability.stat.traceCount"
  | "observability.stat.abstainRate"
  | "observability.stat.promptTokens"
  | "observability.stat.completionTokens"
  | "observability.col.time"
  | "observability.col.query"
  | "observability.col.latency"
  | "observability.col.abstained"
  | "observability.col.tokens"
  | "observability.col.traceId"
  | "observability.empty.title"
  | "observability.empty.description"
  | "evals.title"
  | "evals.description"
  | "evals.runSuite"
  | "evals.toast.started"
  | "evals.toast.failed"
  | "evals.toast.done"
  | "evals.passRate"
  | "evals.passed"
  | "evals.failed"
  | "evals.total"
  | "evals.caseDetails"
  | "evals.caseDetailsSubtitle"
  | "evals.empty.title"
  | "evals.empty.description"
  | "evals.resultsEmpty.title"
  | "evals.resultsEmpty.description"
  | "evals.col.caseId"
  | "evals.col.suite"
  | "evals.col.query"
  | "evals.col.result"
  | "evals.col.inputType"
  | "evals.col.reason"
  | "evals.result.pass"
  | "evals.result.fail"
  | "kb.qa.searchPlaceholder"
  | "kb.qa.importJsonl"
  | "kb.qa.empty.title"
  | "kb.qa.empty.description"
  | "kb.qa.edit"
  | "kb.qa.stats"
  | "kb.qa.form.editTitle"
  | "kb.qa.form.newTitle"
  | "kb.qa.form.new"
  | "kb.qa.form.description"
  | "kb.qa.form.questions"
  | "kb.qa.form.answers"
  | "kb.qa.form.save"
  | "kb.qa.form.create"
  | "kb.qa.placeholder.questions"
  | "kb.dataset.field.query"
  | "kb.dataset.field.replyFamily"
  | "kb.dataset.field.inputTypeIn"
  | "kb.dataset.field.goldAnswers"
  | "kb.dataset.field.forbiddenPatterns"
  | "kb.dataset.field.notes"
  | "trace.notFound"
  | "trace.totalDuration"
  | "trace.timeline"
  | "trace.spanTree"
  | "trace.spanCount"
  | "groupSwitcher.ariaLabel"
  | "groupSwitcher.listAriaLabel"
  | "groupSwitcher.searchPlaceholder"
  | "groupSwitcher.noMatch"
  | "ui.dataTable.pageInfo.empty"
  | "ui.dataTable.pageInfo.range"
  | "ui.dataTable.perPage"
  | "ui.dataTable.prevPage"
  | "ui.dataTable.nextPage"
  | "ui.dropzone.release"
  | "ui.dropzone.default"
  | "ui.copy"
  | "ui.close"
  | "error.api.connectionFailed"
  | "error.api.sseNoResult";

type Messages = Record<MessageKey, string>;

const SPAN_KIND_MESSAGE_KEYS: Record<string, MessageKey> = {
  intercept: "span.intercept",
  translate: "span.translate",
  router: "span.router",
  recall: "span.recall",
  gate: "span.gate",
  generate: "span.generate",
  guard: "span.guard",
  fallback: "span.fallback",
};

export function spanKindLabel(
  t: (key: MessageKey, vars?: Record<string, string>) => string,
  kind: string,
): string {
  const key = SPAN_KIND_MESSAGE_KEYS[kind];
  return key ? t(key) : kind;
}

export const messages: Record<Locale, Messages> = {
  en: {
    "shell.subtitle": "Playground & ops preview",
    "shell.businessLine": "Business line",
    "shell.toggleTheme": "Toggle theme",
    "nav.group.knowledge": "Knowledge",
    "nav.group.development": "Development",
    "nav.group.operations": "Operations",
    "nav.kb": "Knowledge base",
    "nav.playground": "Playground",
    "nav.evals": "Evaluations",
    "nav.observability": "Observability",
    "nav.sessions": "Sessions",
    "nav.settings": "Settings",
    "settings.title": "Settings",
    "settings.description":
      "{groupLabel} ({groupId}) — connection and group policy for this business line",
    "settings.tab.connection": "Connection",
    "settings.tab.policy": "Group policy",
    "settings.connection.title": "API connection",
    "settings.connection.description":
      "On LAN access, uses the current host on port 8080; for local dev, set NEXT_PUBLIC_THEMIS_API",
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
    "policy.components.description": "components.* — disabled steps are skipped in the pipeline",
    "policy.components.translate": "Translation",
    "policy.components.intercept": "Intercept",
    "policy.components.guard": "Output guard",
    "policy.agent.title": "Agent",
    "policy.agent.description": "system_prompt_suffix and hard gate",
    "policy.intercept.title": "Intercept",
    "policy.intercept.description": "One rule per line; blank lines are ignored",
    "policy.guard.title": "Guard",
    "policy.guard.description": "Output commitment ban and blacklist",
    "policy.guard.blacklistLabel": "guard.blacklist (one per line)",
    "policy.reload": "Reload",
    "policy.save": "Save group policy",
    "policy.savedToast": "Group policy saved",
    "policy.updatedAt": "Updated {time}",
    "validation.max_retries.integer": "Must be a whole number",
    "validation.max_retries.min": "Must be 0 or greater",
    "validation.form": "Fix the highlighted fields before saving",
    "validation.api": "Server rejected the configuration — check the highlighted fields",
    "common.retry": "Retry",
    "common.confirm": "Confirm",
    "common.cancel": "Cancel",
    "common.loading": "Loading…",
    "common.back": "Back",
    "common.yes": "Yes",
    "common.no": "No",
    "common.chunks": "{count} chunks",
    "error.api.hint":
      "Backend: {apiBase} — make sure the Themis server is running, or check your connection in Settings.",
    "error.api.connectionFailed": "Cannot reach backend ({url})",
    "error.api.sseNoResult": "Stream ended without a result",
    "badge.inputType.auto": "Auto reply",
    "badge.inputType.transfer": "Transfer to human",
    "badge.inputType.suggest": "AI suggestion",
    "badge.convState.bot_active": "Bot active",
    "badge.convState.merging": "Merging messages",
    "badge.convState.processing": "Processing",
    "badge.convState.human_pending": "Awaiting human",
    "badge.convState.human_active": "Human active",
    "badge.convState.closed": "Closed",
    "badge.suite.template_hit": "Template match",
    "badge.suite.must_abstain": "Must abstain",
    "badge.suite.must_abstain_or_safe": "Abstain or safe",
    "badge.suite.cross_kb_isolation": "Cross-KB isolation",
    "badge.suite.should_hit_relaxed": "Relaxed match",
    "badge.suite.paraphrase_recall": "Paraphrase recall",
    "span.intercept": "Intercept",
    "span.translate": "Translate",
    "span.router": "Intent router",
    "span.recall": "Recall",
    "span.gate": "Gate",
    "span.generate": "Generate",
    "span.guard": "Guard",
    "span.fallback": "Fallback",
    "span.running": "Pipeline running…",
    "kb.title": "Knowledge base",
    "kb.description":
      "{groupLabel} ({groupId}) — documents, templates, testing, and eval sets for this business line",
    "kb.tab.docs": "Documents",
    "kb.tab.qa": "Templates",
    "kb.tab.playground": "Playground",
    "kb.tab.dataset": "Test set",
    "kb.stat.docs": "Documents",
    "kb.stat.qa": "Template families",
    "kb.stat.cases": "Test cases",
    "kb.stat.businessLine": "Business line",
    "kb.docs.stage.parse": "Parse",
    "kb.docs.stage.translate": "Translate",
    "kb.docs.stage.vectorize": "Vectorize",
    "kb.docs.stage.ingest": "Ingest",
    "kb.docs.manualEntry": "Manual entry",
    "kb.docs.manualEntryDesc": "Paste title and body to add to the import queue",
    "kb.docs.title": "Title",
    "kb.docs.sourceLang": "Source language",
    "kb.docs.content": "Content",
    "kb.docs.enqueue": "Add to import queue",
    "kb.docs.importQueue": "Import queue",
    "kb.docs.clear": "Clear",
    "kb.docs.queued": "Queued",
    "kb.docs.failed": "Failed",
    "kb.docs.manualFilename": "Manual entry",
    "kb.docs.dropzoneHint": "Supports .md / .txt — multiple files ingested sequentially",
    "kb.docs.listTitle": "Document list",
    "kb.docs.listSubtitle": "{count} documents · indexed in English after ingest",
    "kb.docs.col.title": "Title",
    "kb.docs.col.lang": "Language",
    "kb.docs.col.chunks": "Chunks",
    "kb.docs.col.index": "Index",
    "kb.docs.col.created": "Created",
    "kb.docs.empty.title": "No documents yet",
    "kb.docs.empty.description": "Drop .md / .txt files on the left, or use manual entry on the right",
    "kb.docs.placeholder.title": "e.g. Subscription cancellation guide",
    "kb.docs.placeholder.content": "Paste document content…",
    "kb.docs.lang.zh": "Chinese",
    "kb.playground.sendTitle": "Send a test message",
    "kb.playground.resetConversation": "Reset conversation",
    "kb.playground.replyLanguage": "Reply language",
    "kb.playground.traceHint": "Each send creates a trace — open details from results or Observability",
    "kb.playground.placeholder": 'Ask {groupId} as a user, e.g. "How do I cancel my subscription?"',
    "kb.playground.sendShortcut": "Cmd + Enter to send",
    "kb.playground.send": "Send",
    "kb.playground.empty.title": "No test runs yet",
    "kb.playground.empty.description":
      "Send a message to watch intercept → translate → route → recall → gate → generate → guard in real time",
    "kb.playground.nonStreaming": "Non-streaming",
    "kb.playground.pipeline": "Pipeline",
    "kb.playground.traceTitle": "View trace details (with spans)",
    "kb.playground.noAutoReply": "(Transferred to human — no auto reply)",
    "kb.playground.observabilityLink": "Observability",
    "kb.playground.addToDataset": "Add to test set",
    "kb.playground.lang.auto": "Follow message language",
    "kb.playground.lang.zhCN": "Chinese (zh-CN)",
    "kb.playground.lang.zh": "Chinese (zh)",
    "kb.playground.lang.en": "English (en)",
    "kb.dataset.newCase": "New case",
    "kb.dataset.newCaseDesc":
      "Stored locally in the browser per {groupId}; export as JSONL for batch eval runs",
    "kb.dataset.saved": "Saved",
    "kb.dataset.saveCase": "Save case",
    "kb.dataset.listTitle": "Case list",
    "kb.dataset.listDesc": "{count} cases · localStorage",
    "kb.dataset.exportAll": "All suites",
    "kb.dataset.exportJsonl": "Export JSONL",
    "kb.dataset.empty.title": "No test cases yet",
    "kb.dataset.empty.description":
      "Create manually on the left, or add from the test Playground in one click",
    "kb.dataset.customSuite": "Custom…",
    "kb.dataset.customSuiteLabel": "Custom suite",
    "kb.dataset.inputType.auto": "0 Auto reply",
    "kb.dataset.inputType.transfer": "1 Transfer to human",
    "kb.dataset.inputType.suggest": "2 AI suggestion",
    "kb.dataset.placeholder.gold": "Pass if any line matches",
    "kb.dataset.placeholder.forbidden": "Content that must not appear, e.g. cross-KB phrasing",
    "kb.dataset.placeholder.notes": "Notes",
    "kb.dataset.field.query": "Query (user question) *",
    "kb.dataset.field.replyFamily": "reply_family (optional)",
    "kb.dataset.field.inputTypeIn": "expect.input_type_in *",
    "kb.dataset.field.goldAnswers": "gold_answers_any (one per line, optional)",
    "kb.dataset.field.forbiddenPatterns": "forbidden_patterns (one per line, optional)",
    "kb.dataset.field.notes": "notes (optional)",
    "kb.qa.searchPlaceholder": "Search families or questions…",
    "kb.qa.importJsonl": "Import from qa.jsonl",
    "kb.qa.empty.title": "No template families yet",
    "kb.qa.empty.description": "Create your first family on the right",
    "kb.qa.edit": "Edit",
    "kb.qa.stats": "{questions} questions · {answers} replies",
    "kb.qa.form.editTitle": "Edit {family}",
    "kb.qa.form.newTitle": "New template family",
    "kb.qa.form.new": "New",
    "kb.qa.form.description": "When a family matches, auto-replies with input_type=0",
    "kb.qa.form.questions": "Questions (one per line)",
    "kb.qa.form.answers": "Replies (one per line)",
    "kb.qa.form.save": "Save changes",
    "kb.qa.form.create": "Create family",
    "kb.qa.placeholder.questions": "Hello\n你好",
    "playgroundPage.title": "Playground",
    "playgroundPage.description":
      "{groupLabel} ({groupId}) — test the reply pipeline online; results can be added to the test set",
    "sessions.title": "Sessions",
    "sessions.description": "Conversation list for {groupId}",
    "sessions.col.id": "Conversation ID",
    "sessions.col.state": "State",
    "sessions.col.messages": "Messages",
    "sessions.col.updated": "Updated",
    "sessions.empty.title": "No sessions yet",
    "sessions.empty.description": "Live user sessions appear here after webhook integration",
    "sessionDetail.loading": "Loading…",
    "sessionDetail.notFound": "Session not found",
    "sessionDetail.timeline": "Message timeline",
    "sessionDetail.transferred": "Transferred to human support",
    "observability.title": "Observability",
    "observability.description": "{groupLabel} ({groupId}) — traces and metrics for the last 7 days",
    "observability.refresh": "Refresh",
    "observability.stat.traceCount": "Traces",
    "observability.stat.abstainRate": "Abstain rate",
    "observability.stat.promptTokens": "Prompt tokens",
    "observability.stat.completionTokens": "Completion tokens",
    "observability.col.time": "Time",
    "observability.col.query": "Query",
    "observability.col.latency": "Latency",
    "observability.col.abstained": "Abstained",
    "observability.col.tokens": "Tokens",
    "observability.col.traceId": "Trace ID",
    "observability.empty.title": "No traces yet",
    "observability.empty.description": "Send a test message in Playground to generate traces",
    "evals.title": "Evaluations",
    "evals.description":
      "{groupId} · {groupLabel} — suite data is isolated per business line",
    "evals.runSuite": "Run suite",
    "evals.toast.started": "Eval started: {suite}",
    "evals.toast.failed": "Eval failed",
    "evals.toast.done": "Eval complete",
    "evals.passRate": "Pass rate",
    "evals.passed": "Passed {count}",
    "evals.failed": "Failed {count}",
    "evals.total": "Total {count}",
    "evals.caseDetails": "Case details",
    "evals.caseDetailsSubtitle": "{count} rows · last run {time}",
    "evals.empty.title": "No eval data yet",
    "evals.empty.description": "Run an eval suite to see pass rates and case breakdowns here",
    "evals.resultsEmpty.title": "No case results yet",
    "evals.resultsEmpty.description": "Build cases in the KB test set and run evals to view results",
    "evals.col.caseId": "Case ID",
    "evals.col.suite": "Suite",
    "evals.col.query": "Query",
    "evals.col.result": "Result",
    "evals.col.inputType": "Input type",
    "evals.col.reason": "Reason",
    "evals.result.pass": "Pass",
    "evals.result.fail": "Fail",
    "trace.notFound": "Trace not found",
    "trace.totalDuration": "Total duration",
    "trace.timeline": "Timeline",
    "trace.spanTree": "Span tree",
    "trace.spanCount": "{count} spans",
    "groupSwitcher.ariaLabel": "Business line",
    "groupSwitcher.listAriaLabel": "Select business line",
    "groupSwitcher.searchPlaceholder": "Search id or name…",
    "groupSwitcher.noMatch": "No matching business lines",
    "ui.dataTable.pageInfo.empty": "0 rows",
    "ui.dataTable.pageInfo.range": "Rows {from}–{to} of {total}",
    "ui.dataTable.perPage": "Per page",
    "ui.dataTable.prevPage": "Previous page",
    "ui.dataTable.nextPage": "Next page",
    "ui.dropzone.release": "Release to add files",
    "ui.dropzone.default": "Drop files here, or click to browse",
    "ui.copy": "Copy",
    "ui.close": "Close",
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
    "common.retry": "重试",
    "common.confirm": "确认",
    "common.cancel": "取消",
    "common.loading": "加载中…",
    "common.back": "返回",
    "common.yes": "是",
    "common.no": "否",
    "common.chunks": "{count} chunks",
    "error.api.hint": "后端地址：{apiBase} — 请确认 themis server 已启动，或前往设置页检查连接。",
    "error.api.connectionFailed": "无法连接后端（{url}）",
    "error.api.sseNoResult": "SSE 流结束但未收到结果",
    "badge.inputType.auto": "自动回复",
    "badge.inputType.transfer": "转人工",
    "badge.inputType.suggest": "AI 建议",
    "badge.convState.bot_active": "机器人接待",
    "badge.convState.merging": "消息合并中",
    "badge.convState.processing": "处理中",
    "badge.convState.human_pending": "待人工接入",
    "badge.convState.human_active": "人工接待中",
    "badge.convState.closed": "已关闭",
    "badge.suite.template_hit": "话术命中",
    "badge.suite.must_abstain": "必须拒答",
    "badge.suite.must_abstain_or_safe": "拒答/安全",
    "badge.suite.cross_kb_isolation": "跨库隔离",
    "badge.suite.should_hit_relaxed": "宽松命中",
    "badge.suite.paraphrase_recall": "近义召回",
    "span.intercept": "拦截",
    "span.translate": "翻译",
    "span.router": "意图路由",
    "span.recall": "召回",
    "span.gate": "门控",
    "span.generate": "生成",
    "span.guard": "审核",
    "span.fallback": "兜底",
    "span.running": "管线执行中…",
    "kb.title": "知识库工作台",
    "kb.description": "{groupLabel}（{groupId}）的文档、话术、在线测试与评测集，数据按业务线隔离",
    "kb.tab.docs": "文档",
    "kb.tab.qa": "话术库",
    "kb.tab.playground": "测试 Playground",
    "kb.tab.dataset": "测试集",
    "kb.stat.docs": "知识库文档",
    "kb.stat.qa": "QA 话术族",
    "kb.stat.cases": "测试集用例",
    "kb.stat.businessLine": "当前业务线",
    "kb.docs.stage.parse": "解析",
    "kb.docs.stage.translate": "翻译",
    "kb.docs.stage.vectorize": "向量化",
    "kb.docs.stage.ingest": "入库",
    "kb.docs.manualEntry": "手动录入",
    "kb.docs.manualEntryDesc": "粘贴标题与正文，加入导入队列",
    "kb.docs.title": "标题",
    "kb.docs.sourceLang": "源语言",
    "kb.docs.content": "内容",
    "kb.docs.enqueue": "加入导入队列",
    "kb.docs.importQueue": "导入队列",
    "kb.docs.clear": "清空",
    "kb.docs.queued": "排队中",
    "kb.docs.failed": "失败",
    "kb.docs.manualFilename": "手动录入",
    "kb.docs.dropzoneHint": "支持 .md / .txt，多文件依次入库",
    "kb.docs.listTitle": "文档列表",
    "kb.docs.listSubtitle": "{count} 篇 · 入库统一翻译为英语索引",
    "kb.docs.col.title": "标题",
    "kb.docs.col.lang": "语言",
    "kb.docs.col.chunks": "Chunks",
    "kb.docs.col.index": "索引",
    "kb.docs.col.created": "创建时间",
    "kb.docs.empty.title": "暂无文档",
    "kb.docs.empty.description": "拖拽 .md / .txt 文件到左侧区域，或使用右侧手动录入",
    "kb.docs.placeholder.title": "如：取消订阅指南",
    "kb.docs.placeholder.content": "粘贴文档内容…",
    "kb.docs.lang.zh": "中文",
    "kb.playground.sendTitle": "发送测试消息",
    "kb.playground.resetConversation": "重置会话",
    "kb.playground.replyLanguage": "回复语言",
    "kb.playground.traceHint": "每次发送都会写入 Trace，可在结果中跳转详情 / 可观测性",
    "kb.playground.placeholder": '以用户身份向 {groupId} 提问，如 "How to cancel subscription?"',
    "kb.playground.sendShortcut": "Cmd + Enter 发送",
    "kb.playground.send": "发送",
    "kb.playground.empty.title": "还没有测试记录",
    "kb.playground.empty.description":
      "发送一条消息，实时观察 拦截 → 翻译 → 路由 → 召回 → 门控 → 生成 → 审核 管线",
    "kb.playground.nonStreaming": "非流式",
    "kb.playground.pipeline": "管线",
    "kb.playground.traceTitle": "查看本次 Trace 详情（含 span）",
    "kb.playground.noAutoReply": "（转人工，无自动回复）",
    "kb.playground.observabilityLink": "可观测性列表",
    "kb.playground.addToDataset": "加入测试集",
    "kb.playground.lang.auto": "跟随消息语言",
    "kb.playground.lang.zhCN": "中文 (zh-CN)",
    "kb.playground.lang.zh": "中文 (zh)",
    "kb.playground.lang.en": "English (en)",
    "kb.dataset.newCase": "新建用例",
    "kb.dataset.newCaseDesc": "存于浏览器本地，按 {groupId} 隔离；导出为 JSONL 后交给评测跑批",
    "kb.dataset.saved": "已保存",
    "kb.dataset.saveCase": "保存用例",
    "kb.dataset.listTitle": "用例列表",
    "kb.dataset.listDesc": "{count} 条用例 · localStorage",
    "kb.dataset.exportAll": "所有 suite",
    "kb.dataset.exportJsonl": "导出 JSONL",
    "kb.dataset.empty.title": "暂无测试用例",
    "kb.dataset.empty.description": "在左侧手动创建，或在测试 Playground 中将结果一键加入测试集",
    "kb.dataset.customSuite": "自定义…",
    "kb.dataset.customSuiteLabel": "自定义 suite",
    "kb.dataset.inputType.auto": "0 自动回复",
    "kb.dataset.inputType.transfer": "1 转人工",
    "kb.dataset.inputType.suggest": "2 AI 建议",
    "kb.dataset.placeholder.gold": "命中任意一条视为通过",
    "kb.dataset.placeholder.forbidden": "回复中不允许出现的内容，如跨库话术",
    "kb.dataset.placeholder.notes": "备注",
    "kb.dataset.field.query": "query（用户问题）*",
    "kb.dataset.field.replyFamily": "reply_family（可选）",
    "kb.dataset.field.inputTypeIn": "expect.input_type_in *",
    "kb.dataset.field.goldAnswers": "gold_answers_any（每行一条，可选）",
    "kb.dataset.field.forbiddenPatterns": "forbidden_patterns（每行一条，可选）",
    "kb.dataset.field.notes": "notes（可选）",
    "kb.qa.searchPlaceholder": "搜索 family 或问法…",
    "kb.qa.importJsonl": "从 qa.jsonl 导入",
    "kb.qa.empty.title": "暂无话术族",
    "kb.qa.empty.description": "在右侧新建第一个话术族",
    "kb.qa.edit": "编辑",
    "kb.qa.stats": "问法 {questions} · 回复 {answers}",
    "kb.qa.form.editTitle": "编辑 {family}",
    "kb.qa.form.newTitle": "新建话术族",
    "kb.qa.form.new": "新建",
    "kb.qa.form.description": "话术族命中后按 input_type=0 自动回复",
    "kb.qa.form.questions": "问法（每行一条）",
    "kb.qa.form.answers": "回复（每行一条）",
    "kb.qa.form.save": "保存修改",
    "kb.qa.form.create": "创建话术族",
    "kb.qa.placeholder.questions": "Hello\n你好",
    "playgroundPage.title": "测试 Playground",
    "playgroundPage.description": "{groupLabel}（{groupId}）在线测试回复管线，结果可加入测试集",
    "sessions.title": "会话查看",
    "sessions.description": "{groupId} 业务线会话列表",
    "sessions.col.id": "会话 ID",
    "sessions.col.state": "状态",
    "sessions.col.messages": "消息数",
    "sessions.col.updated": "更新时间",
    "sessions.empty.title": "暂无会话",
    "sessions.empty.description": "接入 webhook 后，线上用户会话将在此展示",
    "sessionDetail.loading": "加载中…",
    "sessionDetail.notFound": "会话不存在",
    "sessionDetail.timeline": "消息时间线",
    "sessionDetail.transferred": "已转接人工客服",
    "observability.title": "可观测性",
    "observability.description": "{groupLabel}（{groupId}）最近 7 天 Trace 与聚合指标",
    "observability.refresh": "刷新",
    "observability.stat.traceCount": "Trace 数",
    "observability.stat.abstainRate": "拒答率",
    "observability.stat.promptTokens": "Prompt Tokens",
    "observability.stat.completionTokens": "Completion Tokens",
    "observability.col.time": "时间",
    "observability.col.query": "Query",
    "observability.col.latency": "延迟",
    "observability.col.abstained": "拒答",
    "observability.col.tokens": "Tokens",
    "observability.col.traceId": "Trace ID",
    "observability.empty.title": "暂无 Trace",
    "observability.empty.description": "在 Playground 发送测试消息后将产生可追踪记录",
    "evals.title": "评测看板",
    "evals.description": "{groupId} · {groupLabel} — 套件数据按业务线隔离展示，禁止跨线合并",
    "evals.runSuite": "运行套件",
    "evals.toast.started": "已启动评测：{suite}",
    "evals.toast.failed": "评测失败",
    "evals.toast.done": "评测完成",
    "evals.passRate": "通过率",
    "evals.passed": "通过 {count}",
    "evals.failed": "失败 {count}",
    "evals.total": "共 {count}",
    "evals.caseDetails": "用例明细",
    "evals.caseDetailsSubtitle": "{count} 条 · 最近运行 {time}",
    "evals.empty.title": "暂无评测数据",
    "evals.empty.description": "运行评测套件后，通过率与用例明细将在此展示",
    "evals.resultsEmpty.title": "暂无用例结果",
    "evals.resultsEmpty.description": "在知识库测试集构建用例并运行评测后查看",
    "evals.col.caseId": "用例 ID",
    "evals.col.suite": "套件",
    "evals.col.query": "Query",
    "evals.col.result": "结果",
    "evals.col.inputType": "input_type",
    "evals.col.reason": "原因",
    "evals.result.pass": "通过",
    "evals.result.fail": "失败",
    "trace.notFound": "Trace 不存在",
    "trace.totalDuration": "总耗时",
    "trace.timeline": "时间线",
    "trace.spanTree": "Span 树",
    "trace.spanCount": "{count} 个 span",
    "groupSwitcher.ariaLabel": "业务线",
    "groupSwitcher.listAriaLabel": "选择业务线",
    "groupSwitcher.searchPlaceholder": "搜索代号 / 名称…",
    "groupSwitcher.noMatch": "无匹配业务线",
    "ui.dataTable.pageInfo.empty": "共 0 条",
    "ui.dataTable.pageInfo.range": "第 {from}–{to} 条，共 {total} 条",
    "ui.dataTable.perPage": "每页",
    "ui.dataTable.prevPage": "上一页",
    "ui.dataTable.nextPage": "下一页",
    "ui.dropzone.release": "松开以添加文件",
    "ui.dropzone.default": "拖拽文件到此处，或点击选择",
    "ui.copy": "复制",
    "ui.close": "关闭",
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
