"use client";

// 搜索数据页(增长第一期)。
//
// 读者是外贸工厂老板,不是运营——他不会看 GSC 后台,也不知道"曝光"和"点击率"该怎么用。
// 所以这一页的排序是「结论在前、明细在后」:
//   1. 顶部四个数 + 与上期对比,一眼知道涨了还是掉了
//   2. **机会词**紧随其后——这是唯一能直接转成行动的东西("这些词差一点就进前几名")
//   3. 关键词/页面明细放最后,给愿意细看的人
// 每个指标都配一句人话解释;不出现任何需要预备知识才能读懂的术语。
//
// 口径:GSC 给的是**加权平均排名**,且数据有 2–3 天延迟。文案一律按这个口径写,
// 不承诺实时、不写"当前排名第 N",避免老板拿着页面去对比自己手动搜的结果对不上。

import { useCallback, useEffect, useState } from "react";
import { Card, Button, Badge, Input, EmptyState } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  GscConnectionDto,
  GscOverviewDto,
  GscQueryRow,
  GscPageRow,
  GscOpportunityRow,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";

type Tab = "queries" | "pages";

const nf = new Intl.NumberFormat("zh-CN");
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const pos = (v: number) => v.toFixed(1);

export default function InsightsPage() {
  const { toast, flash } = useToast();
  const [conn, setConn] = useState<GscConnectionDto | null>(null);
  const [overview, setOverview] = useState<GscOverviewDto | null>(null);
  const [opportunities, setOpportunities] = useState<GscOpportunityRow[]>([]);
  const [queries, setQueries] = useState<GscQueryRow[]>([]);
  const [pages, setPages] = useState<GscPageRow[]>([]);
  const [tab, setTab] = useState<Tab>("queries");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);

  const active = conn?.status === "ACTIVE";

  const loadReports = useCallback(async () => {
    const [ov, opp, qs, ps] = await Promise.all([
      api.getInsightsOverview(),
      api.listInsightOpportunities({ limit: 12 }),
      api.listInsightQueries({ sort: "impressions", pageSize: 50 }),
      api.listInsightPages({ sort: "impressions", pageSize: 50 }),
    ]);
    setOverview(ov);
    setOpportunities(opp);
    setQueries(qs.items);
    setPages(ps.items);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const c = await api.getInsightsStatus();
        if (cancelled) return;
        setConn(c);
        if (c.status === "ACTIVE") await loadReports();
      } catch (e) {
        if (!cancelled) flash((e as Error).message, "err");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [flash, loadReports]);

  // 验证要等 Google 抓到站点上的验证标签,不是点一下就好。
  // 所以接入后转入轮询,并明确告诉老板"可能要等几分钟",而不是让他盯着一个不动的状态。
  useEffect(() => {
    if (conn?.status !== "VERIFYING") return;
    const timer = setInterval(async () => {
      try {
        const c = await api.getInsightsStatus();
        setConn(c);
        if (c.status === "ACTIVE") {
          clearInterval(timer);
          await loadReports();
        } else if (c.status === "FAILED") {
          clearInterval(timer);
        }
      } catch {
        /* 轮询失败静默重试,不打断页面 */
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [conn?.status, loadReports]);

  async function handleConnect() {
    setConnecting(true);
    try {
      setConn(await api.connectInsights());
      flash("已开始接入,正在向 Google 验证站点", "ok");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setConnecting(false);
    }
  }

  const filteredQueries = keyword
    ? queries.filter((r) => r.query.toLowerCase().includes(keyword.toLowerCase()))
    : queries;
  const filteredPages = keyword
    ? pages.filter((r) => r.page.toLowerCase().includes(keyword.toLowerCase()))
    : pages;

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR", "VIEWER"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="搜索数据"
          subtitle="别人在 Google 搜什么词找到了你的网站，以及哪些词差一点就能排到前面。"
          actions={
            active && conn?.lastSyncDate ? (
              <span className="text-xs text-text-soft">数据截至 {conn.lastSyncDate}</span>
            ) : undefined
          }
        />

        {loading ? (
          <Spinner />
        ) : !active ? (
          <ConnectCard
            conn={conn}
            connecting={connecting}
            onConnect={handleConnect}
          />
        ) : (
          <>
            {overview?.warmingUp && (
              <Card inset className="border-sky-500/30 bg-sky-500/5">
                <div className="flex items-start gap-3">
                  <Badge tone="info">正在积累</Badge>
                  <p className="text-sm text-text-soft">
                    刚接入不久，Google 还在陆续回传数据。通常一到两周后，下面的数字才够用来判断趋势。
                  </p>
                </div>
              </Card>
            )}

            {overview && <OverviewGrid overview={overview} />}

            <OpportunitySection rows={opportunities} />

            <Card className="overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                <div className="flex gap-1">
                  <TabButton active={tab === "queries"} onClick={() => setTab("queries")}>
                    搜索词
                  </TabButton>
                  <TabButton active={tab === "pages"} onClick={() => setTab("pages")}>
                    页面
                  </TabButton>
                </div>
                {/* UI 包无 tailwind-merge,className 覆盖基础类会静默失效 → 用定宽容器控制 */}
                <div className="w-56">
                  <Input
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder={tab === "queries" ? "筛选搜索词" : "筛选页面"}
                  />
                </div>
              </div>

              {tab === "queries" ? (
                <MetricTable
                  label="搜索词"
                  rows={filteredQueries.map((r) => ({ key: r.query, name: r.query, ...r }))}
                  emptyHint="这个时间段还没有搜索词数据。"
                />
              ) : (
                <MetricTable
                  label="页面"
                  rows={filteredPages.map((r) => ({ key: r.page, name: r.page, ...r }))}
                  emptyHint="这个时间段还没有页面数据。"
                  mono
                />
              )}
            </Card>

            <p className="text-xs text-text-soft">
              说明：排名是 Google 统计的<strong className="font-medium">平均值</strong>
              ，不是你手动搜索时看到的实时名次；数据通常延迟 2–3 天。
            </p>
          </>
        )}
      </div>
    </RoleGate>
  );
}

// ---------------------------------------------------------------------------

function ConnectCard({
  conn,
  connecting,
  onConnect,
}: {
  conn: GscConnectionDto | null;
  connecting: boolean;
  onConnect: () => void;
}) {
  if (conn?.status === "VERIFYING") {
    return (
      <Card inset className="space-y-3">
        <Badge tone="info">正在验证</Badge>
        <h3 className="text-base font-semibold text-text">正在向 Google 确认站点归属</h3>
        <p className="text-sm text-text-soft">
          这一步要等 Google 来抓取你的网站，通常几分钟，慢的话可能要几个小时。
          你可以先去忙别的，完成后这里会自动显示数据。
        </p>
      </Card>
    );
  }

  if (conn?.status === "FAILED") {
    return (
      <Card inset className="space-y-3">
        <Badge tone="danger">验证失败</Badge>
        <h3 className="text-base font-semibold text-text">暂时没能完成验证</h3>
        <p className="text-sm text-text-soft">
          {conn.lastError || "Google 还没能读取到验证信息，通常是网站刚上线、还没被抓取。"}
        </p>
        <div>
          <Button onClick={onConnect} disabled={connecting}>
            {connecting ? "处理中…" : "重新尝试"}
          </Button>
        </div>
      </Card>
    );
  }

  const blocked = conn?.blockedReason;
  return (
    <Card inset className="space-y-4">
      <h3 className="text-base font-semibold text-text">看看客户都在搜什么词找你</h3>
      <p className="text-sm text-text-soft">
        接上 Google 搜索数据后，你能看到别人搜哪些词进了你的网站、哪些词已经排在第二页——
        再推一把就能上第一页。<strong className="font-medium text-text">验证归属由我们代办</strong>
        ，你不需要注册 Google 账号，也不用改任何设置。
      </p>
      {blocked ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
          <p className="text-sm text-text-soft">
            <strong className="font-medium text-text">还差一步：</strong>
            {blocked}
          </p>
        </div>
      ) : null}
      <div>
        <Button onClick={onConnect} disabled={connecting || !!blocked}>
          {connecting ? "接入中…" : "接入搜索数据"}
        </Button>
      </div>
    </Card>
  );
}

// 四个核心指标。每个都带一句人话,以及与上一个等长周期的对比。
function OverviewGrid({ overview }: { overview: GscOverviewDto }) {
  const p = overview.previous;
  const cards = [
    {
      label: "进站点击",
      value: nf.format(overview.clicks),
      hint: "有多少人从搜索结果点进了你的网站",
      delta: p ? overview.clicks - p.clicks : null,
      better: "up" as const,
    },
    {
      label: "被看到次数",
      value: nf.format(overview.impressions),
      hint: "你的网站在搜索结果里出现了多少次",
      delta: p ? overview.impressions - p.impressions : null,
      better: "up" as const,
    },
    {
      label: "点击率",
      value: pct(overview.ctr),
      hint: "看到的人里，有多少真的点进来了",
      delta: p ? overview.ctr - p.ctr : null,
      better: "up" as const,
      percent: true,
    },
    {
      label: "平均排名",
      value: pos(overview.position),
      hint: "在搜索结果里的平均位置，数字越小越靠前",
      delta: p ? overview.position - p.position : null,
      better: "down" as const,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <Card key={c.label} inset className="space-y-1.5">
          <div className="text-xs text-text-soft">{c.label}</div>
          <div className="text-2xl font-semibold tabular-nums text-text">{c.value}</div>
          {c.delta !== null && <Delta value={c.delta} better={c.better} percent={c.percent} />}
          <p className="text-xs leading-relaxed text-text-soft">{c.hint}</p>
        </Card>
      ))}
    </div>
  );
}

