# @themis/widget

Themis 嵌入式聊天挂件 —— 零框架 vanilla TS，单文件 IIFE 产物。

## 构建

```bash
pnpm install
pnpm --filter @themis/widget build
# 产物：dist/widget.js
```

## 本地演示

```bash
pnpm --filter @themis/widget dev
# 打开 demo/index.html
```

## 接入

```html
<script src="/path/to/widget.js"></script>
<script>
  ThemisWidget.init({
    apiBase: "https://themis-api.example.com",
    groupId: "G-themis",
    conversationId: "conv_xxx",  // 可选
    title: "在线客服",
    primaryColor: "#4f46e5",
  });
</script>
```

## 通信协议

1. 优先 `POST /v1/reply/stream`（SSE），按 `WireEvent` 渐进展示思考状态
2. SSE 失败自动降级 `POST /v1/reply` 一次性回复

## input_type 展示

| 值 | 展示 |
|----|------|
| 0 | 直接展示 AI 回复 |
| 1 | 「已为您转接人工客服」 |
| 2 | AI 建议 + 「人工客服稍后跟进」标注 |

## 特性

- Shadow DOM 样式隔离，不污染宿主页面
- 现代气泡 UI，含打字中/思考中状态
- gzip 友好，无 React 等重依赖
