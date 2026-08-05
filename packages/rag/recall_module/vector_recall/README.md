# vector_recall 向量召回

基于 **zvec**（阿里开源嵌入式向量库，官方 npm `@zvec/zvec`）的向量相似召回，进程内嵌入，无外部服务。

- 索引：HNSW（可选 INT8/INT4 量化）
- embedding 由 `component/ai/embed` 提供，本模块不直接调 LLM
- 知识库默认英语入库（见 `component/ai/translate`），query 检索前先翻译
- **按 `group_id` 隔离 collection**：跨库串答是 P0 验收红线，隔离在存储层保证，不靠过滤条件

输出统一召回条目：`doc_id、score、来源库、chunk 内容`，由上层 rag 做多路融合排序。
