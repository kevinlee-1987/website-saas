import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Reveal } from "@/components/site/Reveal";
import { Rise } from "@/components/site/Rise";
import { UsageCalculator } from "@/components/marketing/UsageCalculator";
import { MANUAL_CREDIT_PACKAGES } from "@contracts/commercial-pricing";
import { INDUSTRIES, assetUrl } from "@/lib/showcase/catalog";

// 产品营销页（根 /）。取代旧的 redirect('/admin')：根域名是面向潜在客户的产品门户，
// 后台仍可直达 /admin、/platform。文案与结构见 CLI-EXEC-BRIEF-营销页.md。
// 卖点据实（见 brief 真实性对照表）：只讲已具备/部分能力，AI 仅讲「生成」不讲 Agent 执行。

export const metadata: Metadata = {
  title: "Site Builder Studio — 两层白标 × AI 计量的 B2B 建站底座",
  description:
    "把建站能力变成你自己的 SaaS 生意：两层多租户白标转售 + AI 按量计费。11 个行业模板开箱可用，交付之后站点还会自己选题写稿、自查事实、异常预警。",
};

const PRODUCT = "Site Builder Studio";

// 对外 Demo 策略(Kevin 2026-07 定,2026-08 确认租户前台对外公开):
// 仅公开只读站点;后台入口保留但需登录,不公开凭据。
// 站点 = 无需登录直接看;后台两个 = 需账号登录(点击落到 /login 并回跳)。
//
// 站点 Demo 的地址必须走环境变量,不能写死 "/site"。
// 原因是前台租户是按 **hostname** 路由的(见 lib/api/public-tenant.ts):
// 本机 host 是 localhost,会回退到 slug "demo",所以本地点 /site 正常;
// 但线上营销页跑在平台主域上,/site 的 routing key 就变成平台自己的域名,
// API 拿它去查 ACTIVE Domain 查不到 —— 按钮点下去是坏的,而且只在生产坏。
// 所以生产必须把这个变量指向 demo 租户自己的域名(如 https://demo.example.com)。
const DEMO_SITE_URL = process.env.NEXT_PUBLIC_DEMO_SITE_URL?.trim() || "/site";
// 外站要新开标签页:demo 是另一个 origin,让人点完还能退回营销页继续看。
const DEMO_IS_EXTERNAL = /^https?:\/\//i.test(DEMO_SITE_URL);
const CONTACT_URL =
  process.env.NEXT_PUBLIC_CONTACT_URL?.trim() || "/help";
const CONTACT_LABEL = process.env.NEXT_PUBLIC_CONTACT_URL?.trim()
  ? "预约一次沟通"
  : "查看开通方式";

const DEMOS: { href: string; label: string; desc: string; gated: boolean }[] = [
  { href: "/showcase", label: "行业示范站", desc: "6 个完整行业 · 产品与素材 · 自由换风格", gated: false },
  { href: DEMO_SITE_URL, label: "租户站点", desc: "访客看到的对外站 · 公开只读", gated: false },
  { href: "/login?next=/admin", label: "租户后台", desc: "搭站 · 产品 · 询价管理", gated: true },
  { href: "/login?next=/platform", label: "平台总控", desc: "开通租户 · 跨租户用量报表", gated: true },
];

