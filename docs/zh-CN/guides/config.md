[English](../../guides/config.md) | **简体中文**

# 配置说明

Themis 配置由仓库根 `config.example.yaml` 与每组 `assets/{groupId}/config.yaml` deep-merge 组成。本地秘密文件：`config.local.yaml`（gitignore）。

## 快速复制

```bash
cp config.example.yaml config.local.yaml
```

或通过环境变量：`THEMIS_CONFIG`、`THEMIS_LLM_API_KEY`、`THEMIS_LLM_BASE_URL`、`THEMIS_LLM_MODEL` 等。

默认 **mock** provider，零外部依赖即可跑通 CLI 与 mock P0。

## 全局配置（`config.example.yaml`）

### server

| 键 | 默认 | 说明 |
|----|------|------|
| `server.port` | `8080` | HTTP API 端口 |

### llm

| 键 | 说明 |
|----|------|
| `provider` | `mock` \| `openai` \| `anthropic` \| `ollama` \| `oneapi` |
| `base_url` | OpenAI 兼容端点 |
| `api_key` | API 密钥 |
| `model` | 如 `gpt-4o-mini` |

### embedding

| 键 | 说明 |
|----|------|
| `provider` | `mock` \| `openai` \| `byteplus` |
| `model` / `dimension` | 变更模型或维度须清空 `storage.data_dir` 并重新入库 |

### storage

| 键 | 说明 |
|----|------|
| `driver` | `memory` \| `mongo` |
| `data_dir` | 嵌入式向量库文件目录 |
| `mongo_uri` | Mongo 连接串（`driver: mongo` 时） |

### conversation

| 键 | 默认 | 说明 |
|----|------|------|
| `merge_window_seconds` | `8` | 连发消息合并窗口 |
| `human_takeover_mutes_ai` | `true` | 人工接管后 AI 让位 |

### rag

| 键 | 说明 |
|----|------|
| `top_k` | 检索条数 |
| `score_threshold` | 相似度阈值 |

### guard

| 键 | 说明 |
|----|------|
| `forbid_commitments` | 禁越权承诺 |
| `blacklist` | 额外黑名单词条 |

### trace

| 键 | 说明 |
|----|------|
| `enabled` | 是否记录 trace |
| `langfuse_dual_write` | 可选 Langfuse 双写 |

## 组配置（`assets/{groupId}/config.yaml`）

覆盖项示例（见 `examples/G-demo/config.yaml`）：

- `components.intercept` / `translate` — 组件启停
- Agent 工具包、迭代预算、gate 重试次数
- 组级 rag / guard 覆盖

有效配置 = `deepMerge(全局, 组文件)`。

## Docker Compose

Compose 使用 `deploy/config.yaml`（从 `config.example.yaml` 复制）。路径为**仓库根**的 `config.example.yaml`，不是 `config/config.example.yaml`。

见 [self-hosting.md](./self-hosting.md)。

## 相关文档

- [concepts/architecture.md](../concepts/architecture.md) — 配置如何驱动 flow
- [concepts/multi-kb-isolation.md](../concepts/multi-kb-isolation.md) — 多 `group_id` 资产布局
