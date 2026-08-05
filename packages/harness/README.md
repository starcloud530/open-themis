# @themis/harness — Agent 工具与证据收集

为 CS Agent 提供**可测的工具面**与**证据收集器**，供硬 gate 校验 `submit_reply` 是否有据可依。

## 导出

- `collectTools` / `knownToolPackages` — 按组配置注册 `search_templates`、`search_kb`、`escalate_to_human`、`submit_reply` 等
- `createCollector` — 记录本轮工具返回，供 `evaluateHardGate` 对照
- `searchTemplateFamilies` — 话术库检索（全等优先 + 可选 embedding 余弦 + token 回退）
- `ok` / `rejected` / `fail` — 工具结果判别联合，统一错误形态

## 原则

- `submit_reply` 的证据必须来自 collector 中**同一轮**的真实工具输出，禁止手写伪造 id
- 新工具须可单测，并在 eval case 中覆盖关键路径

被 `@themis/agent` 与 `@themis/mocks` 引用；不直接暴露给 HTTP 层。
