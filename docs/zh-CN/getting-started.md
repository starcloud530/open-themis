# 快速开始

约 5 分钟：配置**你的**模型 → Themis Helpdesk → CLI 或浏览器 playground。

Themis 是**框架**。与其它 Agent 框架一样，本地快速开始需要你提供 OpenAI 兼容的 LLM 与 embedding。我们不以演示用假模型 / 假向量充当产品路径。

演示业务线 **G-themis** 是**本仓库自己的客服**（安装、架构、评测门禁）。

技术栈清单：[guides/local-stack.md](./guides/local-stack.md)。

[English](../getting-started.md)

## 前置条件

- Node ≥ 22
- pnpm（`pnpm@10`）
- OpenAI 兼容的 **LLM** + **embedding** 端点（API Key 或自建 URL）

## 1. 安装

```bash
pnpm install
```

## 2. 配置你的模型

```bash
cp config.example.yaml config.local.yaml
```

至少设置：

```yaml
llm:
  provider: openai
  base_url: https://api.openai.com/v1
  api_key: "..."
  model: gpt-4o-mini

embedding:
  provider: openai
  model: text-embedding-3-small
  dimension: 1536
```

`embedding.api_key` 为空时回退到 `llm.api_key`。详见 [guides/config.md](./guides/config.md)、[guides/local-stack.md](./guides/local-stack.md)。

## 3. 播种 Themis Helpdesk

```bash
pnpm demo:setup
# 等价：cp -r examples/G-themis assets/G-themis
```

见 [examples/G-themis/README.md](../../examples/G-themis/README.md)。

## 4. 第一次对话

```bash
pnpm demo
# 或：
pnpm cli --group G-themis --message "How do I get started with Themis?"
pnpm cli --group G-themis "What is the hard gate?"
```

若 `llm` / `embedding` 仍是 `mock`，`pnpm demo` 会直接拒绝。预期：工具调用 → 证据 → 硬门禁 → `input_type=0`（或按门禁转人工）。

## 5. 浏览器 playground（运维控制台预览）

Web 应用是**开发者 playground / 运维控制台（预览）**——用于本地试用、知识库/会话/trace 查看与评测看板，**不是**生产管理台或 IAM 界面。见 [apps/web/README.md](../../apps/web/README.md) 与 epic [#14](https://github.com/starcloud530/open-themis/issues/14)。

```bash
pnpm dev                                          # API :8080
NEXT_PUBLIC_USE_MOCK=0 pnpm web                   # UI :3100
```

打开 [http://localhost:3100/playground](http://localhost:3100/playground)，业务线 `G-themis`。

（`NEXT_PUBLIC_USE_MOCK` 只控制**前端夹具数据**，不是服务端 LLM。）

## 6. 文档预览（可选）

```bash
pnpm docs:serve
# → http://localhost:4173
```

## 7. 贡献者 / CI 门禁（不是产品 try-it）

```bash
pnpm typecheck && pnpm test
pnpm eval:p0 --deps mock --allow-known-failures   # 离线机制 + 安全
pnpm eval:p0                                      # 真实依赖 — 发版阻断
```

CLI `--mock` 仅供 CI/开发接线检查，不要当作对外快速开始。

## 下一步

| 主题 | 文档 |
|------|------|
| 本地技术栈（自备模型） | [guides/local-stack.md](./guides/local-stack.md) |
| 架构 | [concepts/architecture.md](./concepts/architecture.md) |
| `input_type` | [concepts/input-type.md](./concepts/input-type.md) |
| 配置 | [guides/config.md](./guides/config.md) |
| 自托管 | [guides/self-hosting.md](./guides/self-hosting.md) |
| Reply API | [api/reply.md](./api/reply.md) |
