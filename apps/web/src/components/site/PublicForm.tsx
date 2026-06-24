"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@site-builder/ui";
import { api, getPublicTenantSlug } from "@/lib/api";
import type { FormDto, SubmitFormDto } from "@/lib/api";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { useT } from "@/components/site/SiteLangProvider";

// 对外表单渲染 + 提交(匿名, X-Tenant-Slug)。按字段定义渲染输入并做必填/邮箱前端校验,
// 后端再校验一次。提交成功显示感谢态。
export function PublicForm({ form }: { form: FormDto }) {
  const { toast, flash } = useToast();
  const t = useT();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function set(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function validate(): string | null {
    for (const f of form.fields) {
      const v = (values[f.key] ?? "").trim();
      if (f.required && !v) return t("form.fieldRequired", { label: f.label });
      if (f.type === "email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
        return t("form.emailInvalid", { label: f.label });
      }
    }
    return null;
  }

  async function submit() {
    const err = validate();
    if (err) {
      flash(err, "err");
      return;
    }
    const dto: SubmitFormDto = { data: values };
    setBusy(true);
    try {
      await api.submitForm(form.slug, dto, getPublicTenantSlug());
      setDone(true);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <>
        <Toast toast={toast} />
        <div className="rounded-xl border border-brand/30 bg-brand/10 px-4 py-6 text-center">
          <p className="font-medium text-text">{t("form.submitted")}</p>
          <p className="mt-1 text-sm text-text-soft">{t("form.submittedHint")}</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => {
              setValues({});
              setDone(false);
            }}
          >
            {t("form.again")}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <Toast toast={toast} />
      <div className="space-y-4">
        {form.fields.map((f) => (
          <Field key={f.key} label={f.required ? `${f.label} *` : f.label}>
            {f.type === "textarea" ? (
              <textarea
                rows={4}
                value={values[f.key] ?? ""}
                onChange={(e) => set(f.key, e.target.value)}
                className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none transition-shadow focus:border-brand focus:ring-2 focus:ring-brand/40"
              />
            ) : f.type === "select" ? (
              <Select value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">{t("form.selectPlaceholder")}</option>
                {(f.options ?? []).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                type={f.type === "email" ? "email" : f.type === "tel" ? "tel" : "text"}
                value={values[f.key] ?? ""}
                onChange={(e) => set(f.key, e.target.value)}
              />
            )}
          </Field>
        ))}
        <Button onClick={submit} loading={busy}>
          {t("form.submitBtn")}
        </Button>
      </div>
    </>
  );
}
