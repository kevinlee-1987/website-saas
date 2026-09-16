# TODO / 现状快照

> 单一事实来源的待办清单 + 项目现状交接。更新于 **2026-09-16**。
> 文档索引见 `docs/README.md`;上线操作见 `docs/operations/deploy-runbook.md`;
> 已完成方案与历史记录已归档到 `docs/archive/`(每份顶部有时效标注)。

---

## 商业化推进路线（按验收 seam 顺序）

- [x] 六套行业专门设计：首页、目录、详情与询价准备按行业拆分；五金、个护、包装及后续箱包、机械、消费电子均完成，公开 Demo 内容页与可编辑包共用数据，入口截图同步。117 项前端测试、127 项 HTTP 检查通过；六套分批完成 390px 无横向溢出检查。见 [行业设计验收](docs/operations/industry-specific-design.md)。

### 2026-09-08 人工收款整改

- [x] 发布状态、AI 持久任务/额度补偿、编辑保护、修订权限、预览隔离、队列租约、媒体配额、价格统一及人工账务已实施。
- [x] 本轮针对性测试、隔离 PostgreSQL 并发、HTTP 修订流程、前后端构建及浏览器保存/重新发布已验证。
- [ ] 收费前补真实模型六类需求、邮件/域名 HTTPS、预发布重启恢复、生产备份/告警送达及公司/联系资料。不能用历史勾选代替本次环境验收。
- [x] 页面/文章/产品主编辑器本机副本恢复：7 天保留、分账号/网站/内容隔离、主动恢复、保存成功清理及标签页冲突提示；104 项前端测试通过。范围见 [恢复记录](docs/operations/editor-draft-recovery.md)。
- [x] 授权隔离账号浏览器验收：页面/文章/产品刷新后主动恢复、丢弃清理、新建页面关闭标签页后恢复均通过；未保存或发布服务器内容。
- [ ] 全移动端回归、孤儿媒体回收及业务级告警；跨设备草稿同步、浏览器进程崩溃/断电实测未完成。

详见 [整改与完工检查](docs/operations/release-remediation.md)、[人工收款操作说明](docs/operations/manual-billing-runbook.md)。本轮迁移仅应用隔离库，未部署生产。

### 历史验收记录

### 2026-09-08 行业展示体验

- [x] 模板选型简化：默认六套完整示范包，旧蓝图收进「更多模板」；首次流程与预览移除皮肤选择，高级外观先预览再保存并提供会话内恢复。见 [选型简化记录](docs/operations/template-choice-simplification.md)。

- [x] `/showcase` 六行业完整只读站：六栏目、每站八个选型详情、14张许可明确的本地配图、三种风格、手机预览和分享。
- [x] 首页行业入口、产品筛选/询价演示、参考需求主动追加至 AI 向导；76项前端测试及113项HTTP检查通过。
- [x] 六行业可编辑示范包：新增 6 套、每套 14 页，后台逐页预览和应用入口已接通；服务级校验通过。公开 Demo 专用首屏不作像素级复制，详见 [示范包记录](docs/operations/editable-showcase-packs.md)。
- [ ] 示范包浏览器端应用/编辑/发布验收、更多独立产品素材、资料提取/品牌一致性/局部修改锁定；发布前已有基础提示与人工确认，完整自动检查未完成。

验收范围和素材许可见 [行业示范站交付](docs/operations/industry-showcase.md)。当前不承诺完整克隆 Demo；原 14 套蓝图保留，新增 6 套可编辑示范包，共 20 套。

### 早期商业化验收记录

- [x] **节点 1：多租户与会话安全** —— 共享账号密码接管、旧 JWT 撤权、公开 AI 开关/限额与并发计数均已验收。
- [x] **节点 2：自定义域名、CORS 与 SEO** —— ACTIVE 域名路由、Host 转发、动态 CORS、canonical/robots/sitemap 均已验收。
- [x] **节点 3：Account / Workspace / Reseller** —— 商业归属、渠道后台、角色边界和跨渠道隔离均已验收。
- [x] **节点 4：Subscription / Entitlement** —— 订阅状态机、权益快照、幂等变更、并发限额与降级保数均已验收。
- [x] **节点 5：生产 migration、备份、部署、监控与告警（仓库侧）** —— 三类生产镜像、migration 阻断、readiness、Prometheus、真实备份恢复演练和运维 Runbook 已通过；记录见 `docs/commercialization-workflow.md`。
- [ ] **节点 5 上线激活（人工/供应商侧）** —— 开启托管 PostgreSQL PITR，调度异地备份和每周恢复演练，配置真实告警接收人、密钥管理与不可变镜像仓库；按 `docs/operations/deploy-runbook.md` 执行。
- [x] **节点 6.1：MFA** —— 平台与 Workspace/Reseller Account 已支持启用、登录挑战、一次性恢复码、撤销及旧会话立即失效；TOTP 密钥使用独立密钥加密存储。
- [x] **节点 6.2：审计日志** —— 已覆盖认证写请求的成功/失败事件，只追加且不记录请求正文；Workspace、Reseller、Platform 查询边界和后台查看页已验收。
- [x] **节点 6.3：持久化异步任务** —— 已具备幂等键、指数退避、失败可见、人工重试、租户/渠道归属字段和多实例安全领取；邮件与定时发布已迁入任务队列。
- [x] **节点 6 全量验收** —— MFA 15/15、审计 9/9、任务 7/7；API 全量 34/34 suites，unit、typecheck、lint、production build 和 30 个 migration 均通过。
- [x] **节点 7.1：内容修订版本** —— 页面、产品、文章已支持原子版本历史、字段差异、恢复为新版本、跨 Workspace 隔离与发布快照固定；专属 E2E 17/17、API 全量 35/35 suites 通过。
- [x] **节点 7.2：CRM 与分析** —— 统一 Lead 模型(表单询盘/询价单/手工三来源归一,与来源单据 1:1 幂等捕获)
  + 负责人/阶段/只追加操作记录 + 转化漏斗(current/reached 双口径,来源与负责人分组赢单率);
  后台 `/admin/leads` 工作台(ADMIN+,线索含买家 PII)。专属 e2e 80/80、API 全量 36/36 套通过。
