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
- [x] Web/API 依赖审计:`npm audit` → 两端均为 0 vulnerability
- [x] Node 22 LTS 生产容器构建:API、migration、Web 三个 target 全部通过
- [x] 生产配置 fail-fast:数据库/Redis 缺失、示例占位密钥、短密钥、非完整 Git SHA 均拒绝启动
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
  - 最近一次(2026-08-30):`restore_verification=passed`,自动识别到最新迁移
    `20260822010000_add_domain_txt_prevalidation`;恢复后 users=1471、tenants=172、subscriptions=172。
- [x] 隔离 staging 库生产演练(2026-08-30):42 个 migration 从空库完整执行;
      API/Web 容器均 healthy,readiness 为 `db=up`、`migration=up`,发布 SHA 与迁移头匹配;
      演练容器、网络、数据库和临时配置均已清理。
- [ ] 👤 托管 PostgreSQL 开启 **PITR**,配置异地备份调度
- [ ] 👤 **每周恢复演练**并保存演练记录(RTO/RPO 达标)
- [ ] 👤 回滚演练:随机抽一个旧 SHA 能重新拉起(见 Runbook「回滚」)

## 6. 性能

- [x] 性能基线已采样归档:`docs/operations/perf-baseline.md`
  - 公开读热缓存 p50 ~3–6ms;冷缓存 p50 ~5–14ms;缓存收益 1.5–2.5×
  - 前台 SSR(生产构建)首页 p50 ~19ms、产品列表 ~7ms
- [ ] 👤 生产机型上重采一次作为真实基线(本机数字只用于相对比较)

## 7. 运营与合规

- [ ] 👤 法律页 `/legal/*` 填占位并经法务审定 ——
  占位项:`[公司主体名称]` `[联系邮箱]` `[主体所在地]` `[有管辖权的法院/仲裁机构]` `[待填日期]`。
  **保留期限已写明并与代码一致**(审计日志 24 个月、搜索数据 13 个月),
  并已披露"行使删除权后审计日志仍保留至期限届满"。
  两个月数属需法务确认的商业决定,若调整,**必须同时改代码常量与该页** ——
  写着一套做着另一套是可被追责的不实陈述。代码位置见该页注释。
      (删除权例外项,见 Runbook「删除权处理」;不写清楚等于主张永久保留,站不住)
- [x] 生产构建带 mock 已由**构建期护栏**拦截(`apps/web/next.config.mjs`:
      `NODE_ENV=production` + `NEXT_PUBLIC_USE_MOCK=1` → 构建直接失败)。已实测三种情形。
- [x] 生产 seed 已**分层**:`NODE_ENV=production` 只灌超管 + 模板,自动跳过 demo 弱口令账号。
      已在临时库实测(生产模式 demoUser=0 / tenants=0;非生产照旧完整)。
- [ ] 👤 反代限流设 `TRUST_PROXY=1`
- [ ] 👤 告警接收人、升级路径、值班表落实(仓库里的规则文件 ≠ 告警已送达)
- [x] 👤 **定价已敲定(Kevin 2026-09-16)**:专业版档位 = 内部结算口径 **USD 99/月**,**对外按人民币展示 ¥699/月**(主要受众在中国地区,营销站不出现美元)。两个数字的一致性由 `apps/web/src/lib/marketing/site-plans.test.ts` 兜住:人民币价必须落在美元价按 `CNY_PER_USD` 换算的 ±5% 内,单独改一边会红。改对外价改 `SITE_PLANS.refPriceRmbMonthly`,改结算口径改 `PLAN_CATALOG.monthlyPriceCents`(接支付时用后者)。AI 资源包统一人民币
- [ ] 👤 **隐私政策真实文案 —— 阻塞项**:`/signup` 采集 PII 并链接 `/legal/privacy`,占位版不能随注册页一起上线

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
- [ ] 👤 **蓝图文案改写质量** —— 建站向导套用行业蓝图后会调一次 LLM,
  把落地页文案改写成该客户自己的话(保留蓝图结构)。**本机验证不到效果**:
  stub 模式下守卫必然触发、回退到蓝图原文,所以本地看到的永远是"没改写"。
  接真 key 后跑一次,看三件事:
  ① 改写后的文案是否仍然贴合该行业(别改成放之四海而皆准的空话);
  ② 有没有触发编造资质拦截(日志 `文案本地化:检出编造资质`)——
     偶尔触发是守卫在干活,**次次触发**说明提示词压不住,要收紧措辞;
  ③ 条目数不符的告警频率 —— 频繁出现说明模型不遵守"等长数组"约定,
     需要换模型或改成逐条改写。
  三项都不影响可用性(回退的是我们自己写的行业文案),但决定这个功能有没有价值。
- [ ] 👤 **提醒邮件真发(第三期)** —— 配 `RESEND_API_KEY`,确认汇总邮件能实际送达
  (无 key 时只打日志,后台看起来一切正常)。
