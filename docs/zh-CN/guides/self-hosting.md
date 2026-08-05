[English](../../guides/self-hosting.md) | **简体中文**

# 自托管部署（Docker Compose）

当前 `deploy/` 提供**标准 Compose 脚手架**；镜像名在首次正式发布前为占位符。lite 单容器版与 Helm Chart **尚未交付**（Planned）。

## 现状

```
deploy/
├── docker-compose.yml   # themis + web + postgres + qdrant（脚手架）
├── docker-compose.lite.yml   # Planned：单容器 SQLite + 内嵌向量库
└── helm/                     # Planned：K8s Chart
```

`docker-compose.yml` 注释标明：镜像 tag 在首次 release 后生效；当前为 `ghcr.io/TODO-org/themis:latest` 占位。

## 部署步骤

```bash
cd deploy
cp ../config.example.yaml ./config.yaml   # 填入 LLM / embedding 等
# 编辑 config.yaml：至少配置 llm、embedding（或保持 mock 仅用于联调脚手架）
docker compose up -d
```

| 服务 | 端口 | 说明 |
|------|------|------|
| themis API | 8080 | `POST /api/v1/reply` |
| web playground / 运维控制台（预览） | 3000 | `THEMIS_API_URL=http://themis:8080` — 非生产 IAM；见 [apps/web/README.md](../../../apps/web/README.md) |
| postgres | 内部 | 元数据（Compose 默认） |
| qdrant | 内部 | 向量检索（Compose 默认） |

Compose 将 `./config.yaml` 挂载到容器 `/app/config.yaml`。

## 业务资产

Compose **不包含**业务话术与知识库。需在宿主机准备 `assets/{groupId}/` 并挂载（具体挂载方式随 release 镜像文档更新）；本地开发可复制 `examples/G-demo` 到 `assets/G-demo`。

## 生产注意

- 镜像 tag 跟随 release 版本；文档演示可用 `latest`，生产应用固定 tag
- 更换 embedding 模型或维度为破坏性变更：须清空 `storage.data_dir` 并重新入库
- 新增必需服务（如 Redis）须评估 lite 版零依赖目标

配置项详解见 [config.md](./config.md)。

## 相关文档

- [getting-started.md](../getting-started.md) — 本地非 Docker 快速开始
- [api/reply.md](../api/reply.md) — API 契约
- [deploy/README.md](../../../deploy/README.md) — deploy 目录说明