- [x] **节点 7.3：缓存与图片管线** —— 公开读缓存键强制带 tenantId(唯一建键入口)+ 代际号 O(1) 失效;
  写后失效统一在请求出口(跨租户共享模板 / 定时发布任务另行显式失效);图片上传入队后台转码
  三档 WebP(不放大、EXIF 摆正、幂等 upsert、失败退避重试),前台 `<img srcset>` 自动用派生图;
  `/uploads` 长缓存 immutable + 公开读 `s-maxage`/SWR/`Vary: Host` 供 CDN。
  专属 e2e 60/60(Redis 与进程内回退两条路径各跑一遍)、API 全量 37/37 套通过。
  **上线注意**:多实例必须配 `REDIS_URL`,否则发布失效只作用于单实例;边缘缓存须按 Host 分桶。见 Runbook。
- [x] **节点 7 全量验收(仓库侧)** —— 权限矩阵(192 路由自动导出 + 269 断言实测)、核心用户旅程(62 断言)、
  性能基线(冷/热缓存 + 并发 + 生产构建 SSR)、灾备演练(备份→checksum→临时库恢复,自动认最新迁移)全部完成;
  记录见 `docs/commercialization-workflow.md`、`docs/operations/{authz-matrix,perf-baseline,release-checklist}.md`。
  **验收中发现并修复 2 个真缺陷**:sitemap 全部条目缺 `/site` 前缀(每条都是死链,且挂了 canonical 的内容被静默剔除)、
  通用页从未进 sitemap/robots。
## 增长自动化路线（新方向：让站点自己会运营）

> 产品判断：外贸工厂老板建完站**不会运营、不会看数据**。产品的差异点不是"能建站"，
> 而是站建好之后有个 agent 替他盯数据、定选题、发文章、掉了就提醒。
> 分四期推进，每期都能独立上线、独立卖。

- [x] **第一期：搜索数据接入（GSC）** —— 站点托管在平台，所有权验证由平台程序化完成
  （后端下发令牌 → 前台渲染 `<meta google-site-verification>`），老板全程不需要碰 Google 后台。
  平台侧账号池按容量分片（Google 单账号 1000 个 property 硬上限，默认留到 950），占满自动标 EXHAUSTED；
  接入前置校验（须有 ACTIVE 域名 + 至少一个已发布页面），无可用账号时明确报错而非静默失败；
  每日同步走后台任务（按天拆分、`upsert` 幂等、13 个月保留期清理）；
  报表口径与 GSC 一致：**展示量加权平均排名**，数据延迟 2–3 天，文案不承诺实时。
  后台 `/admin/insights` 面向不懂数据的老板设计（结论在前、机会词优先、每个指标配人话解释），
  平台 `/platform/gsc-accounts` 管账号池容量。专属 e2e 54/54、API 全量 39/42 套通过
  （余 3 套是本机 AI provider 已知问题，与本期无关）。

- [x] **第二期：内容闭环** —— 机会词 → 自动选题 → 事实核验草稿 → 审批/无人值守两档发布。
  **"不编造"是可判定的性质，不是提示词里的一句祈使**：从租户自己的数据（产品规格、MOQ、
  交期、变体、案例、公司信息）抽出带稳定 id 与来源指针的**原子事实清单**，生成时只喂这些事实
  并要求逐句用 `[[fN]]` 标注出处；生成后逐条回验——引用必须存在、数字必须与所引事实一致
  （防"引用真事实但改数字"这种最隐蔽的编造）、有参数却无出处一律记为未核验。
  标题另立规则：不计入覆盖率分母（标题是标签不是断言），但标题里像参数的数字仍要在清单里出现过。
  **无人值守不等于无条件**：素材不足不写、没接搜索数据不让开、覆盖率不达阈值退回待审、
  生成到发布之间老板关了自动化就停手。覆盖率下限硬卡 60%，不允许用滑块把核验关掉。
  草稿落到真实 Post 并走 `BlogService` 正规发布路径（保住发布快照/修订语义）。
  后台 `/admin/content-automation` 把核验结论排在正文之前，每句话可点开看出自后台哪条资料。
  核验单测 32/32、专属 e2e 65/65（连跑三次稳定）、API 全量 40/43
  （余 3 套是本机 AI provider 已知问题，与本期无关）。
- [x] **第三期：监测与提醒** —— 流量/关键词掉了主动发邮件，按月度目标跟踪进度。
  **这一期唯一真正的敌人是误报**：外贸站数据量小、周末天然掉一半，一旦开始误报，
  老板两周内就会把提醒设成已读不看，真出问题时反而没人管——那还不如不做。
  所以四类判定（站点整体下滑 / 关键词排名掉 / 关键词彻底没量 / 页面流量归零）
  一律用**周对比**消掉星期效应、设**绝对量下限**（4→1 虽然是 -75% 但毫无意义）、
  跳过最近 3 天还在回填的数据、幅度门槛取高（宁可漏报不可误报）。
  另有三条"别烦人"机制：同一问题去重并累加次数（不每天新建）、邮件冷却 7 天、
  指标回升自动标记已解决（复发则重新打开并再通知一次）。一次检测只发**一封汇总邮件**。
  月度点击目标带线性外推，但月初 10 天内不外推——否则每月 1 号准时发一封假警报。
  后台 `/admin/monitor` 结论先行（"有 N 件事要处理" / "一切正常"），每条提醒都带下一步动作。
  判定单测 31/31（每条阈值都有一条"该闭嘴时闭嘴"的用例）、专属 e2e 47/47（连跑三次稳定）、
  API 全量 41/44（余 3 套是本机 AI provider 已知问题，与本期无关）。
