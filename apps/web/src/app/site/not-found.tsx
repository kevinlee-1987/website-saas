import Link from "next/link";
import { Button } from "@site-builder/ui";

// Rendered for notFound() inside /site/** (e.g. a non-PUBLISHED product/post).
// Sits inside the SiteShell layout so it keeps the tenant skin + nav.
export default function SiteNotFound() {
  return (
    <div className="grid place-items-center py-24 text-center">
      <p className="text-5xl font-bold text-brand">404</p>
      <h1 className="mt-4 text-xl font-semibold text-text">页面不存在或尚未发布</h1>
      <p className="mt-2 max-w-sm text-sm text-text-soft">
        你访问的内容可能已下架、未发布，或链接有误。
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/site">
          <Button>返回首页</Button>
        </Link>
        <Link href="/site/products">
          <Button variant="secondary">浏览产品</Button>
        </Link>
      </div>
    </div>
  );
}
