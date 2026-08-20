> **归档文档 · 📘 参考** ·  归档于 2026-08-20
>
> 20+ 竞品调研与差距分析。做产品方向决策时翻;技术现状以代码为准。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# 主流 AI CMS 建站 SaaS 竞品调研 + 对你项目的建议

> 调研时间：2026-06。覆盖四大类共 20+ 平台：国际 AI 建站（Wix / Squarespace / Framer / Hostinger Horizons / Durable / 10Web）、传统 CMS 与电商巨头（WordPress / Shopify / Webflow / Ghost）、B2B 外贸建站（SHOPLINE / Shoplazza / 阿里国际站 / Zoho / HubSpot / BigCommerce）、国内 AI 建站（阿里万小智 / 腾讯云 / 凡科 / 微企点 / 上线了 / 百度秒哒 / 字节火山）。
>
> 本报告对照你的项目现状（NestJS + Next.js + Prisma + PostgreSQL，两层后台、主题引擎、B2B 询价、博客 SEO、多语言、页面/导航/表单、AI 计量网关 8 大功能）做差距分析与建议。结论先行，细节在后。

---

## 0. 结论速览（TL;DR）

1. **你的技术骨架已对标行业标杆，缺的是"内容建模深度"和"运营/转化层"，不是基础功能。** 你已具备多数竞品要靠插件才有的能力（两层后台、AI 计量网关、Incoterms 计价、多语言+hreflang）。真正的差距集中在三处：① 内容模型偏"扁平"（缺 Webflow 式关系型 Collections）；② 编辑器还是"表单式后台"而非"可视化拖拽/区块"；③ AI 还停留在"生成"，没进化到"能执行后台操作的 Agent"。

2. **你最大的差异化护城河，恰恰是全行业的空白点：面向运营方可转售的"平台总控 + 租户子后台"两层多租户架构 + AI 按量计量赢利层。** 调研的 20+ 家里没有一家在产品内提供真正的白标转售多租户结构（最接近的 SHOPLINE 也只是单商家多店铺）。这是你应该重点打磨和对外讲的故事。

3. **AI 计量收费上，你的 credits 公式已经走在正确路线上。** 行业最成熟的两个范式是 HubSpot（$0.01/credit，按功能差异化费率）和阿里万小智（版本订阅 + "灵感值"资源包 + 资源池 + 用量计算器）。你可以把它们的"资源包叠加购买 + 用量计算器 + 低额度告警"补齐成完整商业闭环。

4. **优先级建议（详见第 6 节）**：先补"搭站完整度与转化"（区块化编辑器 / 关系型内容模型 / AI Agent 执行层），再补"运营赢利"（计量计费产品化 / 模板市场），最后做"生态可移植性"（导出能力，破解平台锁定吐槽）。

---

## 1. 行业全景：建站逻辑的两大流派

调研下来，2025–2026 的 AI 建站逻辑已清晰分化为两条路线，理解这个分野是定位你产品的前提。

**流派 A — 整站一次生成（对话/问答 → 秒级到 1 小时出全站）。** 代表：Durable（<1 分钟）、Squarespace Blueprint（~4 分钟）、Wix ADI、阿里万小智、店匠 Shoplazza、百度秒哒、10Web。范式是：AI 用一连串问题或一段自然语言描述，理解业务类型/受众/风格，直接生成含布局、配图、文案、SEO 的完整站点初稿，模板与拖拽退居"生成后微调"环节。Squarespace 官方称过半新客现在用 Blueprint 起步而非选模板——**这意味着"选模板"作为入口正在被"描述需求"取代**。万小智甚至支持"贴一个参考网址，AI 解析其结构和风格后仿造生成"。

**流派 B — 渐进式 / Vibe coding（描述 → 生成可运行代码 → 对话迭代）。** 代表：Hostinger Horizons（产出真实 React + Vite 应用，底层 Gemini 3 + Claude Sonnet 4.5）、百度秒哒（多智能体生成全栈应用）。Framer 介于两派之间（AI 生成 + Figma 式自由精修）。

