# embed 向量化组件

embedding 客户端统一封装，供 `rag/recall_module/vector_recall`（query 侧）与 kb 入库管道（文档侧）共用，保证**两侧模型与维度一致**。

## 对外接口

业务层只依赖 `@themis/contracts` 的 `EmbedClient`：

```ts
interface EmbedClient {
  readonly dimension: number;
  embed(texts: string[]): Promise<number[][]>;
}
```

`createEmbedClient(config.embedding)` 按 `provider` 装配具体后端，调用方无需感知协议差异。

## Provider 扩展

| provider | 协议 | 说明 |
|----------|------|------|
| `mock` | 本地确定性伪向量 | 离线评测，入库/查询同函数 |
| `openai` | OpenAI `/embeddings` | 标准 `input: string[]` |
| `byteplus` | BytePlus ARK `/embeddings/multimodal` | `input: [{type,text}]`，与 easy-rag 对齐 |

新增 provider 步骤：

1. 在 `packages/contracts` 的 `EMBEDDING_PROVIDERS` 增加标识
2. 在 `component/ai/src/embed/providers/` 实现 `EmbedProviderFactory`
3. 注册到 `embed/create-embed-client.ts` 的 `EMBED_PROVIDER_REGISTRY`

## 配置

```yaml
embedding:
  provider: byteplus
  base_url: https://ark.ap-southeast.bytepluses.com/api/v3/embeddings/multimodal
  api_key: <可与 llm 共用>
  model: ep-20260407151754-gcj67
  dimension: 1024
```

环境变量覆盖：`THEMIS_EMBED_API_KEY` / `THEMIS_EMBED_BASE_URL` / `THEMIS_EMBED_MODEL`。  
未配置 `embedding.api_key` 时自动复用 `llm.api_key`。

模型或维度变更 = 全量重建索引，属于 breaking change，必须走版本管理。
