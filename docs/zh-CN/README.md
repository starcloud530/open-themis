[English](../README.md) | **简体中文**

# Themis 文档索引

面向开源贡献者与自托管用户。下列链接均在仓库内可点。

## 入门

| 文档 | 说明 |
|------|------|
| [getting-started.md](./getting-started.md) | 5 分钟跑通：安装 → Themis Helpdesk → CLI / playground |
| [guides/local-stack.md](./guides/local-stack.md) | 本地安装技术栈 + 相对生产的能力降配说明 |
| [guides/config.md](./guides/config.md) | 全局与组配置项 |
| [guides/group-policy-ui.md](./guides/group-policy-ui.md) | 运营：在 Settings 改管线策略（不含密钥） |
| [guides/self-hosting.md](./guides/self-hosting.md) | Docker Compose 部署 |
| [../../examples/G-demo/README.md](../../examples/G-demo/README.md) | 脱敏演示业务线资产 |
| [../../deploy/README.md](../../deploy/README.md) | `deploy/` 目录说明 |

## 核心概念

| 文档 | 说明 |
|------|------|
| [concepts/architecture.md](./concepts/architecture.md) | 外层 flow + 内层 Agent + 硬 gate |
| [concepts/input-type.md](./concepts/input-type.md) | `input_type` 0/1/2 与人工协同 |
| [concepts/evidence-and-gate.md](./concepts/evidence-and-gate.md) | 证据收集与硬 gate |
| [concepts/multi-kb-isolation.md](./concepts/multi-kb-isolation.md) | 多知识库 / 业务线隔离 |
| [concepts/eval-gate.md](./concepts/eval-gate.md) | P0 评测闸门（公开脱敏集） |

## 指南

| 文档 | 说明 |
|------|------|
| [guides/local-stack.md](./guides/local-stack.md) | 本地安装技术栈（mock / memory / 嵌入式向量） |
| [guides/group-policy-ui.md](./guides/group-policy-ui.md) | 运营：在 Settings 改管线策略 |
| [guides/evals.md](./guides/evals.md) | 运行 P0 闸门与读报告 |
| [guides/writing-evals.md](./guides/writing-evals.md) | 编写评测用例 |
| [../../evals/README.md](../../evals/README.md) | `evals/` 目录与 runner 详情 |

## API

| 文档 | 说明 |
|------|------|
| [api/reply.md](./api/reply.md) | `POST /api/v1/reply` 与 v0.0 兼容 |

## 其它

| 文档 | 说明 |
|------|------|
| [changelog-notes.md](./changelog-notes.md) | 目录名 v1.1 vs package 0.1.0 |
| [INTERNAL.md](./INTERNAL.md) | 内部/第三方材料迁出说明（非公开） |
| [../../CONTRIBUTING.zh-CN.md](../../CONTRIBUTING.zh-CN.md) | 贡献与 CI 三闸门 |
| [../../README.zh-CN.md](../../README.zh-CN.md) | 项目首页 |

## 约定

- 用户可见行为变更须同步文档
- 真实业务线资产与内部评测不进公开仓；演示用 `examples/G-demo`
- 文档站：VitePress，与 `docs/` 同源 — 在此编辑 Markdown；合并到 `main` 后自动重建站点
