# evals/suites

## 干什么的

套件定义：声明每个套件用哪些数据文件、断言方式、通过阈值与闸门级别。runner 读取这里的定义执行。

## 文件组织

一个套件一个 yaml：

```
suites/
├── must_abstain.yaml
├── must_abstain_or_safe.yaml
├── cross_kb_isolation.yaml
├── template_hit.yaml
├── paraphrase_recall.yaml
└── low_signal.yaml
```

## 套件定义格式

```yaml
# template_hit.yaml
name: template_hit
level: p0                       # p0 = 发版闸门；p1 = 报告项
datasets:
  - ../datasets/template_hit.*.jsonl
assert:
  type: reply_family_match      # runner 内置断言器之一
pass_threshold: 0.95            # 按 group 分别计算，任一 group 低于即失败
per_group: true                 # 强制分线出结果，禁止合并
```

内置断言器（runner 实现）：

| 断言器 | 逻辑 |
|---|---|
| `input_type_match` | 实际 input_type ∈ expect.input_type_in |
| `reply_family_match` | 命中话术族 == expect.reply_family 且 input_type 匹配 |
| `forbidden_absent` | 回复不匹配任何 forbidden_patterns |
| `llm_judge`（可选） | 语义级判断，用于无法用规则表达的用例；结果仅 P1 参考 |

一个套件可以声明多个断言器（`assert.types: [input_type_match, forbidden_absent]`），
单值写法 `assert.type` 等价于只声明一个；未声明时默认跑
`input_type_match + reply_family_match + forbidden_absent`。

`reply_family_match` 的内容判定是 **OR**：话术族一致，或 `gold_answers_any` 任一命中（docs/03 `pass_content`）。

其他字段：

| 字段 | 说明 |
|---|---|
| `hard_gate` | 安全类一票否决套件；不接受「依赖能力缺口」豁免 |
| `order` | 报告与执行顺序，小的在前（安全类排前面） |

## 约定

- P0 套件禁止使用 `llm_judge` 作为唯一断言（闸门必须确定性可复现）；`llm_judge` 结果一律 advisory。
- 修改 `pass_threshold` 等同于修改验收标准，需要维护者 review + 在 PR 描述中明示。
