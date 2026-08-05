[English](../../concepts/evidence-and-gate.md) | **简体中文**

# 证据与硬 gate

Themis 的「不知则不回」不靠 prompt 口号，而靠**可验证的证据链**：Agent 必须通过 `submit_reply` 提交回复，并附带可追溯到本轮工具结果的证据；确定性 gate 在校验失败时拒绝发出并重试。

## 证据是什么

| 证据类型 | 来源工具 | 典型 `input_type` |
|----------|----------|-------------------|
| 话术族 | `search_templates` 返回的 family / type | 0 |
| KB chunk | `search_kb` 返回的 chunk id | 2（生成建议） |

规则：

- 证据必须来自**本轮对话**中工具的真实返回
- 伪造引用在工具层被拒绝（不能引用未检索到的族或 chunk）
- `submit_reply` 不带有效证据 → gate 失败

## 硬 gate 校验项

在 CS Agent 节点内，输出离开前依次检查：

1. **提交形态** — 终态须为 `submit_reply`，而非其它工具的副作用
2. **证据绑定** — 证据 id / 族与本轮 tool result 一致
3. **输出 guard** — `guard` 配置：禁越权承诺、黑名单等

任一失败 → 向 Agent 注入警告 → 重跑工具循环；**重试次数用尽** → `escalate`，外层 `runReply` 返回 `input_type=1`。

组级参数（重试次数、工具包）在 `assets/{groupId}/config.yaml` 中配置。

## 与 intercept / guard 的分工

| 层 | 时机 | 作用 |
|----|------|------|
| intercept | 进入 Agent 前 | 黑白名单、明显转人工 |
| Agent + 硬 gate | 检索与提交 | 证据链、submit 形态、重试 |
| guard | gate 内 | 内容安全、禁承诺 |

## 评测如何验证

- `template_hit` / `paraphrase_recall` — 断言 `expect_reply_family` 与证据族
- `must_abstain*` — 无关题不得 `input_type=0` 直发
- `cross_kb_isolation` — 证据不得跨业务线

runner 读取 Agent 提交的证据，而非仅比对 gold 文本（Agent 可改写核准话术）。见 [guides/evals.md](../guides/evals.md)。

## legacy 说明

旧 workflow 中的 Answerability Gate 决策类型仍存在于 contracts（trace 兼容），**当前主路径不使用**独立可答性 workflow；新功能与文档均以 Agent + 硬 gate 为准。见 [architecture.md](./architecture.md)。

## 相关文档

- [input-type.md](./input-type.md)
- [guides/writing-evals.md](../guides/writing-evals.md)
- [eval-gate.md](./eval-gate.md)
