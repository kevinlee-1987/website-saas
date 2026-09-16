"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Field, Input, Select, Textarea } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { CreateSignupApplicationDto, TenantPlan } from "@/lib/api";
import { TENANT_PLANS } from "@/lib/api";
import { SITE_PLANS, planMonthlyPriceUsdCents } from "@contracts/commercial-pricing";
import { INDUSTRIES } from "@/lib/showcase/catalog";

// 与首页 / 帮助页保持同一句原话:开通是人工确认的,这里不做任何自动扣款承诺。
export const MANUAL_CONFIRM_NOTICE =
  "开通采用人工确认。套餐、额度和服务时间确认后再付款，不会自动扣款。";

const STEPS = ["你的业务", "联系方式", "套餐意向"] as const;

// "" = 先咨询,暂不选(planIntent 不传)
type PlanChoice = TenantPlan | "";

interface FormState {
  companyName: string;
  industry: string;
  businessDesc: string;
  contactName: string;
  email: string;
  phone: string;
  wechat: string;
  planIntent: PlanChoice;
  agreed: boolean;
  website: string; // 蜜罐:人看不到,机器人会填
}

type Errors = Partial<Record<keyof FormState, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isTenantPlan(v: string | null): v is TenantPlan {
  return v != null && (TENANT_PLANS as readonly string[]).includes(v);
}

// 参考价只能来自 PLAN_CATALOG(经 planMonthlyPriceUsdCents),页面上不出现别的价格数字。
export function planPriceLabel(key: TenantPlan): string {
  const cents = planMonthlyPriceUsdCents(key);
  if (cents === null) return "面议";
  if (cents === 0) return "免费";
  return `$${cents / 100} / 月 参考价`;
}

function validateStep(step: number, form: FormState): Errors {
  const errors: Errors = {};
  if (step === 0) {
    if (!form.companyName.trim()) errors.companyName = "请填写公司名";
    if (!form.industry) errors.industry = "请选择行业";
  } else if (step === 1) {
    if (!form.contactName.trim()) errors.contactName = "请填写联系人姓名";
    if (!form.email.trim()) errors.email = "请填写邮箱";
    else if (!EMAIL_RE.test(form.email.trim())) errors.email = "邮箱格式不正确";
  } else if (step === 2) {
    if (!form.agreed) errors.agreed = "请先阅读并同意服务条款和隐私政策";
  }
  return errors;
}

