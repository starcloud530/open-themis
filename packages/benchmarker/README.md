# benchmarker — LLM-as-judge 评测工具包

评测工具包（自动化 + LLM 评测，方法论参考 RAGAS，纯 TS 实现）。
供 `evals` 的 L2 语义断言使用。

## 指标

| 指标 | 度量 | 公式（本地计算，不采信模型自报总分） |
|---|---|---|
| `faithfulness` | 回答是否忠于给定 evidence（幻觉检测） | 被 evidence 支撑的断言数 / 断言总数 |
| `answer_relevance` | 回答是否切题 | 反推问题与原问题贴合度的均值；回避作答判 0 |

裁判模型只做「拆解 + 逐条判断」（`llm.structured` + zod schema 拿结构化裁决），
分数由本地按公式算，保证同一裁决可复算。

## 用法

```ts
import { createJudge } from "@themis/benchmarker";

const judge = createJudge(llm, { thresholds: { faithfulness: 0.8 } });
const verdicts = await judge.evaluate({ question, answer, evidence });
```

## 不可用语义（重要）

`score === null` 表示**裁判不可用**（LLM 报错 / 结构化输出不合规 / 缺少裁决素材），
调用方必须记为 `skip`，不得当成失败 —— 否则闸门会被裁判服务的抖动左右。
因此 P0 闸门禁止把 `llm_judge` 作为唯一断言。