- [x] **第四期：AI 引擎收录（AEO）** —— 主动拿采购商真会问的问题去问各引擎，记录你有没有被推荐。
  **这一期的难点是口径不是实现**。三条纪律写进了代码而不只是文档：
  ① **绝不合成"AI 收录率"**——Perplexity 多数回答带链接、ChatGPT 少一些、
  **Claude 根本不返回 URL**，在它上面永远测不出"被引用"，那是引擎特性不是网站问题；
  报表逐引擎给数，连一个总分都不提供，e2e 有一条断言专门盯住"没有任何跨引擎合计字段"。
  ② **"被引用"（给了网址）与"被提到"（只出现公司名）分开计**——客户点不点得过来差着量级。
  ③ **探测失败（限流/超时）与"没出现"分开**，否则把故障读成假的坏消息还污染趋势。
  判定按主机名后缀比对（`example.com` 不能命中 `notexample.com.cn`）、短品牌词不参与判定、
  英文要求词边界、平台/百科站不算竞品、竞品按主域归并。每条观测保留答案节选供人工复查。
  另有两个可直接行动的产出：**AI 反复推荐了谁**（你没出现时的实际对手）、
  **所有引擎都没提到你的问题**——后者正是第二期"自动写文章"的输入，闭环由此合上。
  未做 Google AI Overviews：无公开 API，只能爬搜索结果页，既违反条款也不稳定。
  判定单测 24/24、专属 e2e 57/57（连跑三次稳定）、API 全量 42/45
  （余 3 套是本机 AI provider 已知问题，与本期无关）。

## 商业化推进路线（收尾）

- [x] **自动托管（改版收口第一块）** —— 把四期串成"不用管，它自己会跑"。
  **不是把默认值改成 true**：接搜索数据要先有生效域名和已发布页面，自动写文章要先有
  搜索数据和足够的站内事实，前置没满足时"开着"毫无意义。所以做成**按条件自动往下推一步**，
  每推一步用人话发一封邮件告诉老板发生了什么——目标客户是"建了站不会运营"的外贸老板，
  指望他自己去四个设置页挨个打开，等于这四期白做。
  推进逻辑幂等（重复跑不重复做、不重复发邮件），每天一次定时回来看，
  另外人工批准一篇文章后立刻触发一次（走队列，避免服务间循环依赖）。
  两条产品纪律写进了代码：**自动开启写文章一律是审批档**（不会一上来就往客户站上发东西）、
  **AI 收录永远保持"需要客户自己决定"**（会产生外部调用费用，不替客户花钱）；
  老板批过一篇即自动转无人值守（他认可了质量），并明确告知"以后不用再点"。
  后台仪表盘最上方是一条托管时间线：做完的写"什么时候替你做的"，在等的写清楚**在等什么**。
  专属 e2e 42/42（连跑三次稳定）、API 全量 43/46（余 3 套是本机 AI provider 已知问题）。
- [x] **改版收口第二块：仪表盘汇总** —— 仪表盘第一屏现在是「自动托管时间线 + 本周小结」：
  托管卡回答"它替我做了什么事"，小结回答"结果怎么样"，合起来才是改版要卖的那句话。
  小结把散在四处的数据聚成**一次请求**（仪表盘不该为一屏内容发五个请求），
  并且 **headline 由后端拼好前端直接显示**——让前端自己拼，同一份数据在邮件里和页面上
  就会说出两种话。措辞优先级写进代码：有严重异常必须排在最前（但仍带上本周产出，不只报忧）、
  样本不够时不解读涨跌（刚接入没几天就报"下降了"是吓唬人）、什么都没有时明确说"没事"。
  两条口径纪律沿用前面几期：**未接搜索数据时该块为空而不是一堆 0**（"没有数据"和"数据是零"
  是两回事，前者该显示引导）、**AI 收录引用与提到分开计**，不合成任何跨引擎比率。
  涨跌词给前后名次而不是百分比（"第 12 名到第 6 名"是老板能直接理解的说法）。
  聚合一律复用既有服务（`gsc.overview` 自带上期对比、`monitor.weeklyMovers` 复用监测那份
  窗口 SQL），不写第三份——口径不一致比少一个功能更糟。
  专属 e2e 40/40（连跑三次稳定）、API 全量 44/47（余 3 套是本机 AI provider 已知问题）。
- [x] **改版收口第三块：对外叙事** —— 已完成（2026-08-23）。营销页补上「增长自动化」段落
  （选题 → 写稿 → 自查事实 → 预警，四步链路），首屏副标题与 metadata 补上"交付之后站点自己会运营"，
  模板段从 3 套改成「11 个行业 + 3 套通用 · 同行之间也不撞脸」，FAQ 增两条
  （AI 写的能直接发吗 / 增长功能要自己配什么）。
  定价（¥99/¥399/¥899/¥2,999）与 Demo 公开均已定。
  **仍待补**：真实截图。现在讲的是能力，没有一张后台或站点截图佐证——
  拿真实凭据跑通之后再补图，比现在放占位图强。

- [ ] 👤 **增长模块联调（部署到服务器后做）** —— 四期的外部服务全部走 stub，
  代码与自动化验证全绿但**尚未连过任何真实服务**。Google OAuth 凭据、AI provider key、
  Resend、Perplexity 各需人工验一次；步骤与坑见
  `docs/operations/release-checklist.md` 的「7.5 增长模块联调」。

- [ ] 👤 **商业发布放行签署** —— 仓库侧已通过,待签 `docs/operations/release-checklist.md` 里标 👤 的人工项。

### 2026-09-16 上线推进(按顺序做)

