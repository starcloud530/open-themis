[English](../../concepts/architecture.md) | **简体中文**

# 架构：外层 flow + 内层 Agent + 硬 gate

Themis 的单次回复路径由两层组成：**外层确定性控制流**编排 intercept / translate / memory / finish；**内层 CS Agent 节点**在工具循环中完成检索与提交，输出离开节点前须经**硬 gate**校验。

实现入口：[`packages/core/src/flow.ts`](../../../packages/core/src/flow.ts) 中的 `runReply`。

## 外层控制流

```
intercept →（组开关）translate → memory 历史 → CS Agent 节点 → finish
```

| 步骤 | 说明 |
|------|------|
| **intercept** | LLM + 黑白名单；`block` 或 `to_human` 时直接转人工（`input_type=1`） |
| **translate** | 将用户消息对齐为英语查询（话术库语言）；组配置可关闭以省 token |
| **memory** | 注入最近会话历史（默认 20 条）供 Agent 使用 |
| **CS Agent** | 内层工具循环 + 硬 gate 重试，明细 span 挂在 trace 上 |
| **finish** | 按 `input_type` 返回，或 gate 重试用尽时转人工 |

会话层（8 秒消息合并、人工接管后 AI 让位）由 `fsm` / `conversation` 在 channel 入口包裹 `runReply`，不属于本函数内部。evals runner 也直接驱动 `runReply`。

## 内层 CS Agent 节点

Agent 基于 metis 工具循环（`runAgentLoop`），典型工具：

- `search_templates` — 话术库检索
- `search_kb` — 知识库 RAG
- `escalate_to_human` — 主动转人工
- `submit_reply` — 提交最终回复（**必须附带证据**）

## 硬 gate（主路径）

输出离开 Agent 节点前，确定性 gate 校验：

1. 是否通过 `submit_reply` 提交（而非其它工具冒充终态）
2. 证据是否来自**本轮**工具调用的真实返回（话术族或 KB chunk id）
3. 是否通过输出 guard（禁承诺、黑名单等）

失败则向 Agent 注入警告并重跑；**重试用尽则转人工**，不裸发幻觉内容。

> **legacy**：早期 workflow 中的 Answerability Gate 仍保留在 trace 兼容层，**不是**当前主路径。新接入与文档均以 intercept → Agent + 硬 gate 为准。

## 流程图

```mermaid
flowchart TD
    subgraph outer [外层：确定性控制流]
        CH[channel HTTP/SSE] --> IC[intercept]
        IC -->|block / to_human| HU[转人工 input_type=1]
        IC -->|pass| TR[translate]
        TR --> AG
        GATE{"硬 gate：submit + 证据 + guard"}
        GATE -->|通过| OUT[回复 input_type 0/2]
        GATE -->|失败且尚有重试| RETRY[注入警告，重跑 Agent]
        RETRY --> AG
        GATE -->|重试用尽| HU
    end
    subgraph inner [内层：metis Agent 节点]
        AG["runAgentLoop"] --> T1[search_templates]
        AG --> T2[search_kb]
        AG --> T3[escalate_to_human]
        AG --> T4["submit_reply（须带证据）"]
        MEM[(memory：会话历史)] --> AG
    end
```

## 按业务线配置

`assets/{groupId}/config.yaml` 经 deep-merge 覆盖全局 `config.example.yaml`，控制：

- 组件启停：`intercept`、`translate`、`guard`
- Agent 参数：工具包、迭代预算、gate 重试次数

演示见 `examples/G-demo/config.yaml`。

## 相关概念

- [input-type.md](./input-type.md) — 回复契约 `input_type` 0/1/2
- [evidence-and-gate.md](./evidence-and-gate.md) — 证据与 gate 细节
- [multi-kb-isolation.md](./multi-kb-isolation.md) — 多业务线隔离
