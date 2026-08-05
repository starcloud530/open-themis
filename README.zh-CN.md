[English](./README.md) | **简体中文**

<div align="center">

<img src="./brand/social-preview.jpg" alt="Themis — 评测闸门驱动的开源 AI 客服框架" width="100%" />

# Themis

**评测闸门驱动的开源 AI 客服框架**

*Eval-gated AI Customer Service Framework*

[![License](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/Node-%3E%3D22-green.svg)](https://nodejs.org)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-lightgrey)](./.github/workflows/ci.yml)

[![文档](https://img.shields.io/badge/%E6%96%87%E6%A1%A3-starcloud530.github.io-0A7EA4?logo=readthedocs&logoColor=white)](https://starcloud530.github.io/open-themis/)

每条回复必须携带证据、通过硬 gate、跑通 P0 评测套件——「不知则不回」是可验证的，不是口号。

**产品版本 v1.1 · npm `0.1.0` 技术预览** · 品牌资源见 [`brand/`](./brand/)  
*包名目标为 `@themis/*`（代码侧在包重命名完成前可能仍为 `@themis/*`）。*

</div>

---

## 为什么选 Themis

多数开源 AI 客服 demo 好看、上线就幻觉。Themis 围绕一个原则构建：

> **发不出去的，就不算发版。**

| 能力 | 说明 |
|------|------|
| **Agent + 硬 gate** | 客服节点是工具调用 Agent（搜话术 / 搜知识库 / 转人工），但输出离开节点前须经确定性 gate 校验：是否 `submit_reply`？证据是否来自本轮工具结果？是否通过输出 guard？失败则注入警告并重跑；重试用尽则转人工。 |
| **证据或转人工** | `submit_reply` 必须附带证据（话术族或 KB chunk id），且证据必须来自本轮对话中工具的真实返回；伪造引用在工具层被拒绝。 |
| **评测闸门发版** | 内置套件（`must_abstain`、`cross_kb_isolation`、`template_hit`、`paraphrase_recall` 等）在 CI 中运行；P0 失败阻止合并。 |
| **按业务线配置** | `assets/{groupId}/config.yaml` 驱动组件启停（translate / intercept / guard）与 Agent 参数（工具包、迭代预算、gate 重试），deep-merge 到全局配置之上。 |
| **多库硬隔离** | 租户 / 业务线边界在评测中作为不变量验证，而非寄希望于 prompt。 |
| **自备模型** | 你提供 OpenAI 兼容的 LLM + embedding（框架惯例）。Themis 提供 Agent、硬门禁、证据、评测与嵌入式向量索引——不托管演示大脑。 |
| **CI 离线 mock** | 树内 mock **仅**用于贡献者测试与 `pnpm eval:p0 --deps mock`——不是产品快速开始。 |

## 快速开始

需要 Node ≥ 22、pnpm，以及**你的** OpenAI 兼容 LLM + embedding。演示线 **Themis Helpdesk**（`G-themis`）：用本仓库文档蒸馏的话术/KB 做自助客服。

```bash
pnpm install
cp config.example.yaml config.local.yaml
# 编辑 llm.* 与 embedding.*

pnpm demo                                         # 播种 G-themis + 一次真实回复
pnpm cli --group G-themis "What is the hard gate?"

pnpm dev                                          # API :8080
NEXT_PUBLIC_USE_MOCK=0 pnpm web                   # :3100/playground → G-themis

pnpm typecheck && pnpm test
pnpm eval:p0 --deps mock --allow-known-failures   # 仅 CI 机制门禁
```

教程：[docs/zh-CN/getting-started.md](./docs/zh-CN/getting-started.md)。技术栈（你带什么 / Themis 跑什么）：[docs/zh-CN/guides/local-stack.md](./docs/zh-CN/guides/local-stack.md)。

## 架构

外层是确定性控制流；内层客服节点是基于 metis 的工具调用 Agent：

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
        AG["runAgentLoop (@themis/metis-core)"] --> T1[search_templates]
        AG --> T2[search_kb]
        AG --> T3[escalate_to_human]
        AG --> T4["submit_reply（须带证据）"]
        MEM[(memory：会话历史)] --> AG
    end
```

`input_type` 约定：

| 值 | 含义 |
|----|------|
| `0` | 自动回复（纯话术证据，`matched_type` 为话术族） |
| `1` | 转人工（弃答、拦截、gate 失败等） |
| `2` | 转人工并附带 AI 建议（KB 证据支撑的生成回复） |

会话层（8 秒合并、人工接管）由 `fsm` / `conversation` 在 channel 入口包裹 `runReply`；evals runner 也直接驱动该函数。详见 [`packages/core/src/flow.ts`](./packages/core/src/flow.ts)。

## 仓库地图

| 目录 | 说明 |
|------|------|
| [`packages/`](./packages/) | 库 monorepo（`@themis/*`）：contracts、core 控制流、metis-core/protocol、agent 节点与硬 gate、harness 工具包、rag、guard、channel、store、mocks 等 |
| [`apps/`](./apps/) | 可运行程序：`server`、`cli`、`web`（[开发者 playground / 运维控制台（预览）](./apps/web/README.md)）、`widget`、`runtime`（依赖组装） |
| [`evals/`](./evals/) | 评测套件、数据集、runner、P0 CI 闸门——一等公民 |
| [`examples/`](./examples/) | 脱敏演示资产（如 `G-demo`）；真实业务线复制到 gitignored 的 `assets/` |
| [`deploy/`](./deploy/) | `docker-compose` 等部署资产 |
| [`docs/`](./docs/) | 文档站源码 — 在 `docs/` 编辑 Markdown；线上站点 [starcloud530.github.io/open-themis](https://starcloud530.github.io/open-themis/) |

`assets/` 存放本地业务配置与话术 / 知识库，**不入库**；演示请用 `examples/G-demo`。内部业务数据与工业评测已迁出，见 [docs/zh-CN/INTERNAL.md](./docs/zh-CN/INTERNAL.md)。

## 文档

**在线文档：** [https://starcloud530.github.io/open-themis/](https://starcloud530.github.io/open-themis/) · 本地预览：`pnpm docs:dev`（或 `pnpm docs:build && pnpm docs:preview`）

| 文档 | 说明 |
|------|------|
| [docs/zh-CN/README.md](./docs/zh-CN/README.md) | 文档索引（中文） |
| [docs/zh-CN/concepts/eval-gate.md](./docs/zh-CN/concepts/eval-gate.md) | P0 评测闸门 |
| [docs/zh-CN/getting-started.md](./docs/zh-CN/getting-started.md) | 5 分钟跑通：安装 → 演示业务线 → 第一次对话 |
| [apps/web/README.md](./apps/web/README.md) | 开发者 playground / 运维控制台（预览）；epic [#14](https://github.com/starcloud530/open-themis/issues/14) |
| [docs/zh-CN/concepts/architecture.md](./docs/zh-CN/concepts/architecture.md) | 架构：外层 flow + 内层 Agent + 硬 gate |
| [docs/zh-CN/concepts/input-type.md](./docs/zh-CN/concepts/input-type.md) | `input_type` 0/1/2 与人工协同 |
| [docs/zh-CN/concepts/evidence-and-gate.md](./docs/zh-CN/concepts/evidence-and-gate.md) | 证据收集与硬 gate 机制 |
| [docs/zh-CN/concepts/multi-kb-isolation.md](./docs/zh-CN/concepts/multi-kb-isolation.md) | 多知识库 / 业务线隔离 |
| [docs/zh-CN/guides/evals.md](./docs/zh-CN/guides/evals.md) | 编写评测集与跑 P0 闸门 |
| [docs/zh-CN/guides/self-hosting.md](./docs/zh-CN/guides/self-hosting.md) | Docker 部署与配置 |
| [examples/G-demo/README.md](./examples/G-demo/README.md) | 演示业务线资产说明 |
| [deploy/README.md](./deploy/README.md) | Compose 部署说明 |
| [evals/README.md](./evals/README.md) | 评测目录结构与 runner 用法 |

## 评测

```bash
pnpm eval:p0                        # 真实依赖下的完整 P0 闸门
pnpm eval:p0 --deps mock            # 离线机制回归（CI 同款）
pnpm eval:p0 --group G-demo         # 单演示业务线
```

套件同时断言回复契约与 Agent 提交的证据（`reply_family_match` 读取证据族；gold 文本相似度仅为参考，Agent 可改写核准话术）。报告输出到 `evals/reports/`（gitignored）。

## 参与贡献

见 [CONTRIBUTING.zh-CN.md](./CONTRIBUTING.zh-CN.md) 与 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。每个 PR 须通过 CI 三闸门：`typecheck`、`vitest`、mock P0（`pnpm eval:p0 --deps mock --allow-known-failures`）。变更记录见 [CHANGELOG.md](./CHANGELOG.md)。

## 许可证

[Apache-2.0](./LICENSE)
