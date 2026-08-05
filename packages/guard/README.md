# @themis/guard — 输出安全

对 Agent 拟发送文案做确定性 + LLM 复核：禁词、越权承诺模式、必要时改写或 block。

实现 `@themis/contracts` 的 `Guard` 接口；在硬 gate 链路与 intercept 之后使用。禁词表可按业务线放在组配置或本地私有资产中。
