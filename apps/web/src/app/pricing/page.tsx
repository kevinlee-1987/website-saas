// 展示币种是人民币(主要受众在中国地区)。所有价格数字来自 contracts/commercial-pricing.ts,
// 本文件不写任何价格数字;人民币价与内部美元结算口径的一致性由 site-plans.test.ts 兜住。
import type { Metadata } from 'next';
import Link from 'next/link';
import { MANUAL_CREDIT_PACKAGES, SITE_PLANS, type SitePlanTier } from '@contracts/commercial-pricing';
import { PLAN_CATALOG } from '@contracts/plans';
import type { EntitlementSnapshot } from '@contracts/tenant.contract';
import { MarketingShell } from '@/components/marketing/MarketingShell';
import { canonicalFor, marketingBaseSync } from '@/lib/marketing/site-url';
import { JsonLd } from '@/components/site/JsonLd';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: '外贸工厂建站定价',
    description:
      '四档套餐：体验版免费，入门/专业/企业按月参考价。开通采用人工确认，不绑卡，不会自动扣款；AI 生成按额度扣减，额度按资源包购买。',
    alternates: { canonical: await canonicalFor('/pricing') },
  };
}

// 参考价带小数(¥19.9),不能按整数格式化 —— 否则 19.9 会被显示成 19。
const RMB = (n: number) =>
  `¥${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

// 对比表行:每个数字都从 PLAN_CATALOG 取,页面不手抄限额。
const COMPARE_ROWS: { label: string; key: keyof EntitlementSnapshot }[] = [
  { label: '成员数', key: 'members' },
  { label: '自定义域名', key: 'customDomains' },
  { label: '产品数', key: 'products' },
  { label: '页面数', key: 'pages' },
  { label: '表单数', key: 'forms' },
  { label: '前台 AI 客服问答', key: 'publicAi' },
];

function entitlementText(value: number | boolean) {
  if (typeof value === 'boolean') return value ? '支持' : '不支持';
  if (value === -1) return '不限';
  return value.toLocaleString('en-US');
}

const FAQ: { q: string; a: string }[] = [
  { q: '需要绑卡吗？', a: '不需要。开通由服务人员人工确认，套餐和金额确认后再付款，系统不会自动扣款。' },
  { q: '体验版能用多久？', a: '体验版的服务期由服务人员在开通时确认。之后升级到入门版、专业版或企业版，站点内容、产品和页面都会保留，不会丢数据。' },
  { q: 'AI 额度怎么算？', a: 'AI 生成按调用消耗额度，失败的调用不计费。额度按资源包购买，由服务人员开通后计入账户。' },
  { q: '怎么升级套餐？', a: '联系服务人员说明目标套餐，确认报价后付款，当月按约定处理开通。' },
  { q: '企业版包含什么？', a: '成员、产品、页面、域名不限量，配备专属服务人员协助开通，并支持经销商后台与白标合作。' },
  { q: '以后能在线支付吗？', a: '目前采用人工收款。在线支付在规划中，暂不承诺上线时间。' },
];

// 勾号用内联 SVG,不用文本 ✓ —— 文本勾号的粗细和基线跟着当前字体走,
// 中文回退字体一换就变形,四张卡里会出现粗细不一的勾。项目已有这个写法(见 /partners)。
function IconCheck() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="rgb(var(--brand))"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-1 shrink-0"
      aria-hidden
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function PriceLine({ plan }: { plan: SitePlanTier }) {
  const price = plan.refPriceRmbMonthly;
  if (price === null) {
    return <p className="mt-6 text-4xl font-semibold">面议</p>;
  }
  return (
    // 价格是这张卡上最该被看见的东西,之前 text-4xl 被卡里其它文字淹没。
    // tabular-nums 让四张卡的数字宽度一致,横向扫一眼不会左右跳。
    <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
      <span className="text-5xl font-semibold tabular-nums tracking-tight">{RMB(price)}</span>
      {price > 0 ? <span className="text-sm text-text-soft">/ 月</span> : null}
      <span className="w-full text-xs text-text-soft">
        参考价
        {plan.annualDiscount !== null ? `，年付 ${Math.round(plan.annualDiscount * 10)} 折` : ''}
      </span>
    </p>
  );
}

function PlanCard({ plan }: { plan: SitePlanTier }) {
  const recommended = plan.recommended === true;
  return (
    <article
      className={
        recommended
          ? 'relative flex flex-col rounded-2xl border-2 border-brand bg-white p-7 shadow-lg'
          : 'flex flex-col rounded-2xl border border-border bg-white p-7'
      }
    >
      {recommended ? (
        <span className="absolute -top-3 left-7 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">最受欢迎</span>
      ) : null}
      <h2 className="text-xl font-semibold">{plan.name}</h2>
      <p className="mt-2 text-sm leading-6 text-text-soft">{plan.tagline}</p>
      <PriceLine plan={plan} />
      <ul className="mt-7 flex-1 space-y-3 border-t border-border pt-6 text-sm leading-6">
        {plan.highlights.map((item) => (
          <li key={item} className="flex gap-2.5">
            <IconCheck />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <Link href={`/signup?plan=${plan.key}`} className={recommended ? 'public-button mt-8 w-full' : 'public-button-secondary mt-8 w-full'}>
        {plan.cta}
      </Link>
    </article>
  );
}

// 结构化数据。定价页服务端已经有四档价格和六条 FAQ 的纯文本,但没有任何 JSON-LD ——
// AI 被问「这个平台多少钱」时,这是最直接的可引用载体。
// 价格一律从 SITE_PLANS / PLAN_CATALOG 取,不手抄(改价时不会漏掉这里)。
function pricingJsonLd(base: string) {
  const offers = SITE_PLANS.filter((p) => p.refPriceRmbMonthly !== null).map((plan) => ({
    '@type': 'Offer',
    name: plan.name,
    description: plan.tagline,
    price: String(plan.refPriceRmbMonthly),
    priceCurrency: 'CNY',
    url: `${base}/pricing#${plan.key}`,
    availability: 'https://schema.org/InStock',
  }));
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        name: 'Site Builder Studio',
        description: '面向外贸工厂的 AI 建站与询盘平台，按月订阅，AI 生成按额度计费。',
        url: `${base}/pricing`,
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'CNY',
          lowPrice: '0',
          highPrice: String(
            Math.max(...SITE_PLANS.map((p) => p.refPriceRmbMonthly ?? 0)),
          ),
          offerCount: offers.length,
          offers,
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: FAQ.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };
}

