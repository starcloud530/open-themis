# @themis/web

Themis AI 客服管理台（Next.js App Router）。

## 开发

```bash
# 根目录
pnpm install
pnpm --filter @themis/web dev
```

默认 Mock 模式，访问 http://localhost:3100

## 环境变量

| 变量 | 说明 | 默认 |
|------|------|------|
| `NEXT_PUBLIC_USE_MOCK` | `0` 切真实 API，其他值走 Mock | Mock 开启 |
| `NEXT_PUBLIC_THEMIS_API` | 后端地址 | `http://localhost:8080` |

## 页面

- `/kb` — 知识库与话术库
- `/sessions` — 会话列表与详情
- `/traces/[id]` — Trace 瀑布视图
- `/evals` — 评测看板（按 G-themis/G-demo 分线）
- `/settings` — 连接设置