- [x] **第 1 步:9 月 8 日整改批次进库进 CI。** 此前 125 个文件(含 2 条迁移)只在本机/隔离库验过,
  CI 上 8 月 30 日之后一直没跑过这版代码。提交 `260ace2` 后 CI 首轮暴露 5 套 e2e 假失败,根因两个:
  ① 新租户默认赠 1000 体验额度(`TRIAL_AI_CREDITS`),ai / ai-features / ai-image-credit-reservation
  都假设起点为 0 —— 测试改为先断言到账再走库清零(充值接口只收正整数,没有扣减 API);
  ② 派生图不得大于原图(配额按原图×4 预留),1px PNG 三档全跳属正确行为 —— cache-media 断言对齐;
  ③ site-wizard:新加的 `validateSiteOutput` 按 brief/proposals/apply 分步硬校验,stub 三步都回同一份 JSON
  → 全 500。stub 现按 `META.step` 分流。**没有一条是业务代码缺陷,但说明"本机针对性验证"≠ CI 全量。**
- [x] **第 4 步(提前做,不依赖部署):`/security-review` 已跑**,范围 `7ad54da..0393f45`。
  未发现 XSS / 跨租户泄漏;**1 条 Medium 已修**:整站生成"部分完成即全额退款"——
  同一租户再点一次生成(蓝图页面已存在 → pagesCreated=0)或触到套餐上限即稳定触发,
  内容照建、额度全退,6 次/分钟重复白拿。改为"产品/文章/页面一样都没建出来才退",
  ai-features 加了回归(重复生成必须扣费、最新 site_gen 用量不为 0)。
- [x] `.env.production.example` 补齐增长模块四组变量(Google OAuth / OpenAI+审核 / Perplexity / CDN_PURGE_TOKEN),
  `REQUIRED_MIGRATION` 更新到 `20260908121000`;release-checklist 里边缘缓存变量名纠正为代码实际读的 `CF_API_TOKEN`/`CF_ZONE_ID`
  (此前写的是 `CLOUDFLARE_*`,照抄会静默不生效)。
- [ ] 👤 **第 2 步:预发布环境联调** —— 需要你提供/配置真实凭据后我才能继续:Google OAuth、AI provider key、
  Resend、Perplexity、域名 HTTPS。步骤见 release-checklist「7.5」。
- [ ] 👤 **第 3 步:法律页与公司资料** —— `/legal/terms`、`/legal/privacy` 共 9 处占位
  (`[公司主体名称]` / `[联系邮箱]` / `[主体所在地]` / `[有管辖权的法院/仲裁机构]` / `[N]` 日 / `[姓名/职务]`),
  给我主体信息即可替换,法务审定仍需人工。
- [ ] 👤 **第 4 步余下:生产配置与灾备** —— 见下方「上线前必办」与 release-checklist 👤 项,均为环境侧动作。

### 2026-09-16 营销站补全:引导注册 / 定价页 / 平台博客(Kevin 提出,Commander 有条件 GO)

参考同行 ploy.ai(免费起步、按额度分档、推荐档高亮、对比表、FAQ)。**开通仍是人工**,注册页只收申请。

- [x] **引导注册 `/signup`**:三步向导(业务 → 联系 → 套餐意向)+ 蜜罐 + 必勾条款;提交只落 `SignupApplication`
  (不建 User/Tenant),同邮箱 PENDING 去重返回同一申请号,响应不区分新/重复;`?ref=<经销商 slug>` 解析成
  `resellerId`(只认 ACTIVE);申请人确认邮件 + 平台通知(`SIGNUP_NOTIFY_EMAIL ?? PLATFORM_ADMIN_EMAIL`,都空则跳过),
  邮件不出现价格。`ip` 只用于防滥用,不进任何 DTO。
- [x] **平台「开通申请」`/platform/applications`**(SUPER_ADMIN/SALES/BILLING):页签、备注、标记已联系、拒绝、
  「开通」(仅 SUPER_ADMIN/SALES)= 预填建租户表单 + 前端生成 16 位初始口令 → `POST .../activate` 建租户并回写
  ACTIVATED+tenantId;ACTIVATED 只能由这条路径写入;slug 冲突但 OWNER 邮箱=申请邮箱时视为上次已建成、只回写。
  专属 e2e 48/48。
- [x] **定价页 `/pricing`**:单一真值 `contracts/commercial-pricing.ts` 的 `SITE_PLANS`(体验 ¥0 / 专业 ¥699 推荐 /
  企业 面议,**占位,待 Kevin 拍板**);权益对比表从 `contracts/plans.ts` 的 `PLAN_CATALOG` 取(已从 api 搬进 contracts,
  api 侧再导出);AI 资源包沿用 `MANUAL_CREDIT_PACKAGES`;FAQ 明示人工开通、不绑卡、失败不计费、在线支付规划中。
  单测锁住"页面里所有 ¥ 数字都来自契约"与"卖点数字与权益真值一致"。
- [x] **平台博客 `/blog`、`/blog/[slug]`**:复用租户博客——由 Kevin 手工开通一个平台自有租户,`MARKETING_TENANT_SLUG`
  指向它;slug 只来自 env,不接受 query/host;env 未配或取数失败一律空态不 500;租户子域名的博客页对该租户加
  noindex + canonical 指根域,防重复内容。3 篇首发文章在 `docs/marketing-blog/`,`npm run marketing:import-posts`
  只建草稿。**没有营销根域 sitemap**(与租户按 Host 的 sitemap 打架,另立任务)。
- [x] 导航统一到 `components/marketing/MarketingShell.tsx`(行业案例 / 定价 / 博客 / 开通与帮助 / 登录 / 免费申请开通);
  登录页与帮助页加注册入口。
- [x] **定价已敲定(Kevin 2026-09-16):专业版档位 = 内部结算 USD 99/月,对外按人民币标 ¥699/月。**
  主要受众在中国地区,营销站一律 ¥、不出现美元;美元只留在内部结算口径(接支付时用它)。
  人民币价没有用"美元 × 汇率"自动算(¥702.9 不是心理价位),而是直接写明 ¥699,
  再用一条测试约束两者:人民币价必须落在美元价按 `CNY_PER_USD` 换算的 ±5% 内,单独改一边会红。
  资源包统一人民币(`MANUAL_CREDIT_PACKAGES`,`/pricing` 与 `/partners` 共用同一份)。
  `/partners` 的 ¥899 档已按 Kevin 意见改名「企业版」(渠道套餐与客户套餐是两套东西,代码里有注释说明)。
