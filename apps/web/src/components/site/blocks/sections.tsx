// 共享静态区块组件(纯展示,server/client 通用)。
// 同时被 site/BlockRenderer(对外站点,server)与 admin/BlockPreview(编辑器,client)使用,
// 变体(variant)逻辑只写一处,避免站点与编辑器预览分叉。
import { mediaSrc } from "@/lib/api";
import type {
  CardLayout,
  HeroProps,
  FeaturesProps,
  CtaProps,
  FaqProps,
  TestimonialsProps,
  GalleryProps,
  ImageTextProps,
  PricingProps,
  TeamProps,
  LogoWallProps,
  StatsProps,
  BannerProps,
  StepsProps,
  BentoProps,
} from "@/lib/api";
import { Reveal } from "@/components/site/Reveal";
import { SiteImage } from "@/components/site/SiteImage";
import { Rise } from "@/components/site/Rise";
import { SiteCTA } from "@/components/site/SiteCTA";
import { safeHref } from "./types";

// cardLayout → 卡片容器 class。soft=柔和阴影 / bordered=hairline 描边 / sharp=直角细边。
export function cardClass(card: CardLayout): string {
  switch (card) {
    case "bordered":
      return "rounded-[var(--site-r-md)] bg-surface border border-[var(--site-ring)] shadow-none";
    case "sharp":
      return "rounded-none bg-surface border border-[rgb(var(--text)/0.18)] shadow-none";
    case "soft":
    default:
      return "site-card site-lift";
  }
}

const SECTION = "mx-auto max-w-6xl px-4 py-16 sm:py-24";
const EYEBROW =
  "inline-block rounded-full border border-[var(--site-ring-brand)] bg-brand/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-brand";

