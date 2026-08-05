[English](../../INTERNAL.md) | **简体中文**

# 内部材料边界（非公开）

与 Themis 开源产品无关的研究、竞品、业务资产与内部评测已迁出本仓库目录，**不删除**。

**归档位置：** 已迁至本公开仓之外的私有归档（本地研究用，不随公开仓分发）。  
维护者本地路径示例：`../archive/v1.1-research/`（相对上级工作区，非远程仓库内容）。

| 归档子目录 | 内容 |
|---|---|
| `github/` | 第三方/参考仓库本地克隆 |
| `workspace/` | 前后端对接草稿 |
| `benchmark/`、`benchmark-26.07-*` | 内部工业评测、飞书快照、运营原文 |
| `business-assets/` | 真实业务线 `G004` / `G010` 话术与配置 |
| `internal-evals/` | 业务评测种子与 datasets |
| `internal-acceptance/` | 内部验收/运营反馈文档（AC 原文） |
| `docs-metis-legacy/`、`docs-empty-shells/` | 冲突产品文档与空壳 |
| `parent-links/` | 原上级目录无关软链接（如 `ai`） |

公开仓仅保留：框架代码、`examples/G-demo` 脱敏演示、以及基于 `G-demo` / `G-alt` 的机制评测集。

**首次推送公开远程：** 必须基于干净树（orphan 分支或新仓库导入当前工作区），**禁止**推送仍含飞书快照、业务评测集或 `.workspace` 对接草稿的旧 Git 历史。推送前确认 `git ls-files benchmark .workspace` 为空。

本 `open-themis` 快照**无 `.git`** — 发布时需全新初始化。

**勿在公开渠道泄露：** 请勿在 issue / PR / 对外文档中粘贴归档内的群聊原文、客户信息或未脱敏 Wiki。

**无生产密钥：** 勿提交 `config.local.yaml`、API 密钥或真实 `assets/` 业务数据。
