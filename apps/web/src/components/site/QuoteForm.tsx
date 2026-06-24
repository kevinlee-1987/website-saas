"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { CreateQuoteDto } from "@/lib/api";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { useT } from "@/components/site/SiteLangProvider";

const INCOTERMS = ["FOB", "CIF", "DDP", "EXW", "CFR"];

// Public buyer inquiry form -> POST /site/quotes (anonymous, tenant-scoped).
export function QuoteForm({ productId, defaultMoq }: { productId: string; defaultMoq?: number }) {
  const { toast, flash } = useToast();
  const t = useT();
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [incoterm, setIncoterm] = useState("FOB");
  const [qty, setQty] = useState<string>(defaultMoq ? String(defaultMoq) : "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit() {
    const n = Number(qty);
    if (!buyerName.trim()) return flash(t("quote.nameRequired"), "err");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim()))
      return flash(t("quote.emailRequired"), "err");
    if (!Number.isFinite(n) || n <= 0) return flash(t("quote.qtyRequired"), "err");

    const dto: CreateQuoteDto = {
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim(),
      incoterm,
      items: [{ productId, qty: n }],
    };
    setBusy(true);
    try {
      await api.createQuote(dto);
      flash(t("quote.submitted"));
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
          <p className="font-medium text-text">{t("quote.submittedTitle")}</p>
          <p className="mt-1 text-sm text-text-soft">
            {t("quote.submittedThanks", { name: buyerName, email: buyerEmail })}
          </p>
          <Button variant="secondary" size="sm" className="mt-4" onClick={() => setDone(false)}>
            {t("quote.again")}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <Toast toast={toast} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("quote.name")}>
          <Input
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
            placeholder={t("quote.namePlaceholder")}
          />
        </Field>
        <Field label={t("quote.email")}>
          <Input
            type="email"
            value={buyerEmail}
            onChange={(e) => setBuyerEmail(e.target.value)}
            placeholder="you@company.com"
          />
        </Field>
        <Field label={t("quote.incoterm")}>
          <Select value={incoterm} onChange={(e) => setIncoterm(e.target.value)}>
            {INCOTERMS.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("quote.qty")}>
          <Input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder={defaultMoq ? `MOQ ${defaultMoq}` : t("quote.qtyPlaceholder")}
          />
        </Field>
      </div>
      <Button className="mt-5" onClick={submit} loading={busy}>
        {t("quote.submit")}
      </Button>
    </>
  );
}
