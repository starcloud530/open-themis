# 如何改业务规则（Settings）

面向运营 / 真人客服：在网页控制台调整**按业务线**的管线策略。本页不编辑 API 密钥或 LLM 接入。

[English](../../guides/group-policy-ui.md)

## 本页能改什么

打开 **设置 → 组策略**（`#policy`）。环节按**固定顺序**展示（不可拖拽重排）：

1. 会话合并 / 人工接管  
2. 进门拦截 Intercept  
3. 查询翻译 Translate  
4. 客服 Agent  
5. 知识召回 RAG  
6. 出口审核 Guard  
7. 转人工 Escalate  

每个环节有启用/禁用（或「始终启用」）与可展开参数。保存走 `PUT /v1/group/config`，写入 `assets/{groupId}/config.yaml`，并**进程内热加载**——下一轮 Playground 请求即可生效，无需重启。

### 两种「开关」不要混

| UI 开关 | 配置字段 | 效果 |
|---------|----------|------|
| Intercept / Translate / Guard | `components.intercept` / `components.translate` / `components.guard` | 关闭后外层流水线**跳过**该步 |
| RAG / 转人工（以及 Agent → 工具包） | `agent.tools`（`kb`、`escalate`、`image2text` 等） | 控制 Agent 可调用的**工具包**，不是 `components.*` |

`submit_reply` 始终挂载，且不得出现在 `agent.tools` 列表中。开关 RAG / 转人工会同步 Agent 环节里对应的工具包。在 **客服 Agent → 工具包** 可开关 `image2text`；未注入 Vision 客户端时返回不可用/passthrough，不会编造图片内容。

## 不在本页的内容

| 事项 | 去哪改 |
|------|--------|
| LLM / embedding、模型、**密钥** | `config.local.yaml` 或环境变量（`THEMIS_LLM_*` 等） |
| 话术 / 知识库**正文** | Templates / KB 页 |
| 管线**顺序** | 运行时硬编码 — 此处只控开关与参数 |

## 操作清单

1. 用业务线切换器选中目标组。  
2. 设置 → 组策略。  
3. 开关 **components** 环节：Intercept / Translate / Guard。  
4. 开关 **工具包**：RAG / 转人工（或在 Agent → 工具包里改）。  
5. 按需改 `max_iterations`、RAG `top_k` / 分数阈值（0–1）、会话合并窗口等。  
6. **保存组策略**，再到 Playground 发一条消息确认。  
7. 若直接改了磁盘 YAML，点 **重新加载** 刷新表单。

## 相关

- 字段说明：[config.md](./config.md)  
- 控制台概览：[apps/web/README.md](../../../apps/web/README.md)  
- Issues [#43](https://github.com/starcloud530/open-themis/issues/43)、[#40](https://github.com/starcloud530/open-themis/issues/40)、[#46](https://github.com/starcloud530/open-themis/issues/46)
