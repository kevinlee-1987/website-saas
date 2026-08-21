# 商业发布候选版签署单

> 节点 7 全量验收的收口清单。**打勾的前提是「已实际执行并留下可复现的证据」**,
> 不是「代码里应该没问题」。自动化能覆盖的已标注对应命令/用例;标 👤 的必须人工执行,我做不了。
>
> 相关:`docs/operations/deploy-runbook.md`(操作步骤)、`docs/operations/authz-matrix.md`(权限矩阵)、
> `docs/operations/perf-baseline.md`(性能基线)、`TODO.md`(上线前必办)。

## 1. 代码门禁(每次发布候选都要全绿)

- [x] API 全量 E2E:`cd apps/api && npm run test:e2e:all` → **39/39 套**
  - 前提见 `TODO.md` 的「本地跑全量 e2e 的四个前提」,缺任一会大面积假失败。
- [x] API 单测:`npm --prefix apps/api run test:unit`
- [x] Web 单测:`npm --prefix apps/web run test`
- [x] 两端 typecheck:`npx tsc --noEmit`(apps/api、apps/web 各一次)
- [x] Web lint:`npm --prefix apps/web run lint` → 0 error
- [x] 生产构建:`npm run build`(seo + api + web)
- [x] Migration:`npx prisma migrate status` → No pending migrations
  - [x] 新增迁移的**时间戳排在末尾**(见记忆/踩坑:排前面会让 fresh deploy 顺序错乱)

## 2. 权限与租户隔离

- [x] 权限矩阵已导出且与代码同源:`npx tsx scripts/authz-matrix.ts --out ../../docs/operations/authz-matrix.md`
- [x] 矩阵与真实响应一致:`npx tsx test/authz-matrix.e2e.ts` → **269 断言**,覆盖全部 80 条 GET 路由 × 四种租户角色 + 平台/渠道/买家/匿名
- [x] 跨租户:同一 token 换 slug 一律拒;按 id 直取他站资源 404
- [x] 买家门户身份与后台身份不通用
- [ ] 👤 **生产设 `METRICS_TOKEN`** —— `/metrics` 装饰器上无守卫,不设该变量则完全公开(矩阵脚注已列)
- [ ] 👤 **轮换平台超管口令 `kevinlee`** —— 旧口令进过 git 历史

## 3. 核心用户旅程

- [x] 端到端旅程:`npx tsx test/journey.e2e.ts` → **62 断言**
  开通租户 → OWNER 登录 → 配站 → 建/发布产品·页面·文章 → 访客可见性与 SEO 产物 →
  访客询价 + 表单询盘 → 线索自动汇入 → 分配负责人/推进/跟进记录 → 出报价 → 转订单 → 自动赢单 →
  漏斗数字 → 改内容重新发布即时可见 → 全程他站零可见。
- [x] 草稿内容对访客 404;发布后才可见
- [x] sitemap/robots 只暴露已发布内容,且每条 URL 都能真实打开(节点 7 验收修复,见下)

## 4. 缓存、图片与 CDN

- [x] 缓存与图片管线:`npx tsx test/cache-media.e2e.ts` → **60 断言**(Redis 与进程内回退两条路径各跑一遍)
- [x] 发布即失效(不等 TTL);租户之间缓存互不串
- [ ] 👤 **多实例必须配 `REDIS_URL`** —— 未配则发布失效只作用于单实例
- [ ] 👤 **CDN 按 Host 分桶** —— 忽略 `Vary: Host` 会把 A 租户页面发给 B 租户域名
- [ ] 👤 媒体公开 URL 配 `S3_PUBLIC_BASE`;对象存储**不得原地覆盖同名文件**(响应带 `immutable`)

## 5. 数据与灾备

- [x] 备份 → checksum → 临时库恢复 → 迁移/关键表/数据计数不变量:`scripts/ops/verify-local-backup.ps1`
  - 最近一次:`restore_verification=passed`,自动识别到最新迁移 `20260820151000_add_media_derivatives`
- [ ] 👤 托管 PostgreSQL 开启 **PITR**,配置异地备份调度
- [ ] 👤 **每周恢复演练**并保存演练记录(RTO/RPO 达标)
- [ ] 👤 回滚演练:随机抽一个旧 SHA 能重新拉起(见 Runbook「回滚」)

## 6. 性能

- [x] 性能基线已采样归档:`docs/operations/perf-baseline.md`
  - 公开读热缓存 p50 ~3–6ms;冷缓存 p50 ~5–14ms;缓存收益 1.5–2.5×
  - 前台 SSR(生产构建)首页 p50 ~19ms、产品列表 ~7ms
- [ ] 👤 生产机型上重采一次作为真实基线(本机数字只用于相对比较)

## 7. 运营与合规

- [ ] 👤 法律页 `/legal/*` 填占位并经法务审定 —— **必须写明审计日志的保留期限**
      (删除权例外项,见 Runbook「删除权处理」;不写清楚等于主张永久保留,站不住)
- [x] 生产构建带 mock 已由**构建期护栏**拦截(`apps/web/next.config.mjs`:
      `NODE_ENV=production` + `NEXT_PUBLIC_USE_MOCK=1` → 构建直接失败)。已实测三种情形。