**对你的启示**：你已经有"AI 整站生成"（T2+ 的 `generate-site`，模型出结构化 JSON 复用 Theme/Shop/Blog service 建草稿），这正是流派 A 的核心动作，方向对。但竞品的整站生成普遍能**追问澄清 + 生成多套风格方案让用户选**（店匠生成 3 套店铺风格、万小智先生成"需求文档"确认再出稿）。你的单次生成可以升级为"对话澄清 → 多方案 → 确认落地"的向导式流程，体验和成稿质量都会上一个台阶。

---

## 2. 全平台对比矩阵

### 2.1 建站逻辑 / AI 实现 / 商业模式

| 平台 | 建站逻辑 | AI 底层模型 | AI 计费方式 | 定价锚点 |
|---|---|---|---|---|
| **Wix** | ADI 对话整站生成 + 拖拽精修 | OpenAI（对话）+ Stability.ai（图） | 捆绑套餐，不单独计量 | $17–159/月 |
| **Squarespace** | Blueprint AI 问答生成（~4min） | 未公开 + 自有策展图库 | 捆绑 | $16/月起，Basic 收 2% 交易费 |
| **Framer** | 文本→生成 + Figma 式精修 | 未公开 | 捆绑（含免费档） | Free–$100/月 |
| **Hostinger Horizons** | Vibe coding，产出 React 应用 | **Gemini 3 + Claude Sonnet 4.5** | **积分制（每次代码改动扣1分，犯错也扣）** | $6.99–59.99/月 |
| **Durable** | 极速整站（<1min）+ 自带 CRM/发票 | GPT-4 | 捆绑（免费档 AI 图 5张/月） | Free–$15/月 |
| **10Web** | 文本→生成标准 WordPress+WooCommerce | 未公开 | 捆绑 | $14/月起 |
| **WordPress** | Gutenberg 区块 + 全站编辑(FSE) | 插件各异（多为 OpenAI 封装） | **插件按 credits**（Elementor/RankMath）或无限订阅（Divi） | 插件 $3–20/月不等 |
| **Shopify** | OS2.0 模块化区块主题 | Magic/Sidekick（自有封装） | **Magic 全计划免费无限** | $39/月起 |
| **Webflow** | Designer 可视化 + CMS | AI Site Builder + Assistant | 付费 Workspace | 按 Workspace |
| **Ghost** | 出版导向，卡片编辑器 | 无原生 AI | — | 订阅/自托管 |
| **SHOPLINE** | AI 建站 5min + 拖拽 | **DeepSeek（代码）** + OpenAI | AI 功能免费体验，部分挂套餐 | 旗舰 ~$269/月 |
| **Shoplazza 店匠** | 对话生成 3 套店铺方案 | 自有 AI Agent 矩阵 | 挂套餐 | $22.4–174.4/月，佣金 2%→0.2% |
| **阿里国际站** | 平台旺铺 + RFQ 市场 | **通义千问 Qwen** | 会员费 + 增值 | 年费会员制 |
| **Zoho** | 拖拽 + CRM/财务一体 | **自有 Zia + LLM** | 套件订阅 | SME 高性价比 |
| **HubSpot** | Content Hub 内容营销驱动 | **GPT-4o/4.1 + Stability + 部分 Claude** | **Credits：$0.01/credit，功能差异化费率** | Content Hub Pro $450/月 |
| **BigCommerce B2B** | CPQ 报价工作流 + 采购门户 | — | 企业定制 | Enterprise 报价 |
| **阿里万小智** | 对话生成需求文档→整站，可仿参考站 | **通义大模型** | **版本订阅 + "灵感值"资源包 + 资源池 + 用量计算器** | 450–1980 元/年 |
| **腾讯云建站** | 可视化拖拽，全球版含外贸 AI | **混元大模型** | 打包/未明确单独计量 | ~960 元/年起 |
| **凡科建站** | 模板拖拽 + AI 对话生成 | 未明确 | 打包 | 免费–2998 元/年(海外版) |
| **百度秒哒** | 一句话生成全栈应用 | **文心 ERNIE + 多智能体** | 流量扶持+分成（价格未公开） | — |

