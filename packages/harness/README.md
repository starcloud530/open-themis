# @themis/harness — Agent 工具与证据收集

为 CS Agent 提供**可测的工具面**与**证据收集器**，供硬 gate 校验 `submit_reply` 是否有据可依。

## 导出

- `collectTools` / `knownToolPackages` — 按组配置 `agent.tools` 按名装配工具包；`submit_reply` 恒定挂载
- `createCollector` — 记录本轮工具返回，供 `evaluateHardGate` 对照
- `searchTemplateFamilies` — 话术库检索（全等优先 + 可选 embedding 余弦 + token 回退）
- `ok` / `rejected` / `fail` — 工具结果判别联合，统一错误形态

## 开源默认工具包（`knownToolPackages()`）

| 包名 | 挂载工具 | 说明 |
|------|----------|------|
| `templates` | `search_templates` | 话术库检索 |
| `kb` | `search_kb` | 知识库检索 |
| `escalate` | `escalate_to_human` | 转人工 |
| `image2text` | `image2text` | 图片描述（可插拔 `VisionClient`） |

另有恒定挂载：`submit_reply`（不出现在 `agent.tools` 列表中）。

### `image2text` 行为

- 注入 `HarnessDeps.vision`（`VisionClient`）时：调用 `describeImage`，成功返回 `{ description, ok: true }`。
- **缺省 / 未注入 vision**：工具仍可装配与调用，返回 `OK` + 明确英文失败文案（vision client not configured），**不崩溃**；调用方应结合用户文字继续或 `escalate_to_human`，勿编造图片内容。
- vision 抛错：同样返回 `OK` + 英文失败文案（可观测），不抛到 agent loop。

### 未知工具包

- 默认 `strict: true`：`collectTools` 对不在 `knownToolPackages()` 中的名字抛错。
- `collectTools(names, deps, { strict: false })`：`console.warn` 后跳过该包，其余包照常装配（便于私有扩展包名在开源侧联调）。

组配置示例：`agent.tools: [templates, kb, escalate, image2text]`。

## 原则

- `submit_reply` 的证据必须来自 collector 中**同一轮**的真实工具输出，禁止手写伪造 id
- 新工具须可单测，并在 eval case 中覆盖关键路径

被 `@themis/agent` 与 `@themis/mocks` 引用；不直接暴露给 HTTP 层。