export function SignupWizard() {
  const params = useSearchParams();
  const planParam = params.get("plan");
  const ref = params.get("ref")?.trim() || undefined;

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>({
    companyName: "",
    industry: "",
    businessDesc: "",
    contactName: "",
    email: "",
    phone: "",
    wechat: "",
    planIntent: isTenantPlan(planParam) ? planParam : "pro",
    agreed: false,
    website: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  }

  function next() {
    const errs = validateStep(step, form);
    setErrors(errs);
    if (Object.keys(errs).length === 0) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function back() {
    setErrors({});
    setStep((s) => Math.max(s - 1, 0));
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const errs = validateStep(2, form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSubmitting(true);
    setSubmitError(null);
    const dto: CreateSignupApplicationDto = {
      companyName: form.companyName.trim(),
      industry: form.industry,
      businessDesc: form.businessDesc.trim() || undefined,
      contactName: form.contactName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || undefined,
      wechat: form.wechat.trim() || undefined,
      planIntent: form.planIntent || undefined,
      ref,
      website: form.website,
    };
    try {
      const receipt = await api.createSignupApplication(dto);
      setReceiptId(receipt.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "提交失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  if (receiptId) {
    return (
      <div className="space-y-6 rounded-2xl border border-border bg-surface p-6 sm:p-10" role="status">
        <p className="text-sm font-medium text-brand">开通申请</p>
        <h1 className="text-3xl font-semibold leading-snug sm:text-4xl">申请已收到</h1>
        <p className="text-sm text-text-soft">
          申请号 <span className="font-mono text-text">{receiptId}</span>
        </p>
        <p className="text-base leading-7">服务人员会在 1 个工作日内联系你。</p>
        <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm leading-7 text-text-soft">{MANUAL_CONFIRM_NOTICE}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className="public-button">回首页</Link>
          <Link href="/showcase" className="public-button-secondary">看行业案例</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-3 text-sm font-medium text-brand">免费申请开通</p>
        <h1 className="text-3xl font-semibold leading-snug sm:text-4xl">三步告诉我们你的业务</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-text-soft">
          填完后由服务人员联系确认，不需要现在付款。已有账号？
          <Link href="/login" className="underline underline-offset-2">直接登录</Link>
        </p>
      </div>

      <ol className="flex flex-wrap gap-2 text-sm" aria-label="申请步骤">
        {STEPS.map((label, i) => {
          const state = i < step ? "done" : i === step ? "current" : "todo";
          return (
            <li
              key={label}
              aria-current={state === "current" ? "step" : undefined}
              className={
                "flex items-center gap-2 rounded-full border px-3 py-1.5 " +
                (state === "current"
                  ? "border-brand bg-brand text-brand-fg"
                  : state === "done"
                    ? "border-brand/40 bg-surface text-brand"
                    : "border-border bg-surface text-text-soft")
              }
            >
              <span className="font-mono text-xs">{i + 1}</span>
              <span>{label}</span>
            </li>
          );
        })}
      </ol>

      <form onSubmit={submit} noValidate className="space-y-6 rounded-2xl border border-border bg-surface p-6 sm:p-8">
        {/* 蜜罐:正常访客看不到也 tab 不到;机器人填了服务端静默丢弃。 */}
        <input
          type="text"
          name="website"
          value={form.website}
          onChange={(e) => set("website", e.target.value)}
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
        />

        {step === 0 && (
          <fieldset className="space-y-5">
            <legend className="text-lg font-semibold">你的业务</legend>
            <Field label="公司名 *" htmlFor="s-company" error={errors.companyName}>
              <Input
                id="s-company"
                value={form.companyName}
                onChange={(e) => set("companyName", e.target.value)}
                placeholder="如：东莞精工五金有限公司"
                autoComplete="organization"
              />
            </Field>
            <Field label="行业 *" htmlFor="s-industry" error={errors.industry}>
              <Select id="s-industry" value={form.industry} onChange={(e) => set("industry", e.target.value)}>
                <option value="">请选择行业</option>
                {INDUSTRIES.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.label}
                  </option>
                ))}
                <option value="other">其他</option>
              </Select>
            </Field>
            <Field label="一句话业务描述" htmlFor="s-desc" hint="可选。写你主要做什么、卖给谁，服务人员联系时会先看这句。">
              <Textarea
                id="s-desc"
                rows={3}
                value={form.businessDesc}
                onChange={(e) => set("businessDesc", e.target.value)}
                placeholder="如：做不锈钢紧固件和 CNC 加工件，主要出口欧洲。"
              />
            </Field>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset className="space-y-5">
            <legend className="text-lg font-semibold">联系方式</legend>
            <Field label="姓名 *" htmlFor="s-name" error={errors.contactName}>
              <Input
                id="s-name"
                value={form.contactName}
                onChange={(e) => set("contactName", e.target.value)}
                autoComplete="name"
              />
            </Field>
            <Field label="邮箱 *" htmlFor="s-email" error={errors.email} hint="开通后这个邮箱就是管理账号。">
              <Input
                id="s-email"
                type="email"
                inputMode="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                autoComplete="email"
              />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="手机" htmlFor="s-phone" hint="可选。">
                <Input
                  id="s-phone"
                  type="tel"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  autoComplete="tel"
                />
              </Field>
              <Field label="微信" htmlFor="s-wechat" hint="可选。">
                <Input
                  id="s-wechat"
                  value={form.wechat}
                  onChange={(e) => set("wechat", e.target.value)}
                  autoComplete="off"
                />
              </Field>
            </div>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="space-y-5">
            <legend className="text-lg font-semibold">套餐意向</legend>
            <p className="text-sm leading-7 text-text-soft">选一个方向就行，正式套餐在联系时一起确认。</p>
            <div role="radiogroup" aria-label="套餐意向" className="grid gap-3 sm:grid-cols-3">
              {SITE_PLANS.map((p) => {
                const selected = form.planIntent === p.key;
                return (
                  <label
                    key={p.key}
                    className={
                      "flex cursor-pointer flex-col gap-2 rounded-xl border p-4 transition-colors " +
                      (selected ? "border-brand bg-brand/5 ring-2 ring-brand/30" : "border-border bg-surface hover:border-brand/50")
                    }
                  >
                    <input
                      type="radio"
                      name="planIntent"
                      value={p.key}
                      checked={selected}
                      onChange={() => set("planIntent", p.key)}
                      className="sr-only"
                    />
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-base font-semibold">{p.name}</span>
                      {p.recommended && (
                        <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] text-brand-fg">推荐</span>
                      )}
                    </span>
                    <span className="text-sm leading-6 text-text-soft">{p.tagline}</span>
                    <span className="mt-auto text-sm font-medium">{planPriceLabel(p.key)}</span>
                  </label>
                );
              })}
              <label
                className={
                  "flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors sm:col-span-3 " +
                  (form.planIntent === "" ? "border-brand bg-brand/5 ring-2 ring-brand/30" : "border-border bg-surface hover:border-brand/50")
                }
              >
                <input
                  type="radio"
                  name="planIntent"
                  value=""
                  checked={form.planIntent === ""}
                  onChange={() => set("planIntent", "")}
                  className="h-4 w-4 accent-[rgb(var(--brand))]"
                />
                <span className="text-sm">先咨询，暂不选</span>
              </label>
            </div>
            <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm leading-7 text-text-soft">{MANUAL_CONFIRM_NOTICE}</p>

            <div className="space-y-1.5">
              <label className="flex items-start gap-3 text-sm leading-6">
                <input
                  type="checkbox"
                  checked={form.agreed}
                  onChange={(e) => set("agreed", e.target.checked)}
                  aria-invalid={errors.agreed ? true : undefined}
                  className="mt-1 h-4 w-4 accent-[rgb(var(--brand))]"
                />
                <span>
                  我已阅读{" "}
                  <Link href="/legal/terms" target="_blank" className="underline underline-offset-2">服务条款</Link>
                  {" "}和{" "}
                  <Link href="/legal/privacy" target="_blank" className="underline underline-offset-2">隐私政策</Link>
                </span>
              </label>
              {errors.agreed && (
                <p role="alert" className="text-sm leading-6 text-red-600">{errors.agreed}</p>
              )}
            </div>

            {submitError && (
              <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-700">
                {submitError}
              </p>
            )}
          </fieldset>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          {step > 0 ? (
            <button type="button" onClick={back} className="public-button-secondary" disabled={submitting}>
              上一步
            </button>
          ) : (
            <span />
          )}
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={next} className="public-button">
              下一步
            </button>
          ) : (
            <button type="submit" className="public-button" disabled={submitting} aria-busy={submitting || undefined}>
              {submitting ? "提交中…" : submitError ? "重新提交" : "提交申请"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