> 你的项目：建站逻辑＝AI 整站生成（结构化 JSON）+ 表单式后台微调；AI 模型＝多供应商可插拔（Claude/OpenAI/Gemini，DeepSeek 易扩展），当前真接 Gemini；AI 计费＝credits 公式 `ceil((in+out)/1k × rate × 档位倍率)` + 平台/销售充值额度。**这个组合在"可插拔多供应商 + 自建计量网关"上已经领先大多数竞品**——它们要么锁死单一模型，要么 AI 计费不透明。

### 2.2 搭站九大模块成熟度对照（行业标杆 vs 你的项目）

| 模块 | 行业标杆做法 | 你的项目现状 | 差距 |
|---|---|---|---|
| **主题/框架** | Shopify 内容与主题彻底解耦（换主题不丢数据）；WP 全局样式(theme.json)设计令牌；Squarespace 一键换装 | 主题引擎：Template 上下架 + ThemeConfig CRUD + runtime-config 按子域名返回 tokens，白名单清洗防 XSS | **✅ 已对标**，且做了安全清洗。可补"区块/Section 级"主题而非整页 token |
| **导航菜单** | Shopify `Content>Menus` 多级下拉/Mega Menu；强约束（先建集合才能加菜单） | Site.headerNav/footerNav，url 校验，runtime-config 带出 | 基本够用，缺 Mega Menu / 多级嵌套可视化编辑 |
| **产品分类** | Shopify **自动集合（规则驱动归类）**；WP 层级 Taxonomy；Webflow reference 字段 | Category CRUD，tenantId 隔离，slug 唯一 | 缺"规则驱动自动分类"和多级层级 |
| **产品管理** | Shopify 变体/库存/SKU/per-product SEO；BigCommerce 多价目表+合同价 | Product/Variant CRUD + 发布状态机 + attrs(Unicode白名单) | **✅ 强**。可补：批量编辑、库存、客户分组多价目表 |
| **表单** | WP 靠 WPForms/Gravity 插件；多数平台表单是一等公民 | Form 模块：fields(Json) + 字段校验 + 公开提交限流 + 看提交 | **✅ 已是一等公民**，超过 WP 原生 |
| **页面创建** | WP Pages（静态）vs Posts；Shopify Content 解耦 | Page 模块：CRUD + 状态机 + slug 白名单 + translations | **✅ 完整** |
| **文章/博客** | Ghost 卡片编辑器 + newsletter；WP 发布状态机(draft/pending/scheduled/published/private) | Post/Category/Tag + 草稿/定时/发布状态机 + 公开读 | **✅ 完整**，状态机已对标 WP。缺 newsletter/会员订阅 |
| **媒体库** | WP 媒体即 attachment（默认无分类）；对象存储 + CDN | MediaAsset + 多租户隔离 + R2/S3 对象存储 + 本地回退 | **✅ 对标甚至超过**（已上对象存储） |
| **SEO** | Shopify Markets 自动 hreflang+多 sitemap；Webflow 本地化自动处理 lang/hreflang/canonical | SeoMeta 统一面板(文章+产品) + sitemap/robots + hreflang + JSON-LD，全程转义防注入 | **✅ 行业一流**，安全做得比多数竞品扎实 |

**一句话**：在"基础搭站九件套"上，你的项目已经达到或超过大多数 SaaS 竞品的水平，尤其 SEO 安全、对象存储、表单一等公民、发布状态机这几项做得很扎实。差距不在"有没有"，而在"编辑体验"和"内容建模深度"。

---

