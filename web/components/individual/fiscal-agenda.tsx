"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { type Row, bookApi, type Calendar, displayDate, real, today } from "@/lib/individual-book";
import type { Person } from "./profile-context";
import { MonthCalendar } from "./month-calendar";
import { useAssessment } from "./tax-panel";
import { Button } from "@/components/ui/button";

type Props = {
  person: Person;
  period: string;
  rows: Row[];
  items: Row[];
  selected: string;
  select: (day: string) => void;
};
export function FiscalAgenda({ person, period, rows, items, selected, select }: Props) {
  const t = useTranslations("Fiscal");
  const [data, setData] = useState<Calendar | null>();
  const [revision, reload] = useState(0);
  const previous = new Date(period + "-01T00:00:00Z");
  previous.setUTCMonth(previous.getUTCMonth() - 1);
  const month = previous.toISOString().slice(0, 7);
  const { result } = useAssessment(person.id, month.slice(0, 4), rows);
  const tax = result?.supported ? result.months[previous.getUTCMonth()] : undefined;
  useEffect(() => {
    const abort = new AbortController();
    const refresh = () => reload((i) => i + 1);
    bookApi
      .deadlines(person.id, period, abort.signal)
      .then((d) => {
        if (!abort.signal.aborted) setData(d);
      })
      .catch(() => {
        if (!abort.signal.aborted) setData(null);
      });
    window.addEventListener("focus", refresh);
    return () => {
      abort.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [person.id, period, revision]);
  useEffect(() => {
    const timer = setTimeout(() => reload((i) => i + 1), !data || data.partial ? 15 * 60000 : 6 * 3600000);
    return () => clearTimeout(timer);
  }, [data, revision]);
  const profiles = result?.supported ? result.profiles : [person.issuerKind];
  const dates = (data?.items ?? [])
    .filter((d) => {
      if (d.kind === "carne") return profiles.some((p) => p !== "prpf") || !!tax?.brought;
      if (d.kind === "rural") return profiles.includes("prpf");
      if (d.kind === "inss") return profiles.some((p) => p !== "pfae_rental");
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const display = dates.filter((d) => !selected || selected === d.date);
  const amounts = {
    carne: tax && !tax.unclassified ? tax.outstanding : null,
    inss: tax && !tax.incompatible && !tax.unclassified ? tax.inss.own + tax.inss.complement : null,
    rural: tax && !tax.unknownBuyer && !tax.undated ? tax.own.total : null,
  };
  return (
    <div className="space-y-4">
      <MonthCalendar {...{ period, items, selected, select }} deadlines={dates.map((d) => d.date)} />
      <div className="space-y-2">
        <h3 className="text-sm font-medium">{t("deadlines")}</h3>
        <p className="text-xs leading-relaxed text-text-3">{t("deadlineHint")}</p>
        {data === undefined ? (
          <p role="status" className="text-sm text-text-3">
            {t("sync")}
          </p>
        ) : data === null ? (
          <Button size="sm" onClick={() => reload((i) => i + 1)}>
            {t("retry")}
          </Button>
        ) : (
          <>
            {display.map((d) => {
              const annual = d.kind === "dirpf" || d.kind === "quota";
              const amount = annual ? null : amounts[d.kind as keyof typeof amounts];
              return (
                <div
                  key={d.kind}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {displayDate(d.date)} · {t(d.kind)}
                    </p>
                    <a
                      className={d.official ? "text-xs text-accent" : "text-xs text-warn"}
                      href={d.source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t(d.official ? "published" : "forecast")} ↗
                    </a>
                  </div>
                  <div className="text-right text-xs text-text-3">
                    <p>{annual ? String(Number(period.slice(0, 4)) - 1) : month}</p>
                    {!annual && (
                      <p className={d.date < today() && amount ? "text-warn" : "text-text"}>
                        {amount === null ? t("check") : real(amount)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {!display.length && <p className="text-xs text-text-3">{t("none")}</p>}
            {data.partial && <p className="text-xs text-warn">{t("partial")}</p>}
            {data.checkedAt && (
              <p className="text-xs text-text-3">
                {t("checked")}{" "}
                {new Date(data.checkedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} BRT
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