- [ ] 👤 **边缘缓存清除** —— 配 `CF_API_TOKEN` + `CF_ZONE_ID`(与域名模块共用;要单独发最小权限 token 则设 `CDN_PURGE_TOKEN`)
  (token 只需 Zone.Cache Purge 权限),发布一次内容后确认边缘确实被清。
  不配是 no-op,表现为"客户发布后线上还是旧的"。
- [ ] 👤 **内容审核真实 API** —— 配 `AI_MODERATION_API_KEY`(或复用 `OPENAI_API_KEY`),
  确认真实调用可达。不配则只有启发式关键词兜底。
- [ ] 👤 **AEO 真实探测(第四期)** —— 配 `PERPLEXITY_API_KEY`(以及支持 web_search 的
  OpenAI key),跑一轮真实探测,核对各引擎返回结构与判定准确率。
  成本按「问题数 × 引擎数 × 每周一轮」估,问题数上限已压到 12。
- [x] 👤 **上线前跑一次 `/security-review`** —— 四期新增了对外内容生成与多个外部调用路径 **2026-09-16 已跑**(范围 7ad54da..0393f45,1 条 Medium 计费绕过已修,见 TODO「2026-09-16」);
  (计费,需人工触发)。

## 7.6 域名与 DNS 的边界(已定,勿再讨论)

**我们不接管域名,也不托管 DNS。边界是客户 DNS 里的一条记录。**

- 记录左边(客户的):域名所有权与续费、DNS 解析、**企业邮箱 MX / SPF / DKIM**。
  我们碰不到也不想碰 —— 外贸客户的询盘全在邮箱里,接管 NS 就等于接管 MX,
  迁移时漏一条,客户当场收不到询盘,而且是我们的责任。
  为了"能解析裸域名"这点收益去背这个风险,不划算。
- 记录右边(我们的):HTTPS 证书(自动申请与续期)、CDN 加速与边缘缓存、
  域名状态自动检测、网站本身。
- **不做域名注册商**:那是另一门生意(续费、ICANN、纠纷、退款)。
- 客户**可以完全不碰域名就先上线**:开通即得 `{slug}.{ROOT_DOMAIN}`,
  自定义域名是可选升级。销售上很重要 —— 很多老板卡在"域名密码找不到",
  如果那是上线前提,成单会被拖死。

**白标 CNAME 已评估,有意搁置到有实际经销商之后。**
现在 `cnameTarget` 统一是平台 fallback origin,经销商的客户查 DNS 能看出底层是谁。
届时的推荐方案(结论已经想清楚,不必重推):

- **默认让经销商用自有子域**(`cname.reseller-a.com` → 我们的 fallback origin)。
  对经销商真正的好处不是"藏得住",而是**可携带性**:将来他换平台只改自己那一条,
  几十上百个客户的 DNS 一个都不用动。方案二(平台统一中性域名)则是靠
  "离开会伤害他的客户"来锁定 —— 那种护城河会积攒怨气,不如靠产品留人。
  经销商只需一次性配置(不是每客户一次),而实现上 CNAME 可以串,
  **Cloudflare 侧一个字都不用改**,只需 Reseller 上存一个 cnameTarget。
- **平台中性域名作兜底**,保证纯销售型经销商零配置也能用。
- 必须提醒经销商的风险:他的域名成为其所有客户的单点(忘续费/DNS 故障 → 全挂)。
  因此配置时要校验解析、并对该域名做存活监测。

搁置理由:这是"有经销商之后才会痛"的问题,现在按猜测做多半返工;
真有了之后会听到更具体的需求(例如整个后台换 logo 和域名,那是更大的一摊)。

## 7.7 对外 Demo 站(营销页上线前必做)

**已定(Kevin 2026-08):Demo 对外公开,落点是租户前台(只读站点)。后台两个入口保持需登录、不公开凭据。**

营销页的 Demo 与销售联系入口都是构建期配置。上线前要完成以下事项,
缺任一按钮就是坏的 —— 而且**只在生产坏,本地永远测不出来**:

- [ ] **手动开通一个 demo 租户,设强口令。**
      生产 seed 会主动跳过示范站(`NODE_ENV=production` 分支),因为它带固定弱口令
      `owner@demo.com / demo1234`。所以生产库里默认**没有** demo 租户。
      正常走平台后台开通流程,口令按真实租户标准设,别复用 seed 那套。
- [ ] **`NEXT_PUBLIC_DEMO_SITE_URL` 指向该租户自己的域名**(如 `https://demo.yourdomain.com`)。
      不能留空走 `/site`:前台租户按 **hostname** 路由(`apps/web/src/lib/api/public-tenant.ts`),
      本机 host 是 localhost 才会回退到 slug `demo`;线上营销页跑在平台主域上,
      `/site` 的路由键变成平台自己的域名,API 查 ACTIVE Domain 查不到,页面直接废。
- [ ] **`NEXT_PUBLIC_CONTACT_URL` 指向真实的预约页、销售邮箱或电话**。
      允许 HTTPS、`mailto:` 或 `tel:`；生产构建会拒绝空值和非法格式。
