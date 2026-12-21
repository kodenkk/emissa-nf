"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Plus, ArrowUpRight, FilePlus2, Pencil } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  bookApi,
  expectedRents,
  summary,
  real,
  displayDate,
  today,
  inMonth,
  toCents,
  type Book,
  type Details,
  type Kind,
  type Row,
} from "@/lib/individual-book";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { IndividualInvoice } from "@/components/dashboard/individual-invoice";
import { FiscalAgenda } from "./fiscal-agenda";
import { InvoiceCenter } from "./invoice-center";
import { SettlementPanel } from "./settlement-panel";
import { TaxPanel } from "./tax-panel";
import { TaxEditor } from "./tax-forms";
import { RecordEditor } from "./record-editor";
import { AnnualReport, CashChart, Metrics } from "./reports";
import type { Person } from "./profile-context";

type Props = { person: Person; section: string; period: string; book: Book; setBook: (book: Book) => void };
const link = "inline-flex items-center gap-1 text-sm text-accent hover:underline";
const base = "/app/pessoa/";
const agenda = "https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria";

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}
export function Workspace({ person, section, period, book, setBook }: Props) {
  const { can } = useAuth();
  const t = useTranslations("Book"),
    ti = useTranslations("Individual");
  const kind = person.issuerKind,
    rural = kind === "prpf",
    rent = kind === "pfae_rental";
  const manage = can("nfse.companies.manage"),
    issue = can(rural ? "nfe.documents.issue" : "nfse.invoices.issue");
  const [day, selectDay] = useState("");
  const [draft, edit] = useState<Row>();
  const [defaults, invoice] = useState<Record<string, string>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, search] = useState("");
  const rows = book.records;
  const configure = (k: "tax" | "adjustment") => {
    const scope = k === "tax" ? period.slice(0, 4) : period;
    edit(
      rows.find((r) => r.details.kind === k && r.details.period === scope) ?? {
        id: crypto.randomUUID(),
        version: 0,
        details: { kind: k, name: k, period: scope },
      },
    );
  };
  const byId = new Map(rows.map((r) => [r.id, r.details]));
  const lookup = (id?: string) => byId.get(id ?? "");
  const of = (k: Kind) => rows.filter((r) => r.details.kind === k);
  const now = today(),
    total = summary(book, period);
  const rents = rent ? expectedRents(rows, period) : [];
  const ordered = rows
    .filter(({ details: d }) => ["income", "expense", "task"].includes(d.kind))
    .sort((a, b) => a.details.date!.localeCompare(b.details.date!));
  const due = ordered.filter(({ details: d }) => d.date?.startsWith(period));
  const previous = ordered.filter(
    ({ details: d }) => !d.done && !d.paidOn && d.date! < period + "-01" && d.date! < now,
  );
  const open = [...previous, ...due.filter(({ details: d }) => !d.done && !d.paidOn)];
  const cash = ordered.filter(
    ({ details: d }) =>
      d.kind !== "task" &&
      (d.date?.startsWith(period) || d.paidOn?.startsWith(period) || d.period === period),
  );
  const incomes = cash.filter((r) => r.details.kind === "income");
  const docs = book.documents.filter((doc) => doc.date.startsWith(period));
  const contacts = rural ? "buyers" : rent ? "tenants" : "clients";
  const main = rural ? "product" : rent ? "contract" : "service";
  const first = rural ? "farm" : rent ? "property" : "service";
  const empty = <p className="py-3 text-sm text-text-3">{t("empty")}</p>;
  const create = (k: Kind, data: Partial<Details> = {}) =>
    edit({
      id: crypto.randomUUID(),
      version: 0,
      details: { kind: k, name: "", ...(k === "task" && day ? { date: day } : {}), ...data },
    });
  const add = (k: Kind, label = k as string) =>
    manage && (
      <Button size="sm" variant="secondary" onClick={() => create(k)}>
        <Plus size={14} />
        {t(label)}
      </Button>
    );
  const close = () => {
    setError("");
    edit(undefined);
  };
  async function save(row: Row, remove = false) {
    setBusy(true);
    setError("");
    try {
      const rest = rows.filter((r) => r.id !== row.id);
      if (remove) {
        await bookApi.remove(person.id, row);
        setBook({ ...book, records: rest });
      } else {
        const saved = await bookApi.save(person.id, row);
        setBook({ ...book, records: [saved, ...rest] });
      }
      close();
    } catch (e) {
      const status = (e as { status?: number })?.status;
      setError(t(status === 409 ? "conflict" : status === 400 ? "invalid" : "saveError"));
    } finally {
      setBusy(false);
    }
  }
  function prepare(d: Details) {
    const source = d.kind === "income" ? lookup(d.parentId) : d;
    const contact = d.kind === "contact" ? d : lookup(d.contactId ?? source?.contactId);
    const property = source?.kind === "property" ? source : lookup(source?.parentId);
    const values: Record<string, string> = {};
    if (contact) {
      values.customer = contact.name;
      if (contact.reference) values.document = contact.reference;
    }
    if (d.kind !== "contact") values.description = d.name;
    if (source?.kind === "service" && source.reference) values.service = source.reference;
    if (rent && property?.reference) values.cib = property.reference;
    if (rural) {
      if (source?.reference && source.kind === "product") values.ncm = source.reference;
      values.quantity = d.quantity ?? "1";
      values.unit = d.unit ?? source?.unit ?? "";
    }
    const price = rural ? (source?.kind === "product" ? source.amount : undefined) : d.amount;
    if (price) values.price = (price / 100).toFixed(2);
    invoice(values);
  }
  function list(items: Row[]) {
    if (!items.length) return empty;
    return (
      <ul className="divide-y divide-border">
        {items.map((row) => {
          const d = row.details,
            k = d.kind;
          const parent = lookup(d.parentId),
            contact = lookup(d.contactId ?? parent?.contactId);
          const settled = d.done || d.paidOn;
          const late = !settled && d.date && d.date < now && k !== "contract";
          const details = [
            d.reference,
            parent?.name,
            contact?.name,
            d.quantity || d.unit ? [d.quantity, d.unit].join(" ") : "",
            d.period,
            d.documentId ? t("linked") : "",
            d.note,
          ];
          if (k === "contract")
            details.push(displayDate(d.date) + " – " + displayDate(d.end), t("dueOn", { day: d.dueDay! }));
          else if (d.date)
            details.push(
              t("due") + " " + displayDate(d.date),
              d.done
                ? t("done")
                : d.paidOn
                  ? t(d.kind === "income" ? "received" : "paid") + " " + displayDate(d.paidOn)
                  : t(late ? "late" : "pending"),
            );
          if (k === "contact")
            details.push(
              t("received") +
                " " +
                real(
                  incomes.reduce(
                    (a, r) =>
                      a +
                      (r.details.paidOn?.startsWith(period) &&
                      (r.details.contactId ?? lookup(r.details.parentId)?.contactId) === row.id
                        ? r.details.amount!
                        : 0),
                    0,
                  ),
                ),
            );
          return (
            <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm">
              <div className="min-w-0 flex-[1_1_180px] break-words">
                <p className="font-medium">{d.name}</p>
                <p className={late ? "mt-1 text-xs text-warn" : "mt-1 text-xs leading-relaxed text-text-3"}>
                  {[t(k), ...details].filter(Boolean).join(" · ")}
                </p>
              </div>
              {d.amount && (
                <span className="font-medium tabular-nums">
                  {k === "expense" ? "− " : ""}
                  {real(d.amount)}
                </span>
              )}
              <div className="flex flex-wrap items-center gap-1">
                {manage && k === main && !rent && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      create("income", {
                        name: d.name,
                        parentId: row.id,
                        amount: d.amount,
                        ...(rural ? { unit: d.unit, quantity: "1" } : {}),
                      })
                    }
                  >
                    {t(rural ? "sale" : "charge")}
                  </Button>
                )}
                {issue && [main, "contact", "income"].includes(k) && !d.documentId && (
                  <Button size="sm" variant="ghost" onClick={() => prepare(d)}>
                    {t("issue")}
                  </Button>
                )}
                {manage && !settled && ["income", "expense", "task"].includes(k) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      edit({ ...row, details: k === "task" ? { ...d, done: true } : { ...d, paidOn: now } })
                    }
                  >
                    {t(k === "task" ? "complete" : "settle")}
                  </Button>
                )}
                {manage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("edit") + " " + d.name}
                    onClick={() => edit(row)}
                  >
                    <Pencil size={15} />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );
  }
  const upcoming = rents.length > 0 && (
    <Panel title={t("rents")}>
      <p className="mb-2 text-xs text-text-3">{t("rentHint")}</p>
      {rents.map((d) => (
        <div
          key={d.parentId}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 text-sm"
        >
          <span>
            {d.name} · {lookup(d.contactId)?.name} · {displayDate(d.date)}
          </span>
          <strong className="ml-auto tabular-nums">{real(d.amount!)}</strong>
          {manage && (
            <Button size="sm" variant="secondary" onClick={() => create("income", d)}>
              {t("charge")}
            </Button>
          )}
        </div>
      ))}
    </Panel>
  );
  const actions = (
    <div className="flex flex-wrap gap-2">
      {issue && (
        <Button variant="accent" size="sm" onClick={() => invoice({})}>
          <FilePlus2 size={16} />
          {ti("issue")} {rural ? "NF-e" : "NFS-e"}
        </Button>
      )}
      {add("income", rural ? "sale" : "income")}
      {add("expense")}
    </div>
  );
  const go = (to: string, label: string) => (
    <Link className={link} href={base + to}>
      {t(label)}
      <ArrowUpRight size={15} />
    </Link>
  );
  const stats = rent
    ? [
        [t("properties"), of("property").length],
        [t("active"), of("contract").filter((r) => inMonth(r.details, period)).length],
        [t("rents"), real(rents.reduce((a, r) => a + r.amount!, 0))],
      ]
    : rural
      ? [
          [t("farms"), of("farm").length],
          [t("products"), of("product").length],
          [t("sales"), incomes.length],
        ]
      : [
          [t("services"), of("service").length],
          [t("clients"), of("contact").length],
          [t("jobs"), incomes.length],
        ];
  const searchBox = (
    <input
      className="field w-full sm:max-w-sm"
      type="search"
      value={filter}
      placeholder={t("search")}
      aria-label={t("search")}
      onChange={(e) => search(e.target.value)}
    />
  );
  const matches = (r: Row) =>
    [
      r.details.name,
      r.details.reference,
      r.details.note,
      lookup(r.details.contactId)?.name,
      lookup(r.details.parentId)?.name,
    ]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase());
  return (
    <div className="space-y-4">
      {section === "notas" && (
        <InvoiceCenter person={person} rows={rows} period={period} manage={manage} edit={edit} />
      )}
      {section === "inicio" && (
        <>
          {actions}
          <Metrics values={total} />
          <TaxPanel
            compact
            person={person}
            rows={rows}
            period={period}
            configure={manage ? configure : undefined}
          />
          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <Panel title={t("cashFlow")} action={go("financeiro", "finance")}>
              <CashChart period={period} book={book} />
            </Panel>
            <Panel title={t(kind)} action={go("atividade", "manage")}>
              <dl className="divide-y divide-border">
                {stats.map(([label, value]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                    <dt className="text-text-3">{label}</dt>
                    <dd className="font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                {add(first)}
                {add("contact")}
              </div>
            </Panel>
          </div>
          {upcoming}
          <Panel title={t("open")} action={go("agenda", "agenda")}>
            {list(open.slice(0, 5))}
          </Panel>
        </>
      )}
      {section === "atividade" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {searchBox}
            {go("contatos", contacts)}
          </div>
          <Panel
            title={t(first === "service" ? "services" : rural ? "farms" : "properties")}
            action={add(first)}
          >
            {list(of(first).filter(matches))}
          </Panel>
          {(rent || rural) && (
            <Panel title={t(rent ? "contracts" : "products")} action={add(main)}>
              {list(of(main).filter(matches))}
            </Panel>
          )}
          {upcoming}
          <Panel
            title={t(rural ? "sales" : rent ? "rentRoll" : "jobs")}
            action={add("income", rural ? "sale" : "income")}
          >
            {list(incomes.filter(matches))}
          </Panel>
        </>
      )}
      {section === "contatos" && (
        <Panel title={t(contacts)} action={add("contact")}>
          {searchBox}
          {list(of("contact").filter(matches))}
        </Panel>
      )}
      {section === "financeiro" && (
        <>
          {actions}
          <Metrics values={total} />
          <Panel title={t("movement")} action={searchBox}>
            <p className="pb-2 text-sm text-text-3">{t("movementHint")}</p>
            {list(cash.filter(matches))}
          </Panel>
          {upcoming}
          <Panel
            title={t("authorized") + " · " + total.count}
            action={
              <Link className={link} href={rural ? "/app/nfe" : "/app/invoices"}>
                {t("all")} ↗
              </Link>
            }
          >
            <p className="mb-4 text-sm text-text-3">{t("byDocument")}</p>
            <dl className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
              {[
                [t("billed"), total.billed],
                [rural ? "ICMS" : "ISS", total.local],
                ["IBS", total.ibs],
                ["CBS", total.cbs],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-xs text-text-3">{name}</dt>
                  <dd className="mt-1 tabular-nums">{real(Number(value))}</dd>
                </div>
              ))}
            </dl>
            {total.incomplete && <p className="text-sm text-warn">{t("partial")}</p>}
            {docs.length
              ? docs.map((doc) => {
                  const linked = rows.find((r) => r.details.documentId === doc.id);
                  return (
                    <div
                      className="flex flex-wrap items-center gap-3 border-t border-border py-3 text-sm"
                      key={doc.id}
                    >
                      <Link className={link} href={(rural ? "/app/nfe/" : "/app/invoices/") + doc.id}>
                        {doc.number} · {doc.name || displayDate(doc.date)} ↗
                      </Link>
                      <span className="ml-auto">{real(toCents(doc.amount))}</span>
                      {linked ? (
                        <span className="text-text-3">
                          {t(linked.details.paidOn ? "received" : "linked")}
                        </span>
                      ) : (
                        manage && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              create("income", {
                                documentId: doc.id,
                                name:
                                  [doc.number, doc.name].filter(Boolean).join(" · ").slice(0, 140) ||
                                  t("income"),
                                date: doc.date,
                                amount: toCents(doc.amount),
                              })
                            }
                          >
                            {t("charge")}
                          </Button>
                        )
                      )}
                    </div>
                  );
                })
              : empty}
          </Panel>
        </>
      )}
      {section === "agenda" && (
        <>
          <Panel title={t("calendar")} action={add("task")}>
            <p className="mb-3 text-sm text-text-3">
              {t("agendaHint")}{" "}
              <a className={link} href={agenda} target="_blank" rel="noreferrer">
                {t("official")} ↗
              </a>
            </p>
            {manage && (
              <div className="flex flex-wrap gap-2">
                {["review_" + kind, "reviewTax", "reviewIR"].map((key) => (
                  <Button
                    key={key}
                    variant="secondary"
                    size="sm"
                    onClick={() => create("task", { name: t(key) })}
                  >
                    <Plus size={14} />
                    {t(key)}
                  </Button>
                ))}
              </div>
            )}
          </Panel>
          {upcoming}
          {!!previous.length && <Panel title={t("overdue")}>{list(previous)}</Panel>}
          <div className="grid gap-4 xl:grid-cols-[minmax(340px,0.85fr)_1.15fr]">
            <Panel
              title={t("monthDue")}
              action={
                day && (
                  <Button size="sm" variant="ghost" onClick={() => selectDay("")}>
                    {t("showMonth")}
                  </Button>
                )
              }
            >
              <FiscalAgenda
                person={person}
                rows={rows}
                period={period}
                items={due}
                selected={day}
                select={selectDay}
              />
            </Panel>
            <Panel title={day ? displayDate(day) : t("dueList")} action={day && add("task")}>
              {list(day ? due.filter((row) => row.details.date === day) : due)}
            </Panel>
          </div>
        </>
      )}
      {section === "irpf" && (
        <>
          <TaxPanel person={person} rows={rows} period={period} configure={manage ? configure : undefined} />
          <SettlementPanel person={person} period={period} rows={rows} manage={manage} />
          <AnnualReport book={book} person={person} year={period.slice(0, 4)} />
        </>
      )}
      {draft &&
        (draft.details.kind === "tax" || draft.details.kind === "adjustment" ? (
          <TaxEditor {...{ person, rows, close, save, busy, error }} row={draft} />
        ) : (
          <RecordEditor {...{ book, period, close, save, busy, error }} row={draft} profile={kind} />
        ))}
      {defaults && (
        <Modal open wide title={ti("issue")} onClose={() => invoice(undefined)}>
          <IndividualInvoice company={person} defaults={defaults} />
        </Modal>
      )}
    </div>
  );
}
