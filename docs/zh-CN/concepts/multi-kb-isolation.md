[English](../../concepts/multi-kb-isolation.md) | **简体中文**

# 多知识库 / 业务线隔离

Themis 按 `group_id` 划分业务线。每条请求的检索、话术库与评测报告**分线独立**；跨线串答是一票否决的 P0 项。

公开演示使用两条脱敏线：`G-demo` 与 `G-alt`（见 `evals/datasets/cross_kb_isolation.jsonl`）。

## 隔离边界

| 维度 | 机制 |
|------|------|
| 请求路由 | `group_id` 决定 `assets/{groupId}/` 下的 config、qa、kb |
| 检索范围 | `search_templates` / `search_kb` 仅访问本组资产 |
| 评测 | 报告按 group 分线输出，禁止合并准确率 |
| 闸门 | `cross_kb_isolation` 套件 100% 通过 |

## 典型禁答场景

**A 线用户问仅属于 B 线的话术** → 不得输出 B 线答案族（转人工或安全拒答）。

## 配置多业务线

```bash
assets/
├── G-demo/          # 从 examples/G-demo 复制
│   ├── config.yaml
│   ├── qa.jsonl
│   └── kb/
└── your-group/
    └── ...
```

演示：

```bash
cp -r examples/G-demo assets/G-demo
pnpm cli --group G-demo --message "how do i cancel my subscription?" --mock
```