// 涨跌方向要按指标本身的好坏来判断:排名下降是好事,点击下降是坏事。
// 统一用绿=好、红=差,而不是统一用绿=涨——否则老板会把"排名涨了"读成好消息。
function Delta({
  value,
  better,
  percent,
}: {
  value: number;
  better: "up" | "down";
  percent?: boolean;
}) {
  if (Math.abs(value) < (percent ? 0.0005 : 0.05)) {
    return <div className="text-xs text-text-soft">与上期持平</div>;
  }
  const rose = value > 0;
  const good = better === "up" ? rose : !rose;
  const shown = percent
    ? `${Math.abs(value * 100).toFixed(1)} 个百分点`
    : nf.format(Math.abs(Number(value.toFixed(1))));
  return (
    <div className={`text-xs font-medium ${good ? "text-emerald-400" : "text-red-400"}`}>
      较上期{rose ? "↑" : "↓"} {shown}
    </div>
  );
}

// 机会词:排名 8–20 且有足够曝光。这是整页最有行动价值的部分,所以给它独立的解释和视觉重量。
function OpportunitySection({ rows }: { rows: GscOpportunityRow[] }) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-base font-semibold text-text">差一点就能排上去的词</h3>
        <p className="mt-1 text-sm text-text-soft">
          这些词你已经排在第 8–20 名之间——Google 认为你的网站跟它们相关，
          只是还不够靠前。围绕它们补一篇内容，通常比从零做一个新词见效快得多。
        </p>
      </div>
      {rows.length === 0 ? (
        <div className="px-4 py-6">
          <EmptyState
            title="暂时还没有这样的词"
            hint="等数据积累久一点，或者先多发几篇产品相关的内容。"
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-text-soft">
                <th className="px-4 py-3 font-medium">搜索词</th>
                <th className="px-4 py-3 text-right font-medium">被看到</th>
                <th className="px-4 py-3 text-right font-medium">平均排名</th>
                <th className="px-4 py-3 font-medium">目前主要落在</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.query} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 font-medium text-text">{r.query}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-text-soft">
                    {nf.format(r.impressions)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-text-soft">
                    {pos(r.position)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-[11px] text-text-soft">{r.topPage}</div>
                    {/* 多个页面抢同一个词会互相稀释权重,这是老板自己看不出来的问题,要点出来 */}
                    {r.pageCount > 1 && (
                      <div className="mt-1">
                        <Badge tone="warning">{r.pageCount} 个页面在抢这个词</Badge>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
        active ? "bg-surface-2 text-text" : "text-text-soft hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

interface MetricRow {
  key: string;
  name: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

function MetricTable({
  label,
  rows,
  emptyHint,
  mono,
}: {
  label: string;
  rows: MetricRow[];
  emptyHint: string;
  mono?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="px-4 py-6">
        <EmptyState title="没有数据" hint={emptyHint} />
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-text-soft">
            <th className="px-4 py-3 font-medium">{label}</th>
            <th className="px-4 py-3 text-right font-medium">进站点击</th>
            <th className="px-4 py-3 text-right font-medium">被看到</th>
            <th className="px-4 py-3 text-right font-medium">点击率</th>
            <th className="px-4 py-3 text-right font-medium">平均排名</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-border/60 last:border-0">
              <td className={`px-4 py-3 text-text ${mono ? "font-mono text-[11px]" : "font-medium"}`}>
                {r.name}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-text-soft">
                {nf.format(r.clicks)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-text-soft">
                {nf.format(r.impressions)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-text-soft">{pct(r.ctr)}</td>
              <td className="px-4 py-3 text-right tabular-nums text-text-soft">
                {pos(r.position)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
