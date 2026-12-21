import { request, unwrap } from "./api";

export type Kind =
  | "contact"
  | "service"
  | "property"
  | "contract"
  | "farm"
  | "product"
  | "income"
  | "expense"
  | "task"
  | "tax"
  | "adjustment";
export type Details = {
  payer?: "pf" | "pj" | "foreign" | "excluded";
  collector?: "own" | "buyer";
  gross?: number;
  irrf?: number;
  retained?: number;
  operationOn?: string;
  rentExclusion?: number;
  deductible?: boolean;
  plan?: "standard" | "simple";
  regime?: "general" | "special" | "payroll";
  method?: "actual" | "limit";
  links?: string[];
  dependents?: number;
  loss?: number;
  deductions?: number;
  otherIncome?: number;
  annualPaid?: number;
  otherTax?: number;
  carry?: number;
  ruralBase?: number;
  otherBase?: number;
  pension?: number;
  alimony?: number;
  carnePaid?: number;
  inssPaid?: number;
  ruralPaid?: number;
  kind: Kind;
  name: string;
  note?: string;
  reference?: string;
  amount?: number;
  date?: string;
  end?: string;
  paidOn?: string;
  dueDay?: number;
  parentId?: string;
  contactId?: string;
  documentId?: string;
  period?: string;
  done?: boolean;
  quantity?: string;
  unit?: string;
};
export type Row = { id: string; version: number; details: Details };
export type FiscalNote = {
  id: string;
  number: string | null;
  date: string;
  name: string | null;
  amount: string;
  local: string | null;
  ibs: string | null;
  cbs: string | null;
};
export type Book = { records: Row[]; documents: FiscalNote[] };
const path = (id: string) => "/companies/" + encodeURIComponent(id) + "/individual-book";
export type TaxCalculation = {
  income: number;
  base: number;
  deduction: number;
  usesSimple: boolean;
  before: number;
  reduction: number;
  tax: number;
};
type Rural = { base: number; cp: number; rat: number; senar: number; total: number };
export type MonthlyTax = {
  period: string;
  service: number;
  rent: number;
  rural: number;
  cashExpenses: number;
  ruralExpenses: number;
  irrf: number;
  cl: TaxCalculation;
  book: number;
  excess: number;
  brought: number;
  carry: number;
  darf: number;
  paid: number;
  outstanding: number;
  unclassified: number;
  undated: number;
  unknownBuyer: number;
  excluded: number;
  incompatible: boolean;
  retained: number;
  inss: {
    base: number;
    companyBase: number;
    retained: number;
    own: number;
    complement: number;
    total: number;
  };
  own: Rural;
  buyer: Rural;
};
export type Assessment =
  | { supported: false; year: number }
  | {
      supported: true;
      year: number;
      configured: boolean;
      profiles: string[];
      months: MonthlyTax[];
      annual: TaxCalculation & {
        credits: number;
        balance: number;
        highIncome: boolean;
        actual: number;
        ruralResult: number;
        ruralIncome: number;
        book: number;
        irrf: number;
        carnePaid: number;
        excluded: number;
        unclassified: number;
      };
    };
export type Deadline = {
  date: string;
  kind: "carne" | "inss" | "rural" | "dirpf" | "quota";
  source: string;
  official: boolean;
};
export type Calendar = { items: Deadline[]; partial: boolean; checkedAt: string | null };
export type CenterNote = {
  id: string;
  key: string;
  number: string;
  date: string;
  name: string;
  cents: number;
  direction: "issued" | "received";
  identity: "cpf" | "cnpj";
  model: "NFS-e" | "NF-e";
  source: "emissa" | "adn" | "sefaz" | "simulation";
  payer?: "pf" | "pj";
  cancelled: boolean;
  summary?: boolean;
};
export type CenterData = {
  notes: CenterNote[];
  simulated: boolean;
  status: { source: "adn" | "sefaz"; last: string | null; failed: boolean }[];
};
export const bookApi = {
  notes: async (id: string, year: string, signal?: AbortSignal) =>
    unwrap(
      await request<{ data: CenterData }>(path(id) + "/notes?year=" + year, { signal, cache: "no-store" }),
    ),
  assessment: async (id: string, year: string, signal?: AbortSignal) =>
    unwrap(await request<{ data: Assessment }>(path(id) + "/assessment?year=" + year, { signal })),
  deadlines: async (id: string, period: string, signal?: AbortSignal) =>
    unwrap(await request<{ data: Calendar }>(path(id) + "/deadlines?period=" + period, { signal })),
  get: async (id: string, year: string, signal?: AbortSignal) =>
    unwrap(await request<{ data: Book }>(path(id) + "?year=" + year, { signal })),
  save: async (id: string, row: Row) =>
    unwrap(
      await request<{ data: Row }>(path(id) + "/" + encodeURIComponent(row.id), {
        method: "PUT",
        body: JSON.stringify({ version: row.version, details: row.details }),
      }),
    ),
  remove: async (id: string, row: Row) =>
    request(path(id) + "/" + encodeURIComponent(row.id) + "?version=" + row.version, { method: "DELETE" }),
};
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
export function toCents(value: string) {
  const [whole, fraction = ""] = value.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
}
export const real = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
export const displayDate = (date?: string) => date?.split("-").reverse().join("/") || "—";
export const months = (year: string) =>
  Array.from({ length: 12 }, (_, i) => year + "-" + String(i + 1).padStart(2, "0"));