## 3. 三大后台设计范式（最值得你借鉴）

调研里反复出现、被公认为行业标杆的后台范式有三个，建议作为你下一阶段产品设计的参照系。

**范式一：WordPress 内容模型三件套 —— `Post Types + Taxonomies + Custom Fields`。** 这是把"任意业务数据结构"装进 CMS 的通用骨架：内容类型（文章/页面/自定义类型）+ 分类法（层级 Categories / 扁平 Tags，可挂在任意类型上）+ 自定义字段。配套成熟的发布状态机（draft / pending / scheduled / published / private）。你的 Post/Product/Page 已经各自实现了状态机，但**内容类型是"硬编码的三种"，没有抽象成可扩展的内容模型**。如果未来要让租户自定义内容类型（如"案例""团队成员""下载资料"），这套抽象是绕不开的。

**范式二：Shopify 电商后台 —— 内容与主题彻底解耦 + 规则驱动的自动集合。** 商品、集合、菜单、页面、博客都存在 Admin，与主题分离，换主题不丢数据（你的主题引擎已经是这个思路）。更值得抄的是**自动集合（Automated Collections）**：用条件规则（如"价格<100 且 标签=夏季"）自动把商品归类，而非纯手工。对 B2B 大 SKU 场景，规则驱动分类能极大降低运营成本。另一个细节是**强约束导航**（必须先建集合才能加进菜单），用数据完整性约束防止悬空链接。

**范式三：Webflow CMS Collections —— 关系型内容建模 + 可视化数据绑定。** 这是相较 WordPress"扁平分类法"的代际升级：Collection = 强类型 schema（字段有文本/富文本/图片/日期/引用等类型），**reference / multi-reference 字段在 Collection 之间建立关系并自动级联更新**（改一处作者信息，所有引用它的页面自动同步），Collection Page 用一个模板渲染全部条目。**这是你内容模型最该补的方向**——你现在 Product↔Category、Post↔Category/Tag 是有关系的，但还没有"通用的、租户可自定义字段和关系"的内容建模层。这决定了你的平台能不能从"B2B 商店 + 博客"扩展成"任意内容站"。

**AI 范式前沿**：2025–2026 最前沿的不是"AI 生成内容"（这已是标配），而是 **Shopify Sidekick / Webflow AI Assistant 这类"上下文感知 + 能直接执行后台操作的 Agent"**——用户说"创建一个夏季促销横幅并给所有夏季商品打 8 折"，AI 直接读店铺数据并执行操作。你的 AI 已经有 8 大生成功能和"整站生成"，**下一步应该是让 AI 能调用你已有的 Service 层去执行 CRUD 操作**（你的 generate-site 已经复用 Theme/Shop/Blog service，技术上离 Agent 只差一个"对话式任务编排 + 工具调用"层）。

---

## 4. B2B / 外贸场景专项（你的主战场）

这是和你项目最贴近的类别，单独拆出来看。

**询价转订单闭环**：最完整的两条参考线是 BigCommerce 的 **CPQ（Configure-Price-Quote）+ Buyer Portal（采购门户）+ 企业账号层级**（下单买家/审批经理/总览管理员三类角色），和 SHOPLINE 的 **Enquiries 询盘 + 阶梯价 + 变体级 MOQ**。你的"Quote→报价(Incoterms 计价)→转订单"最接近 BigCommerce CPQ 思路，且 Incoterms 闭式解计价（CIF 保险）是竞品都没明说的硬功夫。**可补的两块**：① 客户自助"采购门户"（登录后查订单/管报价/快速复购）——这是 B2B 留存的关键，你现在只有公开询价表单；② 多角色审批流（企业客户的采购审批）。

**批发价 / 会员价 / MOQ**：通用范式 = 客户分组 + 多价目表 + 阶梯价 + 变体级 MOQ。SHOPLINE（变体级 MOQ）、Zoho（客户组 + 自定义价目表 + 免税）、BigCommerce（多价目表 + 合同价）三家可直接抄。你现在是统一定价，**加一个"客户分组 + 价目表"层会显著提升 B2B 适配度**。

