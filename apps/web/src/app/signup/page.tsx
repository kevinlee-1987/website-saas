import type { Metadata } from "next";
import { Suspense } from "react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { canonicalFor } from "@/lib/marketing/site-url";
import { SignupWizard } from "./SignupWizard";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "免费申请开通",
    description:
      "三步填写公司、联系方式与套餐意向，服务人员会在 1 个工作日内联系你确认开通。人工确认后再付款，不会自动扣款。",
    alternates: { canonical: await canonicalFor("/signup") },
  };
}

export default function SignupPage() {
  return (
    <MarketingShell>
      <section className="mx-auto w-full max-w-3xl px-6 py-10 sm:py-16">
        {/* 标题与说明必须留在这里(服务端渲染)。向导用了 useSearchParams,
            整棵子树只能客户端渲染,Suspense 兜底期间页面里一个 h1 都没有 ——
            爬虫和分享预览看到的是一个没有标题的空页。 */}
        <header className="mb-8">
          <p className="mb-3 text-sm font-medium text-brand">免费申请开通</p>
          <h1 className="text-3xl font-semibold leading-snug sm:text-4xl">三步告诉我们你的业务</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-text-soft">
            填完后由服务人员联系确认，不需要现在付款，也不会自动扣款。
          </p>
        </header>
        <Suspense fallback={<div className="min-h-[24rem]" />}>
          <SignupWizard />
        </Suspense>
      </section>
    </MarketingShell>
  );
}