- [ ] 👤 **Kevin 待办**:① 生产开通 platform-blog 租户并配 `MARKETING_TENANT_SLUG` / `MARKETING_TENANT_HOST`,
  跑导入脚本后逐篇审、配封面、发布;② 配 `SIGNUP_NOTIFY_EMAIL`;③ 隐私政策真实文案(注册页采集 PII,阻塞项)。
- [ ] 后续:营销根域 sitemap/robots(按 Host 分流);第二阶段"人工选题 + AI 写"直接用内容自动化的选题/审批流,
  但平台租户没有产品/公司资料,事实清单需要一份"平台事实"来源。

## 现状快照（记忆 / 交接）

**定位**：两层白标转售 + AI 按量计费的 **B2B 展示 + 询价**建站底座（不做购物车/在线支付）。
NestJS API(`apps/api`) + Next 16 App Router web(`apps/web`) + 共享 `contracts/` + Prisma/Postgres 的 monorepo。

**最近完成**：
- 视觉改版 Phase 0–4（Cobalt Studio）：token 化、hero 变体、Admin/Platform chrome、移动端零溢出、Lighthouse a11y 100。
- 全仓 project-audit（6 维度）：总评 **B**；安全维度硬（验 15+ 方法**无跨租户泄漏**），缺的是上线运营基建。
- **审计 Top 5 全部修复**（均带 e2e/活体验证，tsc/lint/build 全绿）：
  - `45c96a7` 计费成本泄漏 → 额度**预留制**
  - `2f7a2e8` 可观测性 → health 端点 + 全局异常过滤器 + 结构化日志 + Sentry(门控)
  - `e93c63d` CI 漏跑核心 e2e + 测试凭据去硬编码
  - `5f69398` 充值 reject 原子化（消除 approve/reject 竞态双发）
  - `938a7ff` 合规面 → 法律页 + 数据导出 + 买家 PII 删除
  - `62ad641` 前端接入 vitest（19 例，覆盖 CSS 注入白名单）

**本地全量已跑通(2026-08-24)**:47/47 套件全部通过 —— 此前长期是 46/47,
缺的那套 `commercial-domain` 只是因为没人把 web 起在 :3200(不是代码问题)。
web 用 `npm run build:web` + `npm --prefix apps/web run start` 起生产构建比 dev 稳(dev 首次编译会超时)。

**Windows/Git Bash 手工验接口时注意**:MSYS 会把以 `/` 开头的参数当路径转换,
`curl --data-urlencode "_next=/site/pages/home"` 到达服务端会变成
`C:/Program Files/Git/site/pages/home` —— 看起来像"回跳被开放重定向防护挡了"的 bug,
实际是测试命令被改写。加 `MSYS_NO_PATHCONV=1`。

**本地跑全量 e2e 的前提**(踩过):① 用 `node apps/api/dist/main.js` 起 API,不能用 tsx 直接跑 src
(esbuild 不产 `emitDecoratorMetadata`,Nest DI 会 undefined);② 测试进程要带上根 `.env`
(`PLATFORM_ADMIN_*` 不注入则超管登录 401,连带 32 套挂);③ AI 三套要清空真实 provider key 走 stub
(本机 Gemini 400 → 成功路径 500);④ `commercial-domain` 需 web 起在 :3200;⑤ 改过 `contracts/` 要先 `npm run build:contracts`(API 读的是 contracts/dist)。

**已锁定设计决策**（勿当 bug 改回）：split hero 固定深色、pill 头部固定圆角、Demo 只公开只读站点。见 `apps/web` 内注释与记忆 `design-decisions-locked`。

---

## 🔴 上线前必办（人工，我做不了）

- [ ] **轮换平台超管口令 `kevinlee`** —— 旧口令进过 git 历史（测试文件），历史仍在。
  ⚠️ **「代码已清」此前是不准确的**：`apps/web/src/lib/api/mock.ts` 里还留着真实的
  超管邮箱 + 口令对（注释写明「mirrors root .env PLATFORM_ADMIN_*」）。2026-08-24 已改成
  mock 专用占位 `mock-platform-admin`（mock 模式不连 API，无需与真实口令一致）。
  轮换动作本身仍待你执行。
- [ ] **法律页 `/legal/*` 是模板草稿** —— 填占位 `[公司主体名称]/[联系邮箱]/[主体所在地]` + 法务审定后发布。
- [x] **生产构建 mock 护栏已加** —— `NODE_ENV=production` + `NEXT_PUBLIC_USE_MOCK=1` 时构建直接失败
  (逃生阀 `ALLOW_MOCK_BUILD=1` 会打印醒目警告)。此前这条纯靠人记,而 API 的生产 fail-fast 管不到 web 构建期变量。
- [x] **生产 seed 已分层** —— 生产只灌超管 + 8 套模板,自动跳过 demo 示范站。
  此前 seed 会无条件种下 `owner@demo.com / demo1234`(某租户的 OWNER)= 弱口令后门;
  而模板又是新租户开通的前置依赖,不能简单地「生产别跑 seed」。
- [ ] **反代限流** 设 `TRUST_PROXY=1`（否则限流按反代 IP 计桶，合法流量互相打满）。
  **2026-08-24 本机实测确认这条不是"最好设一下"，是硬依赖**：无 JS 原生表单提交走 web 服务端
  代理，其访客 IP 靠 `X-Forwarded-For` 转发过来，而 Express 不信任代理时根本不看 XFF。
  实测:`TRUST_PROXY=1` 时访客 A 打满 20 次/分钟后，访客 B 第一次提交仍然成功;
  不设时 A 打满之后 **B 直接被拒**（跨租户互相打满，与修复前一致）。
  漏配不会有任何报错，只是所有租户的无 JS 询盘继续悄悄丢。
