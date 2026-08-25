export type Locale = "en" | "zh";

export const LOCALE_STORAGE_KEY = "themis.locale";
export const DEFAULT_LOCALE: Locale = "en";

export type MessageKey =
  | "shell.subtitle"
  | "shell.businessLine"
  | "shell.toggleTheme"
  | "nav.group.assets"
  | "nav.group.development"
  | "nav.group.operations"
  | "nav.workflow"
  | "nav.kb"
  | "nav.playground"
  | "workflow.title"
  | "workflow.description"
  | "nav.evals"
  | "nav.observability"
  | "nav.sessions"
  | "nav.settings"
  | "nav.group.pro"
  | "nav.tryChat"
  | "console.mode.ops"
  | "console.mode.pro"
  | "console.mode.label"
  | "disclosure.advanced"
  | "disclosure.editRules"
  | "policy.stage.disabled"
  | "policy.rulesCount"
  | "policy.dirtyConfirm"
  | "policy.unsaved"
  | "onboarding.title"
  | "onboarding.description"
  | "onboarding.dismiss"
  | "onboarding.step.knowledge"
  | "onboarding.step.knowledge.desc"
  | "onboarding.step.workflow"
  | "onboarding.step.workflow.desc"
  | "onboarding.step.tryChat"
  | "onboarding.step.tryChat.desc"
  | "kb.addDoc"
  | "kb.addTemplate"
  | "kb.empty.docs.cta"
  | "kb.empty.qa.cta"
  | "kb.playground.debug"
  | "kb.playground.handoff"
  | "kb.playground.autoReply"
  | "evals.tab.runs"
  | "evals.tab.dataset"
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
  | "policy.pipeline.title"
  | "policy.pipeline.description"
  | "policy.enable.on"
  | "policy.enable.off"
  | "policy.enable.alwaysOn"
  | "policy.stage.conversation.title"
  | "policy.stage.conversation.summary"
  | "policy.stage.intercept.title"
  | "policy.stage.intercept.summary"
  | "policy.stage.translate.title"
  | "policy.stage.translate.summary"
  | "policy.stage.translate.body"
  | "policy.stage.agent.title"
  | "policy.stage.agent.summary"
  | "policy.stage.rag.title"
  | "policy.stage.rag.summary"
  | "policy.stage.guard.title"
  | "policy.stage.guard.summary"
  | "policy.stage.escalate.title"
  | "policy.stage.escalate.summary"
  | "policy.stage.escalate.body"
  | "policy.intercept.rulesHint"
  | "policy.field.merge_window"
  | "policy.field.merge_window.hint"
  | "policy.field.human_takeover"
  | "policy.field.human_takeover.hint"
  | "policy.field.blacklist"
  | "policy.field.whitelist"
  | "policy.field.to_human"
  | "policy.field.system_prompt"
  | "policy.field.system_prompt.hint"
  | "policy.field.tools"
  | "policy.field.tools.hint"
  | "policy.field.max_iterations"
  | "policy.field.max_iterations.hint"
  | "policy.field.max_retries"
  | "policy.field.max_retries.hint"
  | "policy.field.require_evidence"
  | "policy.field.require_evidence.hint"
  | "policy.field.rag_top_k"
  | "policy.field.rag_top_k.hint"
  | "policy.field.rag_score"
  | "policy.field.rag_score.hint"
  | "policy.field.forbid_commitments"
  | "policy.field.forbid_commitments.hint"
  | "policy.field.guard_blacklist"
  | "policy.tool.templates"
  | "policy.tool.templates.hint"
  | "policy.tool.kb"
  | "policy.tool.kb.hint"
  | "policy.tool.escalate"
  | "policy.tool.escalate.hint"
  | "policy.tool.image2text"
  | "policy.tool.image2text.hint"
  | "policy.reload"
  | "policy.save"
  | "policy.savedToast"
  | "policy.updatedAt"
  | "validation.max_retries.integer"
  | "validation.max_retries.min"
  | "validation.max_iterations.integer"
  | "validation.max_iterations.min"
  | "validation.rag_top_k.integer"
  | "validation.rag_top_k.min"
  | "validation.rag_score_threshold.number"
  | "validation.rag_score_threshold.min"
  | "validation.rag_score_threshold.max"
  | "validation.merge_window.number"
  | "validation.merge_window.min"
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
  | "kb.playground.streamEvents"
  | "kb.playground.streamEvents.hint"
  | "kb.playground.streamFailed"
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
    "shell.subtitle": "Business console",
    "shell.businessLine": "Business line",
    "shell.toggleTheme": "Toggle theme",
    "nav.group.assets": "Assets",
    "nav.group.development": "Development",
    "nav.group.operations": "Operations",
    "nav.group.pro": "Professional",
    "nav.workflow": "Workflow",
    "nav.kb": "Knowledge base",
    "nav.tryChat": "Try chat",
    "console.mode.ops": "Ops",
    "console.mode.pro": "Pro",
    "console.mode.label": "Console mode",
    "disclosure.advanced": "Advanced settings",
    "disclosure.editRules": "Edit rules",
    "policy.stage.disabled": "This stage is off. Turn it on to edit parameters.",
    "policy.rulesCount": "{count} rules",
    "policy.dirtyConfirm": "Discard unsaved changes?",
    "policy.unsaved": "Unsaved changes",
    "onboarding.title": "Get started",
    "onboarding.description": "Three steps to go live for this business line",
    "onboarding.dismiss": "Dismiss checklist",
    "onboarding.step.knowledge": "Maintain knowledge",
    "onboarding.step.knowledge.desc": "Upload docs or templates",
    "onboarding.step.workflow": "Tune workflow",
    "onboarding.step.workflow.desc": "Review stage switches",
    "onboarding.step.tryChat": "Try a reply",
    "onboarding.step.tryChat.desc": "Send a test message",
    "kb.addDoc": "Add document",
    "kb.addTemplate": "New template",
    "kb.empty.docs.cta": "Upload your first document",
    "kb.empty.qa.cta": "Create your first template",
    "kb.playground.debug": "Debug details",
    "kb.playground.handoff": "Hand off to human",
    "kb.playground.autoReply": "Auto reply",
    "evals.tab.runs": "Runs",
    "evals.tab.dataset": "Test set",
    "workflow.title": "Workflow",
    "workflow.description": "Turn stages on or off for {groupLabel}",
    "nav.playground": "Playground",
    "nav.evals": "Evaluations",
    "nav.observability": "Observability",
    "nav.sessions": "Sessions",
    "nav.settings": "Settings",
    "settings.title": "Settings",
    "settings.description": "{groupLabel} ({groupId}) — API connection for this console",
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
    "policy.pipeline.title": "Pipeline stages",
    "policy.pipeline.description":
      "Click a stage to configure it. Most teams only adjust intercept rules and business instructions.",
    "policy.enable.on": "Enabled",
    "policy.enable.off": "Disabled",
    "policy.enable.alwaysOn": "Always on",
    "policy.stage.conversation.title": "Conversation & human takeover",
    "policy.stage.conversation.summary":
      "Merge rapid-fire messages and mute AI after a human agent takes over",
    "policy.stage.intercept.title": "Intercept",
    "policy.stage.intercept.summary":
      "Check sensitive terms and high-risk requests first; block or hand off to a human when matched",
    "policy.stage.translate.title": "Translate",
    "policy.stage.translate.summary":
      "Translate the user question to English before searching templates and the knowledge base",
    "policy.stage.translate.body":
      "No extra knobs for this stage yet. When enabled, the outer pipeline runs translation so recall stays more stable across languages.",
    "policy.stage.agent.title": "Support agent",
    "policy.stage.agent.summary":
      "Core reply agent — tools, iteration budget, business instructions, and the hard gate",
    "policy.stage.rag.title": "Knowledge recall (RAG)",
    "policy.stage.rag.summary":
      "Search the knowledge base for supporting passages; disable to skip KB tool use",
    "policy.stage.guard.title": "Output guard",
    "policy.stage.guard.summary":
      "Before sending, check for over-promises (e.g. refunds); rewrite or block when violated",
    "policy.stage.escalate.title": "Escalate to human",
    "policy.stage.escalate.summary":
      "Allow the agent to hand the chat to a human when rules or judgment say so",
    "policy.stage.escalate.body":
      "When enabled, the agent can call escalate_to_human. Intercept patterns and the system prompt still decide most hand-off cases.",
    "policy.intercept.rulesHint": "One rule per line; blank lines are ignored",
    "policy.field.merge_window": "Message merge window (seconds)",
    "policy.field.merge_window.hint": "Burst messages within this window are merged before the bot replies",
    "policy.field.human_takeover": "Mute AI after human takeover",
    "policy.field.human_takeover.hint": "When a human agent joins, stop automatic AI replies for that conversation",
    "policy.field.blacklist": "Block list",
    "policy.field.whitelist": "Allow list",
    "policy.field.to_human": "Hand-off patterns",
    "policy.field.system_prompt": "Business instructions",
    "policy.field.system_prompt.hint": "Appended after the global system prompt for this business line only",
    "policy.field.tools": "Agent tool packs",
    "policy.field.tools.hint":
      "Optional tools for this agent. Knowledge recall and human hand-off are controlled by their stages above.",
    "policy.field.max_iterations": "Max tool iterations",
    "policy.field.max_iterations.hint": "How many tool-calling rounds the agent may run per reply",
    "policy.field.max_retries": "Hard-gate retries",
    "policy.field.max_retries.hint": "Extra restarts after the first run when the hard gate rejects",
    "policy.field.require_evidence": "Require evidence",
    "policy.field.require_evidence.hint": "submit_reply must include evidence collected in this turn",
    "policy.field.rag_top_k": "Recall count (top_k)",
    "policy.field.rag_top_k.hint": "How many knowledge chunks to retrieve",
    "policy.field.rag_score": "Score threshold",
    "policy.field.rag_score.hint": "Drop hits below this similarity score (0–1)",
    "policy.field.forbid_commitments": "Forbid over-commitments",
    "policy.field.forbid_commitments.hint": "Block replies that promise refunds or similar commitments",
    "policy.field.guard_blacklist": "Output block list",
    "policy.tool.templates": "Templates",
    "policy.tool.templates.hint": "Search approved canned replies",
    "policy.tool.kb": "Knowledge base",
    "policy.tool.kb.hint": "Search documents (same as enabling RAG)",
    "policy.tool.escalate": "Escalate",
    "policy.tool.escalate.hint": "Hand off to a human agent",
    "policy.tool.image2text": "Image to text",
    "policy.tool.image2text.hint":
      "Describe images via Vision; without Vision injected, returns unavailable/passthrough (does not invent image content)",
    "policy.reload": "Reload",
    "policy.save": "Save group policy",
    "policy.savedToast": "Group policy saved",
    "policy.updatedAt": "Updated {time}",
    "validation.max_retries.integer": "Must be a whole number",
    "validation.max_retries.min": "Must be 0 or greater",
    "validation.max_iterations.integer": "Must be a whole number",
    "validation.max_iterations.min": "Must be 1 or greater",
    "validation.rag_top_k.integer": "Must be a whole number",
    "validation.rag_top_k.min": "Must be 1 or greater",
    "validation.rag_score_threshold.number": "Must be a number",
    "validation.rag_score_threshold.min": "Must be 0 or greater",
    "validation.rag_score_threshold.max": "Must be 1 or less",
    "validation.merge_window.number": "Must be a number",
    "validation.merge_window.min": "Must be 0 or greater",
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
    "kb.description": "Documents and reply templates for {groupLabel}",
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
    "kb.playground.streamEvents": "Streaming events",
    "kb.playground.streamEvents.hint": "Show live pipeline spans via SSE while the reply runs",
    "kb.playground.streamFailed": "Streaming failed — fell back to sync reply",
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
    "playgroundPage.description": "Try a customer question for {groupLabel}",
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
    "observability.empty.description": "Send a test message in Try chat to generate traces",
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
    "shell.subtitle": "业务线控制台",
    "shell.businessLine": "业务线",
    "shell.toggleTheme": "切换主题",
    "nav.group.assets": "资产",
    "nav.group.development": "开发",
    "nav.group.operations": "运营",
    "nav.group.pro": "专业",
    "nav.workflow": "工作流编排",
    "nav.kb": "知识库",
    "nav.tryChat": "试对话",
    "console.mode.ops": "运营",
    "console.mode.pro": "专业",
    "console.mode.label": "控制台模式",
    "disclosure.advanced": "高级参数",
    "disclosure.editRules": "编辑规则",
    "policy.stage.disabled": "该环节已关闭。开启后再编辑参数。",
    "policy.rulesCount": "{count} 条规则",
    "policy.dirtyConfirm": "放弃未保存的更改？",
    "policy.unsaved": "有未保存更改",
    "onboarding.title": "开始使用",
    "onboarding.description": "三步完成该业务线的上线准备",
    "onboarding.dismiss": "关闭引导",
    "onboarding.step.knowledge": "维护知识",
    "onboarding.step.knowledge.desc": "上传文档或话术",
    "onboarding.step.workflow": "配置工作流",
    "onboarding.step.workflow.desc": "检查关键环节开关",
    "onboarding.step.tryChat": "试对话",
    "onboarding.step.tryChat.desc": "发一条测试消息",
    "kb.addDoc": "添加文档",
    "kb.addTemplate": "新建话术",
    "kb.empty.docs.cta": "上传第一份文档",
    "kb.empty.qa.cta": "创建第一条话术",
    "kb.playground.debug": "调试详情",
    "kb.playground.handoff": "转人工",
    "kb.playground.autoReply": "自动回复",
    "evals.tab.runs": "评测运行",
    "evals.tab.dataset": "测试集",
    "workflow.title": "工作流编排",
    "workflow.description": "为 {groupLabel} 启停各环节",
    "nav.playground": "Playground",
    "nav.evals": "评测看板",
    "nav.observability": "可观测性",
    "nav.sessions": "会话",
    "nav.settings": "设置",
    "settings.title": "设置",
    "settings.description": "{groupLabel}（{groupId}）— 控制台 API 连接",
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
    "policy.pipeline.title": "管线环节",
    "policy.pipeline.description":
      "点击环节进行配置。多数业务只需调整拦截规则与业务说明。",
    "policy.enable.on": "已启用",
    "policy.enable.off": "已禁用",
    "policy.enable.alwaysOn": "始终启用",
    "policy.stage.conversation.title": "会话合并 / 人工接管",
    "policy.stage.conversation.summary": "合并连发消息；真人客服接管后可静音 AI",
    "policy.stage.intercept.title": "进门拦截",
    "policy.stage.intercept.summary": "进门先检查敏感词与高风险诉求，命中可拦截或转真人",
    "policy.stage.translate.title": "查询翻译",
    "policy.stage.translate.summary": "把用户问题译成英语再查话术/知识库，提高召回稳定",
    "policy.stage.translate.body":
      "本环节暂无可调参数。开启后外层流水线会执行翻译，跨语言召回更稳定。",
    "policy.stage.agent.title": "客服 Agent",
    "policy.stage.agent.summary": "核心回复 Agent：工具包、迭代上限、业务说明与硬门控",
    "policy.stage.rag.title": "知识召回（RAG）",
    "policy.stage.rag.summary": "从知识库检索支撑片段；关闭后不再使用 KB 工具",
    "policy.stage.guard.title": "出口审核",
    "policy.stage.guard.summary": "发出前检查是否乱承诺退款等，违规则改写或拦下",
    "policy.stage.escalate.title": "转人工",
    "policy.stage.escalate.summary": "允许 Agent 在规则或判断需要时把会话交给真人",
    "policy.stage.escalate.body":
      "启用后 Agent 可调用 escalate_to_human。多数转接仍由拦截规则与系统提示决定。",
    "policy.intercept.rulesHint": "每行一条规则；空行忽略",
    "policy.field.merge_window": "消息合并窗口（秒）",
    "policy.field.merge_window.hint": "窗口内的连发消息会先合并再回复",
    "policy.field.human_takeover": "人工接管后静音 AI",
    "policy.field.human_takeover.hint": "真人客服接入后，停止该会话的自动 AI 回复",
    "policy.field.blacklist": "拦截黑名单",
    "policy.field.whitelist": "白名单",
    "policy.field.to_human": "转人工匹配词",
    "policy.field.system_prompt": "业务补充说明",
    "policy.field.system_prompt.hint": "追加在全局系统提示之后，仅对本业务线生效",
    "policy.field.tools": "Agent 工具包",
    "policy.field.tools.hint":
      "可选工具。知识召回与转人工由其上方的环节开关控制。",
    "policy.field.max_iterations": "最大工具迭代次数",
    "policy.field.max_iterations.hint": "单次回复允许的工具调用轮数",
    "policy.field.max_retries": "硬门控重试次数",
    "policy.field.max_retries.hint": "首次运行之外，硬门控失败时可再重启的次数",
    "policy.field.require_evidence": "必须带证据",
    "policy.field.require_evidence.hint": "submit_reply 必须携带本轮收集到的证据",
    "policy.field.rag_top_k": "召回条数（top_k）",
    "policy.field.rag_top_k.hint": "每次检索返回的知识片段数量",
    "policy.field.rag_score": "分数阈值",
    "policy.field.rag_score.hint": "低于该相似度的命中会被丢弃（0–1）",
    "policy.field.forbid_commitments": "禁止过度承诺",
    "policy.field.forbid_commitments.hint": "拦截承诺退款等过度承诺的回复",
    "policy.field.guard_blacklist": "出口黑名单",
    "policy.tool.templates": "话术库",
    "policy.tool.templates.hint": "检索已核准的话术模板",
    "policy.tool.kb": "知识库",
    "policy.tool.kb.hint": "检索文档（等同启用 RAG）",
    "policy.tool.escalate": "转人工",
    "policy.tool.escalate.hint": "将会话交给真人客服",
    "policy.tool.image2text": "图片转文字",
    "policy.tool.image2text.hint":
      "通过 Vision 描述图片；未注入 Vision 时返回不可用/passthrough（不编造图片内容）",
    "policy.reload": "重新加载",
    "policy.save": "保存组策略",
    "policy.savedToast": "组策略已保存",
    "policy.updatedAt": "更新于 {time}",
    "validation.max_retries.integer": "必须是整数",
    "validation.max_retries.min": "必须 ≥ 0",
    "validation.max_iterations.integer": "必须是整数",
    "validation.max_iterations.min": "必须 ≥ 1",
    "validation.rag_top_k.integer": "必须是整数",
    "validation.rag_top_k.min": "必须 ≥ 1",
    "validation.rag_score_threshold.number": "必须是数字",
    "validation.rag_score_threshold.min": "必须 ≥ 0",
    "validation.rag_score_threshold.max": "必须 ≤ 1",
    "validation.merge_window.number": "必须是数字",
    "validation.merge_window.min": "必须 ≥ 0",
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
    "kb.title": "知识库",
    "kb.description": "{groupLabel} 的文档与回复话术",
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
    "kb.playground.streamEvents": "流式事件",
    "kb.playground.streamEvents.hint": "通过 SSE 在回复过程中实时展示管线 span",
    "kb.playground.streamFailed": "流式失败，已降级为同步回复",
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
    "playgroundPage.description": "用 {groupLabel} 试一条客户问题",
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
    "observability.empty.description": "在「试对话」发送测试消息后将产生可追踪记录",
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
