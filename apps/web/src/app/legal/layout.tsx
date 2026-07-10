import Link from "next/link";
import type { ReactNode } from "react";

// 平台级法律页外壳(服务条款 / 隐私政策)。与营销站同一视觉 token,居中窄栏易读。
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-text">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-brand text-brand-fg text-xs">S</span>
            Site Builder Studio
          </Link>
          <nav className="flex items-center gap-5 text-sm text-text-soft">
            <Link href="/legal/terms" className="transition hover:text-text">服务条款</Link>
            <Link href="/legal/privacy" className="transition hover:text-text">隐私政策</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-12">{children}</main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-3xl px-5 py-8 text-xs text-text-soft/70">
          <Link href="/" className="hover:text-text">← 返回首页</Link>
          <span className="mx-2">·</span>© Site Builder Studio
        </div>
      </footer>
    </div>
  );
}