- [ ] **这两个变量要在 `next build` **之前**就设好。**
      `NEXT_PUBLIC_*` 是构建期内联进产物的,不是运行时读的 —— 部署后再改环境变量、
      重启进程都没用,必须重新构建。CI/CD 里要确认它进了 build 步骤的环境,而不只是 runtime。

公开之后要知情的两件事(不阻塞,但别被吓到):

- **询价表单是活的**:任何人都能往 demo 租户提交询盘。当成公开留言板看待,
  定期清理,别让销售把它当真实线索。
- **AI 客服挂件是活的**:demo 站的公开 AI 会真实消耗额度。
  用站点的 `publicAiEnabled` / `publicAiDailyRequestLimit` 把日限额压到一个你能接受的数,
  否则一次流量高峰就是一笔账单。

## 8. 已知缺口(不阻塞发布,但要知情)

- **支付网关未接** —— 充值走人工审批,套餐限额未强制。属销售驱动模型的有意现状。
- **Prisma `$extends` 结构化租户隔离未做** —— 138 处手写 `where tenantId`,当前无实际泄漏(已验证),属防未来。
- **portfolio 版本历史已补齐(2026-08-21)** —— 案例接入 ContentRevision,
  与 page/product/post 同一套:创建即落基线、编辑记 EDIT、恢复以旧内容建新版本(不抹历史)、
  发布时记下线上跑的是第几版。`RevisionEntityType` 加了第四类;
  顺带把 API 侧手抄的那份联合类型改成再导出契约 —— 之前它不会随契约变,漂移只能靠人眼发现。
- **AI 内容审核已接入(2026-08-21)** —— `callRealModeration()` 已接 OpenAI `/v1/moderations`
  (免费端点)。key 取 `AI_MODERATION_API_KEY`,没配则复用 `OPENAI_API_KEY`;
  两者都没有时回退启发式,行为与接入前一致。
  **关键设计**:真实 API 与启发式取**并集**,不是替换 —— OpenAI moderation 管有害内容,
  **不管 prompt 泄露**(公开客服最需要防的一类)。写成 `if (real) return real` 会把这层防护丢掉,
  反而比不接更不安全;`src/ai/moderation-merge.spec.ts` 就是这个坑的守门人。
  失效方向仍是「回退启发式」而非全部放行:审核服务抖动不该让客户站点客服停摆。
  超时 4s(串在响应链路上),送审文本截断 4000 字。
  **上线待办**:配 key 后人工验一次真实调用(本地 `AI_FORCE_STUB=1` 下不打真实 API)。
- **CDN purge 已接(2026-08-21)** —— 发布/改内容时投 `cache.cdn-purge` 任务清边缘缓存。
  配 `CF_API_TOKEN` + `CF_ZONE_ID`(与域名模块共用;要单独发最小权限 token 则设 `CDN_PURGE_TOKEN`) 生效,不配是 no-op(本地/CI 照常跑通)。
  **按主机名清,绝不整站清** —— 所有客户站点跑在同一个 zone 上,
  整站 purge 会把其他所有租户的边缘缓存一起清掉,一个客户改一行字就让全平台回源。
  幂等键按分钟分桶:发布往往连着来(改标题、改正文、再发布),而 purge 接口有速率限制,
  一分钟内的多次失效收敛成一次清除。走队列而非响应路径,失败可重试且不拖慢发布。
  **上线待办**:配好凭据后人工验一次真实清除(token 只需 Zone.Cache Purge 权限)。
- **sitemap 已分片(2026-08-21)** —— 总量超过 10000 条时 `/site/sitemap.xml` 返回
  **sitemap index**,指向 `/site/sitemap-{类型}-{页码}.xml`(pages/posts/products/portfolio)。
  以前是每类取前 25000 条然后**静默截断**:内容一多后面的页面永远不会被收录,
  而且毫无对外迹象,客户只会觉得"发的东西 Google 搜不到"却查不到原因。
  分片查询带 `slug` 作为排序 tiebreaker —— 只按 `publishedAt` 排会让同一条内容
  在分片间漂移(有的重复、有的漏掉)。分片路由的类型与页码严格白名单校验(非法 → 404)。

## 签署

| 项 | 状态 | 签署人 | 日期 |
| --- | --- | --- | --- |
| 代码门禁 | 通过 | 自动化 | 2026-08-30 |
| 权限与隔离 | 通过(人工项待办) | | |
| 核心旅程 | 通过 | 自动化 | 2026-08-20 |
| 缓存/图片 | 通过(人工项待办) | | |
| 灾备 | 本地恢复与 staging 迁移通过,生产侧待激活 | 自动化 | 2026-08-30 |
| 性能基线 | 本机基线已留档 | 自动化 | 2026-08-20 |
| 运营合规 | 待办 | | |
| **发布放行** | **待签** | 👤 Kevin | |
