# Self-hosting (Docker Compose)

Current `deploy/` provides a **standard Compose scaffold**; image names are placeholders until first official release. Lite single-container and Helm chart **not yet delivered** (Planned).

[简体中文](./zh-CN/guides/self-hosting.md)

## Current layout

```
deploy/
├── docker-compose.yml   # themis + web + postgres + qdrant (scaffold)
├── docker-compose.lite.yml   # Planned: single container SQLite + embedded vector store
└── helm/                     # Planned: K8s Chart
```

`docker-compose.yml` notes: image tags activate after first release; currently `ghcr.io/TODO-org/themis:latest` placeholder.

## Deploy steps

```bash
cd deploy
cp ../config.example.yaml ./config.yaml   # fill LLM / embedding, etc.
# edit config.yaml: at least llm, embedding (or keep mock for scaffold smoke test)
docker compose up -d
```

| Service | Port | Notes |
|---------|------|-------|
| themis API | 8080 | `POST /api/v1/reply` |
| web playground / ops console (preview) | 3000 | `THEMIS_API_URL=http://themis:8080` — not production IAM; see [apps/web/README.md](../../apps/web/README.md) |
| postgres | internal | Metadata (Compose default) |
| qdrant | internal | Vector retrieval (Compose default) |

Compose mounts `./config.yaml` to container `/app/config.yaml`.

## Business assets

Compose **does not** include business templates or KB. Prepare `assets/{groupId}/` on the host and mount (mount details update with release image docs); for local dev copy `examples/G-demo` to `assets/G-demo`.

## Production notes

- Image tags follow release versions; docs may show `latest`; production should pin tags
- Changing embedding model or dimension is destructive: clear `storage.data_dir` and re-index
- New required services (e.g. Redis) must be weighed against lite zero-dep goal

Config details: [config.md](./config.md).

## Related docs

- [getting-started.md](../getting-started.md) — local non-Docker quick start
- [api/reply.md](../api/reply.md) — API contract
- [deploy/README.md](../../deploy/README.md) — deploy directory notes
