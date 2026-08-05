# @themis/rag — 知识库检索

多路召回（向量 / 全文 / 图谱等）+ RRF 融合，为 Agent 的 `search_kb` 工具提供 `Rag` 实现。

- `createRag` / `createRagStorage` — 检索与底层存储（Ladybug / zvec 等）
- `createKbPipeline` — 建库流水线（分块、关键词、入库）
- `fuseHits` / `filterByThreshold` — 多源结果合并

业务线隔离依赖 `group_id` 与独立 KB 配置；`cross_kb_isolation` 套件覆盖串库风险。
