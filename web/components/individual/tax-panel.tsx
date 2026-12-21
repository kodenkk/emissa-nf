"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Download, Settings2 } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  bookApi,
  csv,
  download,
  real,
  type Assessment,
  type Row,
  type TaxCalculation,
} from "@/lib/individual-book";
import type { Person } from "./profile-context";

export function useAssessment(id: string, year: string, rows: Row[]) {
  const [answer, setAnswer] = useState<{ rows: Row[]; id: string; year: string; value: Assessment | null }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const refresh = () => retry((n) => n + 1);
    bookApi
      .assessment(id, year, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) setAnswer({ rows, id, year, value });
      })
      .catch(() => {
        if (!abort.signal.aborted) setAnswer({ rows, id, year, value: null });
      });
    window.addEventListener("focus", refresh);
    return () => {
      abort.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [rows, id, year, attempt]);
  return {
    result: answer?.rows === rows && answer.id === id && answer.year === year ? answer.value : undefined,
    refresh: () => retry((n) => n + 1),
  };
}
type Props = {
  person: Person;
  period: string;
  rows: Row[];
  configure?: (kind: "tax" | "adjustment") => void;
  compact?: boolean;
};
function Values({ items }: { items: [string, number][] }) {
  return (
    <dl className="space-y-2 text-sm">
      {items.map(([name, amount]) => (
        <div key={name} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
          <dt className="text-text-3">{name}</dt>
          <dd className="ml-auto font-medium tabular-nums">{real(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
function Breakdown({ calc }: { calc: TaxCalculation }) {
  const t = useTranslations("Fiscal");
  return (
    <Values
      items={[
        [t("income"), calc.income],
        [t(calc.usesSimple ? "simplified" : "legal"), calc.deduction],
        [t("base"), calc.base],
        [t("before"), calc.before],
        [t("reduction"), calc.reduction],
        [t("taxDue"), calc.tax],
      ]}
    />
  );
}
function Line({ title, value, children }: { title: string; value: string; children: ReactNode }) {
  return (
    <details className="group py-3">
      <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
        <span className="text-accent transition-transform group-open:rotate-90">›</span>
        <span>{title}</span>
        <span className="ml-auto font-medium tabular-nums">{value}</span>
      </summary>
      <div className="mt-4 space-y-3 rounded-lg bg-bg p-4">{children}</div>
    </details>
  );
}
export function TaxPanel({ person, period, rows, configure, compact }: Props) {
  const t = useTranslations("Fiscal");
  const year = period.slice(0, 4);
  const { result, refresh } = useAssessment(person.id, year, rows);
  const config = rows.find((row) => row.details.kind === "tax" && row.details.period === year)?.details;
  const actions = configure && year === "2026" && (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => configure("tax")}>
        <Settings2 size={14} />
        {t("tax")}
      </Button>
      {!compact && (
        <Button size="sm" variant="secondary" onClick={() => configure("adjustment")}>
          {t("adjustment")}
        </Button>
      )}
    </div>
  );
  if (!result)
    return (
      <Card className="space-y-2 p-4 text-sm text-text-3" role="status">
        {result === null ? (
          <>
            <p>{t("failed")}</p>
            <Button size="sm" onClick={refresh}>
              {t("retry")}
            </Button>
            {actions}
          </>
        ) : (
          t("loading")
        )}
      </Card>
    );
  if (!result.supported) return <Card className="p-4 text-sm text-warn">{t("unsupported", { year })}</Card>;
  const { profiles, annual: a, months } = result;
  const m = months[Number(period.slice(-2)) - 1];
  const service = profiles.includes("pfae_services"),
    rural = profiles.includes("prpf"),
    carne = service || profiles.includes("pfae_rental") || !!m.brought;
  const incomplete = !!(m.unclassified || m.incompatible);
  const notes = [
    !result.configured && t("defaults"),
    !!a.unclassified && t("unknown", { count: a.unclassified }),
    !!a.excluded && t("excludedHint", { count: a.excluded }),
    !!m.undated && t("missingDate"),
    !!m.unknownBuyer && t("missingBuyer"),
    m.incompatible && t("incompatible"),
    a.highIncome && t("minimum"),
    m.paid > m.darf && t("overpayment"),
  ].filter((n): n is string => typeof n === "string");
  function exportTax() {
    const money = (n: number) => (n / 100).toFixed(2).replace(".", ",");
    download(
      "apuracao-" + person.taxId + "-" + person.environment + "-" + year + ".csv",
      csv([
        [t("title"), person.taxId, person.environment, year, ...(config?.links ?? [])],
        [t("notice")],
        ...notes.map((n) => [n]),
        [
          t("period"),
          t("income"),
          t("base"),
          t("carne"),
          t("darf"),
          t("paid"),
          t("inss"),
          t("retention"),
          t("complement"),
          t("rural"),
          t("buyer"),
          t("pending"),
        ],
        ...months.map((r) => [
          r.period,
          ...[
            r.cl.income,
            r.cl.base,
            r.cl.tax,
            r.darf,
            r.paid,
            r.inss.own,
            r.inss.retained,
            r.inss.complement,
            r.own.total,
            r.buyer.total,
          ].map(money),
          r.unclassified + r.unknownBuyer + r.undated + Number(r.incompatible),
        ]),
        [],
        [t("year"), t("income"), t("base"), t("reduction"), t("taxDue"), t("credits"), t("balance")],
        [year, ...[a.income, a.base, a.reduction, a.tax, a.credits, a.balance].map(money)],
      ]),
    );
  }
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium tracking-tight">
          {t("title")} · {period.split("-").reverse().join("/")}
        </h2>
        {compact ? (
          <Link href="/app/pessoa/irpf" className="text-sm text-accent">
            {t("review")} →
          </Link>
        ) : (
          actions
        )}
      </div>
      <p className="text-xs leading-relaxed text-text-3">
        {t("scope", { count: profiles.length })} {t("notice")}
      </p>
      <div className="divide-y divide-border border-y border-border">
        {carne && (
          <Line title={t("carne")} value={m.unclassified ? t("pending") : real(m.outstanding)}>
            <Breakdown calc={m.cl} />
            <Values
              items={[
                [t("book"), m.book],
                [t("excess"), m.excess],
                [t("brought"), m.brought],
                [t("carryNext"), m.carry],
                [t("darf"), m.darf],
                [t("paid"), m.paid],
              ]}
            />
          </Line>
        )}
        {(service || rural) && (
          <Line title={t("inss")} value={incomplete ? t("pending") : real(m.inss.own + m.inss.complement)}>
            <Values
              items={[
                [t("base"), m.inss.base],
                [t("companyBase"), m.inss.companyBase],
                [t("retention"), m.inss.retained],
                [t("retained"), m.retained],
                [t("complement"), m.inss.complement],
              ]}
            />
            <p className="text-xs text-text-3">
              {t("inssHint")} {rural && t("ruralBaseHint")}
            </p>
          </Line>
        )}
        {rural && (
          <Line title={t("rural")} value={m.unknownBuyer || m.undated ? t("pending") : real(m.own.total)}>
            <Values
              items={[
                [t("ownSales"), m.own.base],
                ["CP", m.own.cp],
                ["RAT", m.own.rat],
                ["Senar", m.own.senar],
                [t("buyerSales"), m.buyer.base],
                [t("buyer"), m.buyer.total],
              ]}
            />
            <p className="text-xs text-text-3">
              {t("collectionHint")} {t(config?.regime ?? "general")}
            </p>
          </Line>
        )}
        <Line
          title={t(a.balance < 0 ? "refund" : "annual") + " · " + year}
          value={a.highIncome ? t("pending") : real(Math.abs(a.balance))}
        >
          <Breakdown calc={a} />
          {rural && (
            <Values
              items={[
                [t("ruralIncome"), a.ruralIncome],
                [t("result"), a.actual],
                [t("ruralResult"), a.ruralResult],
              ]}
            />
          )}
          <Values
            items={[
              [t("irrf"), a.irrf],
              [t("carnePaid"), a.carnePaid],
              [t("credits"), a.credits],
              [t("balance"), a.balance],
            ]}
          />
        </Line>
      </div>
      {notes.length > 0 && (
        <ul className="space-y-1 text-xs leading-relaxed text-warn">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a
            className="text-sm text-accent"
            target="_blank"
            rel="noreferrer"
            href="https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026"
          >
            {t("tables")} ↗
          </a>
          <Button size="sm" variant="ghost" onClick={exportTax}>
            <Download size={14} />
            {t("export")}
          </Button>
        </div>
      )}
    </Card>
  );
}
