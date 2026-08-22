"use client";

import Link from "next/link";
import type { FormDto } from "@/lib/api";
import { PublicForm } from "@/components/site/PublicForm";
import { useT } from "@/components/site/SiteLangProvider";

// 联系/询价页正文。
//
// 拆成 client component 只有一个原因:标题和引导语要跟着前台语言切换走(useT 是 client 侧),
// 而表单数据必须在 server 侧取。父级 server component 负责取数,这里负责呈现。
export function ContactBody({ form }: { form: FormDto | null }) {
  const t = useT();

  return (
    <div className="mx-auto max-w-2xl pb-16">
      <header className="space-y-3 border-b border-border pb-8">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-text sm:text-4xl">
          {t("contact.title")}
        </h1>
        {/* 引导语给出**具体承诺**(一个工作日回复),而不是"欢迎联系我们"这种空话 ——
            采购方决定要不要填表,靠的就是"填了会怎样"这个信息。 */}
        <p className="max-w-[60ch] text-base leading-relaxed text-text-soft">{t("contact.lead")}</p>
      </header>

      {form ? (
        <div className="mt-8">
          <PublicForm form={form} />
        </div>
      ) : (
        // 没有联系表单时不能是一片空白 —— 导航和页脚的 CTA 都指向这里,
        // 落地页开天窗等于把转化路径断在最后一步。给一条明确的替代出路。
        <div className="mt-8 rounded-[var(--site-r-lg)] border border-border bg-surface p-8 text-center">
          <p className="text-sm text-text-soft">{t("contact.noForm")}</p>
          <Link
            href="/site/products"
            className="mt-4 inline-flex items-center rounded-full border border-border px-5 py-2.5 text-sm font-medium text-text transition-colors hover:border-brand hover:text-brand"
          >
            {t("contact.browse")}
          </Link>
        </div>
      )}
    </div>
  );
}
