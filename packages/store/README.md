# @themis/store — 持久化门面

话术库、会话、KB 文档等存储的统一 `Store` 工厂。

- `createStore(config)` — 按 `storage.driver` 选择 memory（委托 mocks）或 Mongo
- `createMongoStore` — 生产默认
- `MySql*` — 可选 MySQL 适配（模板/会话/文档分表）

类型与接口见 `@themis/contracts`；业务数据文件在仓外 `assets/{groupId}/`。
