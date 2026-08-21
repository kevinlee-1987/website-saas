"use client";

// 本周小结:老板登录后台看到的第二块(紧跟自动托管时间线)。
//
// 托管卡回答"它替我做了什么事",这一块回答"结果怎么样"。两者合起来就是
// 改版要卖的那句话——"你不用管,它自己在跑,而且跑得怎么样我会告诉你"。
//
// 三条约束:
//   1. **结论用后端给的那一句**。headline 由后端拼好,前端直接显示 ——
//      让前端自己拼,同一份数据在邮件里和页面上就会说出两种话。
//   2. **每个数字都配对比**,不给孤零零的绝对值:老板看到"144 次点击"
//      不知道是好是坏,看到"144,上周 118"才有判断。
//   3. **每块都能点进去**。小结的作用是路由,不是终点。

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, Badge } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { GrowthDigestDto, DigestMoverDto } from "@/lib/api";

const nf = new Intl.NumberFormat("zh-CN");

export function WeeklyDigest() {
  const [digest, setDigest] = useState<GrowthDigestDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 取不到就整块不显示,不能把仪表盘拖挂。
    api
      .getGrowthDigest()
      .then(setDigest)
      .catch(() => setDigest(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !digest) return null;

  const hasAnything =
    digest.content.published > 0 ||
    digest.content.pendingReview > 0 ||
    digest.alerts.open > 0 ||
    !!digest.search;

  return (
    <Card inset className="space-y-5">
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-semibold text-text">本周小结</h3>
          <span className="text-xs text-text-soft">
            {digest.from} 至 {digest.to}
          </span>
        </div>
        {/* 后端拼好的那一句。老板通常只读这一行。 */}
        <p className="text-sm leading-relaxed text-text">{digest.headline}</p>
      </div>

      {!hasAnything ? (
        <p className="text-xs text-text-soft">
          还没有可以汇总的数据。等网站接上搜索数据、开始产出内容之后，这里会告诉你结果。
        </p>
      ) : (
        <>
          {/* 要处理的事排在最前:小结的第一职责是把人导向该处理的地方。 */}
          {digest.alerts.open > 0 && digest.alerts.top && (
            <Link
              href="/admin/monitor"
              className="block rounded-xl border border-border bg-surface-2 px-4 py-3 transition hover:border-brand/40"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={digest.alerts.top.severity === "CRITICAL" ? "danger" : "warning"}>
                  {digest.alerts.top.severity === "CRITICAL" ? "建议尽快处理" : "看一眼"}
                </Badge>
                <span className="text-sm font-medium text-text">{digest.alerts.top.title}</span>
              </div>
              {digest.alerts.open > 1 && (
                <p className="mt-1 text-xs text-text-soft">
                  另外还有 {digest.alerts.open - 1} 条提醒 →
                </p>
              )}
            </Link>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Block
              href="/admin/content-automation"
              label="替你发的文章"
              value={`${digest.content.published} 篇`}
              hint={
                digest.content.pendingReview > 0
                  ? `还有 ${digest.content.pendingReview} 篇写好了等你过目 →`
                  : "本周没有待过目的草稿"
              }
            />

            {digest.search ? (
              <Block
                href="/admin/insights"
                label="从搜索进来的人"
                value={`${nf.format(digest.search.clicks)} 次`}
                hint={
                  digest.search.warmingUp
                    ? "数据还在积累，暂时不用看涨跌"
                    : digest.search.previousClicks > 0
                      ? `上周 ${nf.format(digest.search.previousClicks)} 次`
                      : "上周没有数据可比"
                }
              />
            ) : (
              <Block
                href="/admin/insights"
                label="从搜索进来的人"
                value="还没数据"
                hint="接上搜索数据后就能看到 →"
              />
            )}
          </div>

          {digest.search && !digest.search.warmingUp && (
            <div className="grid gap-4 sm:grid-cols-2">
              <MoverList title="排名进步的词" movers={digest.search.gainers} good />
              <MoverList title="排名退步的词" movers={digest.search.losers} />
            </div>
          )}

          {digest.goal && (
            <div className="rounded-xl border border-border px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm text-text-soft">本月目标</span>
                <Badge tone={digest.goal.onTrack ? "success" : "warning"}>
                  {digest.goal.onTrack ? "进度正常" : "按现在的速度追不上"}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-text">
                <span className="tabular-nums font-semibold">
                  {nf.format(digest.goal.current)}
                </span>
                <span className="text-text-soft">
                  {" / "}
                  {nf.format(digest.goal.target)} 次，按现在的速度整月约{" "}
                  {nf.format(digest.goal.projected)} 次
                </span>
              </p>
            </div>
          )}

          {digest.aeo && (
            <Link
              href="/admin/aeo"
              className="block rounded-xl border border-border px-4 py-3 transition hover:border-brand/40"
            >
              <div className="text-sm text-text-soft">AI 助手里的表现</div>
              <p className="mt-1 text-sm text-text">
                {/* 引用和提到分开说 —— 合成一个比率既不能解释也不能行动。 */}
                最近一次探测的 {digest.aeo.total} 次提问里，
                <span className="font-medium">{digest.aeo.cited} 次给出了你的网址</span>，
                {digest.aeo.mentioned} 次提到了你 →
              </p>
            </Link>
          )}
        </>
      )}
    </Card>
  );
}

function Block({
  href,
  label,
  value,
  hint,
}: {
  href: string;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Link
      href={href}
      className="block rounded-xl border border-border px-4 py-3 transition hover:border-brand/40"
    >
      <div className="text-xs text-text-soft">{label}</div>
      <div className="mt-0.5 text-xl font-semibold tabular-nums text-text">{value}</div>
      <div className="mt-0.5 text-xs text-text-soft">{hint}</div>
    </Link>
  );
}

function MoverList({
  title,
  movers,
  good,
}: {
  title: string;
  movers: DigestMoverDto[];
  good?: boolean;
}) {
  if (movers.length === 0) {
    return (
      <div className="rounded-xl border border-border px-4 py-3">
        <div className="text-xs text-text-soft">{title}</div>
        <p className="mt-1 text-sm text-text-soft">本周没有明显变化。</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <div className="text-xs text-text-soft">{title}</div>
      <ul className="mt-1.5 space-y-1">
        {movers.map((m) => (
          <li key={m.query} className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate text-text">{m.query}</span>
            {/* 给前后名次而不是百分比:"第 12 名到第 6 名"是老板能直接理解的说法。 */}
            <span
              className={`shrink-0 tabular-nums text-xs ${
                good ? "text-emerald-400" : "text-red-400"
              }`}
            >
              第 {m.from} → 第 {m.to}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
