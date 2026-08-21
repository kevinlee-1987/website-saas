"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, Button } from "@site-builder/ui";
import { api, USE_MOCK } from "@/lib/api";
import type { SiteDto, ThemeConfigDto, TemplateDto } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { AutopilotCard } from "@/components/admin/AutopilotCard";
import { WeeklyDigest } from "@/components/admin/WeeklyDigest";

export default function DashboardPage() {
  const { user } = useAuth();
  const [site, setSite] = useState<SiteDto | null>(null);
  const [themes, setThemes] = useState<ThemeConfigDto[]>([]);
  const [templates, setTemplates] = useState<TemplateDto[]>([]);
  const [productCount, setProductCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [s, t, tpl, products] = await Promise.all([
          api.getSite(),
          api.getThemes(),
          api.getTemplates(),
          api.getProducts().catch(() => []), // 用于引导完成判断,失败不阻塞
        ]);
        if (!alive) return;
        setSite(s);
        setThemes(t);
        setTemplates(tpl);
        setProductCount(products.length);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const activeTheme = themes.find((t) => t.id === site?.activeThemeId);
  const activeTemplate = templates.find((t) => t.id === site?.templateId);

  // 建站三步完成状态:① 选了模板 ② 至少 1 个产品 ③ 配了导航。
  const steps: { title: string; desc: string; href: string; done: boolean }[] = [
    {
      title: "选模板、调外观",
      desc: "挑一套模板，调整配色字体，确定网站整体风格。",
      href: "/admin/site",
      done: !!site?.templateId,
    },
    {
      title: "添加产品 / 内容",
      desc: "录入产品、撰写文章或创建页面，填充网站内容。",
      href: "/admin/products",
      done: productCount > 0,
    },
    {
      title: "配置导航并发布",
      desc: "整理顶部菜单，让访客找到关键页面，对外即时生效。",
      href: "/admin/site",
      done: (site?.headerNav?.length ?? 0) > 0,
    },
  ];

  const stats = [
    { label: "当前模板", value: activeTemplate?.name ?? "—" },
    { label: "启用主题", value: activeTheme?.name ?? "—" },
    { label: "可选模板", value: String(templates.length) },
    { label: "主题数", value: String(themes.length) },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight text-text">
          你好，{user?.name ?? user?.email} 👋
        </h2>
        <p className="text-sm text-text-soft">
          这是你的租户工作台{USE_MOCK ? " · 当前为 Mock 数据" : ""}。
        </p>
      </div>

      {/* 自动运营放在最上面:这是老板登录后最该先看到的东西 ——
          "它一直在替我干活",而不是"这里有一堆功能等你配置"。 */}
      <AutopilotCard />

      {/* 托管卡说"它替我做了什么事",小结说"结果怎么样" —— 合起来才是
          改版要卖的那句话:你不用管,而且跑得怎么样我会告诉你。 */}
      <WeeklyDigest />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} inset className="space-y-1">
            <p className="text-xs uppercase tracking-wide text-text-soft">{s.label}</p>
            <p className="truncate text-lg font-semibold text-text">
              {loading ? "…" : s.value}
            </p>
          </Card>
        ))}
      </div>

      {/* 建站三步引导 */}
      <Card inset className="space-y-4">
        <div>
          <h3 className="text-base font-semibold text-text">三步搭好你的网站</h3>
          <p className="text-sm text-text-soft">按顺序完成下面三步，即可上线一个完整站点。</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {steps.map((s, i) => (
            <Link
              key={s.title}
              href={s.href}
              className="group flex flex-col gap-2 rounded-2xl border border-border bg-surface-2 p-4 transition-colors hover:border-brand"
            >
              <div className="flex items-center justify-between">
                <span
                  className={
                    "grid h-7 w-7 place-items-center rounded-full text-xs font-bold " +
                    (s.done
                      ? "bg-brand text-brand-fg"
                      : "border border-border bg-surface text-text-soft")
                  }
                >
                  {s.done ? "✓" : i + 1}
                </span>
                {s.done ? (
                  <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-medium text-brand">
                    已完成
                  </span>
                ) : (
                  <span className="text-[10px] text-text-soft">待完成</span>
                )}
              </div>
              <p className="text-sm font-medium text-text">{s.title}</p>
              <p className="text-xs leading-relaxed text-text-soft">{s.desc}</p>
              <span className="mt-auto pt-1 text-xs font-medium text-brand group-hover:underline">
                {s.done ? "去查看 →" : "去完成 →"}
              </span>
            </Link>
          ))}
        </div>
      </Card>

      <Card inset className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-text">站点 & 主题</h3>
            <p className="text-sm text-text-soft">挑选模板、切换主题，实时换肤。</p>
          </div>
          <Link href="/admin/site">
            <Button size="sm">前往配置</Button>
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {themes.map((t) => {
            const primary = String(t.tokens.primary ?? "#2A4FDD");
            return (
              <span
                key={t.id}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs text-text"
              >
                <span className="h-3 w-3 rounded-full" style={{ background: primary }} />
                {t.name}
                {t.id === site?.activeThemeId && (
                  <span className="rounded bg-brand/15 px-1 text-[10px] text-brand">启用中</span>
                )}
              </span>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
