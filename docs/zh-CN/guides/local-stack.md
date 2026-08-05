# 本地快速开始技术栈

本地安装实际跑什么、**你必须自备什么**。Themis 是**框架**：不为 try-it 托管或伪造产品级大模型。

[English](../../guides/local-stack.md)

由 [getting-started.md](../getting-started.md) 引用。

## 定位（框架姿态）

| 层 | 谁提供 |
|----|--------|
| Agent 环、硬门禁、证据、评测 | **Themis**（本仓库） |
| LLM（对话 / 工具调用） | **你** — 任意 OpenAI 兼容端点（云、中转、自建……） |
| Embedding（RAG 真向量） | **你** — 通常同一家（`openai` / `byteplus`） |
| 磁盘向量索引 | **Themis** — 嵌入式 `@zvec/zvec` + `@ladybugdb/core`（`./data`，不必装 Qdrant） |
| 演示业务线 | **Themis** — `examples/G-themis`（本项目自助客服） |

与其它 Agent 框架相同：clone → 配置你的模型密钥 → 跑。**不以** mock LLM / 假向量冒充产品体验。

**Mock**（`provider: mock`、CLI `--mock`、`pnpm eval:p0 --deps mock`）仅用于 **CI 与贡献者机制门禁**。

## 本地仍然轻量的部分

| 关注点 | 本地默认 | 说明 |
|--------|----------|------|
| 进程 | 单 Node ≥ 22 | pnpm workspace |
| API | Hono `:8080` | `pnpm dev` |
| UI | Next.js playground `:3100` | `NEXT_PUBLIC_USE_MOCK=0 pnpm web` 对接真实 API |
| 存储 | `storage.driver: memory` | 以后可选 `mongo` |
| 向量库 | 嵌入式 zvec → `./data` | 无需 Docker / Qdrant / Milvus |
| 演示 KB | 小规模 `G-themis` | 够 dogfood 文档；不是生产语料 |

回答质量与召回取决于**你的**模型与 embedding；框架只强制 gate / 证据 / 隔离。

## 运行时与工具链

| 层 | 技术 |
|----|------|
| 语言 | TypeScript（ESM） |
| 运行时 | Node.js ≥ 22 |
| 包管理 | pnpm 10（workspace） |
| 开发执行 | `tsx` |
| 门禁 | `tsc`、Vitest、`pnpm eval:p0` |

## 应用入口

| 入口 | 技术 | 默认端口 |
|------|------|----------|
| CLI（`pnpm cli` / `pnpm demo`） | Node + NDJSON | stdout |
| HTTP API（`pnpm dev`） | **Hono** | `:8080` |
| Web playground（`pnpm web`） | **Next.js 16** + **React 19** + **Tailwind 4** | `:3100` |
| 文档预览（`pnpm docs:serve`） | `serve` | `:4173` |

## 产品快速开始必配

```bash
cp config.example.yaml config.local.yaml
```

最低配置：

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

storage:
  driver: memory
  data_dir: ./data
```

环境变量：`THEMIS_LLM_*` / `THEMIS_EMBED_*`。详见 [config.md](./config.md)。

更换 embedding 模型或维度：删除 `storage.data_dir` 后重新入库。

## 仅 CI 的 mock（不是 try-it）

```bash
pnpm eval:p0 --deps mock --allow-known-failures
pnpm cli --group G-themis "..." --mock   # 仅贡献者接线检查
```

不要把这些当成「下载试用」主路径。

## 下一步

- 教程：[getting-started.md](../getting-started.md)
- 部署：[self-hosting.md](./self-hosting.md)
