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

## 私有业务资产（`THEMIS_ASSETS_DIR`）

公开仓只保留 `examples/` 下的**演示**业务线（如 `G-themis`、`G-demo`）。内部/合作方业务资产必须留在公开 Git 历史之外。

| 设置 | 资产根目录 |
|------|------------|
| 未设置（默认） | `{仓库根}/assets` — 与现行为一致；已 gitignore；CI/裸 clone 无额外依赖 |
| `THEMIS_ASSETS_DIR=/path/to/private-assets` | 该目录作为资产根：业务线发现、组 `config.yaml`、`qa.jsonl`、`kb/` |

布局不变：`{assetsDir}/{groupId}/{config.yaml,qa.jsonl,kb/}`。

```bash
# 让 API（以及 CLI / 评测）指向仓库外的目录
export THEMIS_ASSETS_DIR=/path/to/your-private-assets
pnpm dev
# GET /v1/groups 与 playground 业务线切换器会列出该根下的子目录
```

**纪律：** 私有 `qa.jsonl` / KB / 组 YAML **永不**进入公开 PR。优先把目录放在仓库**外面**（或仅用已 gitignore 的 `{仓库根}/assets` 做本地临时文件）。不要把挂载目录里的业务内容提交进公开仓。

Server、CLI、真实依赖评测共用 `resolveAssetsDir()`——同一环境变量、同一根路径。

## 仅 CI 的 mock（不是 try-it）

```bash
pnpm eval:p0 --deps mock --allow-known-failures
pnpm cli --group G-themis "..." --mock   # 仅贡献者接线检查
```

不要把这些当成「下载试用」主路径。

## 下一步

- 教程：[getting-started.md](../getting-started.md)
- 部署：[self-hosting.md](./self-hosting.md)
