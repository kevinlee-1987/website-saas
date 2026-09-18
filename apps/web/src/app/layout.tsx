import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/sora/wght.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/lora/wght.css";
import "@fontsource-variable/archivo/wght.css";
import "./globals.css";
import { Providers } from "./providers";
import { colorModeNoFlashScript } from "@/lib/theme/ColorModeProvider";

// metadataBase 决定相对 OG/图标路径怎么解析成绝对 URL;没有它,og:image 写相对路径无效。
// 生产用 NEXT_PUBLIC_APP_BASE(与 canonical 同一个来源),本机回落到 3200。
const APP_BASE = process.env.NEXT_PUBLIC_APP_BASE?.trim() || "http://localhost:3200";

export const metadata: Metadata = {
  metadataBase: new URL(APP_BASE),
  // 品牌后缀交给 template 统一拼,各页只写业务词 —— 此前 `/pricing` 的 title 就两个字
  // 「定价」,而 `/partners` 是 44 字,四种体例并存。
  title: {
    default: "Site Builder Studio — 外贸工厂的 AI 建站与获客平台",
    template: "%s | Site Builder Studio",
  },
  // 这条曾经是「多租户建站 SAAS — 租户后台」,并且泄漏到 /help、/showcase/* 等
  // 9 个公开页上,搜索结果里对着客户写「租户后台」。
  description:
    "从行业样式开始，用 AI 把你的业务整理成一个能对外接询盘的工厂网站。人工确认开通，不绑卡，不自动扣款。",
  applicationName: "Site Builder Studio",
  // robots.txt 只拦抓取,拦不住「已知 URL 被直接收录」。未上线的部署再加一道页面级
  // noindex,与 robots.ts 用同一个开关。正式上线设 SITE_INDEXABLE=1 两处一起放开。
  ...(process.env.SITE_INDEXABLE?.trim() === "1"
    ? {}
    : { robots: { index: false, follow: false } }),
  openGraph: {
    type: "website",
    siteName: "Site Builder Studio",
    locale: "zh_CN",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className="dark" suppressHydrationWarning>
      <head>
        {/* Set color mode before paint to avoid the light->dark flash. */}
        <script dangerouslySetInnerHTML={{ __html: colorModeNoFlashScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
