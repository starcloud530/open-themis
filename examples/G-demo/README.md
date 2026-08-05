# G-demo：脱敏演示业务线

真实业务资产（`assets/{groupId}/`）不入库；这份演示资产展示一条业务线的完整形态：

```
G-demo/
├── config.yaml   # 组配置：组件启停 + Agent 工具包/硬 gate 参数（deepMerge 到全局配置之上）
├── qa.jsonl      # 话术库：question / type（话术族）/ answer[]
└── kb/*.md       # 知识库文档（RAG 入库源）
```

## 试用

```bash
# 零依赖离线 mock（不需要复制 assets）
pnpm cli --group G-demo --message "how do i cancel my subscription?" --mock

# 或使用本目录资产（复制到 gitignored 的 assets/）
cp -r examples/G-demo assets/G-demo
pnpm cli --group G-demo --message "how do i cancel my subscription?"
```

离线 mock 即可跑通：Agent 会调 `search_templates` 命中 `cancel_subscription`
话术族，带证据 `submit_reply`，硬 gate 校验后以 `input_type=0` 自动回复。
