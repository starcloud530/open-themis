[English](../../guides/config.md) | **简体中文**

# 配置说明

Themis 配置由仓库根 `config.example.yaml` 与每组 `assets/{groupId}/config.yaml` deep-merge 组成。本地秘密文件：`config.local.yaml`（gitignore）。

**当前：** 编辑磁盘 YAML，或使用 **S1 预览工具**（[epic #14](https://github.com/starcloud530/open-themis/issues/14)）：[开发者 playground / 运维控制台（预览）](../../../apps/web/README.md) 的 `GET`/`PUT /v1/group/config` 会校验并将组策略写入 `assets/{groupId}/config.yaml`。可选 Bearer 鉴权：`THEMIS_WEB_TOKEN`（[#19](https://github.com/starcloud530/open-themis/issues/19)）。

## 快速复制

```bash
cp config.example.yaml config.local.yaml
```

或通过环境变量：`THEMIS_CONFIG`、`THEMIS_LLM_API_KEY`、`THEMIS_LLM_BASE_URL`、`THEMIS_LLM_MODEL`、`THEMIS_WEB_TOKEN`、`THEMIS_ASSETS_DIR` 等。

`THEMIS_ASSETS_DIR` 可覆盖资产根目录（默认 `{仓库根}/assets`），用于业务线发现、组 YAML、话术库与 KB 种子。私有业务线请指向公开 clone **之外** 的路径——见 [local-stack.md](./local-stack.md#私有业务资产themis_assets_dir)。

默认 **mock** provider，零外部依赖即可跑通 CLI 与 mock P0。产品快速开始（`pnpm demo`）须在 `config.local.yaml` 配置真实 `llm` + `embedding`。

## 全局配置（`config.example.yaml`）

基础设施与共享默认值。组文件通过 `deepMerge` 覆盖同名键。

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

### conversation（全局默认）

| 键 | 默认 | 说明 |
|----|------|------|
| `merge_window_seconds` | `8` | 连发消息合并窗口 |
| `human_takeover_mutes_ai` | `true` | 人工接管后 AI 让位 |

### rag（全局默认）

| 键 | 说明 |
|----|------|
| `top_k` | 检索条数（组 schema 要求 `>= 1`） |
| `score_threshold` | 相似度阈值（组 schema 为 `0`–`1`；低于阈值的命中丢弃） |

### guard（全局默认）

| 键 | 说明 |
|----|------|
| `forbid_commitments` | 禁越权承诺 |
| `blacklist` | 额外黑名单词条 |

### trace

| 键 | 说明 |
|----|------|
| `enabled` | 是否记录 trace |
| `langfuse_dual_write` | **占位（二期）。** 设为 `true` 时 runtime 启动会抛错 — `createLangfuseSink` 仍为 no-op 占位。二期实现前请保持 `false`。 |

## 组策略（`assets/{groupId}/config.yaml`）

按业务线的**策略旋钮**（见 `examples/G-demo/config.yaml`）。有效配置 = `deepMerge(全局, 组文件)`。

### meta

| 键 | 说明 |
|----|------|
| `group_id` | 业务线 id（如 `G-demo`） |
| `name` | 显示名称 |
| `locale` | 默认语言提示 |

### components（流程开关）

| 键 | 默认 | 说明 |
|----|------|------|
| `translate` | `true` | 外层是否执行 translate |
| `intercept` | `true` | Agent 前是否执行规则拦截 |
| `guard` | `true` | Agent 后是否执行输出 guard |

关闭的组件会跳过，trace 记录 `skipped`。这些开关**不等于** `agent.tools`（`kb` / `escalate` 等工具包）。

### agent

| 键 | 默认 | 说明 |
|----|------|------|
| `model` | （全局） | 可选：组级 LLM 模型覆盖 |
| `max_iterations` | `6` | 单次运行最大工具调用轮数（`>= 1`） |
| `tools` | `templates`, `kb`, `escalate` | Harness 工具包（`submit_reply` 恒挂载）。开源 `knownToolPackages()`：`templates`、`kb`、`escalate`、`image2text`。未知包名默认抛错；`collectTools(..., { strict: false })` 可 warn + skip。`image2text` 需注入 `VisionClient`，缺省返回英文不可用文案（不崩溃）。 |
| `system_prompt_suffix` | `""` | 追加到 system prompt 的业务说明 |
| `gate.max_retries` | `2` | 硬 gate 失败后的重跑次数（不含首次；`>= 0`） |
| `gate.require_evidence` | `true` | `submit_reply` 须带本轮证据 |

### intercept（规则层）

| 键 | 说明 |
|----|------|
| `blacklist` | 拦截词 |
| `whitelist` | 白名单（启用时） |
| `to_human_patterns` | 命中即转人工（规则优先于 LLM） |

### rag / guard / conversation（组级覆盖）

键与全局 `rag`、`guard`、`conversation` 相同 — merge 后组值优先。

## HTTP API（组配置）

S1 支持读写**组策略**对象（不含全局 `llm` / `embedding` 密钥）：

```
GET  /v1/group/config?group_id=<id>  → { "config": GroupConfig }
PUT  /v1/group/config?group_id=<id>  body GroupConfig → { "config": GroupConfig }
```

| 行为 | S1（预览） |
|------|------------|
| `PUT` 持久化 | 将校验后的 `GroupConfig` 写入 `assets/{groupId}/config.yaml`（与手工编辑同路径） |
| 热更新 | **进程内：** 缓存立即生效 — 后续 `resolve` / `GET` / `reply` 无需重启即可读到新配置 |
| 冷启动 | **进程重启：** 新 resolver 从磁盘加载（`assets/{groupId}/config.yaml` 与全局配置 deep-merge） |
| 密钥 | **不暴露** — `GroupConfig` 无 `llm.api_key` / `embedding.api_key`；`PUT` 不会写入全局密钥字段 |
| 鉴权 | 设置 `THEMIS_WEB_TOKEN` 后管理端 `GET`/`PUT`（及其他写操作）需 `Authorization: Bearer <token>`；未设置则开放（本地 / CI）。Web 端：`NEXT_PUBLIC_THEMIS_WEB_TOKEN` |
| UI | Settings → 组策略：按管线环节卡片（启停 + 参数），含 `agent.tools` / `max_iterations` / `rag.*` / `conversation.*`（[#43](https://github.com/starcloud530/open-themis/issues/43)、[#40](https://github.com/starcloud530/open-themis/issues/40)）。运营指南：[group-policy-ui.md](./group-policy-ui.md) |

启动时从磁盘加载 `assets/{groupId}/config.yaml`。`PUT` 会更新进程内缓存**并**覆盖组文件，重启后仍保留变更。

### Web 管理台 token（`THEMIS_WEB_TOKEN`）

可选共享密钥，用于**管理端** API（组配置、知识库、话术模板、评测用例、会话、轨迹、业务线等）。**未设置或为空**时不校验 — 本地开发与 CI 行为不变。

| 变量 | 位置 | 说明 |
|------|------|------|
| `THEMIS_WEB_TOKEN` | 服务端（`apps/server`） | 设置后对管理读/写接口启用 Bearer 鉴权 |
| `NEXT_PUBLIC_THEMIS_WEB_TOKEN` | Web（`apps/web`） | 管理请求携带 `Authorization: Bearer …`，须与服务端 token 一致 |

示例：

```bash
export THEMIS_WEB_TOKEN=change-me-in-production
export NEXT_PUBLIC_THEMIS_WEB_TOKEN=change-me-in-production
```

客服运行时 `GET`（`/healthz`、`/v1/reply`、`/v1/reply/stream`、`/v1/webhook`、话术检索）保持开放。管理只读（会话、轨迹、知识库、话术、业务线、组配置、评测等）在设置 token 后需 Bearer。

## Docker Compose

Compose 使用 `deploy/config.yaml`（从 `config.example.yaml` 复制）。路径为**仓库根**的 `config.example.yaml`，不是 `config/config.example.yaml`。

见 [self-hosting.md](./self-hosting.md)。

## 相关文档

- [group-policy-ui.md](./group-policy-ui.md) — 运营：在 Settings 改业务规则（不含密钥）
- [apps/web/README.md](../../../apps/web/README.md) — playground / 运维控制台（预览）
- [concepts/architecture.md](../concepts/architecture.md) — 配置如何驱动 flow
- [concepts/multi-kb-isolation.md](../concepts/multi-kb-isolation.md) — 多 `group_id` 资产布局
- Epic [#14](https://github.com/starcloud530/open-themis/issues/14) — S1 Web / 配置预览
