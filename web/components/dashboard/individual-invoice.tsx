"use client";

import { useState, useRef, type FormEvent, type InputHTMLAttributes } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { invoices } from "@/lib/api";
import { calculateNfeTaxes, createNfe, type NfeCreateInput } from "@/lib/nfe";
import type { Company, CreateInvoiceInput } from "@/lib/types";
import { useApiErrorText } from "@/lib/use-api-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Preview = {
  city?: string;
  state?: string;
  base: string;
  local?: string;
  cbs: string;
  total: string;
  key: string;
  document: { kind: "nfe"; input: NfeCreateInput } | { kind: "nfse"; input: CreateInvoiceInput };
};

export function IndividualInvoice({ company, defaults }: { company: Company; defaults?: Record<string,string> }) {
  const t = useTranslations("Individual.invoice");
  const locale = useLocale();
  const apiError = useApiErrorText();
  const rural = company.issuerKind === "prpf";
  const rental = company.issuerKind === "pfae_rental";
  const [residential, setResidential] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState("");
  const pending = useRef(false);
  const currency = new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en", {
    style: "currency",
    currency: "BRL",
  });
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || accepted) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (preview) {
        const { document, key } = preview;
        const response =
          document.kind === "nfe"
            ? await createNfe(document.input, key)
            : await invoices.create(document.input, key);
        setAccepted((rural ? "/app/nfe/" : "/app/invoices/") + response.id);
        return;
      }
      const customer = {
        name: read("customer"),
        taxId: read("document"),
        address: {
          zip: read("zip"),
          street: read("street"),
          number: read("number"),
          district: read("district"),
          cityCode: read("cityCode"),
          city: read("city"),
          state: read("state").toUpperCase(),
        },
      };
      const companyId = company.id;
      const key = crypto.randomUUID();
      if (rural) {
        const items = [
          {
            code: read("sku"),
            description: read("description"),
            unit: read("unit"),
            quantity: Number(read("quantity")),
            unitPrice: Number(read("price")),
            ncm: read("ncm"),
            cfop: "5101",
            tax: { regularIndividual: true, classCode: read("classCode"), icmsRate: Number(read("icms")) },
          },
        ];
        const ie = read("ie");
        if (customer.address.state !== company.address?.state?.toUpperCase()) throw new Error(t("sameState"));
        const result = await calculateNfeTaxes({ type: "nfe", companyId, items });
        const tax = result.totals.ibsCbs;
        if (
          !tax ||
          !["base", "icms", "cbs", "ibsState", "ibsCity", "vNFTot"].every((k) => typeof tax[k] === "string")
        )
          throw new Error(t("incomplete"));
        const input: NfeCreateInput = {
          companyId,
          items,
          natOp: "Venda de produção do estabelecimento",
          recipient: { ...customer, indIeDest: ie ? 1 : 9, ...(ie ? { stateRegistration: ie } : {}) },
          payments: [{ tPag: read("payment"), amount: Number(tax.vNFTot) }],
          sendEmail: false,
        };
        setPreview({
          key,
          document: { kind: "nfe", input },
          base: String(tax.base),
          local: String(tax.icms),
          cbs: String(tax.cbs),
          city: String(tax.ibsCity),
          state: String(tax.ibsState),
          total: String(tax.vNFTot),
        });
      } else {
        const classCode = rental ? "200027" : read("classCode");
        const input: CreateInvoiceInput = {
          companyId,
          customer,
          amount: Number(read("price")),
          competenceDate: read("date"),
          email: false,
          service: {
            description: read("description"),
            code: rental ? "990301" : read("service"),
            municipalityCode: rental ? read("municipality") : company.municipalityCode,
            fiscal: {
              regularIndividual: true,
              classCode,
              cst: classCode.slice(0, 3),
              operationIndicator: rental ? "020101" : read("indicator"),
              nbsCode: rental ? (residential ? "110021000" : "110022000") : read("nbs"),
              ...(rental
                ? {
                    propertyCib: read("cib").toUpperCase(),
                    ...(residential ? { socialDeduction: Number(read("social")) } : {}),
                  }
                : { issRate: Number(read("iss")) }),
            },
          },
        };
        const result = await invoices.calculate(input);
        const { iss, cbs, ibsState, ibsCity } = result.taxes;
        if (
          result.status !== "ready" ||
          !cbs ||
          !ibsCity ||
          !ibsState ||
          (!rental && !iss) ||
          !result.netReceivableAmount
        )
          throw new Error(result.blocking?.message || t("incomplete"));
        setPreview({
          key,
          document: { kind: "nfse", input },
          base: cbs.base,
          local: iss?.amount,
          cbs: cbs.amount,
          city: ibsCity.amount,
          state: ibsState.amount,
          total: result.netReceivableAmount,
        });
      }
    } catch (cause) {
      setError(apiError(cause, cause instanceof Error ? cause.message : t("failed")));
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  const field = (name: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="field-label">{t(name)}</span>
      <input required className="field w-full" name={name} {...props} defaultValue={defaults?.[name] ?? props.defaultValue} />
    </label>
  );
  const digits = (length: number) => ({
    inputMode: "numeric" as const,
    pattern: "[0-9]{" + length + "}",
    maxLength: length,
  });
  const money = { type: "number", step: "0.01", min: "0.01" };
  const group = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
  const test = company.environment === "test";
  return (
    <Card id="emitir" className="scroll-mt-24 space-y-5 p-5">
      <div>
        <p className="eyebrow">
          {rural ? "NF-e · 55" : "NFS-e"} · {test ? t("test") : t("live")}
        </p>
        <h2 className="mt-2 text-xl font-medium">{t(rural ? "sale" : rental ? "rent" : "work")}</h2>
        <p className="mt-2 text-sm text-text-2">
          {t(rural ? "ruralHint" : rental ? "rentalHint" : "servicesHint")}
        </p>
      </div>
      {accepted ? (
        <div role="status" className="space-y-3">
          <p>{t("queued")}</p>
          <Link className="btn btn-accent" href={accepted}>
            {t("track")}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <fieldset disabled={busy || !!preview} className="min-w-0 space-y-5">
            <div className={group}>
              {field("description", { maxLength: rural ? 120 : 1000, minLength: 3 })}
              {field("price", money)}
              {rural ? (
                <>
                  {field("quantity", { ...money, step: "0.0001", min: "0.0001" })}
                  {field("unit", { maxLength: 6 })}
                  {field("sku", { maxLength: 60 })}
                  {field("ncm", digits(8))}
                  {field("icms", { ...money, max: "99.99" })}
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">{t("payment")}</span>
                    <select required name="payment" defaultValue="" className="field">
                      <option value="" disabled>
                        {t("choose")}
                      </option>
                      <option value="01">{t("cash")}</option>
                      <option value="17">Pix</option>
                      <option value="18">{t("transfer")}</option>
                    </select>
                  </label>
                </>
              ) : (
                field("date", { type: "date", defaultValue: today, max: today, min: "2026-01-01" })
              )}
              {rental ? (
                <>
                  {field("cib", { pattern: "[a-zA-Z0-9]{8}", maxLength: 8 })}
                  {field("municipality", digits(7))}
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">{t("use")}</span>
                    <select
                      required
                      defaultValue=""
                      className="field"
                      onChange={(e) => setResidential(e.target.value === "home")}
                    >
                      <option value="" disabled>
                        {t("choose")}
                      </option>
                      <option value="home">{t("home")}</option>
                      <option value="other">{t("other")}</option>
                    </select>
                  </label>
                  {residential && field("social", { ...money, min: 0 })}
                </>
              ) : (
                <>
                  {!rural && (
                    <>
                      {field("service", { ...digits(6), defaultValue: company.defaultServiceCode })}
                      {field("nbs", digits(9))}
                      {field("indicator", digits(6))}
                      {field("iss", { ...money, min: 2, max: 5 })}
                    </>
                  )}
                  <label className="flex flex-col gap-1.5">
                    <span className="field-label">cClassTrib</span>
                    <select required className="field" name="classCode" defaultValue="">
                      <option value="" disabled>
                        {t("choose")}
                      </option>
                      <option value="000001">000001 · {t("full")}</option>
                      {rural ? (
                        <option value="200036">200036 · {t("produce")}</option>
                      ) : (
                        <>
                          <option value="200052">200052 · {t("intellectual")}</option>
                          <option value="200056">200056 · {t("autonomous")}</option>
                        </>
                      )}
                    </select>
                  </label>
                </>
              )}
            </div>
            <h3 className="border-t border-border pt-4 font-medium">{t("recipient")}</h3>
            <div className={group}>
              {field("customer", { minLength: 2, maxLength: 60 })}
              {field("document", { pattern: "[0-9]{11}|[A-Za-z0-9]{12}[0-9]{2}" })}
              {rural && field("ie", { required: false, maxLength: 14 })}
              {field("zip", digits(8))}
              {field("street")}
              {field("number")}
              {field("district")}
              {field("city")}
              {field("state", { pattern: "[a-zA-Z]{2}", maxLength: 2 })}
              {field("cityCode", digits(7))}
            </div>
            <label className="flex items-start gap-2 text-sm text-text-2">
              <input type="checkbox" required className="mt-1" />
              {t("confirm")}
            </label>
          </fieldset>
          {preview && (
            <div className="space-y-3 rounded-xl border border-border-strong bg-bg p-4" aria-live="polite">
              <h3 className="font-medium">{t("preview")}</h3>
              <dl className={group}>
                {[
                  [t("base"), preview.base],
                  [rural ? "ICMS" : "ISS", preview.local],
                  ["IBS · UF", preview.state],
                  ["IBS · " + t("town"), preview.city],
                  ["CBS", preview.cbs],
                  [t("total"), preview.total],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-sm text-text-3">{label}</dt>
                    <dd className="font-mono tabular-nums">
                      {value == null ? t("na") : currency.format(Number(value))}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-text-2">{t("estimate")}</p>
              <p className="text-sm font-medium">{test ? t("testHint") : t("liveHint")}</p>
            </div>
          )}
          {error && (
            <p role="alert" className="banner banner-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {preview && (
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPreview(null);
                  setError("");
                }}
              >
                {t("edit")}
              </Button>
            )}
            <Button type="submit" loading={busy} variant="accent">
              {preview ? t(test ? "sendTest" : "send") : t("calculate")}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