export default function Home() {
  return (
    <div data-skin-root className="min-h-screen bg-canvas text-text">
      <SiteHeader />
      <main>
        <Hero />
        <TrustStrip />
        <WhiteLabel />
        <Metering />
        <B2BFeatures />
        <BuildExperience />
        <GlobalSeo />
        <Growth />
        <Templates />
        <DirectUse />
        <Pricing />
        <Faq />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ----------------------------------------------------------------- shells */

function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-6 ${className}`}>{children}</div>;
}

function Section({
  id,
  children,
  className = "",
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`py-20 sm:py-28 ${className}`}>
      <Container>{children}</Container>
    </section>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span
      className="inline-block rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em]"
      style={{ background: "rgb(var(--brand) / 0.12)", color: "rgb(var(--brand))" }}
    >
      {children}
    </span>
  );
}

// external=true 时走原生 <a target=_blank>:next/link 对跨 origin 地址没有预取/软导航
// 的好处,而 demo 站是另一个域名,让人点完还能退回营销页继续看。
function PrimaryCta({
  href,
  children,
  external = false,
}: {
  href: string;
  children: ReactNode;
  external?: boolean;
}) {
  const cls =
    "inline-flex h-12 items-center justify-center rounded-xl bg-brand px-6 text-sm font-semibold text-brand-fg shadow-[0_10px_30px_-10px_rgb(var(--brand)/0.8)] transition hover:brightness-110 active:translate-y-px";
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

function SecondaryCta({
  href,
  children,
  external = false,
}: {
  href: string;
  children: ReactNode;
  external?: boolean;
}) {
  const cls =
    "inline-flex h-12 items-center justify-center rounded-xl border border-border bg-surface px-6 text-sm font-semibold text-text transition hover:bg-surface-2";
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

// 站内相对路径用 next/link,跨 origin 用原生 <a target=_blank>。
function MaybeExternalLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  if (/^(?:https?:|mailto:|tel:)/i.test(href)) {
    const opensNewTab = /^https?:\/\//i.test(href);
    return (
      <a
        href={href}
        target={opensNewTab ? "_blank" : undefined}
        rel={opensNewTab ? "noopener noreferrer" : undefined}
        className={className}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

// 顶栏那颗「看 Demo」。和上面两个 CTA 同样的外链处理,只是样式不同。
function DemoLink({ className, children }: { className?: string; children: ReactNode }) {
  if (DEMO_IS_EXTERNAL) {
    return (
      <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={DEMO_SITE_URL} className={className}>
      {children}
    </Link>
  );
}

/* ----------------------------------------------------------------- header */

function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-canvas/80 backdrop-blur-md">
      <Container className="flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-text">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand text-brand-fg text-sm">S</span>
          {PRODUCT}
        </Link>
        <nav className="hidden items-center gap-7 text-sm text-text-soft md:flex">
          <a href="#whitelabel" className="transition hover:text-text">两层白标</a>
          <a href="#metering" className="transition hover:text-text">AI 计量</a>
          <a href="#growth" className="transition hover:text-text">增长自动化</a>
          <a href="#templates" className="transition hover:text-text">模板</a>
          <a href="#pricing" className="transition hover:text-text">定价</a>
          <a href="#faq" className="transition hover:text-text">FAQ</a>
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/admin" className="hidden text-sm font-medium text-text-soft transition hover:text-text sm:block">
            登录
          </Link>
          <DemoLink className="inline-flex h-9 items-center rounded-lg bg-brand px-4 text-sm font-semibold text-brand-fg transition hover:brightness-110">
            看 Demo
          </DemoLink>
        </div>
      </Container>
    </header>
  );
}

/* ------------------------------------------------------------------- hero */

function Hero() {
  return (
    <Section className="pt-16 sm:pt-20">
      <div
        className="site-mesh relative overflow-hidden px-6 py-16 sm:px-14 sm:py-24"
        style={{
          borderRadius: "var(--site-r-lg)",
          boxShadow: "var(--site-shadow)",
          outline: "1px solid var(--site-ring)",
          outlineOffset: "-1px",
        }}
      >
        <Rise>
          <Eyebrow>多租户白标 · AI 按量赢利 · 站点自己会运营</Eyebrow>
        </Rise>
        <Rise delay={80}>
          <h1 className="mt-6 max-w-4xl text-4xl font-extrabold leading-[1.05] text-text sm:text-6xl">
            把建站能力，变成
            <span style={{ color: "rgb(var(--brand))" }}>你自己的 SaaS 生意</span>
          </h1>
        </Rise>
        <Rise delay={140}>
          {/* H1(转售者主张)没动:这个定位是对的,定价档位也是按它设的。
              但副标题此前完全没提"交付之后站点自己会运营"——
              那是整轮改版的出发点,也是客户第二年凭什么续费的理由。
              建站能力现在人人都有,能持续产生价值的才卖得动。 */}
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-text-soft">
            两层白标多租户 × AI 按量计费 —— 一套能转售、能靠 AI
            用量持续赢利的 B2B 建站底座。交付之后站点还会自己找选题、写稿、自查事实、
            发现异常就提醒,让你卖的不只是一次建站。
          </p>
        </Rise>
        <Rise delay={200}>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <PrimaryCta href="/showcase">看行业 Demo</PrimaryCta>
            <SecondaryCta href="#contact">预约沟通</SecondaryCta>
          </div>
        </Rise>
        <Rise delay={260}>
          <DashboardMock />
        </Rise>
      </div>
    </Section>
  );
}

// 抽象后台预览（无需图片素材）：跨租户用量报表那屏的意象。
function DashboardMock() {
  const tenants = [
    { name: "Acme 外贸", used: 78, credits: "12,400" },
    { name: "Nova 工业", used: 52, credits: "8,900" },
    { name: "Lumen 照明", used: 34, credits: "5,200" },
  ];
  return (
    <div className="site-card mt-14 overflow-hidden p-0">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
        <span className="ml-3 text-xs text-text-soft">界面示意 · 以下为演示数据，不代表实际经营结果</span>
      </div>
      <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
        <Stat label="活跃租户" value="36" sub="+4 本月" />
        <Stat label="本月 AI 消耗" value="¥ 8,240" sub="示意数据，非实际收入或毛利" />
        <Stat label="发放 credits" value="184k" sub="3 家供应商" />
      </div>
      <div className="space-y-3 px-5 pb-6">
        {tenants.map((t) => (
          <div key={t.name} className="flex items-center gap-4">
            <span className="w-24 shrink-0 text-sm text-text">{t.name}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-brand" style={{ width: `${t.used}%` }} />
            </div>
            <span className="w-16 shrink-0 text-right text-xs tabular-nums text-text-soft">{t.credits}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl bg-surface-2/60 p-4">
      <div className="text-xs text-text-soft">{label}</div>
      <div className="mt-1 text-2xl font-bold text-text">{value}</div>
      <div className="mt-1 text-xs" style={{ color: "rgb(var(--brand))" }}>{sub}</div>
    </div>
  );
}

/* ------------------------------------------------------------ trust strip */

function TrustStrip() {
  const items = ["两层多租户白标", "AI 逐次计量赢利", "多语言 SEO 引擎", "询价报价工作流", "多供应商 AI 网关"];
  return (
    <div className="border-y border-border/60 bg-surface/40">
      <Container className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 py-6 text-sm text-text-soft">
        {items.map((it) => (
          <span key={it} className="flex items-center gap-2">
            <Dot /> {it}
          </span>
        ))}
      </Container>
    </div>
  );
}

function Dot() {
  return <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--brand))" }} />;
}

/* --------------------------------------------------------- heading helper */

function Heading({ eyebrow, title, lead }: { eyebrow: string; title: string; lead?: string }) {
  return (
    <div className="max-w-2xl">
      <Reveal><Eyebrow>{eyebrow}</Eyebrow></Reveal>
      <Reveal delay={80}>
        <h2 className="mt-5 text-3xl font-extrabold leading-tight text-text sm:text-4xl">{title}</h2>
      </Reveal>
      {lead && (
        <Reveal delay={140}>
          <p className="mt-4 text-lg leading-relaxed text-text-soft">{lead}</p>
        </Reveal>
      )}
    </div>
  );
}

function FeatureCard({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) {
  return (
    <div className="site-card site-lift p-6">
      <div
        className="grid h-11 w-11 place-items-center rounded-xl"
        style={{ background: "rgb(var(--brand) / 0.1)", color: "rgb(var(--brand))" }}
      >
        {icon}
      </div>
      <h3 className="mt-5 text-lg font-bold text-text">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-text-soft">{desc}</p>
    </div>
  );
}

/* --------------------------------------------------------- ① white-label */

function WhiteLabel() {
  return (
    <Section id="whitelabel">
      <Heading
        eyebrow="差异化 ①"
        title="一层给你，一层给你的客户"
        lead="平台总控掌握全局——开通、封禁、恢复每一个租户；SALES 角色独立分工；跨租户用量、发放与成本一屏掌握。租户子后台只看得见自己的站，按角色门控、互不干扰。这套「运营方 + 租户」的双层白标架构，是绝大多数建站平台不提供的。"
      />
      <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
        <FeatureCard icon={<IconLayers />} title="平台总控" desc="开通 / 封禁 / 恢复租户，套餐与额度集中管理，全局视角运营。" />
        <FeatureCard icon={<IconShield />} title="角色分工" desc="SUPER_ADMIN / SALES 等角色门控，团队协作各司其职、不越权。" />
        <FeatureCard icon={<IconRepeat />} title="一键转售" desc="把建站能力打包成你自己的产品，卖给一个个客户。" />
      </div>
    </Section>
  );
}

/* ----------------------------------------------------------- ② metering */

function Metering() {
  return (
    <Section id="metering" className="bg-surface/30">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:items-center">
        <Heading
          eyebrow="差异化 ②"
          title="每一次 AI 生成，都在为你产生收入"
          lead="内置 credits 计费内核——按 token 与功能档位逐次计量，每笔生成、翻译、生图都写入账本流水；余额不足自动拦截，低额度邮件告警；平台 / 销售可充值发放。跨租户报表实时呈现消耗、发放、成本与各供应商分布。"
        />
        <Reveal delay={120}>
          <UsageCalculator />
        </Reveal>
      </div>
      <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-soft">
        {["逐次计量", "账本流水", "402 余额拦截", "跨租户成本报表", "多供应商单价可配"].map((t) => (
          <span key={t} className="flex items-center gap-2"><Dot /> {t}</span>
        ))}
      </div>
    </Section>
  );
}

/* --------------------------------------------------------- B2B features */

function B2BFeatures() {
  return (
    <Section>
      <Heading eyebrow="B2B 能力" title="为外贸与 B2B 而生，不是套个电商壳" />
      <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <FeatureCard icon={<IconChat />} title="询价 → 报价工作流" desc="访客提交询价，后台报价回传，全程留痕。" />
        <FeatureCard icon={<IconGlobe />} title="Incoterms 国际贸易计价" desc="按贸易术语计价，贴合跨境报价习惯。" />
        <FeatureCard icon={<IconTag />} title="客户分组 + 多价目表" desc="不同客户看不同价（批发价 / 会员价 / 阶梯 MOQ），后台按组维护。" />
        <FeatureCard icon={<IconUser />} title="B2B 采购门户" desc="客户登录查订单、管报价、快速复购。" />
      </div>
    </Section>
  );
}

/* -------------------------------------------------------- build exp + seo */

function BuildExperience() {
  return (
    <Section className="bg-surface/30">
      <Heading
        eyebrow="搭站体验"
        title="非技术也能搭，几分钟上线一个站"
        lead="三套按行业分类的模板（B2B 展示 / 博客作品集 / 企业官网），切模板连功能模块、导航、默认页面一起换；主题引擎可调字体、字号、间距、圆角、配色，白名单严格清洗；区块化页面编辑，运营可自由搭首页；AI 整站生成给你一个能改的起点。"
      />
      <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-soft">
        {["行业模板", "主题引擎", "区块化编辑", "AI 整站生成"].map((t) => (
          <span key={t} className="flex items-center gap-2"><Dot /> {t}</span>
        ))}
      </div>
    </Section>
  );
}

function GlobalSeo() {
  return (
    <Section>
      <Heading
        eyebrow="全球化 SEO"
        title="天生做给跨境"
        lead="多语言内容与一键切换；hreflang 跨语言关系、sitemap、JSON-LD 结构化数据全程转义；AI 翻译批量填充多语言版本。SEO 不是插件，是引擎级能力。"
      />
      <div className="mt-12 grid grid-cols-2 gap-5 sm:grid-cols-4">
        {[
          { k: "多语言", v: "内容 + 一键切换" },
          { k: "hreflang", v: "跨语言关系" },
          { k: "sitemap", v: "自动生成" },
          { k: "JSON-LD", v: "结构化数据" },
        ].map((x) => (
          <div key={x.k} className="site-card p-5">
            <div className="text-base font-bold text-text">{x.k}</div>
            <div className="mt-1 text-xs text-text-soft">{x.v}</div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ----------------------------------------------------------------- growth */

// 增长自动化。这是整轮改版的出发点,而营销页此前一个字没提 ——
// 我们做完了"站点自己会运营",外面看到的还是"多租户白标 + 询价表单"。
//
// 文案口径按本文件开头那条规矩:只讲已具备的能力,且**说清前提**。
// 增长四期的外部服务(Search Console / AI provider / Perplexity)都要运营方自己配凭据,
// 所以措辞是"接上 Search Console 之后",不是"自动同步你的搜索数据" ——
// 后者会让人以为开箱即用,上线第一天就产生一次失望。
function Growth() {
  const items = [
    {
      title: "按真实搜索数据选题",
      desc: "接上 Search Console 之后,从真实排名与点击里找有机会的题目,而不是拍脑袋写。",
    },
    {
      title: "写完先自查事实",
      desc: "文中每条数字和规格都要能在站内找到出处;找不到就退回待审,不会替客户编造参数。",
    },
    {
      title: "异常主动提醒",
      desc: "排名或流量掉了会提醒。按周对比、设绝对量下限、跳过数据回填期,避免小波动天天报警。",
    },
    {
      title: "AI 搜索收录追踪",
      desc: "追踪 AI 问答里有没有引用到客户站点。引用、提到、没出现分开记,不合成一个看着好看的比率。",
    },
  ];
  return (
    <Section id="growth">
      <Heading
        eyebrow="增长自动化"
        title="交付之后,站点自己会运营"
        lead="建站只是第一天。真正难卖的是第二年 —— 客户凭什么继续付费。这套东西是你可以持续转售的价值,不是一次性交付。"
      />
      <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2">
        {items.map((x, i) => (
          <div key={x.title} className="site-card p-6">
            {/* 编号在这里是有信息量的:它确实是一条有先后的链路
                (取数 → 写稿 → 自查 → 预警),不是四个并列卖点。 */}
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xs text-text-soft">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="text-lg font-bold text-text">{x.title}</h3>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-text-soft">{x.desc}</p>
          </div>
        ))}
      </div>
      {/* "不编造"是贯穿全系统的一条线,也是这类产品最容易翻车的地方,
          值得单独说一句 —— 它比任何功能列表都更能回答"AI 写的东西能用吗"。 */}
      <p className="mt-8 max-w-3xl text-sm leading-relaxed text-text-soft">
        贯穿其中的是同一条底线:<span className="font-medium text-text">不替客户编造事实</span>。
        AI 生成的内容只能引用站点里已有的产品与参数,行业模板的默认文案里也不会出现「15 年经验」「99% 准时」
        这类客户没说过的话。你的客户不必先逐字校对一遍才敢发布。
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <SecondaryCta href="#contact">聊聊怎么用起来</SecondaryCta>
      </div>
    </Section>
  );
}

/* -------------------------------------------------------------- templates */

function Templates() {
  // 这里原来只列 3 套(B2B / 博客 / 官网),那是最早的通用蓝图。
  // 现在是 11 个行业 + 3 套通用,而且每套的**栏目、模块和文案**都按该行业
  // 采购方真正在问的问题编排 —— 五金问公差和表面处理,玩具问年龄分级和 EN 71,
  // 这两件事没法用同一个页面表达。只写"选一套几分钟上线"就把这层价值漏掉了。
  const industries = [
    "五金 / 金属件",
    "化妆品 / 个护",
    "饰品 / 配饰",
    "箱包 / 皮具",
    "宠物用品",
    "电动车 / 出行",
    "玩具 / 童品",
    "包装 / 印刷",
    "机械 / 设备",
    "电动工具",
    "3C / 消费电子",
  ];
  return (
    <Section id="templates" className="bg-surface/30">
      <Heading
        eyebrow="行业模板"
        title="先走进你的行业，再决定怎么建站"
        lead="6 个完整示范站，包含产品选型、定制能力与询价流程。可以直接浏览，也可以切换风格。现有 11 个行业蓝图与 3 套通用模板继续可用。"
      />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{INDUSTRIES.map(demo => <Link key={demo.slug} href={`/showcase/${demo.slug}`} className="overflow-hidden rounded-lg border border-border bg-surface">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetUrl(demo.hero)} alt={`${demo.label}示范站配图`} width={600} height={400} loading="lazy" className="aspect-[3/2] w-full object-cover" />
        <div className="p-5"><p className="text-xs text-text-soft">{demo.brand} · 示范品牌</p><h3 className="mt-2 font-semibold">{demo.label}</h3><p className="mt-3 text-sm text-brand">浏览完整站点 ↗</p></div>
      </Link>)}</div>
      <div className="mt-10 flex flex-wrap gap-2">
        {industries.map((name) => (
          <span
            key={name}
            className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm text-text-soft"
          >
            {name}
          </span>
        ))}
        <span className="rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1.5 text-sm text-brand">
          + 3 套通用
        </span>
      </div>
      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-3">
        {[
          { k: "6 套设计语言", v: "配色、排版、留白、圆角成套定义，不是只换个主色" },
          { k: "按业务改写文案", v: "填一句业务描述，默认页文案改写成贴合你客户的版本" },
          { k: "不编造资质", v: "模板文案里不会出现客户没说过的年限、认证与准时率" },
        ].map((x) => (
          <div key={x.k} className="site-card p-6">
            <h3 className="text-base font-bold text-text">{x.k}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-text-soft">{x.v}</p>
          </div>
        ))}
      </div>
      <div className="mt-8">
        <SecondaryCta href="/showcase">浏览全部行业示范站</SecondaryCta>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------ direct-use block */

function DirectUse() {
  return (
    <Section>
      <div
        className="site-mesh relative overflow-hidden px-6 py-14 sm:px-12 sm:py-16"
        style={{ borderRadius: "var(--site-r-lg)", outline: "1px solid var(--site-ring)", outlineOffset: "-1px" }}
      >
        <div className="max-w-2xl">
          <Reveal><Eyebrow>给企业用户</Eyebrow></Reveal>
          <Reveal delay={80}>
            <h2 className="mt-5 text-3xl font-extrabold text-text sm:text-4xl">只想要一个站？也可以直接用</h2>
          </Reveal>
          <Reveal delay={140}>
            <p className="mt-4 text-lg leading-relaxed text-text-soft">
              不做平台、只想要一个能展示产品、收询价的外贸官网？选一套 B2B
              模板，配好主题，传上产品，几分钟就能上线一个多语言、SEO 友好的「展示 + 询价」站。
            </p>
          </Reveal>
          <Reveal delay={200}>
            <div className="mt-8"><PrimaryCta href={DEMO_SITE_URL} external={DEMO_IS_EXTERNAL}>看站点 Demo</PrimaryCta></div>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- pricing */

function Pricing() {
  // 建议价(Kevin 2026-07 定档,2026-08 入门档下调至 ¥99):人民币/月,年付 8 折。
  // 三档边界=租户数 / 赠送 AI 额度 / 建站模块 / SALES 角色 + 跨租户报表 / 白标。
  // 数字为运营方(转售者)视角,AI 用量另按 credits 计量。
  //
  // 注意:这里是**营销页展示价**,与 apps/api/src/billing/plans.ts 的 PLAN_CATALOG
  // 是两套数(后者是 pro=$99 USD 的实际计费口径,面向的是租户不是转售者)。
  // 两边不是同一个东西,不要看到都有 99 就去"对齐"。
  const tiers = [
    {
      name: "入门",
      note: "小团队起步",
      price: "¥99",
      featured: false,
        items: ["按商务约定人工开通站点", "AI 额度单独确认和发放", "核心建站模块（产品 / 询价 / 博客 / 页面）", "人工支持"],
    },
    {
      // 入门 ¥99 到企业版 ¥899 是 9 倍跳档,中间空着的结果是大多数人卡在入门档不动 ——
      // 不是他们不需要更多,是下一步太贵、不值得为多两个站点付 9 倍。
      // 这一档的分界线是"建站模块给全",把"多语言 SEO / AI 向导 / 优先支持"留给企业版,
      // 让每一档都有一个说得清的理由,而不是单纯按数量摊。
      name: "标准",
      note: "模块要给全",
      price: "¥399",
      featured: false,
      items: ["站点数量与服务期按报价确认", "AI 额度单独确认和发放", "所需模块由服务人员配置", "人工支持"],
    },
    {
      // 档名叫「企业版」而不是「专业」:终端客户定价页(/pricing)已有「专业」档(USD 99/月),
      // 同名不同价会让访客在两个页面之间读出矛盾。这里是渠道/运营方视角的转售套餐,与客户套餐是两套东西。
      name: "企业版",
      note: "成长中的运营方",
      price: "¥899",
      featured: true,
      items: ["站点数量与服务期按报价确认", "AI 额度单独确认和发放", "多语言 SEO + AI 建站向导", "支持范围以商务约定为准"],
    },
    {
      name: "旗舰 / 白标",
      note: "规模化转售",
      price: "¥2,999",
      featured: false,
      items: ["渠道规模与角色权限单独确认", "跨租户用量报表 + 估算成本", "品牌与域名配置按约定交付", "人工商务支持"],
    },
  ];
  // AI 资源包(叠加购买,量大折优;建议价可调)。
  const packs = MANUAL_CREDIT_PACKAGES.map(p => ({ credits: p.credits.toLocaleString('en-US'), price: `¥${p.refPriceRmb.toLocaleString('en-US')}` }));
  return (
    <Section id="pricing">
      <Heading eyebrow="定价" title="人工开通，先确认再付款" lead="以下是渠道服务参考报价，与客户站点后台的套餐边界不同。站点数量、服务期、支持范围和 AI 额度在付款前书面确认；全部人工收款，不自动续费或扣款。" />
      {/* 四档不能再用三列 —— 会排成 3+1,落单的那张卡看着像被砍掉的。 */}
      <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {tiers.map((t) => (
          <div
            key={t.name}
            className="site-card p-6"
            style={t.featured ? { outline: "1.5px solid rgb(var(--brand) / 0.5)", outlineOffset: "-1.5px" } : undefined}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-text">{t.name}</h3>
              {t.featured && (
                <span className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ background: "rgb(var(--brand) / 0.14)", color: "rgb(var(--brand))" }}>
                  主推
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-text-soft">{t.note}</p>
            <div className="mt-5 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-text">{t.price}</span>
              <span className="text-sm text-text-soft">/ 月起</span>
            </div>
            <ul className="mt-6 space-y-3 text-sm text-text-soft">
              {t.items.map((it) => (
                <li key={it} className="flex items-start gap-2">
                  <IconCheck /> <span>{it}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7">
              {t.featured ? <PrimaryCta href="#contact">咨询定价</PrimaryCta> : <SecondaryCta href="#contact">咨询定价</SecondaryCta>}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-8 site-card p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-bold text-text">AI 资源包</h3>
          <span className="text-xs text-text-soft">按 credits 计量 · 可随时叠加 · 量大更优惠</span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {packs.map((p) => (
            <div key={p.credits} className="rounded-xl border border-border bg-surface p-4">
              <div className="font-mono text-lg font-bold text-text">{p.price}</div>
              <div className="mt-0.5 text-xs text-text-soft">{p.credits} credits</div>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 text-xs text-text-soft/80">* 以上为建议价,最终价格与权益以正式商务为准。</p>
    </Section>
  );
}

/* -------------------------------------------------------------------- faq */

function Faq() {
  const qa = [
    { q: "AI 按什么计费？", a: "按 token 与功能档位折算 credits，逐次计量、写入账本流水；余额不足会拦截，低额度有邮件告警。各功能单价可在平台侧配置。" },
    { q: "AI 出错也扣费吗？", a: "失败或明显错误的结果不计费、可补偿，不让平台 bug 由你买单。" },
    { q: "支持多语言吗？", a: "支持多语言内容 + hreflang + AI 翻译，SEO 友好，天生面向跨境。" },
    { q: "上线要多久？", a: "选模板 → 配主题 → 传内容，最快几分钟即可上线一个站。" },
    // 这两条是客户听到"AI 写文章"时真正会问的:能用吗、要不要自己配。
    // 不放进 FAQ 的话,销售现场每次都要口头解释一遍,而且解释得未必一致。
    { q: "AI 写的内容能直接发吗？", a: "写完会先自查事实：文中的数字与规格必须能在站点已有内容里找到出处，找不到就退回待审、不会自动发布。这条底线是为了不替客户编造参数——采购方拿着页面上的规格来问，答不上来的是你的客户。" },
    { q: "增长功能要自己配什么？", a: "Search Console 与 AI 供应商的凭据由平台方(你)统一配置，客户侧无需操作。凭据没配好之前，相关功能不会假装有数据，而是明确显示未接入。" },
    { q: "白标怎么收费？", a: "由服务人员根据站点数量、域名、品牌和支持需求提供报价，确认后人工收款开通。AI 用量按 credits 计量；续费、取消和退款均人工办理，不自动扣款。" },
  ];
  return (
    <Section id="faq" className="bg-surface/30">
      <Heading eyebrow="FAQ" title="常见问题" />
      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
        {qa.map((x) => (
          <div key={x.q} className="site-card p-6">
            <h3 className="text-base font-bold text-text">{x.q}</h3>
            <p className="mt-2 text-sm leading-relaxed text-text-soft">{x.a}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------ closing cta */

function ClosingCta() {
  return (
    <Section id="contact">
      <div
        className="site-card overflow-hidden px-6 py-14 text-center sm:px-12 sm:py-20"
        style={{ boxShadow: "var(--site-shadow-lg)" }}
      >
        <Reveal>
          <h2 className="mx-auto max-w-2xl text-3xl font-extrabold text-text sm:text-4xl">
            看一眼真实后台，10 分钟搞懂这门生意
          </h2>
        </Reveal>
        <Reveal delay={120}>
          <div className="mx-auto mt-8 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
            {DEMOS.map((d) => (
              // 公开那条在生产是跨域地址(见 DEMO_SITE_URL 注释),要走原生 <a>。
              <MaybeExternalLink
                key={d.href}
                href={d.href}
                className="site-lift rounded-xl border border-border bg-surface p-5 text-left transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-text">{d.label}</span>
                  <span
                    className={
                      "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium " +
                      (d.gated
                        ? "border border-border text-text-soft"
                        : "border border-brand/30 bg-brand/10 text-brand")
                    }
                  >
                    {d.gated ? "需登录" : "公开"}
                  </span>
                </div>
                <div className="mt-1 text-xs text-text-soft">{d.desc}</div>
              </MaybeExternalLink>
            ))}
          </div>
        </Reveal>
        <Reveal delay={180}>
          <p className="mt-8 text-sm text-text-soft">
            想深入了解白标与计量模式？
            <MaybeExternalLink
              href={CONTACT_URL}
              className="font-medium"
            >
              <span style={{ color: "rgb(var(--brand))" }}>{CONTACT_LABEL}</span>
            </MaybeExternalLink>
            。
          </p>
        </Reveal>
      </div>
    </Section>
  );
}

/* ----------------------------------------------------------------- footer */

function SiteFooter() {
  return (
    <footer className="border-t border-border bg-surface/40">
      <Container className="flex flex-col items-center justify-between gap-4 py-10 text-sm text-text-soft sm:flex-row">
        <div className="flex items-center gap-2 font-bold text-text">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-brand text-brand-fg text-xs">S</span>
          {PRODUCT}
        </div>
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href="#whitelabel" className="transition hover:text-text">两层白标</a>
          <a href="#metering" className="transition hover:text-text">AI 计量</a>
          <a href="#pricing" className="transition hover:text-text">定价</a>
          <Link href="/legal/terms" className="transition hover:text-text">服务条款</Link>
          <Link href="/legal/privacy" className="transition hover:text-text">隐私政策</Link>
          <Link href="/admin" className="transition hover:text-text">登录后台</Link>
        </nav>
        <div className="text-xs text-text-soft/70">© {PRODUCT}</div>
      </Container>
    </footer>
  );
}

/* ------------------------------------------------------------------ icons */
// 线性 SVG（不用 emoji，呼应高级感）。currentColor 继承父级品牌色。

function svg(path: ReactNode) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {path}
    </svg>
  );
}
const IconLayers = () => svg(<><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /></>);
const IconShield = () => svg(<path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" />);
const IconRepeat = () => svg(<><path d="M17 2l3 3-3 3" /><path d="M3 11V9a4 4 0 0 1 4-4h13" /><path d="M7 22l-3-3 3-3" /><path d="M21 13v2a4 4 0 0 1-4 4H4" /></>);
const IconChat = () => svg(<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z" />);
const IconGlobe = () => svg(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" /></>);
const IconTag = () => svg(<><path d="M20 13l-7 7-9-9V4h7l9 9Z" /><circle cx="7.5" cy="7.5" r="1.2" /></>);
const IconUser = () => svg(<><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>);
const IconCheck = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--brand))" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
