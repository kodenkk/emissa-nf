"use client";

import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { type Book, type Row, type Details, real, toCents, today, displayDate } from "@/lib/individual-book";
import type { IndividualKind } from "@/lib/issuer-kind";
import { PaymentFields } from "./tax-forms";

type Props = {
  row: Row;
  book: Book;
  profile: IndividualKind;
  period: string;
  busy: boolean;
  error: string;
  close: () => void;
  save: (row: Row, remove?: boolean) => void;
};
export function RecordEditor({ row, book, profile, period, busy, error, close, save }: Props) {
  const t = useTranslations("Book");
  const d = row.details,
    k = d.kind;
  const cash = k === "income" || k === "expense",
    contract = k === "contract";
  const [deleting, confirm] = useState(false);
  const [parentId, setParent] = useState(d.parentId ?? "");
  const [docId, setDoc] = useState(d.documentId ?? "");
  const [quantity, setQuantity] = useState(d.quantity ?? "");
  const [paid, setPaid] = useState(!!d.paidOn);
  const parent = book.records.find((r) => r.id === parentId)?.details;
  const allowed = contract
    ? ["property"]
    : k === "product"
      ? ["farm"]
      : ["property", "contract", "product", "farm", "service"];
  const contacts = book.records.filter((r) => r.details.kind === "contact");
  const parents = book.records.filter((r) => allowed.includes(r.details.kind));
  const document = book.documents.find((doc) => doc.id === docId);
  const documents = book.documents.filter(
    (doc) => !book.records.some((r) => r.details.documentId === doc.id && r.id !== row.id),
  );
  const date = period === today().slice(0, 7) ? today() : period + "-01";
  const input = (name: keyof Details, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>
      <span className="field-label">
        {t(label)}
        {props.required ? " *" : ""}
      </span>
      <input
        className="field w-full"
        name={name}
        maxLength={140}
        defaultValue={String(d[name] ?? "")}
        {...props}
      />
    </label>
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const details: Details = { kind: k, name: "" };
    data.forEach((value, key) => {
      const v = String(value).trim();
      if (!v) return;
      if (["amount", "gross", "rentExclusion", "retained", "irrf"].includes(key))
        Object.assign(details, { [key]: toCents(v) });
      else if (key === "deductible") details.deductible = true;
      else if (key === "dueDay") details.dueDay = Number(v);
      else if (key === "done") details.done = true;
      else Object.assign(details, { [key]: key === "reference" && k === "property" ? v.toUpperCase() : v });
    });
    if (docId) details.documentId = docId;
    save({ ...row, details });
  }
  return (
    <Modal
      open
      wide
      title={t(k)}
      onClose={() => {
        if (!busy) close();
      }}
    >
      {deleting ? (
        <div className="space-y-5">
          <p>{t("confirm", { name: d.name })}</p>
          <div className="flex justify-end gap-2">
            <Button disabled={busy} variant="ghost" onClick={() => confirm(false)}>
              {t("cancel")}
            </Button>
            <Button loading={busy} variant="danger" onClick={() => save(row, true)}>
              {t("remove")}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{input("name", "name", { required: true })}</div>
            {["contact", "service", "property", "product", "farm", "expense"].includes(k) &&
              input(
                "reference",
                "ref_" + k,
                k === "service"
                  ? { pattern: "[0-9]{6}" }
                  : k === "product"
                    ? { pattern: "[0-9]{8}" }
                    : k === "property"
                      ? { pattern: "[a-zA-Z0-9]{8}" }
                      : {},
              )}
            {(contract || cash || k === "product") && (
              <label>
                <span className="field-label">
                  {t(contract ? "property" : k === "product" ? "farm" : "related")}
                  {contract ? " *" : ""}
                </span>
                <select
                  className="field w-full"
                  required={contract}
                  name="parentId"
                  value={parentId}
                  onChange={(e) => setParent(e.target.value)}
                >
                  <option value="">—</option>
                  {parents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.details.name} · {t(r.details.kind)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(contract || cash) && (
              <label>
                <span className="field-label">
                  {t(contract ? "tenant" : "contact")}
                  {contract ? " *" : ""}
                </span>
                <select
                  className="field w-full"
                  key={parentId}
                  required={contract}
                  name="contactId"
                  defaultValue={parent?.contactId ?? d.contactId ?? ""}
                >
                  <option value="">—</option>
                  {contacts.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.details.name} {r.details.reference}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {contract && (!parents.length || !contacts.length) && (
              <p className="text-sm text-warn sm:col-span-2">{t("needContract")}</p>
            )}
            {k === "income" &&
              parent?.kind === "contract" &&
              input("period", "period", { type: "month", required: true, defaultValue: d.period ?? period })}
            {(k === "income" || (k === "expense" && !!d.documentId)) &&
              (d.documentId ? (
                <p className="text-sm text-text-2">
                  {t("linked")} · {document?.number ?? d.name}
                </p>
              ) : (
                !!documents.length && (
                  <label>
                    <span className="field-label">{t("attach")}</span>
                    <select className="field w-full" value={docId} onChange={(e) => setDoc(e.target.value)}>
                      <option value="">—</option>
                      {documents.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.number} · {doc.name} · {displayDate(doc.date)} · {real(toCents(doc.amount))}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              ))}
            {(cash || contract || k === "task") &&
              input("date", contract ? "start" : "due", {
                type: "date",
                required: true,
                min: "2000-01-01",
                max: "2099-12-31",
                defaultValue: d.date ?? date,
              })}
            {contract && (
              <>
                {input("end", "end", { type: "date", max: "2099-12-31" })}
                {input("dueDay", "day", { type: "number", min: 1, max: 31, required: true })}
              </>
            )}
            {profile === "prpf" &&
              k === "income" &&
              input("quantity", "quantity", {
                type: "number",
                min: 0.0001,
                step: 0.0001,
                onChange: (e) => setQuantity(e.target.value),
              })}
            {(k === "product" || (profile === "prpf" && k === "income")) && (
              <div key={parentId + "unit"}>
                {input("unit", "unit", {
                  maxLength: 6,
                  required: !!quantity,
                  defaultValue: d.unit ?? parent?.unit,
                })}
              </div>
            )}
            {(cash || contract || ["service", "product", "task"].includes(k)) && (
              <div key={docId}>
                {input("amount", contract ? "monthly" : k === "product" ? "price" : "amount", {
                  required: cash || contract,
                  type: "number",
                  step: 0.01,
                  min: 0.01,
                  max: 999999999999.99,
                  readOnly: !!docId,
                  defaultValue: document ? document.amount : d.amount ? (d.amount / 100).toFixed(2) : "",
                })}
                {k === "income" &&
                  !docId &&
                  parent?.kind === "product" &&
                  parent.amount &&
                  Number(quantity) > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        const field = e.currentTarget.form?.elements.namedItem("amount") as HTMLInputElement;
                        field.value = (Math.round(parent.amount! * Number(quantity)) / 100).toFixed(2);
                      }}
                    >
                      {t("usePrice")} · {real(Math.round(parent.amount * Number(quantity)))}
                    </Button>
                  )}
              </div>
            )}
            {cash && (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
                  {t(k === "income" ? "received" : "paid")}
                </label>
                {paid &&
                  input("paidOn", "paidOn", {
                    type: "date",
                    required: true,
                    max: today(),
                    defaultValue: d.paidOn ?? today(),
                  })}
              </>
            )}
            {cash && <PaymentFields details={d} profile={profile} />}
            {k === "task" && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="done" defaultChecked={d.done} />
                {t("done")}
              </label>
            )}
            <div className="sm:col-span-2">{input("note", "note", { maxLength: 500 })}</div>
            <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
              {row.version > 0 && (
                <Button className="mr-auto" variant="ghost" onClick={() => confirm(true)}>
                  {t("remove")}
                </Button>
              )}
              <Button variant="secondary" onClick={close}>
                {t("cancel")}
              </Button>
              <Button type="submit" loading={busy} variant="accent">
                {t("save")}
              </Button>
            </div>
          </fieldset>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
