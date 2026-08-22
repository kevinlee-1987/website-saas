"use client";

import Link from "next/link";
import type { FormDto } from "@/lib/api";
import { PublicForm } from "@/components/site/PublicForm";
import { useT } from "@/components/site/SiteLangProvider";

// 联系/询价页正文。
//
// 拆成 client component 只有一个原因:文案要跟着前台语言切换走(useT 是 client 侧),
// 而表单数据必须在 server 侧取。父级 server component 负责取数,这里负责呈现。
export function ContactBody({ form }: { form: FormDto | null }) {
  const t = useT();

  // 右栏两块内容都只讲**流程**,不讲公司资质。
  // 这是所有租户共用的模板,写"15 年经验""已通过 BSCI"就是替客户撒谎;
  // 而"接下来会发生什么"和"该写清楚什么"对任何一家工厂都成立,而且真的有用:
  // 采购方最怕的是询价发出去石沉大海,把流程摆出来本身就是一种降低门槛的方式。
  const steps = [t("contact.next1"), t("contact.next2"), t("contact.next3")];
  const tips = [t("contact.tip1"), t("contact.tip2"), t("contact.tip3"), t("contact.tip4")];

  return (
    <div className="pb-16">
      <header className="max-w-3xl space-y-3 pb-10">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-text sm:text-4xl">
          {t("contact.title")}
        </h1>
        {/* 引导语给出**具体承诺**(24 小时内回复),而不是"欢迎联系我们"这种空话 ——
            采购方决定要不要填表,靠的就是"填了会怎样"这个信息。 */}
        <p className="max-w-[60ch] text-base leading-relaxed text-text-soft">{t("contact.lead")}</p>
      </header>

      <div className="grid gap-12 border-t border-border pt-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16">
        <div>
          {form ? (
            <PublicForm form={form} />
          ) : (
            // 没有联系表单时不能是一片空白 —— 导航和页脚的 CTA 都指向这里,
            // 落地页开天窗等于把转化路径断在最后一步。给一条明确的替代出路。
            <div className="rounded-[var(--site-r-lg)] border border-border bg-surface p-8">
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

        <aside className="space-y-10">
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-text-soft">
              {t("contact.nextTitle")}
            </h2>
            {/* 编号在这里是有信息量的:它确实是一个有先后的流程,不是三个并列的卖点。 */}
            <ol className="mt-4 space-y-4">
              {steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[var(--site-ring-brand)] bg-brand/10 text-[11px] font-semibold tabular-nums text-brand">
                    {i + 1}
                  </span>
                  <span className="text-sm leading-relaxed text-text">{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-text-soft">
              {t("contact.tipsTitle")}
            </h2>
            {/* 这四条能实打实压缩来回次数 —— 少一轮邮件就少两天。
                放在表单右边而不是表单下面,是为了让人在**填之前**看到。 */}
            <ul className="mt-4 space-y-2.5">
              {tips.map((tip, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-text-soft">
                  <span aria-hidden className="mt-[0.55em] h-1 w-1 shrink-0 rounded-full bg-brand" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
