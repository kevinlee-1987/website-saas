import { headers } from "next/headers";
import type { Metadata } from "next";
import { api, NotFoundError, resolvePublicTenantSlug } from "@/lib/api";
import type { FormDto } from "@/lib/api";
import { ContactBody } from "@/components/site/ContactBody";
import { siteMetaContext } from "@/lib/site/list-meta";
import { st } from "@/lib/site/i18n";

// 全站询价入口。
//
// 在这之前,联系方式**只存在于产品详情页的报价表单**里 —— 也就是说访客必须先
// 点进某个具体产品才可能发出询盘。对 B2B 站这是个转化断点:很多采购方进来时
// 还不知道该问哪个型号,他要的是"先联系上人"。头部 CTA 和页脚 CTA 都落到这里。
//
// 表单本身沿用 slug 为 contact 的对外表单(seed 会建一个),这样老板可以在后台
// 自由增删字段,不需要我们改代码。取不到就走 ContactBody 的兜底态。
async function fetchContactForm(): Promise<FormDto | null> {
  const host = (await headers()).get("host");
  const tenantSlug = resolvePublicTenantSlug(host);
  try {
    return await api.getPublicForm("contact", tenantSlug);
  } catch (e) {
    // 表单不存在(或 forms 模块没开)是**正常状态**,不是错误:页面照常出,只是换成兜底态。
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const { lang, name, canonicalBase } = await siteMetaContext();
  return {
    title: `${st(lang, "contact.title")} · ${name}`,
    description: st(lang, "contact.lead"),
    alternates: { canonical: `${canonicalBase}/site/contact` },
  };
}

export default async function SiteContactPage() {
  return <ContactBody form={await fetchContactForm()} />;
}
