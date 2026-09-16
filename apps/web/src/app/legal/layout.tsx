import type { ReactNode } from "react";
import { MarketingShell } from "@/components/marketing/MarketingShell";

// 平台级法律页外壳(服务条款 / 隐私政策)。
//
// 2026-09-16 之前这里是一套自己的极简头尾:只有 logo、两个法律页互链和「返回首页」。
// 问题有两个:① 它不在 .builder-public 里,拿不到营销站的调色板、字体和触屏热区规则,
// 看起来像另一个站;② 从注册页点进隐私政策后,回不到定价或博客,只能回首页。
// 现在统一用 MarketingShell —— 两个法律页的互链本来就在页脚里。
//
// 正文仍保持窄栏(max-w-3xl):法律条款是长文本,一行太宽读不下去。
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <MarketingShell>
      <div className="mx-auto max-w-3xl px-6 py-12">{children}</div>
    </MarketingShell>
  );
}