**AI 翻译 / 多语言 SEO**：你已有 hreflang + AI 翻译填充（真 Gemini 联通），这块对标到位。Shoplazza 宣称"0.8 秒翻译百条商品"、HubSpot 的"多语言 URL 语言代码 + 跨语言版本关系"是 SEO 友好实现的范本——你的 ?lang= 叠加 + hreflang 已是同一路线。

**两层后台 = 全行业空白点**：调研的所有平台里**没有一家在产品内提供面向代理商/运营方的"平台总控 + 租户子后台"白标转售架构**。多数是单商家（多店铺/多客户走 Partner 渠道）。SHOPLINE 多店铺集中管理最接近，但仍非真正多租户转售。**这是你的核心差异化**：你的 SALES 角色、平台开通/封禁租户、跨租户 AI 用量报表、平台充值额度，构成了一个"运营方可以把建站能力转售给一个个租户、并靠 AI 消耗赢利"的完整白标 SaaS 底座。这个故事行业里几乎没人讲，应该是你对外的主打卖点。

---

## 5. AI 计量赢利：你已领先，补齐商业闭环

你的商业模式定调"靠 AI 消耗赢利"，这个方向被行业验证是对的。两个最成熟的计量范式：

**HubSpot Credits 模型**：$10 / 1000 credits（每 credit = $0.01），不同 AI 功能按不同费率消耗，免费层给基础额度，高级 Agent 在更高层。清晰、可预测、易理解。

**阿里万小智"灵感值"模型**：版本订阅费 + 可选"灵感值"资源包 + 统一资源池（不同功能消耗不同灵感值）+ **购买页用量计算器预估交互次数** + 支持叠加购买 + 按 Workspace 共享。这是把"AI 按量计费"产品化得最完整的国内案例。

**你已有的**：credits 公式（按 token + 档位倍率）、AiUsage 逐次计量、AiCreditTxn 流水、402 余额不足拦截、平台/销售充值、低额度邮件告警、平台跨租户 AI 报表（消耗/发放/成本/byProvider/topTenants）。**这套计量内核比上面两家公开的还要细。**

**建议补齐成完整商业闭环的三件事**：① **用量计算器/资源包**——让运营方/租户在购买前能预估"X 元能用多少次生成/翻译/生图"（抄万小智）；② **差异化费率透明展示**——前端把每个 AI 功能"这次大概花多少 credits"显式告诉用户（抄 HubSpot），降低用量焦虑；③ **自助充值 + 套餐档位**——目前充值是平台/销售手动，可加租户自助充值入口（你已是线下付款模型，这条按业务节奏定）。

---

## 6. 给你项目的建议（按优先级）

### P0 —— 强化你已经领先的差异化（投入小、讲故事价值大）

1. **把"两层多租户白标转售 + AI 计量赢利"包装成核心卖点和落地页主线。** 这是全行业空白，但你内部可能还把它当"基础设施"。它应该是你 pitch 的第一句话。
2. **AI 整站生成升级为"向导式"**：对话澄清 → 生成 2–3 套风格方案 → 确认落地（抄店匠 3 套方案 + 万小智需求文档确认）。你的 generate-site 已有结构化 JSON 复用 service 的底子，加一个澄清+多方案环节即可，成稿质量和转化率会明显提升。
3. **AI 计量补"用量计算器 + 功能级费率透明展示"**（抄万小智 + HubSpot），把计量内核变成用户看得懂、敢用的商业产品。

### P1 —— 补搭站体验与转化（中等投入、直接影响留存）

