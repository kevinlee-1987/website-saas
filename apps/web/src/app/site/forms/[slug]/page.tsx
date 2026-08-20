import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { api, NotFoundError, resolvePublicTenantSlug } from "@/lib/api";
import type { FormDto } from "@/lib/api";
import { PublicForm } from "@/components/site/PublicForm";
import { siteCanonical } from "@/lib/site/list-meta";

// 对外表单页(server component): 拿字段定义 → 交给客户端组件渲染 + 提交。
async function fetchForm(slug: string): Promise<FormDto | null> {
  const host = (await headers()).get("host");
  const tenantSlug = resolvePublicTenantSlug(host);
  try {
    return await api.getPublicForm(slug, tenantSlug);
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const form = await fetchForm(slug);
  if (!form) return { title: "表单未找到" };
  return {
    title: form.name,
    alternates: { canonical: await siteCanonical(`/site/forms/${slug}`) },
  };
}

export default async function SiteFormPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = await fetchForm(slug);
  if (!form) notFound();

  return (
    <div className="mx-auto max-w-2xl">
      <header className="space-y-2 border-b border-border pb-6">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-text">{form.name}</h1>
        <p className="text-sm text-text-soft">请填写以下信息，标记 * 为必填。</p>
      </header>
      <div className="mt-6 pb-12">
        <PublicForm form={form} />
      </div>
    </div>
  );
}
