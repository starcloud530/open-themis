# @themis/agent — CS Agent 节点与硬 gate

客服场景的内层 **metis Agent 循环**：检索话术 / 知识库、转人工、`submit_reply` 提交终态。

## 导出

- `createCsAgent` — 组装工具包、模型客户端、组配置，供 `runReply` 调用
- `evaluateHardGate` — 输出离开节点前的确定性校验（submit + 本轮证据 + guard）

## 硬 gate 规则（摘要）

1. 必须通过 `submit_reply` 提交，且附带**本轮**工具返回的证据（话术族或 KB chunk）
2. 未通过 guard（禁承诺、黑名单等）时注入警告并重跑 Agent
3. 重试用尽 → 转人工（`input_type=1`），不裸发幻觉内容

工具实现与证据收集在 `@themis/harness`；通用循环在 `@themis/metis-core`。