4. **从"表单式后台"向"区块/Section 化编辑"演进。** 这是你与 Wix/Squarespace/Shopify 体验差距最大的地方。不必一步到位做自由拖拽，可先做"区块化页面编辑"（参考 Shopify OS2.0 模块化 section：拖拽排序、显隐、可复用区块），这是非技术用户搭站的核心诉求。
5. **B2B 采购门户 + 客户分组价目表。** 客户登录后查订单/管报价/快速复购（BigCommerce Buyer Portal），加"客户分组 + 多价目表/阶梯价/变体级 MOQ"（SHOPLINE/Zoho/BigCommerce 范式）。这是 B2B 留存与客单价的关键。
6. **AI 从"生成"进化到"Agent 执行"。** 让 AI 能调用你已有 Service 执行 CRUD（"把所有夏季产品打 8 折并建促销页"），对标 Shopify Sidekick / Webflow Assistant。技术上你离这步很近。

### P2 —— 内容建模深度与生态（长期、决定天花板）

7. **抽象通用内容模型（对标 Webflow Collections）**：让租户能自定义内容类型 + 字段 + 关系（reference/multi-reference + 级联更新）。这决定你能否从"B2B 商店+博客"扩成"任意内容站"。
8. **规则驱动自动分类（Shopify Automated Collections）** + 多级层级分类，降低大 SKU 运营成本。
9. **破解"平台锁定"吐槽——做数据/站点导出能力。** Wix/Framer 被用户集中吐槽无法迁移，10Web 因产出标准 WordPress 成为反例。导出能力是信任背书，也是企业客户的硬需求。
10. **博客补 newsletter / 会员订阅**（对标 Ghost），把内容从"展示"变成"获客与留存"渠道。

### 避坑（来自竞品的用户吐槽）

- **AI 初稿文案"通用、没品牌味"**是几乎所有平台的通病（Wix/Durable 尤甚）。HubSpot 的 **Brand Voice AI**（用 ≥500 字样本学习品牌语调）是解法——你可在生成时让租户提供品牌语气样本。
- **积分制让用户焦虑**（Hostinger Horizons 因"AI 犯错也扣分"被骂惨）。你的计量要避免"为平台 bug / 明显错误结果扣费"，必要时做失败不计费或补偿机制。
- **功能多导致学习成本高**（Wix 被吐槽）。两层后台天然复杂，租户子后台要克制，按角色门控（你已在做 nav 角色门控，方向对）。

---

## 7. 与你项目现状的逐项对照（速查）

**你已对标/领先行业的**：两层多租户 RBAC、主题引擎(token+白名单清洗)、对象存储媒体库、SEO 引擎(sitemap/hreflang/JSON-LD + 全程转义)、发布状态机、表单一等公民、Incoterms 计价、多供应商可插拔 AI 网关、AI 逐次计量+账本+跨租户报表、多语言内容+切换。这些放到竞品里都是加分项甚至独有项。

**你的明确空白/弱项**：① 可视化/区块化编辑器（最大体验差距）；② 通用关系型内容模型（扩展性天花板）；③ AI Agent 执行层（仅有生成）；④ B2B 采购门户 + 客户分组价目表（留存/客单价）；⑤ 数据导出（信任/合规）；⑥ AI 计量的用户侧产品化（计算器/费率透明/自助充值）。

**你独有、行业稀缺的护城河**：面向运营方可转售的两层白标 SaaS + AI 按量赢利层。**这是应该 all-in 讲的故事。**

---

## Sources（来源）

