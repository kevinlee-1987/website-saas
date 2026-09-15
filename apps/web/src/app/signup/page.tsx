import type { Metadata } from "next";
import { Suspense } from "react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { SignupWizard } from "./SignupWizard";

export const metadata: Metadata = {
  title: "免费申请开通",
  description: "三步填写公司、联系方式与套餐意向，服务人员会在 1 个工作日内联系你确认开通。人工确认后再付款，不会自动扣款。",
};

export default function SignupPage() {
  return (
    <MarketingShell>
      <section className="mx-auto w-full max-w-3xl px-6 py-10 sm:py-16">
        <Suspense fallback={<div className="min-h-[24rem]" />}>
          <SignupWizard />
        </Suspense>
      </section>
    </MarketingShell>
  );
}