export const monthName = (period: string, locale: string) =>
  new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en", { month: "short", timeZone: "UTC" })
    .format(new Date(period + "-01T00:00:00Z"))
    .replace(".", "");
export const inMonth = (d: Details, period: string) =>
  !!d.date && d.date.slice(0, 7) <= period && (!d.end || d.end.slice(0, 7) >= period);
export function rentFor(row: Row, month: string): Details {
  const d = row.details;
  const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
  const due = month + "-" + String(Math.min(last, d.dueDay!)).padStart(2, "0");
  const date = due < d.date! ? d.date! : d.end && due > d.end ? d.end : due;
  return {
    kind: "income",
    name: d.name,
    parentId: row.id,
    contactId: d.contactId,
    amount: d.amount,
    date,
    period: month,
  };
}
export function expectedRents(rows: Row[], period: string) {
  const launched = new Set(
    rows
      .filter((r) => r.details.kind === "income" && r.details.period === period)
      .map((r) => r.details.parentId),
  );
  return rows
    .filter((r) => r.details.kind === "contract" && inMonth(r.details, period) && !launched.has(r.id))
    .map((r) => rentFor(r, period));
}
export function summary(book: Book, period: string) {
  const totals = {
    income: 0,
    expense: 0,
    outstanding: 0,
    payable: 0,
    billed: 0,
    local: 0,
    ibs: 0,
    cbs: 0,
    count: 0,
    incomplete: false,
  };
  for (const { details: d } of book.records) {
    if (d.kind !== "income" && d.kind !== "expense") continue;
    if (d.paidOn?.startsWith(period)) totals[d.kind] += d.amount!;
    if (!d.paidOn && d.date?.startsWith(period))
      totals[d.kind === "income" ? "outstanding" : "payable"] += d.amount!;
  }
  for (const doc of book.documents) {
    if (!doc.date.startsWith(period)) continue;
    totals.billed += toCents(doc.amount);
    totals.count++;
    if (doc.ibs == null || doc.cbs == null) totals.incomplete = true;
    totals.local += toCents(doc.local ?? "0");
    totals.ibs += toCents(doc.ibs ?? "0");
    totals.cbs += toCents(doc.cbs ?? "0");
  }
  return { ...totals, net: totals.income - totals.expense, taxes: totals.local + totals.ibs + totals.cbs };
}
export function csv(rows: (string | number)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            const raw = String(value);
            const safe =
              typeof value === "string" && /^[\s]*[=+@-]/.test(raw) && !/^-\d+,\d{2}$/.test(raw)
                ? "'" + raw
                : raw;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(";"),
      )
      .join("\r\n")
  );
}
export function download(name: string, contents: string, type = "text/csv") {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents], { type: type + ";charset=utf-8" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function reportRows(records: Row[], year: string) {
  const lookup = new Map(records.map((r) => [r.id, r.details]));
  return records
    .filter(({ details: d }) => (d.kind === "expense" || d.kind === "income") && d.paidOn?.startsWith(year))
    .sort((a, b) => a.details.paidOn!.localeCompare(b.details.paidOn!))
    .map(({ details: d }) => {
      const parent = lookup.get(d.parentId ?? "");
      const asset = parent?.parentId ? lookup.get(parent.parentId) : undefined;
      const contact = lookup.get(d.contactId ?? parent?.contactId ?? "");
      return [
        d.paidOn!,
        d.kind === "income" ? "Receita" : "Despesa",
        d.name,
        contact?.name ?? "",
        contact?.reference ?? "",
        parent?.name ?? "",
        asset?.name ?? "",
        d.period ?? "",
        d.quantity ?? "",
        d.unit ?? "",
        (d.amount! / 100).toFixed(2).replace(".", ","),
        d.documentId ?? d.reference ?? "",
        d.note ?? "",
      ];
    });
}