// ============================ HERO ============================
// 首屏。变体:centered(默认)/ split / fullbleed / minimal / card。
// bleed=true(站点):用 -mx-4 冲破页面 px-4 容器做满幅;编辑器预览传 false 避免横向溢出。
export function HeroBlock({
  heading,
  subheading,
  ctaLabel,
  ctaUrl,
  bgImage,
  variant,
  bleed = true,
}: HeroProps & { variant?: string; bleed?: boolean }) {
  const bg = bgImage ? mediaSrc(bgImage) : undefined;
  const href = safeHref(ctaUrl);
  const v: string = variant ?? "centered";
  const mx = bleed ? "-mx-4 " : "";

  // 首屏原本会在标题上方渲染一个写死的英文 eyebrow(有副标题就是 "Welcome",
  // 否则是 "Studio")。它不来自任何租户数据,也不跟着站点语言走 —— 一个中文外贸站
  // 的首屏顶着 "Studio" 只会让人觉得这站是套模板套出来的。契约里没有 eyebrow 字段,
  // 与其编一个,不如不要:标题本身就该是首屏最大的那一行。
  //
  // 空区块保护:老板在编辑器里插了 hero 还没填字,不能在页面顶上留一个 300px 的空色块。
  if (!heading?.trim() && !subheading?.trim()) return null;

  // ---- split:左文右图。无图用品牌 mesh 占位块;窄屏堆叠(图在文下)。 ----
  // 设计决策(Kevin 2026-07):split hero 固定深色 bg-[#101318],不随租户主题/明暗切换。
  //   这是刻意的"深色 hero band"高级感,即便亮色皮肤也保持深色。请勿改回 token 驱动。
  if (v === "split") {
    return (
      <section className={`relative ${mx}overflow-hidden border-b border-[var(--site-ring)] bg-[#101318]`}>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_10%,rgb(var(--brand)/0.34),transparent_28%),radial-gradient(circle_at_88%_0%,rgb(56_189_248/0.18),transparent_30%)]" aria-hidden />
        {/* 文字列原来是 0.88fr,还外包一层玻璃卡片(p-9 又吃掉一截)。
            结果标题被挤成一列四行,"Your trusted manufacturing partner in China"
            这种正常长度的英文标题都排不下 —— 首屏最该被一眼读到的那句话反而最难读。
            改成等分两列、标题直接落在深色带上:这也是工业制造商站的通行做法,
            标题就是主角,不需要再套一层容器把它框起来。 */}
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:py-24 md:grid-cols-2">
          <div>
            <Rise delay={80}>
              <h1 className="text-4xl font-extrabold leading-[1.03] tracking-tight text-white sm:text-5xl lg:text-6xl">
                {heading}
              </h1>
            </Rise>
            {subheading && (
              <Rise delay={150}>
                <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-white/70">{subheading}</p>
              </Rise>
            )}
            {ctaLabel && href && (
              <Rise delay={220} className="mt-9 flex flex-wrap items-center gap-4">
                <SiteCTA href={href} label={ctaLabel} tone="brand" />
              </Rise>
            )}
          </div>
          <Rise delay={120}>
            <div
              className="relative overflow-hidden border border-white/10 bg-white/10 shadow-[0_32px_100px_-42px_rgb(0_0_0/0.9)] md:-mr-8"
              style={{ borderRadius: "var(--site-r-lg)" }}
            >
              {bg ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={bg} alt={heading} className="aspect-[5/4] w-full object-cover saturate-[0.92]" loading="eager" />
              ) : (
                <div className="site-mesh aspect-[5/4] w-full bg-[#141821]" aria-hidden />
              )}
              {!bg && (
                <div className="absolute inset-x-4 bottom-4 rounded-[calc(var(--site-r-md)*0.8)] border border-white/20 bg-[#101318]/80 p-3 shadow-[0_18px_48px_-28px_rgb(0_0_0/0.9)] backdrop-blur-xl" aria-hidden>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="h-2 rounded-full bg-brand" />
                    <span className="h-2 rounded-full bg-white/20" />
                    <span className="h-2 rounded-full bg-white/20" />
                  </div>
                  <div className="mt-3 grid gap-2">
                    <span className="h-2 rounded-full bg-white/30" />
                    <span className="h-2 w-2/3 rounded-full bg-white/15" />
                  </div>
                </div>
              )}
            </div>
          </Rise>
        </div>
      </section>
    );
  }

  // ---- fullbleed:全幅背景图 + 深色叠加 + 文案压图上。无图用品牌渐变。 ----
  if (v === "fullbleed") {
    return (
      <section
        className={`relative ${mx}overflow-hidden border-b border-[var(--site-ring)] ${bg ? "" : "site-mesh bg-canvas"}`}
        style={bg ? { backgroundImage: `url(${bg})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
      >
        <div
          className={
            bg
              ? "absolute inset-0 bg-gradient-to-t from-black/80 via-black/55 to-black/30"
              : "absolute inset-0 bg-gradient-to-br from-brand/35 via-transparent to-brand/15"
          }
          aria-hidden
        />
        <div className="relative mx-auto flex min-h-[72dvh] max-w-5xl flex-col items-start justify-end px-4 py-24 sm:py-32">
          <Rise delay={80}>
            <h1 className="max-w-3xl text-5xl font-extrabold leading-[1.02] text-white sm:text-7xl">
              {heading}
            </h1>
          </Rise>
          {subheading && (
            <Rise delay={150}>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/85">{subheading}</p>
            </Rise>
          )}
          {ctaLabel && href && (
            <Rise delay={220} className="mt-9">
              <SiteCTA href={href} label={ctaLabel} tone="brand" />
            </Rise>
          )}
        </div>
      </section>
    );
  }

  // ---- minimal:左对齐、紧凑、无大留白的编辑风。无大背景/mesh。 ----
  if (v === "minimal") {
    return (
      <section className={`relative ${mx}border-b border-[rgb(var(--text)/0.12)] bg-canvas`}>
        <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
          <Rise delay={80}>
            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-text sm:text-5xl">
              {heading}
            </h1>
          </Rise>
          {subheading && (
            <Rise delay={150}>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-text-soft">{subheading}</p>
            </Rise>
          )}
          {ctaLabel && href && (
            <Rise delay={220} className="mt-6">
              <SiteCTA href={href} label={ctaLabel} tone="brand" />
            </Rise>
          )}
        </div>
      </section>
    );
  }

  // ---- card:品牌 mesh 背景上叠一张玻璃卡片(居中) ----
  if (v === "card") {
    return (
      <section className={`site-mesh relative ${mx}overflow-hidden border-b border-[var(--site-ring)] bg-canvas px-4 py-24 sm:py-32`}>
        <Rise>
          <div className="mx-auto max-w-2xl border border-[var(--site-ring)] bg-surface/70 p-10 text-center shadow-[var(--site-shadow)] backdrop-blur-xl sm:p-14" style={{ borderRadius: "var(--site-r-lg)" }}>
            <h1 className="text-4xl font-extrabold leading-[1.05] text-text sm:text-5xl">{heading}</h1>
            {subheading && (
              <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-text-soft">{subheading}</p>
            )}
            {ctaLabel && href && (
              <div className="mt-8 flex justify-center">
                <SiteCTA href={href} label={ctaLabel} tone="brand" />
              </div>
            )}
          </div>
        </Rise>
      </section>
    );
  }

  // ---- centered(默认):居中首屏。 ----
  return (
    <section
      className={`relative ${mx}overflow-hidden border-b border-[var(--site-ring)] ${bg ? "" : "site-mesh bg-canvas"}`}
      style={bg ? { backgroundImage: `url(${bg})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
    >
      {bg && <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/20" aria-hidden />}
      <div className="relative mx-auto flex min-h-[64dvh] max-w-4xl flex-col items-center justify-center px-4 py-24 text-center sm:py-32">
        <Rise delay={80}>
          <h1 className={`text-4xl font-extrabold leading-[1.05] sm:text-6xl ${bg ? "text-white" : "text-text"}`}>
            {heading}
          </h1>
        </Rise>
        {subheading && (
          <Rise delay={150}>
            <p className={`mx-auto mt-5 max-w-2xl text-lg leading-relaxed ${bg ? "text-white/85" : "text-text-soft"}`}>
              {subheading}
            </p>
          </Rise>
        )}
        {ctaLabel && href && (
          <Rise delay={220} className="mt-9">
            <SiteCTA href={href} label={ctaLabel} tone={bg ? "ghost" : "brand"} />
          </Rise>
        )}
      </div>
    </section>
  );
}

function Heading({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <Reveal>
      <h2 className="mx-auto mb-12 max-w-3xl text-center text-3xl font-bold leading-tight text-text sm:text-4xl">{children}</h2>
    </Reveal>
  );
}

// ============================ FEATURES ============================
export function FeaturesBlock({
  heading,
  items,
  variant = "grid-3",
  card = "soft",
}: FeaturesProps & { variant?: string; card?: CardLayout }) {
  if (variant === "list-rows") {
    return (
      <section className={SECTION}>
        <Heading>{heading}</Heading>
        <div className="mx-auto max-w-4xl overflow-hidden rounded-[var(--site-r-md)] border border-[var(--site-ring)] bg-surface/70">
          {items.map((it, i) => (
            <Reveal key={i} delay={i * 50}>
              <div className={`grid gap-4 p-5 sm:grid-cols-[auto_1fr] ${i > 0 ? "border-t border-[var(--site-ring)]" : ""}`}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-sm font-bold text-brand">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-text">{it.title}</h3>
                  {it.desc && <p className="mt-1 text-sm leading-relaxed text-text-soft">{it.desc}</p>}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    );
  }
  if (variant === "alternating") {
    return (
      <section className={SECTION}>
        <Heading>{heading}</Heading>
        <div className="mx-auto max-w-3xl space-y-8">
          {items.map((it, i) => (
            <Reveal key={i} delay={i * 60}>
              <div className={`border-l-2 border-brand/40 pl-5 ${i % 2 ? "ml-auto text-right" : ""} max-w-xl`}>
                <h3 className="text-xl font-bold text-text">{it.title}</h3>
                {it.desc && <p className="mt-2 leading-relaxed text-text-soft">{it.desc}</p>}
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    );
  }
  if (variant === "stat-row") {
    return (
      <section className={SECTION}>
        <Heading>{heading}</Heading>
        <div className="grid overflow-hidden rounded-[var(--site-r-lg)] border border-[var(--site-ring)] bg-surface/70 sm:grid-cols-4">
          {items.map((it, i) => (
            <Reveal key={i} delay={i * 60}>
              <div className={`border-[var(--site-ring)] p-6 text-center ${i > 0 ? "border-t" : ""} ${i % 4 ? "sm:border-l" : ""} ${i >= 4 ? "sm:border-t" : "sm:border-t-0"}`}>
                <div className="text-3xl font-extrabold text-brand sm:text-4xl">{it.title}</div>
                {it.desc && <div className="mt-1 text-sm text-text-soft">{it.desc}</div>}
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    );
  }
  // grid-2 / grid-3(默认)
  const cols = variant === "grid-2" ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";
  return (
    <section className={SECTION}>
      <Heading>{heading}</Heading>
      <div className={`grid gap-4 ${cols}`}>
        {items.map((it, i) => (
          <Reveal key={i} delay={i * 70}>
            <div className={`${cardClass(card)} h-full ${variant === "grid-2" ? "p-9" : "p-7"}`}>
              <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-lg bg-brand/10 text-sm font-bold text-brand">
                {String(i + 1).padStart(2, "0")}
              </div>
              <h3 className={`font-semibold text-text ${variant === "grid-2" ? "text-xl" : "text-lg"}`}>
                {it.title}
              </h3>
              {it.desc && <p className="mt-2.5 text-sm leading-relaxed text-text-soft">{it.desc}</p>}
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ CTA ============================
export function CtaBlock({
  heading,
  body,
  buttonLabel,
  buttonUrl,
  image,
  variant = "band",
}: CtaProps & { variant?: string }) {
  const href = safeHref(buttonUrl);
  const btn = buttonLabel && href ? <SiteCTA href={href} label={buttonLabel} /> : null;
  const imageSrc = image ? mediaSrc(image) : undefined;

  if (variant === "inline") {
    return (
      <section className="mx-auto max-w-5xl px-4 py-12">
        <div className="flex flex-col items-center justify-between gap-4 border-y border-border py-6 sm:flex-row sm:text-left">
          <div>
            <h2 className="text-xl font-bold text-text">{heading}</h2>
            {body && <p className="mt-1 text-sm text-text-soft">{body}</p>}
          </div>
          {btn}
        </div>
      </section>
    );
  }
  if (variant === "boxed") {
    return (
      <section className="mx-auto max-w-4xl px-4 py-16 sm:py-20">
        <Reveal>
          <div className="relative overflow-hidden rounded-[var(--site-r-lg)] border border-[var(--site-ring-brand)] bg-surface px-6 py-12 text-center shadow-[var(--site-shadow)] sm:px-12">
            <div className="site-mesh absolute inset-0 opacity-70" aria-hidden />
            <div className="relative">
            <h2 className="text-3xl font-bold text-text sm:text-4xl">{heading}</h2>
            {body && <p className="mx-auto mt-4 max-w-xl text-lg text-text-soft">{body}</p>}
            {btn && <div className="mt-8 flex justify-center">{btn}</div>}
            </div>
          </div>
        </Reveal>
      </section>
    );
  }
  if (variant === "split-image") {
    return (
      <section className="mx-auto max-w-5xl px-4 py-16 sm:py-24">
        <Reveal>
          <div className="grid items-center gap-0 overflow-hidden rounded-[var(--site-r-lg)] border border-[var(--site-ring)] bg-surface shadow-[var(--site-shadow)] md:grid-cols-2">
            <div className="p-8 sm:p-12">
              <h2 className="text-3xl font-bold text-text">{heading}</h2>
              {body && <p className="mt-4 text-lg text-text-soft">{body}</p>}
              {btn && <div className="mt-8">{btn}</div>}
            </div>
            {imageSrc ? (
              <div className="relative min-h-[15rem] border-t border-[var(--site-ring)] md:min-h-[18rem] md:border-l md:border-t-0">
                <SiteImage
                  src={imageSrc}
                  alt=""
                  fallback={null}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="site-mesh hidden min-h-[18rem] border-l border-[var(--site-ring)] bg-canvas md:block" aria-hidden />
            )}
          </div>
        </Reveal>
      </section>
    );
  }
  // band(默认):整条居中 mesh
  return (
    <section className="mx-auto max-w-5xl px-4 py-16 sm:py-24">
      <Reveal>
        <div
          className="site-mesh relative overflow-hidden border border-[var(--site-ring-brand)] bg-surface/80 px-6 py-16 text-center sm:px-12"
          style={{ borderRadius: "var(--site-r-lg)", boxShadow: "var(--site-shadow)", outline: "1px solid var(--site-ring-brand)", outlineOffset: "-1px" }}
        >
          <h2 className="text-3xl font-bold text-text sm:text-4xl">{heading}</h2>
          {body && <p className="mx-auto mt-4 max-w-xl text-lg text-text-soft">{body}</p>}
          {btn && <div className="mt-8 flex justify-center">{btn}</div>}
        </div>
      </Reveal>
    </section>
  );
}

// ============================ FAQ ============================
export function FaqBlock({
  heading,
  items,
  variant = "accordion",
  card = "soft",
}: FaqProps & { variant?: string; card?: CardLayout }) {
  if (items.length === 0) return null;

  if (variant === "two-column") {
    return (
      <section className="mx-auto max-w-5xl px-4 py-16 sm:py-24">
        <Heading>{heading}</Heading>
        <div className="grid gap-6 sm:grid-cols-2">
          {items.map((f, i) => (
            <Reveal key={i} delay={i * 40}>
              <div>
                <h3 className="font-semibold text-text">{f.q}</h3>
                {f.a && <p className="mt-1.5 text-sm leading-relaxed text-text-soft">{f.a}</p>}
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    );
  }
  if (variant === "bordered-list") {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:py-24">
        <Heading>{heading}</Heading>
        <div className="overflow-hidden rounded-xl border border-border">
          {items.map((f, i) => (
            <div key={i} className={`p-5 ${i > 0 ? "border-t border-border" : ""}`}>
              <h3 className="font-semibold text-text">{f.q}</h3>
              {f.a && <p className="mt-1.5 text-sm leading-relaxed text-text-soft">{f.a}</p>}
            </div>
          ))}
        </div>
      </section>
    );
  }
  // accordion(默认)
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:py-24">
      <Heading>{heading}</Heading>
      <div className="space-y-3">
        {items.map((f, i) => (
          <Reveal key={i} delay={i * 50}>
            <details className={`${cardClass(card)} group p-5`}>
              <summary className="flex cursor-pointer items-center justify-between gap-4 font-medium text-text [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="text-text-soft transition-transform group-open:rotate-45">＋</span>
              </summary>
              {f.a && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text-soft">{f.a}</p>}
            </details>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ TESTIMONIALS ============================
function Avatar({ url, name, size = "h-10 w-10" }: { url?: string; name: string; size?: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={mediaSrc(url)} alt={name} className={`${size} rounded-full object-cover`} />;
  }
  return (
    <div className={`${size} grid place-items-center rounded-full bg-brand/12 text-sm font-bold text-brand`}>
      {name.slice(0, 1)}
    </div>
  );
}

export function TestimonialsBlock({
  heading,
  items,
  variant = "cards-3",
  card = "soft",
}: TestimonialsProps & { variant?: string; card?: CardLayout }) {
  if (items.length === 0) return null;

  if (variant === "single-quote") {
    const t = items[0];
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:py-24">
        <Heading>{heading}</Heading>
        <Reveal>
          <blockquote className="text-2xl font-medium leading-relaxed text-text sm:text-3xl">
            “{t.quote}”
          </blockquote>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Avatar url={t.avatar} name={t.author} />
            <div className="text-left">
              <div className="text-sm font-semibold text-text">{t.author}</div>
              {t.role && <div className="text-xs text-text-soft">{t.role}</div>}
            </div>
          </div>
        </Reveal>
      </section>
    );
  }
  if (variant === "marquee") {
    return (
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4">
          <Heading>{heading}</Heading>
        </div>
        <div className="flex snap-x gap-5 overflow-x-auto px-4 pb-3" style={{ scrollbarWidth: "none" }}>
          {items.map((t, i) => (
            <figure key={i} className={`${cardClass(card)} w-80 shrink-0 snap-start p-6`}>
              <blockquote className="text-sm leading-relaxed text-text-soft">“{t.quote}”</blockquote>
              <figcaption className="mt-4 flex items-center gap-3">
                <Avatar url={t.avatar} name={t.author} size="h-9 w-9" />
                <div>
                  <div className="text-sm font-semibold text-text">{t.author}</div>
                  {t.role && <div className="text-xs text-text-soft">{t.role}</div>}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    );
  }
  // cards-3(默认) / logo-quote(头像更突出)
  const logoStyle = variant === "logo-quote";
  return (
    <section className={SECTION}>
      <Heading>{heading}</Heading>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((t, i) => (
          <Reveal key={i} delay={i * 70}>
            <figure className={`${cardClass(card)} h-full p-7`}>
              {logoStyle && (
                <div className="mb-4">
                  <Avatar url={t.avatar} name={t.author} size="h-12 w-12" />
                </div>
              )}
              <blockquote className="leading-relaxed text-text-soft">“{t.quote}”</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                {!logoStyle && <Avatar url={t.avatar} name={t.author} />}
                <div>
                  <div className="text-sm font-semibold text-text">{t.author}</div>
                  {t.role && <div className="text-xs text-text-soft">{t.role}</div>}
                </div>
              </figcaption>
            </figure>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ GALLERY ============================
export function GalleryBlock({
  images,
  variant = "grid",
  card = "soft",
  preview = false,
}: GalleryProps & { variant?: string; card?: CardLayout; preview?: boolean }) {
  // 公开站:空相册整块不渲染(空架子比没有更难看)。
  // 编辑器:必须显示出来,否则老板根本不知道这里有个相册等他传图 ——
  // "公开站上不显示"和"编辑器里也看不见"是两回事,后者等于把功能藏了。
  if (images.length === 0) {
    if (!preview) return null;
    return (
      <section className={SECTION}>
        <div className={`${cardClass(card)} grid aspect-[16/6] place-items-center text-text-soft`}>
          待填相册图片
        </div>
      </section>
    );
  }

  if (variant === "masonry") {
    return (
      <section className={SECTION}>
        <div className="columns-2 gap-4 sm:columns-3 [&>*]:mb-4">
          {images.map((url, i) => (
            <div key={i} className={`${cardClass(card)} overflow-hidden break-inside-avoid`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(url)} alt="" className="w-full" loading="lazy" />
            </div>
          ))}
        </div>
      </section>
    );
  }
  if (variant === "bento") {
    return (
      <section className={SECTION}>
        <div className="grid auto-rows-[10rem] grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((url, i) => {
            const big = i % 6 === 0; // 每 6 张一个大块
            return (
              <div
                key={i}
                className={`${cardClass(card)} overflow-hidden ${big ? "col-span-2 row-span-2" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaSrc(url)} alt="" className="h-full w-full object-cover" loading="lazy" />
              </div>
            );
          })}
        </div>
      </section>
    );
  }
  if (variant === "carousel-strip") {
    return (
      <section className="py-16 sm:py-24">
        <div className="flex snap-x gap-4 overflow-x-auto px-4" style={{ scrollbarWidth: "none" }}>
          {images.map((url, i) => (
            <div key={i} className={`${cardClass(card)} w-72 shrink-0 snap-center overflow-hidden`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(url)} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
            </div>
          ))}
        </div>
      </section>
    );
  }
  // grid(默认)
  return (
    <section className={SECTION}>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {images.map((url, i) => (
          <Reveal key={i} delay={(i % 4) * 60}>
            <div className={`${cardClass(card)} overflow-hidden`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(url)} alt="" className="aspect-square w-full object-cover" loading="lazy" />
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ IMAGE + TEXT ============================
export function ImageTextBlock({
  image,
  heading,
  body,
  imageSide,
  variant,
  card = "soft",
  preview = false,
}: ImageTextProps & { variant?: string; card?: CardLayout; preview?: boolean }) {
  const src = image ? mediaSrc(image) : undefined;
  // 没图时:公开站走**纯文字排版**,编辑器才显示待填占位。
  //
  // 原来两边都渲染一个灰框写着「无图片」—— 那是编辑器用语,却直接漏到了客户的公开站上。
  // 也就是说今天任何客户删掉一张图,线上立刻出现一个写着"无图片"的灰块,
  // 而他多半是在别的页面操作的、根本不知道。
  // 客户没图是常态(工厂老板未必有像样的实拍),常态不该长得像故障。
  const hasImg = !!src || preview;
  const imgEl = (className: string) =>
    src ? (
      <SiteImage
        src={src}
        alt={heading ?? ""}
        fallback={null}
        className={className}
      />
    ) : preview ? (
      <div className={`grid place-items-center bg-surface-2 text-text-soft ${className}`}>
        待填图片
      </div>
    ) : null;

  if (variant === "stacked") {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:py-24">
        <Reveal>
          {hasImg && (
            <div className={`${cardClass(card)} overflow-hidden`}>{imgEl("aspect-[16/9] w-full object-cover")}</div>
          )}
          {heading && <h2 className={`${hasImg ? "mt-8" : ""} text-3xl font-bold text-text`}>{heading}</h2>}
          {body && (
            <p className="mx-auto mt-4 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-text-soft">{body}</p>
          )}
        </Reveal>
      </section>
    );
  }
  if (variant === "overlap") {
    return (
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        <Reveal>
          {hasImg && (
            <div className={`${cardClass(card)} overflow-hidden`}>{imgEl("aspect-[21/9] w-full object-cover")}</div>
          )}
          {/* 没图时那个 -mt-16 的叠压没有对象可叠,会变成一张凭空往上缩的卡片,
              所以退成普通卡片 —— 变体的意图落空时要退得干净,不是硬撑。 */}
          <div
            className={`relative mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-8 shadow-[var(--site-shadow)] ${
              hasImg ? "-mt-16 sm:-mt-20" : ""
            }`}
          >
            {heading && <h2 className="text-2xl font-bold text-text sm:text-3xl">{heading}</h2>}
            {body && <p className="mt-3 whitespace-pre-line leading-relaxed text-text-soft">{body}</p>}
          </div>
        </Reveal>
      </section>
    );
  }
  // image-left / image-right;variant 缺省时跟随 imageSide(旧数据零回归)
  const imgRight =
    variant === "image-left" ? false : variant === "image-right" ? true : imageSide === "right";
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
      <Reveal>
        {/* 没图时收成单列并限宽:两列布局少一列会留下半幅空白,
            看着像图没加载出来,而不是"这段本来就没有图"。 */}
        <div
          className={
            hasImg
              ? `grid items-center gap-10 md:grid-cols-2 ${imgRight ? "md:[&>*:first-child]:order-2" : ""}`
              : "mx-auto max-w-3xl"
          }
        >
          {hasImg && (
            <div className={`${cardClass(card)} overflow-hidden`}>{imgEl("aspect-[4/3] w-full object-cover")}</div>
          )}
          <div>
            {heading && <h2 className="text-3xl font-bold text-text">{heading}</h2>}
            {body && <p className="mt-4 whitespace-pre-line text-lg leading-relaxed text-text-soft">{body}</p>}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

// ============================ PRICING ============================
const featLines = (s?: string) => (s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

export function PricingBlock({
  heading,
  plans,
  variant = "columns-3",
  card = "soft",
}: PricingProps & { variant?: string; card?: CardLayout }) {
  if (plans.length === 0) return null;

  if (variant === "single-highlight") {
    const pl = plans.find((p) => p.highlighted === "yes") ?? plans[0];
    const href = safeHref(pl.ctaUrl);
    return (
      <section className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <Heading>{heading}</Heading>
        <Reveal>
          <div className={`${cardClass(card)} p-8 text-center ring-2 ring-brand`}>
            <h3 className="text-lg font-semibold text-text">{pl.name}</h3>
            <div className="mt-3">
              <span className="text-4xl font-extrabold text-text">{pl.price}</span>
              {pl.period && <span className="text-text-soft">{pl.period}</span>}
            </div>
            {featLines(pl.features).length > 0 && (
              <ul className="mx-auto mt-6 max-w-xs space-y-2 text-left text-sm text-text-soft">
                {featLines(pl.features).map((f, j) => (
                  <li key={j} className="flex gap-2"><span className="text-brand">✓</span>{f}</li>
                ))}
              </ul>
            )}
            {pl.ctaLabel && href && <div className="mt-7 flex justify-center"><SiteCTA href={href} label={pl.ctaLabel} /></div>}
          </div>
        </Reveal>
      </section>
    );
  }
  if (variant === "comparison") {
    return (
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        <Heading>{heading}</Heading>
        <div className="overflow-x-auto">
          <div
            className="grid min-w-[40rem] overflow-hidden rounded-xl border border-border"
            style={{ gridTemplateColumns: `repeat(${plans.length}, minmax(0,1fr))` }}
          >
            {plans.map((pl, i) => {
              const href = safeHref(pl.ctaUrl);
              const hi = pl.highlighted === "yes";
              return (
                <div key={i} className={`p-6 ${hi ? "bg-brand/5" : "bg-surface"} ${i > 0 ? "border-l border-border" : ""}`}>
                  <h3 className="font-semibold text-text">{pl.name}</h3>
                  <div className="mt-2">
                    <span className="text-2xl font-extrabold text-text">{pl.price}</span>
                    {pl.period && <span className="text-xs text-text-soft">{pl.period}</span>}
                  </div>
                  <ul className="mt-4 space-y-1.5 text-sm text-text-soft">
                    {featLines(pl.features).map((f, j) => (
                      <li key={j} className="flex gap-2"><span className="text-brand">✓</span>{f}</li>
                    ))}
                  </ul>
                  {pl.ctaLabel && href && <div className="mt-5"><SiteCTA href={href} label={pl.ctaLabel} tone={hi ? "brand" : "ghost"} /></div>}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }
  // columns-3(默认)
  return (
    <section className={SECTION}>
      <Heading>{heading}</Heading>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((pl, i) => {
          const hi = pl.highlighted === "yes";
          const href = safeHref(pl.ctaUrl);
          return (
            <Reveal key={i} delay={i * 70}>
              <div className={`${cardClass(card)} relative flex h-full flex-col p-7 ${hi ? "ring-2 ring-brand" : ""}`}>
                {hi && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-brand-fg">
                    推荐
                  </span>
                )}
                <h3 className="text-lg font-semibold text-text">{pl.name}</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-text">{pl.price}</span>
                  {pl.period && <span className="text-sm text-text-soft">{pl.period}</span>}
                </div>
                {featLines(pl.features).length > 0 && (
                  <ul className="mt-5 flex-1 space-y-2 text-sm text-text-soft">
                    {featLines(pl.features).map((f, j) => (
                      <li key={j} className="flex gap-2"><span className="text-brand">✓</span>{f}</li>
                    ))}
                  </ul>
                )}
                {pl.ctaLabel && href && <div className="mt-6"><SiteCTA href={href} label={pl.ctaLabel} tone={hi ? "brand" : "ghost"} /></div>}
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

// ============================ TEAM ============================
export function TeamBlock({
  heading,
  members,
  variant = "cards",
  card = "soft",
}: TeamProps & { variant?: string; card?: CardLayout }) {
  if (members.length === 0) return null;

  if (variant === "circles") {
    return (
      <section className={SECTION}>
        <Heading>{heading}</Heading>
        <div className="flex flex-wrap justify-center gap-8">
          {members.map((m, i) => (
            <Reveal key={i} delay={(i % 5) * 50}>
              <div className="w-32 text-center">
                <div className="mx-auto h-24 w-24 overflow-hidden rounded-full">
                  {m.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaSrc(m.avatar)} alt={m.name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-brand/10 text-2xl font-bold text-brand">{m.name.slice(0, 1)}</div>
                  )}
                </div>
                <div className="mt-3 text-sm font-semibold text-text">{m.name}</div>
                {m.role && <div className="text-xs text-text-soft">{m.role}</div>}
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    );
  }
  if (variant === "list") {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:py-24">
        <Heading>{heading}</Heading>
        <div className="divide-y divide-border">
          {members.map((m, i) => (
            <Reveal key={i} delay={i * 40}>
              <div className="flex items-center gap-4 py-4">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full">
                  {m.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaSrc(m.avatar)} alt={m.name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-brand/10 font-bold text-brand">{m.name.slice(0, 1)}</div>
                  )}
                </div>
                <div>
                  <div className="font-semibold text-text">{m.name}{m.role && <span className="ml-2 text-sm font-normal text-text-soft">{m.role}</span>}</div>
                  {m.bio && <p className="mt-0.5 text-sm text-text-soft">{m.bio}</p>}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    );
  }
  // cards(默认)
  return (
    <section className={SECTION}>
      <Heading>{heading}</Heading>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {members.map((m, i) => (
          <Reveal key={i} delay={(i % 4) * 60}>
            <div className={`${cardClass(card)} h-full overflow-hidden text-center`}>
              {m.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSrc(m.avatar)} alt={m.name} className="aspect-square w-full object-cover" loading="lazy" />
              ) : (
                <div className="grid aspect-square w-full place-items-center bg-brand/8 text-3xl font-bold text-brand">{m.name.slice(0, 1)}</div>
              )}
              <div className="p-4">
                <div className="font-semibold text-text">{m.name}</div>
                {m.role && <div className="text-xs text-text-soft">{m.role}</div>}
                {m.bio && <p className="mt-2 text-xs leading-relaxed text-text-soft">{m.bio}</p>}
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ LOGO WALL ============================
export function LogoWallBlock({
  heading,
  logos,
  variant = "row-grayscale",
}: LogoWallProps & { variant?: string }) {
  if (logos.length === 0) return null;
  const Logo = ({ url, image, name, extra }: { url?: string; image: string; name?: string; extra: string }) => {
    // eslint-disable-next-line @next/next/no-img-element
    const img = <img src={mediaSrc(image)} alt={name ?? ""} className={`mx-auto h-12 w-full object-contain ${extra}`} loading="lazy" />;
    const href = safeHref(url);
    return href ? <a href={href} target="_blank" rel="noopener noreferrer">{img}</a> : img;
  };

  if (variant === "marquee") {
    return (
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4">{heading && <Heading>{heading}</Heading>}</div>
        <div className="flex gap-10 overflow-x-auto px-4" style={{ scrollbarWidth: "none" }}>
          {logos.map((l, i) => (
            <div key={i} className="w-32 shrink-0">
              <Logo url={l.url} image={l.image} name={l.name} extra="opacity-70 grayscale" />
            </div>
          ))}
        </div>
      </section>
    );
  }
  if (variant === "grid") {
    return (
      <section className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
        <Heading>{heading}</Heading>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {logos.map((l, i) => (
            <div key={i} className="grid place-items-center rounded-xl border border-border bg-surface p-5">
              <Logo url={l.url} image={l.image} name={l.name} extra="" />
            </div>
          ))}
        </div>
      </section>
    );
  }
  // row-grayscale(默认)
  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
      <Heading>{heading}</Heading>
      <div className="grid grid-cols-2 items-center gap-6 sm:grid-cols-3 md:grid-cols-5">
        {logos.map((l, i) => (
          <Reveal key={i} delay={(i % 5) * 50}>
            <Logo url={l.url} image={l.image} name={l.name} extra="opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0" />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ STATS ============================
// 统计数字。变体:row(横排无框)/ boxed(卡片)。
export function StatsBlock({
  heading,
  items,
  variant = "row",
  card = "soft",
}: StatsProps & { variant?: string; card?: CardLayout }) {
  if (items.length === 0) return null;
  const cols =
    items.length <= 2 ? "sm:grid-cols-2" : items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4";
  return (
    <section className={SECTION}>
      <Heading>{heading}</Heading>
      <div className={`grid grid-cols-2 gap-5 ${cols}`}>
        {items.map((s, i) => (
          <Reveal key={i} delay={(i % 4) * 60}>
            <div className={variant === "boxed" ? `${cardClass(card)} p-7 text-center` : "text-center"}>
              <div className="text-4xl font-extrabold tracking-tight text-brand sm:text-5xl">{s.value}</div>
              {s.label && <div className="mt-2 text-sm text-text-soft">{s.label}</div>}
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ BANNER ============================
// 强调横幅。变体:solid(品牌底色)/ image(背景图,带暗罩)。
export function BannerBlock({
  heading,
  body,
  ctaLabel,
  ctaUrl,
  bgImage,
  variant = "solid",
}: BannerProps & { variant?: string }) {
  const href = safeHref(ctaUrl);
  const btn = ctaLabel && href ? <SiteCTA href={href} label={ctaLabel} /> : null;
  const useImage = variant === "image" && !!bgImage;
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
      <Reveal>
        <div
          className="relative overflow-hidden px-6 py-16 text-center sm:px-12 sm:py-20"
          style={{ borderRadius: "var(--site-r-lg)", boxShadow: "var(--site-shadow)" }}
        >
          {useImage ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(bgImage!)} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
              <div className="absolute inset-0 bg-black/55" aria-hidden />
            </>
          ) : (
            <div className="site-mesh absolute inset-0" aria-hidden />
          )}
          <div className="relative">
            <h2 className={`text-3xl font-bold sm:text-4xl ${useImage ? "text-white" : "text-text"}`}>{heading}</h2>
            {body && (
              <p className={`mx-auto mt-4 max-w-2xl text-lg ${useImage ? "text-white/85" : "text-text-soft"}`}>{body}</p>
            )}
            {btn && <div className="mt-8 flex justify-center">{btn}</div>}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

// ============================ STEPS ============================
// 流程步骤。变体:horizontal(横向编号卡)/ vertical(竖向时间线)。
export function StepsBlock({
  heading,
  items,
  variant = "horizontal",
  card = "soft",
}: StepsProps & { variant?: string; card?: CardLayout }) {
  if (items.length === 0) return null;

  if (variant === "vertical") {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:py-24">
        <Heading>{heading}</Heading>
        <ol className="relative ml-4 border-l border-border">
          {items.map((s, i) => (
            <li key={i} className="mb-8 ml-8 last:mb-0">
              <span className="absolute -left-[1.05rem] grid h-8 w-8 place-items-center rounded-full bg-brand text-sm font-bold text-brand-fg">
                {i + 1}
              </span>
              <h3 className="font-semibold text-text">{s.title}</h3>
              {s.desc && <p className="mt-1 text-sm leading-relaxed text-text-soft">{s.desc}</p>}
            </li>
          ))}
        </ol>
      </section>
    );
  }

  // horizontal(默认)
  const cols =
    items.length <= 2 ? "sm:grid-cols-2" : items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4";
  return (
    <section className={SECTION}>
      <Heading>{heading}</Heading>
      <div className={`grid grid-cols-1 gap-5 ${cols}`}>
        {items.map((s, i) => (
          <Reveal key={i} delay={(i % 4) * 60}>
            <div className={`${cardClass(card)} h-full p-7`}>
              <div className="grid h-9 w-9 place-items-center rounded-full bg-brand/10 text-sm font-bold text-brand">
                {i + 1}
              </div>
              <h3 className="mt-4 font-semibold text-text">{s.title}</h3>
              {s.desc && <p className="mt-2 text-sm leading-relaxed text-text-soft">{s.desc}</p>}
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ============================ BENTO ============================
// 便当格:首格大卡 + 其余小卡的不规则网格。单一变体。
export function BentoBlock({
  heading,
  items,
  card = "soft",
}: BentoProps & { variant?: string; card?: CardLayout }) {
  if (items.length === 0) return null;
  return (
    <section className={SECTION}>
      <Heading>{heading}</Heading>
      <div className="grid auto-rows-[12rem] grid-cols-2 gap-4 lg:grid-cols-4">
        {items.map((it, i) => {
          const big = i === 0;
          const visual = i % 3 === 1;
          return (
            <Reveal
              key={i}
              delay={(i % 4) * 60}
              className={big ? "col-span-2 row-span-2" : ""}
            >
              <div className={`${cardClass(card)} relative h-full overflow-hidden`}>
                {it.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaSrc(it.image)} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                )}
                {it.image && <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" aria-hidden />}
                {!it.image && visual && (
                  <div className="absolute inset-0 site-mesh bg-canvas" aria-hidden>
                    <div className="absolute inset-x-5 top-5 grid gap-2">
                      <span className="h-2 rounded-full bg-brand/70" />
                      <span className="h-2 w-2/3 rounded-full bg-[rgb(var(--text)/0.14)]" />
                    </div>
                    <div className="absolute bottom-5 right-5 h-16 w-16 rounded-full border border-[var(--site-ring-brand)] bg-brand/10" />
                  </div>
                )}
                <div className={`relative flex h-full flex-col justify-end p-5 ${it.image ? "text-white" : "text-text"}`}>
                  <h3 className={`font-semibold ${big ? "text-xl" : ""}`}>{it.title}</h3>
                  {it.desc && (
                    <p className={`mt-1 text-sm ${it.image ? "text-white/85" : "text-text-soft"}`}>{it.desc}</p>
                  )}
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
