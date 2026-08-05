# fsm 状态机组件（通用内核 + 会话状态机）

一个文件夹两层结构：`core/` 是零业务语义的通用状态机构建器；`conversation/` 是基于它声明的客服会话状态机（本组件唯一一期使用方，二期 metis Agent 循环复用 core）。

```
fsm/
├── core/            # 通用内核：MachineDef / transition / Effect 类型，~100 行，不引 XState
└── conversation/    # 会话定制层：MachineDef 配置 + Effect runtime（Mongo persist/定时器/trace）
```

## core 通用内核：纯函数 + 副作用即数据

```typescript
interface MachineDef<S extends string, E extends { type: string }, Ctx> {
  initial: S;
  states: Record<S, {
    on?: Partial<Record<E["type"], {
      target: S;
      guard?: (ctx: Ctx, e: E) => boolean;
      effects?: (ctx: Ctx, e: E) => Effect[];   // 只声明，不执行
    }>>;
  }>;
}

interface Machine<S, E, Ctx> {
  // 纯函数：不碰 IO，返回新状态 + 待执行副作用清单
  transition(state: S, ctx: Ctx, event: E): { state: S; ctx: Ctx; effects: Effect[] };
}
```

`Effect` 为可判别联合（`persist` / `setTimer` / `clearTimer` / `emit` 等），由使用方 runtime 统一执行。

内核不变量：

1. `transition` 纯函数——转移表可穷举单测，评测 runner 可直接回放事件序列
2. 持久化与定时器清理必须以 Effect 声明，禁止在回调里直接 IO
3. 未声明的 (状态, 事件) 组合返回 `unhandled`（原状态 + emit trace），不抛错
4. 刻意不做：层级状态、并行状态、actor——需求出现前不加

## conversation 会话状态机

把散落在验收文档里的会话规则（8s 合并、人工接管静默、input_type 处置）收敛为一张转移表：

```
状态
  bot_active      AI 接待中（默认态）
  merging         8s 消息合并窗口（收集连续消息，窗口关闭合并为一次请求）
  processing      主链路处理中（intercept→translate→memory→CS Agent + 硬 gate）
  human_pending   已转人工，等待坐席认领（input_type=1/2 之后）
  human_active    人工接管中 —— AI 静默
  closed          会话结束

事件
  user_message    用户消息（任意模态，经 multi-processor 转文本）
  merge_timeout   合并窗口到期
  ai_reply        链路产出（携带 input_type 0=自动发出 / 1=仅转人工 / 2=转人工+AI建议）
  human_claim     坐席认领
  human_release   坐席释放（回到 bot_active）
  session_close   关闭（超时/用户结束/坐席关闭）
```

会话不变量（P0，逐条对应转移规则单测）：

1. **`human_active` 下任何 `user_message` 不得触发 AI 链路**——人工接手 AI 停止
2. **合并定时器随状态迁移显式清理**：离开 `merging` 必发 clearTimer Effect（内存纪律）
3. **状态持久化 Mongo，进程无状态**：任意时刻重启，会话可从存储恢复到正确状态
4. `input_type` 处置判定在本层收口：`runReply` / Agent 给出结论，会话层决定 0/1/2 并驱动状态迁移
5. 非法转移（如 `closed` 收到 `ai_reply`）记录 trace 并丢弃，不抛错阻塞链路

## 与评测的关系

多轮评测用例 = 事件序列回放：evals runner 按 case 注入事件流，断言状态轨迹与产出。转移表穷举测试覆盖全部 状态×事件 组合。

参考：agent-desk 会话状态机与 transfer 流程、tgo repos/tgo-api 会话服务边界。
