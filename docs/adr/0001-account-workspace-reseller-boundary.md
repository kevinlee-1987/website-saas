# 保留现有表名并建立 Account / Workspace / Reseller 边界

现有 `User` 与 `Tenant` 已承载大量生产关系，直接重命名会制造高风险迁移，因此领域语言统一使用 Account 与 Workspace，同时暂时保留物理表名。Workspace 的商业归属用可空 `resellerId` 表达：空值为平台直营，非空值只能指向一个 Reseller；账号进入 Workspace 或 Reseller 必须分别通过独立 Membership，二者权限不互相继承。
