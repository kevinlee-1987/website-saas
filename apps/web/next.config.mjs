import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..", "..");

if (process.env.NODE_ENV === "production") {
  const demoUrl = process.env.NEXT_PUBLIC_DEMO_SITE_URL?.trim() ?? "";
  const contactUrl = process.env.NEXT_PUBLIC_CONTACT_URL?.trim() ?? "";
  const errors = [];
  if (!/^https:\/\/[^\s]+$/i.test(demoUrl)) {
    errors.push("NEXT_PUBLIC_DEMO_SITE_URL must be an absolute HTTPS URL");
  }
  if (
    !/^(?:https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:\+?[0-9() .-]{6,})$/i.test(
      contactUrl,
    )
  ) {
    errors.push(
      "NEXT_PUBLIC_CONTACT_URL must be a valid HTTPS, mailto, or tel destination",
    );
  }
  if (errors.length > 0) {
    throw new Error(`Production marketing configuration is incomplete:\n- ${errors.join("\n- ")}`);
  }
}

// ---- 构建期护栏:生产构建绝不能带 mock 数据 ----
//
// NEXT_PUBLIC_USE_MOCK 是**构建期**变量,值会被编译进产物,运行时改不了。
// 若误带 "1" 上生产:登录页预填 demo 凭据、全站走内存假数据 —— 等同于把后台公开,
// 而且页面看起来一切正常,冒烟测试很难发现。
//
// API 侧 env.validation 有生产 fail-fast 兜底,但它管不到 web 的构建期变量,
// 所以这道护栏必须放在这里。
//
// 确需构建离线演示版时显式设 ALLOW_MOCK_BUILD=1(会打印醒目警告)。
if (
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_PUBLIC_USE_MOCK === "1"
) {
  if (process.env.ALLOW_MOCK_BUILD === "1") {
    console.warn(
      [
        "",
        "############################################################",
        "  警告:正在构建 MOCK 版本(NEXT_PUBLIC_USE_MOCK=1)",
        "  该产物全站使用假数据、登录页预填 demo 凭据。",
        "  禁止部署到任何对外环境。",
        "############################################################",
        "",
      ].join("\n"),
    );
  } else {
    throw new Error(
      [
        "生产构建禁止启用 mock:检测到 NEXT_PUBLIC_USE_MOCK=1。",
        "该产物会全站使用假数据并在登录页预填 demo 凭据,等同于公开后台。",
        "修复:把 apps/web/.env.local(或部署环境)的 NEXT_PUBLIC_USE_MOCK 设为 0 后重新构建。",
        "确需构建离线演示版时,显式设置 ALLOW_MOCK_BUILD=1。",
      ].join("\n  "),
    );
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  outputFileTracingRoot: root,
  // 关闭开发模式左下角的 Next.js dev 指示器(N 悬浮球);仅影响开发调试 UI。
  devIndicators: false,
  // Allow an isolated build dir (e.g. CI / verify build) so it never clobbers a
  // running dev server's .next. Unset -> default ".next".
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  async headers() {
    const baseline = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), payment=()",
      },
      {
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      },
    ];
    const denyEmbedding = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
    ];
    return [
      { source: "/:path*", headers: baseline },
      { source: "/login", headers: denyEmbedding },
      { source: "/admin/:path*", headers: denyEmbedding },
      { source: "/platform/:path*", headers: denyEmbedding },
      { source: "/reseller/:path*", headers: denyEmbedding },
    ];
  },
  webpack(config) {
    // Resolve workspace-style imports without a real package manager workspace.
    config.resolve.alias = {
      ...config.resolve.alias,
      "@site-builder/ui": path.join(root, "packages", "ui", "index.ts"),
      "@contracts": path.join(root, "contracts"),
      "@": path.join(__dirname, "src"),
    };
    return config;
  },
};

export default nextConfig;
