# fulltext_recall 全文召回

基于 **zvec 原生 FTS**（v0.5+）的关键词/全文召回，与 vector_recall 同库同进程，无需外部搜索引擎（ES 等）。

- 分词：Unicode UAX #29 标准分词 + Snowball 词干化（34+ 语言）
- 可与向量召回合并为一次 `MultiQuery` 混合检索（dense + sparse + text + 标量过滤）
- 同样**按 `group_id` 隔离**

适合精确词命中场景（订单号、功能名、错误提示原文），补足向量召回的语义模糊问题。
