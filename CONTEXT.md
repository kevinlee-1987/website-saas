# SaaS 建站商业域

本上下文定义平台、渠道与客户在多站点建站产品中的身份和归属边界。

## Language

**Account**:
可登录平台的自然人身份；同一个 Account 可加入多个 Workspace 或 Reseller。
_Avoid_: User、客户账号、租户账号

**Workspace**:
一家客户组织的独立建站与运营空间，是内容、成员、站点和业务数据的隔离边界。
_Avoid_: Account、Site、客户

**Workspace Membership**:
Account 在某个 Workspace 中的角色关系；角色不属于 Account 本身。
_Avoid_: User role、全局角色

**Site**:
Workspace 对外发布的网站实例；Site 不是登录、计费或成员边界。
_Avoid_: Workspace、Tenant

**Reseller**:
获平台授权、代管一组 Workspace 的渠道组织；Reseller 不是 Workspace 的成员，也不能访问非归属 Workspace。
_Avoid_: Platform staff、Workspace owner、代理账号

**Reseller Membership**:
Account 在某个 Reseller 中的角色关系；一个 Account 可服务多个 Reseller，权限逐个归属计算。
_Avoid_: Platform role、Workspace Membership

**Platform Staff**:
平台运营方内部身份，可按平台角色管理全局资源；它不属于任何 Reseller 或 Workspace。
_Avoid_: Reseller admin、Workspace owner

**Ownership**:
Workspace 的商业归属。Workspace 要么由平台直营，要么归属一个 Reseller；归属变化必须由 Platform Staff 完成。
_Avoid_: Membership、登录权限

**Subscription**:
Workspace 的商业服务生命周期，持有套餐、状态、周期、宽限期与权益快照；它不等同于 Workspace 的平台封禁状态。
_Avoid_: Tenant.plan、AI 余额、Workspace status

**Entitlement**:
Subscription 授予 Workspace 的能力或数量上限。权益按写请求实时校验，不能从 JWT、前端或 `Tenant.plan` 推断。
_Avoid_: Feature flag、角色权限、模块开关

**Multi-Factor Authentication (MFA)**:
Account 在密码之外配置的 TOTP 第二因子；平台与 Workspace/Reseller 共用同一个 Account MFA 状态，Platform Staff 使用独立平台身份的 MFA 状态。
_Avoid_: Workspace setting、JWT role、短信验证码

**Audit Event**:
已认证主体对系统执行写请求后生成的只追加安全记录，包含主体、作用域、动作、结果、request ID 与时间，不包含请求正文或密钥。
_Avoid_: 应用日志、用户可编辑活动、分析埋点

**Background Job**:
需要持久化执行、重试和运营可见性的异步工作单元；可归属 Workspace 或 Reseller，并通过全局幂等键避免重复交付。
_Avoid_: 内存定时器、HTTP 请求内 fire-and-forget、审计事件

**Content Revision**:
Page、Product 或 Post 的不可变工作副本快照；每次创建、编辑、译文变更或恢复都会递增版本，恢复旧版会生成新版本而不是改写历史。
_Avoid_: Audit Event、数据库备份、公开版本

**Published Snapshot**:
访客当前看到的固定内容与 slug；后台继续编辑工作副本不会改变它，只有显式发布或到点的定时发布才能原子替换。
_Avoid_: 最新草稿、模板实时引用、浏览器缓存

## Business Rules

- 新 Workspace 与 Subscription 必须在同一数据库事务中创建；默认获得 14 天 TRIALING。
- ACTIVE 可写；PAST_DUE 默认保留 7 天宽限；SUSPENDED、CANCELED、EXPIRED 阻止受权益约束的新增或付费写操作。
- 套餐降级不删除成员、域名或内容；超过新上限时报告 over-limit 并阻止继续新增。
- 套餐变更持久化权益快照并同步旧 `Tenant.plan` 兼容字段；运行时只信 Subscription 快照。
- 成员、域名、产品、页面与表单的计数检查和创建在 SERIALIZABLE 事务中完成，避免并发超卖。
- 平台订阅变更必须带幂等键；同键同请求不重复执行，同键不同请求返回冲突。
- MFA challenge 只能换取一次完整登录会话；启用、撤销 MFA 与恢复码消费会校验数据库状态，安全状态变更立即吊销旧会话。
- TOTP secret 必须用独立生产密钥加密；恢复码只保存慢哈希且成功登录后原子消费，不得再次展示。
- Audit Event 由服务端写入且业务 API 不提供修改或删除能力；租户和渠道只能读取各自作用域，平台可读取全局事件。
- 审计不得保存请求正文、口令、token、MFA secret、恢复码或邮件正文；跨系统关联使用 request ID。
- Background Job 必须持久化状态、最大尝试次数、下次执行时间和 lease；多实例使用 `FOR UPDATE SKIP LOCKED` 领取，过期 lease 可恢复。
- 任务类型由服务端白名单执行；任务列表不返回 payload，失败任务由 Platform Staff 显式人工重试。
- Content Revision 与内容写入必须在同一事务内提交，版本号单调递增；历史记录不提供原地修改或删除接口。
- 恢复历史版本只更新工作副本并追加 RESTORE 版本，不得自动影响 Published Snapshot。
- Page、Product、Post 的公开详情、列表、slug、翻译和 sitemap/robots 均以 Published Snapshot 为准；保存草稿、绑定模板或模板上下架不能绕过显式发布。
- 定时发布由持久化 Worker 生成并冻结同样的 Published Snapshot；多实例领取规则与普通后台任务一致。

## Production Operations Rules

- 发布产物由不可变 `RELEASE_SHA` 标识；readiness 同时要求数据库可访问且必需 migration 已完成。
- migration 采用 forward-only expand/contract，失败会阻断新应用版本接流量；禁止生产 `db push/reset`。
- 应用容器无状态且只读；生产媒体必须进入 S3 兼容对象存储，不能依赖本地 `uploads/`。
- 托管数据库 PITR 与异地逻辑备份共同满足 RPO；备份只有在临时数据库成功恢复并验证关键表后才算有效。
- 指标标签不得包含 URL、Workspace、Account 或任意用户输入；监控端点必须由独立 token 和网络边界保护。
