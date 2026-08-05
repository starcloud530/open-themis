# deploy/

> **脚手架 / 镜像未发布：** 当前仅适合本地或内网试部署。`ghcr.io/TODO-org/themis` 为占位；lite 与 Helm 为 Planned，**不是**生产一键交付。

## 干什么的

部署资产。`docker-compose.yml` 是全栈自托管的 Compose 脚手架（themis + **web（开发者 playground / 运维控制台预览，非生产 IAM）** + postgres + qdrant）。见 [apps/web/README.md](../apps/web/README.md)、epic [#14](https://github.com/starcloud530/open-themis/issues/14)。

**当前状态**：标准 Compose 为可编辑脚手架；镜像名在首次正式发布前为占位符。lite 单容器版与 Helm **尚未交付（Planned）**。

## 文件组织

```
deploy/
├── docker-compose.yml        # 标准版：themis + postgres + qdrant + web（脚手架）
├── docker-compose.lite.yml   # Planned：单容器 SQLite + 内嵌向量库
└── helm/                     # Planned：K8s Chart
```

实际目录中目前仅有 `docker-compose.yml` 与本 README；lite 与 helm 为规划项，未入库。

## 使用

```bash
cd deploy
cp ../config.example.yaml ./config.yaml   # 仓库根模板，填入 LLM key 等
docker compose up -d
# web 开发者 playground / 运维控制台（预览）→ http://localhost:3000 ；API http://localhost:8080
```

配置模板路径为**仓库根** `config.example.yaml`，不是 `config/config.example.yaml`。

Compose 将 `./config.yaml` 挂载为容器内 `/app/config.yaml`。业务资产 `assets/{groupId}/` 须另行准备（见 [docs/guides/self-hosting.md](../docs/guides/self-hosting.md)）。

## 约定

- compose 里的镜像 tag 跟随 release 版本；`latest` 仅用于文档演示，当前为 `ghcr.io/TODO-org/themis:latest` 占位
- 任何新增必需服务（如 redis）都要同步评估 lite 版是否能继续零依赖——lite 版的存在优先级高于功能完整性

## 文档

- [docs/guides/self-hosting.md](../docs/guides/self-hosting.md) — 部署步骤与端口
- [docs/guides/config.md](../docs/guides/config.md) — 配置项说明
- [docs/api/reply.md](../docs/api/reply.md) — API 契约