**国际 AI 建站**：[Wix AI Features](https://www.websitebuilderexpert.com/website-builders/wix-ai-features/)、[OpenAI×Wix](https://openai.com/index/wix/)、[Squarespace Blueprint (TIME 2025)](https://time.com/collections/best-inventions-2025/7318292/squarespace-blueprint-ai/)、[Fluid Engine Guide](https://bycrawford.com/blog/squarespace-fluid-engine-full-guide)、[Framer Review](https://similarlabs.com/blog/framer-review)、[Hostinger Horizons Pricing](https://www.hostinger.com/support/11136677-hostinger-horizons-pricing/)、[Horizons ecommerce](https://markets.financialcontent.com/clarkebroadcasting.mymotherlode/article/gnwcq-2025-8-6-hostinger-horizons-becomes-the-first-vibe-coding-tool-with-built-in-ecommerce-out-of-the-box)、[Durable Review](https://cybernews.com/best-website-builders/durable-ai-website-builder-review/)、[10Web Review](https://kleap.co/blog/10web-ai-website-builder-review-2025)

**传统 CMS / 电商巨头**：[WP Block Editor](https://jetpack.com/resources/wordpress-block-editor/)、[WP FSE 趋势](https://webdevstudios.com/2025/11/25/a-developers-guide-the-future-of-the-wordpress-gutenberg-block-editor/)、[WP 内容模型](https://developer.wordpress.org/secure-custom-fields/welcome/how-content-works/)、[Elementor vs Divi AI](https://crocoblock.com/blog/elementor-ai-vs-divi-ai-comparison/)、[Shopify Sidekick](https://apps.shopify.com/sidekick-ai)、[Shopify Magic](https://wholesalehelper.io/blog/shopify-magic/)、[Shopify 多语言 SEO](https://www.shopify.com/blog/multilingual-seo)、[Webflow CMS Collections](https://webflow.com/webflow-way/cms/cms-collections)、[Webflow Reference Field](https://help.webflow.com/hc/en-us/articles/33961317363091-Reference-field-overview)、[Webflow AI Site Builder](https://webflow.com/updates/ai-site-builder)、[Ghost CMS Review](https://azeemsafi.me/ghost-cms-review/)

**B2B / 外贸**：[SHOPLINE B2B&Wholesale](https://www.shopline.com/solutions/b2b-wholesale)、[SHOPLINE AI](https://shoplineapp.cn/blog/shopline-ai-hei-ke-ji)、[Shoplazza AI Agent](https://www.shoplazza.cn/blog/ai-agent-ecommerce-for-store-growth)、[阿里国际站 RFQ](https://supplier.alibaba.com/content/tags/detail/190016.htm)、[Zoho Zia](https://www.zoho.com/crm/ai-features-in-zoho-crm.html)、[HubSpot Breeze Credits](https://www.accelant.com/blog/hubspot-credits-explained-how-hubspot-breeze-uses-and-charges-credits)、[HubSpot Content Hub 定价](https://blog.hubspot.com/website/hubspot-content-hub-pricing)、[BigCommerce CPQ](https://www.bigcommerce.com/blog/now-available-custom-cpq-in-b2b-edition/)、[BigCommerce 账号层级](https://www.commerce.com/press/b2b-multi-account-hierarchy-and-cpq-press-release/)

**国内 AI 建站**：[阿里云万小智(建站/客服/创作)](https://wanwang.aliyun.com/website/xiaozhi)、[万小智计费](https://help.aliyun.com/zh/document_detail/3039523.html)、[万小智 2.0(IT之家)](https://www.ithome.com/0/950/414.htm)、[腾讯云建站价格](https://cloud.tencent.com/developer/article/2564454)、[腾讯混元](https://cloud.tencent.com/product/tclm)、[凡科建站价格](https://jz.fkw.com/proFunc.html)、[上线了 Strikingly 价格](https://cn.strikingly.com/s/pricing)、[微企点](https://www.wqdian.com/about-us.html)、[百度秒哒测评](https://www.woshipm.com/ai/6362785.html)、[火山引擎](https://www.volcengine.com/)、[2025 外贸 SaaS vs 定制](https://www.diyiye.com/comprehensive-comparison-of-foreign-trade-website-construction-methods-in-2025-saas-vs-customized-website-construction)

> 局限说明：部分国内平台官方价格页/后台细节、各家 AI 调用单价、内部多租户架构等字段公开检索受限，已在正文标注"未找到/受限"；价格随促销波动，以官网为准。