- [ ] **多实例必须配 `REDIS_URL`** —— 公开读缓存的发布失效靠 Redis 代际号跨实例一致;未配则退化为
  进程内缓存,A 实例发布后 B 实例最长还会返回 `PUBLIC_CACHE_TTL`(默认 60s)的旧内容。启动日志会打印当前形态。
- [ ] **CDN 必须按 Host 分桶** —— 公开读响应已带 `Vary: Host`,边缘配置若忽略它,会把 A 租户页面发给 B 租户域名。
- [ ] **媒体公开 URL** 配 `S3_PUBLIC_BASE`（未配则媒体外链失效）。
- [ ] **生产设 `METRICS_TOKEN`** —— `/metrics` 装饰器上无守卫,不设该变量则完全公开(请求量/状态码分布外泄)。
- [ ] （可选）错误上报：`cd apps/api && npm i @sentry/node` + 填 `SENTRY_DSN`（留空则仅结构化日志）。
- [ ] **生产环境激活灾备** —— 仓库侧 `pg_dump`、checksum、临时库恢复验证和 Runbook 已完成；待在托管 PostgreSQL 开启 PITR、异地备份调度与每周恢复演练，并保存演练记录。

## 🔵 进行中：自定义 HTML 模板 / 仿站能力

方案 `docs/archive/briefs/CLI-EXEC-BRIEF-自定义HTML模板.md`(已归档);Commander 已批契约(有条件 GO)。
- [x] **P0 已完成**(commit 3c3e76a 后端 + 81f9c2e 前端):Page.renderMode(blocks|custom)
  + customHtml/customCss;消毒器(16 攻击向量单测)+ 双消毒 + ADMIN+ 拦;整页接管渲染
  (隐藏 SiteShell 头尾);后台「自定义 HTML」编辑模式。端到端实测通过。
- [x] **`/security-review` 已通过(P0 可上线)**:① 发现并修复 1 CRITICAL(customCss
  `</style>` 逃逸存储型 XSS,a2f11e4);② 补齐 CSP —— custom 页走**无 JS 独立渲染路径**
  (route handler /site/render + middleware rewrite,URL 不变)返回独立文档 + `script-src 'none'`
  等严格 CSP(cfbe9a9)。三重防御(消毒 + 无逃逸 + CSP)活体验证通过。Commander 三前置
  (ADMIN+ 写入 / 消毒白名单 / CSP)全部满足。
- [ ] 素材 content-type 放开(image/css/font)—— 属 P3 素材管线,P0 未引入上传端点,无当前风险。
- [x] **P1a 动态插槽(展示型)已完成**(commit 5d39c47):`data-sb-block` 空 div 占位 →
  服务端渲染静态 HTML(无 JS,兼容 CSP)。支持 `productGrid`/`blogList`(真实数据、全转义、
  每页 ≤20、未知类型清空)。架构调整:因 P0 安审改无 JS 独立文档,插槽用专用静态渲染器
  (custom-slots.ts)而非 BlockRenderer(异步/client 组件不适配无 JS 文档)。
- [x] **P1b 表单类插槽已完成**(commit daa1fa9):contactForm/quoteForm(formSlug 驱动)渲染
  原生 <form> + web route handler `/site/forms/[slug]/submit-native`(form-encoded → 复用
  api.submitForm → PRG 303 回跳 ?sb_sent/?sb_err),无 JS 可提交。零后端契约改动;safeNext
  防开放重定向。活体验证通过。
- [x] **P2 可复用 CustomTemplate 模型已完成**(assign 多站,仿站量产;Commander agent a31da77 批准规格):
  - Prisma `CustomTemplate`(key 全局唯一 + `isPublished`)+ `Page.customTemplateId` FK(`onDelete: SetNull`),迁移 `add_custom_template` 已应用。
  - 契约:`CustomTemplateDto`/`UpsertCustomTemplateDto`/`SetCustomTemplatePublishDto`/`PublishedCustomTemplateItem` + `UpsertPageDto/PageDto.customTemplateId`。
  - API:`custom-template/` 模块 —— 平台 `/platform/custom-templates`(SUPER_ADMIN CRUD,写入即消毒)+ 租户 `/admin/custom-templates`(ADMIN+ picker,仅已发布、不带 html/css)。
  - **生效解析在公开读路径**(`getPublicPageBySlug`):published templateId → 模板内容覆盖内联,否则回退内联;web 渲染层零改动。read-out 兜底再消毒覆盖生效内容。
  - 前端:平台「自定义模板」库 CRUD 页(`/platform/custom-templates` + 侧栏)+ 租户页编辑器 custom 模式模板 picker(绑定/解绑);mock 客户端镜像读路径解析。
  - e2e:`test/custom-template.e2e.ts` 27/27 通过(建/发布/唯一冲突 409/非超管 403/picker 过滤/assign/生效覆盖/下架回退/删除 SetNull)。
  - **安全铁律**:模板只存 markup + `data-sb-*` 插槽,零租户数据;跨租户共享同一份不泄漏(html/css 与 tenantId 无关,结构上不可能带租户数据)。
