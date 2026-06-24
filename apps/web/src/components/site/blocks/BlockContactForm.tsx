import { api, NotFoundError } from "@/lib/api";
import type { ContactFormProps, FormDto } from "@/lib/api";
import { PublicForm } from "@/components/site/PublicForm";

// 嵌入表单(server component):按 formSlug 拿字段定义,交 PublicForm(client)渲染+提交。
// slug 缺失/表单不存在时降级提示,不阻塞整页。
export async function BlockContactForm({
  props,
  tenantSlug,
}: {
  props: ContactFormProps;
  tenantSlug?: string;
}) {
  let form: FormDto | null = null;
  if (props.formSlug) {
    try {
      form = await api.getPublicForm(props.formSlug, tenantSlug);
    } catch (e) {
      if (!(e instanceof NotFoundError)) throw e;
      form = null;
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-12">
      {props.heading && (
        <h2 className="mb-6 text-2xl font-bold tracking-tight text-text">{props.heading}</h2>
      )}
      {form ? (
        <PublicForm form={form} />
      ) : (
        <p className="text-sm text-text-soft">表单未配置或不存在（slug: {props.formSlug || "—"}）。</p>
      )}
    </section>
  );
}