export default function PricingPage() {
  // 同步取基址(只读 env),页面组件不变成 async —— 否则同步渲染的单元测试会崩。
  const base = marketingBaseSync();
  return (
    <MarketingShell>
      {base ? <JsonLd data={pricingJsonLd(base)} /> : null}
      <section className="mx-auto max-w-7xl px-6 pb-12 pt-10 lg:pt-16">
        <p className="mb-5 text-sm font-medium text-brand">定价</p>
        <h1 className="max-w-2xl text-[clamp(2rem,4vw,3.5rem)] font-semibold leading-[1.23]">按你的阶段选套餐</h1>
        <p className="mt-6 max-w-2xl text-base leading-8 text-text-soft">参考价，实际以服务人员确认的报价为准。开通采用人工确认，不绑卡，不会自动扣款。</p>
      </section>

      <section aria-label="套餐" className="mx-auto max-w-7xl px-6 pb-16">
        <div className="grid gap-6 pt-3 sm:grid-cols-2 xl:grid-cols-4">
          {SITE_PLANS.map((plan) => (
            <PlanCard key={plan.key} plan={plan} />
          ))}
        </div>
      </section>

      <section aria-label="套餐对比" className="border-y border-border bg-white py-16">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="text-3xl font-semibold">四档能做什么</h2>
          <p className="mt-3 text-sm text-text-soft">限额与后台实际生效的套餐边界一致。</p>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-surface-2">
                <tr>
                  <th scope="col" className="px-5 py-4 font-medium text-text-soft">权益</th>
                  {/* 推荐档整列加底色:四列样式完全一样时,横向扫一行很容易串到隔壁列。 */}
                  {SITE_PLANS.map((plan) => (
                    <th
                      key={plan.key}
                      scope="col"
                      className={plan.recommended ? 'bg-brand/[0.07] px-5 py-4 font-semibold' : 'px-5 py-4 font-semibold'}
                    >
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map((row) => (
                  <tr key={row.key} className="border-t border-border">
                    <th scope="row" className="px-5 py-4 font-normal text-text-soft">{row.label}</th>
                    {SITE_PLANS.map((plan) => (
                      <td
                        key={plan.key}
                        className={plan.recommended ? 'bg-brand/[0.07] px-5 py-4 tabular-nums' : 'px-5 py-4 tabular-nums'}
                      >
                        {entitlementText(PLAN_CATALOG[plan.key].entitlements[row.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section aria-label="AI 资源包" className="mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold">AI 资源包</h2>
          <p className="mt-4 leading-7 text-text-soft">AI 生成按额度扣减，失败的调用不计费；额度按资源包购买，由服务人员开通。</p>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-3">
          {MANUAL_CREDIT_PACKAGES.map((pack) => (
            <div key={pack.id} className="rounded-2xl bg-surface-2 p-6">
              <p className="text-sm font-medium text-text-soft">{pack.label}</p>
              <p className="mt-3 text-3xl font-semibold tabular-nums">{pack.credits.toLocaleString('en-US')}<span className="ml-1 text-base font-normal text-text-soft">额度</span></p>
              <p className="mt-2 text-sm text-text-soft">{RMB(pack.refPriceRmb)} 参考价</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="常见问题" className="border-t border-border bg-white py-16">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 md:grid-cols-[0.6fr_1.4fr]">
          <div>
            <h2 className="text-3xl font-semibold">常见问题</h2>
            <p className="mt-3 text-sm leading-6 text-text-soft">没找到答案？<Link href="/help" className="underline underline-offset-2">去看开通与帮助</Link>。</p>
          </div>
          <div className="divide-y divide-border">
            {FAQ.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {item.q}
                  <span aria-hidden className="text-text-soft transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-7 text-text-soft">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="contact" className="mx-6 my-16 rounded-2xl bg-brand px-6 py-14 text-white sm:mx-auto sm:max-w-7xl sm:px-12">
        <div className="flex flex-wrap items-center justify-between gap-8">
          <div>
            <h2 className="text-3xl font-semibold leading-snug">先从体验版开始。</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/80">开通采用人工确认。套餐、额度和服务时间确认后再付款，不会自动扣款。</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup" className="inline-flex min-h-12 items-center rounded-lg bg-white px-6 font-semibold text-brand">免费申请开通 ↗</Link>
            <Link href="/help" className="inline-flex min-h-12 items-center rounded-lg border border-white/40 px-6 font-semibold text-white">查看开通方式</Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
