"use client";
import { useLocale, useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  type Book,
  summary,
  reportRows,
  months,
  real,
  csv,
  download,
  monthName,
} from "@/lib/individual-book";
import type { Person } from "./profile-context";

export function Metrics({ values }: { values: ReturnType<typeof summary> }) {
  const t = useTranslations("Book");
  return (
    <Card>
      <dl className="grid grid-cols-2 gap-5 p-5 sm:grid-cols-3 xl:grid-cols-6">
        {(["income", "expense", "net", "outstanding", "payable", "taxes"] as const).map((key) => (
          <div key={key}>
            <dt className="text-xs text-text-3">
              {t(key === "income" ? "received" : key === "expense" ? "paid" : key)}
            </dt>
            <dd
              className={
                "mt-1 break-words text-lg font-medium tracking-tight tabular-nums " +
                (key === "net" ? (values.net < 0 ? "text-warn" : "text-accent") : "")
              }
            >
              {real(values[key])}
              {key === "taxes" && values.incomplete ? " *" : ""}
            </dd>
          </div>
        ))}
      </dl>
      {values.incomplete && <p className="px-5 pb-4 text-xs text-warn">* {t("partial")}</p>}
    </Card>
  );
}
export function CashChart({ period, book }: { period: string; book: Book }) {
  const t = useTranslations("Book"),
    locale = useLocale();
  const end = new Date(period + "-01T00:00:00Z");
  const series = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + i - 5, 1));
    const month = date.toISOString().slice(0, 7);
    return { month, ...summary(book, month) };
  });
  const max = Math.max(1, ...series.flatMap((r) => [r.income, r.expense]));
  return (
    <figure>
      <figcaption className="flex gap-4 text-xs text-text-3">
        <span>
          <span className="mr-1 inline-block size-2 rounded-sm bg-accent" />
          {t("received")}
        </span>
        <span>
          <span className="mr-1 inline-block size-2 rounded-sm bg-text-4" />
          {t("paid")}
        </span>
      </figcaption>
      <div className="mt-5 grid grid-cols-6 gap-2">
        {series.map((r) => {
          const label =
            r.month +
            " · " +
            t("received") +
            " " +
            real(r.income) +
            " · " +
            t("paid") +
            " " +
            real(r.expense);
          return (
            <div key={r.month} title={label} className="text-center">
              <span className="sr-only">{label}</span>
              <div className="flex h-28 items-end justify-center gap-1 border-b border-border">
                <div className="w-4 rounded-t bg-accent" style={{ height: (r.income / max) * 100 + "%" }} />
                <div className="w-4 rounded-t bg-text-4" style={{ height: (r.expense / max) * 100 + "%" }} />
              </div>
              <span className="mt-2 block text-xs text-text-3">{monthName(r.month, locale)}</span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
export function AnnualReport({ book, year, person }: { book: Book; year: string; person: Person }) {
  const t = useTranslations("Book"),
    locale = useLocale();
  const annual = summary(book, year);
  const data = months(year).map((m) => ({ month: m, ...summary(book, m) }));
  const keys = ["income", "expense", "net", "billed", "local", "ibs", "cbs"] as const;
  const headers = [
    t("received"),
    t("paid"),
    t("net"),
    t("billed"),
    person.issuerKind === "prpf" ? "ICMS" : "ISS",
    "IBS",
    "CBS",
  ];
  const prefix = [person.legalName, person.taxId, person.environment, person.issuerKind, year];
  function exportReport() {
    download(
      "notapf-" + person.taxId + "-" + person.environment + "-" + year + ".csv",
      csv([
        ["Titular", "CNPJ", "Ambiente", "Atividade", "Ano"],
        prefix,
        [t("reportHint")],
        [t("byDocument")],
        ...(annual.incomplete ? [[t("partial")]] : []),
        [],
        [t("period"), ...headers],
        ...[...data, { month: year, ...annual }].map((r) => [
          r.month,
          ...keys.map((k) => (r[k] / 100).toFixed(2).replace(".", ",")),
        ]),
        [],
        [
          "Pagamento",
          "Tipo",
          "Descrição",
          "Contato",
          "CPF/CNPJ",
          "Atividade",
          "Imóvel ou propriedade",
          "Competência",
          "Quantidade",
          "Unidade",
          "Valor (R$)",
          "Nota ou comprovante",
          "Observação",
        ],
        ...reportRows(book.records, year),
        [],
        ["ID", "Nota", "Data", "Destinatário", "Valor da nota", headers[4], "IBS", "CBS"],
        ...book.documents.map((d) => [
          d.id,
          d.number ?? "",
          d.date,
          d.name ?? "",
          ...[d.amount, d.local, d.ibs, d.cbs].map((v) => v?.replace(".", ",") ?? ""),
        ]),
      ]),
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium">
          {t("year")} {year} · {person.environment === "live" ? t("live") : t("test")}
        </h2>
        <Button variant="accent" onClick={exportReport}>
          <Download size={16} />
          {t("export")}
        </Button>
      </div>
      <Metrics values={annual} />
      <Card className="overflow-x-auto p-4">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className="text-xs text-text-3">
            <tr>
              {[t("period"), ...headers].map((label) => (
                <th key={label} className="p-3 font-medium first:text-left">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...data, { month: year, ...annual }].map((r) => (
              <tr key={r.month} className="border-t border-border last:font-semibold">
                <th scope="row" className="p-3 text-left font-medium capitalize">
                  {r.month === year ? year : monthName(r.month, locale)}
                </th>
                {keys.map((k) => (
                  <td key={k} className="p-3">
                    {real(r[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-sm leading-relaxed text-text-3">
        {t("byDocument")} {t("reportHint")}{" "}
        <a
          href="https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda"
          target="_blank"
          rel="noreferrer"
          className="text-accent"
        >
          {t("irpf")} ↗
        </a>
      </p>
    </div>
  );
}