- [x] 生产 seed 已**分层**:`NODE_ENV=production` 只灌超管 + 模板,自动跳过 demo 弱口令账号。
      已在临时库实测(生产模式 demoUser=0 / tenants=0;非生产照旧完整)。
- [ ] 👤 反代限流设 `TRUST_PROXY=1`
- [ ] 👤 告警接收人、升级路径、值班表落实(仓库里的规则文件 ≠ 告警已送达)
- [ ] 👤 定价数字敲定(营销页当前为建议价)

## 7.5 增长模块联调(部署到服务器后做)

> 四期增长功能的代码与自动化验证已全绿,但**外部服务全部走 stub**
> (仓库既有惯例:无 key 即 stub)。以下每一项都必须配好凭据后**人工验一次**,
> 否则功能在生产上是"看起来正常、实际什么也没连"。

- [ ] 👤 **Search Console 接入(第一期)** —— 建 Google Cloud 项目,启用
  **Google Search Console API** 与 **Site Verification API**;建 OAuth 客户端,
  填 `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET`。
  需要的 scope 两个:`auth/webmasters`(**不能用 `.readonly`** —— 要调 addSite 加 property)
  和 `auth/siteverification`。
  取 refresh token 时必须带 `access_type=offline` 与 `prompt=consent`,否则拿不到 refresh token。
  **同意屏幕不要停在 Testing**:该模式下 refresh token 7 天失效,届时所有站点同步会安静地停摆。
  发到 Production 时 `webmasters` 属敏感 scope,大概率要走应用验证(需授权域名 + 隐私政策地址,
  所以这一步依赖域名先落地)。
  **注意**:仓库里**没有实现 OAuth 授权回调** —— 取 token 是一次性手工动作,
  拿到后粘进 `/platform/gsc-accounts`。每个池子账号做一次。
  用**专用平台账号**,别用个人账号:每个 Google 账号最多绑 1000 个 property,账号即容量单位。
- [ ] 👤 **文章生成质量(第二期)** —— 配好任一 AI provider key 后跑一批真实产出,
  确认模型对 `[[fN]]` 出处标注规则的遵从度,据此判断默认 90% 的事实覆盖率阈值是否合适
  (遵从度差会大量退回待审;遵从度好可以再收紧)。
- [ ] 👤 **提醒邮件真发(第三期)** —— 配 `RESEND_API_KEY`,确认汇总邮件能实际送达
  (无 key 时只打日志,后台看起来一切正常)。
- [ ] 👤 **AEO 真实探测(第四期)** —— 配 `PERPLEXITY_API_KEY`(以及支持 web_search 的
  OpenAI key),跑一轮真实探测,核对各引擎返回结构与判定准确率。
  成本按「问题数 × 引擎数 × 每周一轮」估,问题数上限已压到 12。
- [ ] 👤 **上线前跑一次 `/security-review`** —— 四期新增了对外内容生成与多个外部调用路径
  (计费,需人工触发)。

## 8. 已知缺口(不阻塞发布,但要知情)

- **支付网关未接** —— 充值走人工审批,套餐限额未强制。属销售驱动模型的有意现状。
- **Prisma `$extends` 结构化租户隔离未做** —— 138 处手写 `where tenantId`,当前无实际泄漏(已验证),属防未来。
- **portfolio 未接版本历史** —— 案例模块已补齐(后台 CRUD + 公开前台 + 发布快照 + SEO 收录),
  但未接入 ContentRevision 版本时间线/恢复:那是 page/product/post 的闭合联合,加第四类要改契约。
  影响:案例没有「看历史版本/回滚」,其余发布语义与三者一致。
- **AI 内容审核真实 API 未接(已评估,有意暂缓)** —— `ai/safety.ts` 的 `callRealModeration()` 恒返 null,
  生产仅有启发式关键词兜底 + 流式逐段 `quickScan`。风险面:
  - 公开 AI 客服(`/site/ai-chat`)会把模型输出直接吐给**匿名访客**,关键词表挡不住改写/多语言/隐晦表达;
  - 审核失败(含未接入)一律「放行 + 回退启发式」,即失效方向是**开放**而非保守 —— 这是有意选择
    (审核不得阻断业务),但意味着没有真实审核时不存在兜底拦截。
  缓解:公开 AI 可按租户关闭(`publicAiEnabled`)并有日请求上限;接入点已预留,
  接 OpenAI `/v1/moderations`(免费端点)约半小时,无 key 时自动回退现有启发式。
  **有实际合规要求或放开公开 AI 给不可信流量前,应先接。**
- **CDN purge 未接** —— 发布失效只作用于本层缓存,边缘靠短 `s-maxage` 自然过期。
- **sitemap 未分片** —— 单类型上限 25000 条,超出会截断并打日志。

## 签署

| 项 | 状态 | 签署人 | 日期 |
| --- | --- | --- | --- |
| 代码门禁 | 通过 | 自动化 | 2026-08-20 |
| 权限与隔离 | 通过(人工项待办) | | |
| 核心旅程 | 通过 | 自动化 | 2026-08-20 |
| 缓存/图片 | 通过(人工项待办) | | |
| 灾备 | 仓库侧通过,生产侧待激活 | | |
| 性能基线 | 本机基线已留档 | 自动化 | 2026-08-20 |
| 运营合规 | 待办 | | |
| **发布放行** | **待签** | 👤 Kevin | |