- [x] **P2 上线前审查已完成(2026-08-24)** —— 以 `/code-review high` 按路径钉到自定义模板全链路
  (消毒器 / 两处生效解析 / `custom-template/` / 无 JS 渲染路径 + CSP / 插槽 / 原生表单 / middleware)。
  **未发现 XSS,也未发现跨租户泄漏** —— 消毒器、CSP、"模板只存 markup 零租户数据"这条铁律都站住了。
  问题出在另一个方向:**询盘会静悄悄丢**。已修 6 条:
  - 🔴 无 JS 表单提交的限流被压成**全平台一个桶**:走 web 服务端代理却不转发访客 IP,
    API 那条 `@Throttle` 是按 `req.ip` 计的 —— 一个人刷满 20 次/分钟,其他所有租户的访客
    全部 429,而页面只说"请检查必填项"。已转发 `x-forwarded-for`(取 XFF 最左一跳)。
  - 🔴 middleware 判定失败时**所有动态插槽变成空 div**:`renderCustomSlots` 只在
    `/site/render` 里跑,降级路径 `pages/[slug]/page.tsx` 是原样注入 —— 产品网格、博客列表、
    **以及联系/询价表单**全部消失,页面看着完好但不再产生任何询盘。降级路径现在同样渲染插槽,
    两条路的差别只剩 CSP。
  - middleware 那一跳补 1.5s 超时(挡在每个前台页请求前面,API 挂住会把整个前台拖死)。
  - `source` 补进消毒器标签白名单:它本来有属性白名单却不在 `ALLOWED_TAGS` 里,
    `<picture><source>` 会被**静默**丢掉,仿站的响应式图源全废(补 2 条单测,含"不能成为新绕过口")。
  - custom 页公开读补传 `lang`:其余公开路由都本地化,只有这条不传 → 英文外壳配中文标题。
  - 两处 500 收口成 4xx:绑不存在的模板 id(P2003)→ 400;发布撞 `publishedSlug` 唯一约束 → 409。
    两条都补了 e2e 并做**变异验证**(把修复摘掉确认测试转红)。
  验证:API e2e 46/47(余 1 套 `commercial-domain` 需 web 起在 :3200)、单测 39/39 + 15/15、
  web typecheck/lint/52 例单测全绿。
- [ ] **共享模板改动到不了已发布页面(需定方向,勿顺手改)** —— 审查发现:发布时把模板内容
  冻进 `publishedSnapshot`,而公开读**永远优先快照**,`page.service.ts` 那条实时解析分支
  (`if (!page.publishedSnapshot && …)`)对 PUBLISHED 页恒不成立,**是死代码**。
  快照固定本身是有意的(与 page/product/post 同语义,`custom-template.e2e.ts` 有断言钉着),
  但由此产生两个真问题:① `custom-template.service.ts` 文件头写的"改内容/上下架/删除都会
  同时改变所有绑定它的租户的公开页"**是假的**;② `invalidateBoundTenants` 清的是并不存在的
  陈旧缓存,**白做**;③ 平台发现某套模板侵权或版面坏掉想紧急下架时,**已发布的租户会一直发下去**。
  可选路径:下架/删除时显式重解析受影响页的快照,或给平台一个"推送更新"动作。
  两者都可能要动契约(按规矩需报 Commander),所以留给 Kevin 定。
- [ ] **审查里未修的三条(判断后有意留下)** —— ① `?sb_sent=` 是查询串直接取的,
  构造链接可让表单不渲染、只显示"✓ 提交成功"(无数据影响,但能让租户联系页在访客眼里像坏的);
  ② custom 页内容解析不出来时返回纯文本 `Not found`,把本可渲染的 blocks/markdown 一起 404;
  ③ 提交失败时不区分 429 与校验失败,文案统一是"请检查必填项"(转发 IP 后 429 已大幅减少)。

## 🟠 已搁置（需 Kevin 定方向后再动）

- [ ] **支付网关** —— 全库无 Stripe/支付宝/微信;充值走人工审批,套餐限额未强制。需先定商务(哪家)+ 定价敲定(现为建议价)。属销售驱动模型的有意现状,非缺陷。
- [ ] **Prisma `$extends` 结构化租户隔离** —— 138 处手写 `where tenantId`,无结构防护。**当前无实际泄漏**(已验),属防未来;retrofit 风险高(AsyncLocalStorage + 大量非租户查询要 allowlist),需单独设计评审,勿顺手改。

- [x] **死代码清理（2026-08-23）** —— 全仓扫描"无人 import 的模块文件",只命中 1 个:
  `prisma/theme-packs.ts`(442 行,SKINS 是 blueprints.data 的过时副本)。已删。
  扫描只做文件级,不碰未使用的导出 —— 后者误判率高(契约里大量类型是给外部消费方用的)。

- [x] **换肤主题堆积（2026-08-23）** —— `applySkin` 原来无条件 createTheme 并设默认,
  老板在几套皮肤之间来回试就攒出一堆同名主题(实测攒到 33 条),
  下次想换回某一套时面对多个同名选项,分不清也不敢删 ——
  这不是脏数据,是把一个可逆操作变成了不可逆。
  改为按 (templateKey, 皮肤名) 复用已有那条并刷新 token。e2e 钉住:4 次换肤新增 0 条。

## 🟡 产品 / 功能缺口

- [ ] **定价数字敲定** —— 营销页现为建议价(入门¥299/专业¥899/旗舰¥2999 + AI 资源包),`page.tsx` 的 `tiers`/`packs` 数组直接改。
- [x] **portfolio 模块已补齐为「案例 / 工程业绩」** —— 原先只是个空枚举值(无实体/无 API/无前台)。
  现为完整内容模块:结构化字段(客户/行业/地区/年份/规模)+ 后台 CRUD/发布状态机/回收站 + 公开列表(按行业筛选)
  与详情 + 发布快照固定(与 page/product/post 同语义)+ sitemap/robots 收录 + 封面 srcset。
  B2B 与博客蓝图带该模块,corp-clean 有意不带(保留精简官网定位)。专属 e2e 60/60。
  **未接版本历史**:ContentRevision 是 page/product/post 三类的闭合联合,加第四类要改契约(按规矩需报 Commander)。
