/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { INDUSTRIES } from '@/lib/showcase/catalog';
import { MarketingShell } from './MarketingShell';

export function BuilderHome() {
  return <MarketingShell>
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pb-16 pt-10 lg:grid-cols-[0.9fr_1.1fr] lg:py-20">
        <div>
          <p className="mb-6 text-sm font-medium text-brand">为你的业务，做一个自己的官方网站</p>
          {/* 中文没有词间空格,浏览器可以在任意两个字之间断行。此前字号 68px 时一句话需要
              544px,而这一栏只有 533px —— 差 11px 就把标题挤成四行,而且断在
              「说清楚你 / 的业务」「有模有 / 样」这种词中间,是最明显的粗糙感来源。
              现在把每句独立成块(断行只会发生在句子之间),并把字号上限降到 3.75rem:
              同一句需要 480px,在 533px 的栏里留了 50px 余量,换字体或加字都不会立刻崩。
              改字号或改这一栏的 grid 比例时,回来重算这个余量。 */}
          <h1 className="text-[clamp(2rem,4.2vw,3.75rem)] font-semibold leading-[1.25] [text-wrap:balance]">
            <span className="block">说清楚你的业务，</span>
            <span className="block text-brand">让网站有模有样。</span>
          </h1>
          <p className="mt-7 max-w-lg text-base leading-8 text-text-soft">从行业样式开始，用 AI 整理网站草稿。换上自己的产品和图片，确认内容，再发布给客户看。</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/showcase" className="public-button">先看看行业网站 <span aria-hidden>↗</span></Link><Link href="/signup" className="public-button-secondary">免费申请开通</Link></div>
        </div>
        <Link href="/showcase/beauty" className="group relative block rounded-2xl bg-surface-2 p-5 pb-7 sm:p-8"><div className="mb-4 flex items-center justify-between text-xs text-text-soft"><span>个护品牌 / 网站效果示例</span><span>查看完整网站 ↗</span></div><img src="/showcase/screens/beauty.webp" alt="个护行业示范站实际页面预览" width={1200} height={900} className="aspect-[4/3] w-full rounded-lg border border-black/10 object-cover object-top shadow-lg"/><div className="mt-5 flex items-center justify-between gap-3"><span className="text-sm font-medium">你的品牌、产品与联系方式，都可以换。</span><span className="hidden rounded-full bg-white px-3 py-1 text-xs sm:block">电脑与手机预览</span></div></Link>
      </section>
      {/* 这三条原本挤在 hero 的 CTA 下面,用中间点串成一行。主视觉只该承载一个信息:
          你是谁、能得到什么、从哪开始。把信任信息挪成独立一条,顺带去掉那串中间点。
          「已有账号登录」不再重复放这里 —— 顶部导航已经有了。 */}
      <section aria-label="开通方式说明" className="border-t border-border">
        <div className="mx-auto max-w-7xl px-6">
          {/* 分隔线用 divide-x 画在格子之间,不要用 gap-px + 背景色 ——
              那样最外侧的 padding 也会被染成分隔线的颜色,边缘会多出一条竖线。 */}
          <dl className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[['看案例', '不用注册，直接浏览六个行业的完整示范站'],
              ['体验版', '免费，先把站做出来看看 AI 整理得对不对'],
              ['怎么开通', '服务人员人工确认，不绑卡，不会自动扣款']].map(([term, desc]) => (
              <div key={term} className="py-7 sm:px-7 sm:first:pl-0 sm:last:pr-0">
                <dt className="text-sm font-semibold">{term}</dt>
                <dd className="mt-2 text-sm leading-6 text-text-soft">{desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      {/* 此前是三张等宽卡,每张截图只有 ~350px 宽。源图 1200px,缩了 3.4 倍,
          里面的中文糊成灰块 —— 这是整站唯一能证明"我们能做出什么"的证据,
          做成看不清的贴图,比不放更糟。
          现在改成一大两小:主图约 740px(缩 1.6 倍),两张次图各约 600px(缩 2 倍),
          文字都能读出来。顺带去掉了本节的小标签,标题本身已经说清楚了。 */}
      <section id="templates" className="border-y border-border bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
            <h2 className="text-3xl font-semibold leading-snug">先看成品，再选方向。</h2>
            <Link href="/showcase" className="public-button-secondary">浏览全部行业 ↗</Link>
          </div>

          <Link href={`/showcase/${INDUSTRIES[0].slug}`} className="group grid items-center gap-8 lg:grid-cols-[1.6fr_1fr]">
            <div className="overflow-hidden rounded-xl border border-border bg-surface-2 p-3">
              <img
                src={`/showcase/screens/${INDUSTRIES[0].slug}.webp`}
                alt={`${INDUSTRIES[0].label}示范站的完整首页`}
                width={1200}
                height={900}
                className="aspect-[4/3] w-full rounded-lg object-cover object-top transition-transform motion-safe:group-hover:scale-[1.01]"
              />
            </div>
            <div>
              <h3 className="text-2xl font-semibold">{INDUSTRIES[0].label} <span aria-hidden>↗</span></h3>
              <p className="mt-4 text-base leading-8 text-text-soft">{INDUSTRIES[0].description}</p>
              <p className="mt-5 text-sm text-text-soft">进去可以切换三种风格，也能看手机上的样子。</p>
            </div>
          </Link>

          <div className="mt-10 grid gap-8 md:grid-cols-2">
            {[INDUSTRIES[1], INDUSTRIES[3]].map((d) => (
              <Link href={`/showcase/${d.slug}`} key={d.slug} className="group">
                <div className="overflow-hidden rounded-xl border border-border bg-surface-2 p-3">
                  <img
                    src={`/showcase/screens/${d.slug}.webp`}
                    alt={`${d.label}示范站的完整首页`}
                    width={1200}
                    height={900}
                    className="aspect-[4/3] w-full rounded-lg object-cover object-top transition-transform motion-safe:group-hover:scale-[1.01]"
                    loading="lazy"
                  />
                </div>
                <h3 className="mt-5 text-lg font-semibold">{d.label} <span aria-hidden>↗</span></h3>
                <p className="mt-2 text-sm leading-7 text-text-soft">{d.description}</p>
              </Link>
            ))}
          </div>

          <p className="mt-10 text-xs text-text-soft">示范品牌和内容用于展示；参考风格生成不等于逐像素复制案例。</p>
        </div>
      </section>
      <section id="how" className="mx-auto grid max-w-7xl gap-10 px-6 py-20 md:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="text-sm text-text-soft">不需要从空白页面开始</p>
          {/* 中文标题不要用 leading-relaxed(1.625):那是正文行距,
              放在 3xl 标题上两行会飘开,读起来不像一句话。中文显示级标题 1.3 左右。 */}
          <h2 className="mt-4 text-3xl font-semibold leading-[1.3]">你了解自己的业务，<br />我们帮你整理成网站。</h2>
          <Link href="/help" className="mt-6 inline-block underline underline-offset-4">第一次建站？查看使用帮助</Link>
        </div>
        {/* 这三步是真有先后的,编号有信息量,不删。
            要改的是呈现:原来是补零的 01 02 03 用小号灰字放在一边,
            那个写法本身就是模板感的来源。改成品牌色、等宽、与标题同一基线。 */}
        <ol className="divide-y divide-border">
          {[['选一个合适的方向', '浏览行业案例，选择你喜欢的结构与视觉风格。'],
            ['填上你的业务内容', '告诉 AI 你做什么，检查草稿中的文字、图片和联系方式。'],
            ['预览、确认，再发布', '先检查电脑和手机效果。内容保存为草稿，发布后访客才能看到。']].map(([title, desc], i) => (
            <li className="flex gap-5 py-6 first:pt-0" key={title}>
              <span aria-hidden className="w-6 shrink-0 text-xl font-semibold tabular-nums text-brand">{i + 1}</span>
              <div>
                <h3 className="text-xl font-semibold">{title}</h3>
                <p className="mt-3 text-base leading-7 text-text-soft">{desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section id="contact" className="mx-6 rounded-2xl bg-brand px-6 py-14 text-white sm:mx-auto sm:max-w-7xl sm:px-12"><div className="flex flex-wrap items-center justify-between gap-8"><div><h2 className="text-3xl font-semibold leading-snug">先找到适合你的样子。</h2><p className="mt-4 max-w-xl leading-7 text-white/80">开通采用人工确认。套餐、额度和服务时间确认后再付款，不会自动扣款。</p></div><div className="flex flex-wrap gap-3"><Link href="/signup" className="inline-flex min-h-12 items-center rounded-lg bg-white px-6 font-semibold text-brand">免费申请开通 ↗</Link><Link href="/help" className="inline-flex min-h-12 items-center rounded-lg border border-white/40 px-6 font-semibold text-white">查看开通方式</Link></div></div></section>
  </MarketingShell>;
}