- [x] **AI 内容审核真实 API 已接入(2026-08-21,commit `2a113b2`)** —— 本条此前一直挂着"未接",
  实际早已完成,是清单没跟上。`callRealModeration()` 走 OpenAI `/v1/moderations`(免费端点),
  key 取 `AI_MODERATION_API_KEY`,没配则复用 `OPENAI_API_KEY`,两者都没有时回退启发式。
  接入点:公开客服同步 `chat`、流式 `quickScan`(逐段)、以及 `ai.service` 的 `content` 生成。
  **关键设计**:真实 API 与启发式取**并集**而非替换 —— OpenAI moderation 管有害内容,
  **不管 prompt 泄露**(公开客服最要防的一类),写成 `if (real) return real` 会把这层防护丢掉,
  比不接更不安全;`src/ai/moderation-merge.spec.ts` 是这个坑的守门人。
  失效方向仍是"回退启发式"而非全部放行;超时 4s(串在响应链路上),送审文本截断 4000 字。
  剩下的只有 👤 **配 key 后人工验一次真实调用**(本地 `AI_FORCE_STUB=1` 下不打真实 API),
  已在 `docs/operations/release-checklist.md` 7.5 列为人工项。

## 🟢 技术债 / 测试（非阻塞）

- [x] **契约已同源化** —— `contracts/` 先编译到 `contracts/dist`(与 packages/seo 同一套做法),
  API 侧 6 个镜像文件改为**纯再导出**(import 路径不变,零改动扩散);共消除约 860 行重复声明。
  新增 `scripts/contract-drift.ts`:全量扫描 apps/api/src,把任何与契约同名的 interface/class
  做字段集比对,已接入 `test:unit`(CI 会跑)。**抓到并修掉 4 处真漂移**:
  SiteDto 少 5 个字段(还催生了影子类型 SiteDtoWithLocales)、ProductVariantDto 少 image、
  CustomerJwtPayload 的 authVersion 契约没写、QuotePricingDto 的 Incoterm 费用项契约没写;
  以及 **logoWall 区块少 heading —— 后台能填、保存时被消毒器静默丢弃(用户可见 bug)**。
  注意:改契约后要重新 `npm run build:contracts`,否则 API 侧读到的是旧的 dist。
- [x] **组件/集成测试已接入**(jsdom + testing-library)—— vitest 默认仍是 node 环境跑纯函数,
  组件测试用文件头 `// @vitest-environment jsdom` 单独切换;`vitest.setup.ts` 补 jsdom 缺的
  IntersectionObserver/matchMedia 并每例后 cleanup。覆盖三处「改版最容易无声弄坏」的地方:
  ① SiteShell 窄屏汉堡开合 + 模块门控隐藏入口 + 语言切换器(8 例);
  ② 区块渲染:脏/缺字段不炸页、危险协议不落 href、logoWall heading 回归(11 例);
  ③ 买家门户阶梯价:命中哪一档(含边界与跨档取更优)、未达起订量提示(7 例)。
  三组都做过**变异验证**(把源码改坏确认测试会红),不是摆设。web 单测 26 → 52 例。
- [x] **合规删除已补齐** —— 新增按邮箱行使删除权(OWNER 专属,先 preview 再 erase,
  confirmEmail 二次确认):跨**买家账号 / 公开询价 / 表单提交自由 JSON / CRM 线索 / 含该邮箱的流水**
  五类数据一次处理完,返回条数报告可留档。表单 data 递归扫描所有字符串值(邮箱可能落在任何自定义键)。
  孤儿 User:移除最后一个 membership 后,User 行与 MFA 恢复码一并删除(还有其他租户/渠道归属时不删)。
  有意保留的(审计日志、订单金额、历史备份)已在 Runbook「删除权处理」写明理由与后续义务。
  专属 e2e 51/51,每条断言成对:「目标没了」+「旁人/他租户还在」。
- [x] **god 文件拆分:`ai-features.service.ts` 已拆（2026-08-24）** —— 1549 行 → 388 行,
  整站生成簇独立成 `site-gen.service.ts`(1149 行):generateSite / enrichBlueprintSite /
  siteBrief / siteProposals / siteApply + 它们共用的落地管线(套蓝图、建主题、建产品文章、
  编排页面、文案本地化、首屏配图)。留在 `ai-features.service.ts` 的是彼此不相干的零散功能
  (translate / image / restyle / composeField / chat)。
  两边共用的 prompt 片段与不可信输出解析(`SAFETY_SYSTEM` / `clampStr` / `metaBlock` /
  `parseJsonLoose`)抽到 `llm.util.ts` —— 各抄一份的话,反注入声明和 JSON 解析兜底会各自漂移,
  **而且漂移了不会报错**。
  依赖方向单向:`SiteGenService → AiFeaturesService.generateImageAsset`(首屏配图复用生图),
  不成环;AiFeaturesService 顺带瘦掉 4 个不再用到的注入(shop/blog/theme/page)。
  **纯结构调整、零行为变化**:搬动的代码逐行不变(只改静态成员前缀与那一处生图调用),
  路由与 DTO 零改动。验证:tsc + `nest build` + 单测 39/39 + API e2e 46/47
  (余 1 套 `commercial-domain` 需 web 起在 :3200,与本次无关)。
  同批评估里 `mock.ts`(5220 行 / 16 次改动)仍值得拆,`products/page.tsx`、`sections.tsx`
  不值得 —— **拆分收益与改动频率成正比,没人碰的长文件不产生成本**。
- [x] **根目录文档已归档** —— 根目录从 20 个 .md 收到 3 个活文档(README / TODO / CONTEXT);
  其余 17 份按 briefs / specs / research / history 归入 `docs/archive/`,**每份顶部加时效标注**
  (✅ 已实施 / 📘 参考 / ⛔ 已废弃或已被取代)—— 归档而不标时效等于把过期文档藏得更深。
  新增 `docs/README.md` 作为文档索引(取代已过期的 README-CLI.md,并保留其仍有效的
  「通用纪律」与本地跑全量 e2e 的五个前提)。**点名两处会误导的**:
  `archive/history/DEPLOY.md`(早期 VPS+PM2+Caddy 部署,别按它上线)、
  `archive/specs/UI-DESIGN-SPEC-给CLI.md`(那套设计语言从未落地)。
  索引 14 条链接与 17 份归档 banner 的相对路径已实测全部可达。
