"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowDownLeft, ArrowUpRight, Inbox, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  bookApi,
  displayDate,
  real,
  type CenterNote,
  type CenterData,
  type Row,
} from "@/lib/individual-book";
import { receivedNfse } from "@/lib/received-nfse";
import { saveBlob } from "@/lib/download";
import type { Person } from "./profile-context";

type Props = { person: Person; rows: Row[]; period: string; manage: boolean; edit: (row: Row) => void };
const initial = { search: "", direction: "", identity: "", model: "", state: "", range: "month" };
export function InvoiceCenter({ person, rows, period, manage, edit }: Props) {
  const t = useTranslations("InvoiceCenter");
  const [data, setData] = useState<CenterData>();
  const [error, setError] = useState(false);
  const [fileError, setFileError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, refresh] = useState(0);
  const [filter, setFilter] = useState(initial);
  const [limit, show] = useState(25);
  const year = period.slice(0, 4);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    let running = false;
    async function load() {
      if (running) return;
      running = true;
      try {
        const result = await bookApi.notes(person.id, year, signal);
        if (!signal.aborted) {
          setData(result);
          setError(false);
        }
      } catch {
        if (!signal.aborted) setError(true);
      } finally {
        running = false;
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 60000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [person.id, year, revision]);
  const links = new Map(rows.map((r) => [r.details.documentId, r]));
  const status = (n: CenterNote) =>
    n.cancelled ? "cancelled" : n.summary ? "summary" : links.has(n.id) ? "linked" : "open";
  const visible = (data?.notes ?? []).filter(
    (n) =>
      (filter.range === "year" || n.date.startsWith(period)) &&
      (!filter.direction || n.direction === filter.direction) &&
      (!filter.identity || n.identity === filter.identity) &&
      (!filter.model || n.model === filter.model) &&
      (!filter.state || status(n) === filter.state) &&
      [n.name, n.number, n.key].join(" ").toLowerCase().includes(filter.search.trim().toLowerCase()),
  );
  const active = visible.filter((n) => !n.cancelled && !n.summary);
  const sum = (direction: string) =>
    active.reduce((amount, n) => amount + (n.direction === direction ? n.cents : 0), 0);
  const last = data?.status
    .flatMap((s) => (s.last ? [s.last] : []))
    .sort()
    .at(-1);
  const linked = active.filter((n) => links.has(n.id)).length;
  function field(key: keyof typeof initial, value: string) {
    setFilter({ ...filter, [key]: value });
    show(25);
  }
  function select(key: keyof typeof initial, options: string[]) {
    return (
      <label className="min-w-0">
        <span className="field-label">{t(key)}</span>
        <select className="field w-full" value={filter[key]} onChange={(e) => field(key, e.target.value)}>
          {options.map((v) => (
            <option key={v} value={v}>
              {v.startsWith("NF") ? v : t(v || (key === "identity" ? "both" : "all"))}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function post(n: CenterNote) {
    const existing = links.get(n.id);
    if (existing) return edit(existing);
    const income = n.direction === "issued";
    edit({
      id: crypto.randomUUID(),
      version: 0,
      details: {
        kind: income ? "income" : "expense",
        documentId: n.id,
        date: n.date,
        amount: n.cents,
        name: [n.model, n.number, n.name].filter(Boolean).join(" · ").slice(0, 140).trim(),
        ...(income && n.payer ? { payer: n.payer } : {}),
      },
    });
  }
  async function download(n: CenterNote, kind: "xml" | "pdf") {
    setFileError(false);
    try {
      saveBlob(await receivedNfse.file(person.id, n.id, kind), "nfse-" + n.id + "." + kind);
    } catch {
      setFileError(true);
    }
  }
  return (
    <>
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            {data?.simulated ? (
              <>
                <strong className="text-accent">{t("simulated")}</strong>
                <p className="text-text-3">{t("simulationHint")}</p>
              </>
            ) : (
              data && <p>{last ? t("last") + " · " + new Date(last).toLocaleString() : t("waiting")}</p>
            )}
            {data?.status.some((s) => s.failed) && <p className="text-warn">{t("syncError")}</p>}
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => {
              setLoading(true);
              refresh((n) => n + 1);
            }}
          >
            <RefreshCw size={14} />
            {t("reload")}
          </Button>
        </div>
        <div className="grid gap-3 border-y border-border py-4 sm:grid-cols-3" aria-label={t("active")}>
          {(["issued", "received", "open"] as const).map((key, i) => {
            const Icon = [ArrowUpRight, ArrowDownLeft, Inbox][i];
            return (
              <div key={key}>
                <div className="flex items-center gap-1.5 text-sm text-text-3">
                  <Icon size={16} />
                  {t(key)}
                </div>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {!data ? "—" : i < 2 ? real(sum(key)) : active.length - linked}
                </p>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-text-2">
          {t("hint")}{" "}
          <Link className="text-accent hover:underline" href="/app/pessoa/irpf">
            {t("report")} ↗
          </Link>
        </p>
      </Card>
      <Card className="min-w-0 p-4 sm:p-5">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-3" />
          <input
            className="field w-full pl-10"
            style={{ paddingLeft: 38 }}
            aria-label={t("search")}
            placeholder={t("search")}
            type="search"
            value={filter.search}
            onChange={(e) => field("search", e.target.value)}
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {select("range", ["month", "year"])}
          {select("direction", ["", "issued", "received"])}
          {select("identity", ["", "cpf", "cnpj"])}
          {select("model", ["", "NFS-e", "NF-e"])}
          {select("state", ["", "open", "linked", "cancelled", "summary"])}
        </div>
        <div className="flex items-center justify-between py-3 text-sm text-text-3">
          <span aria-live="polite">{loading ? t("loading") : t("total", { count: visible.length })}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFilter(initial);
              show(25);
            }}
          >
            {t("clear")}
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-warn">
            {t("failed")}
          </p>
        )}
        {fileError && (
          <p role="alert" className="text-warn">
            {t("downloadError")}
          </p>
        )}
        {!error && !loading && !visible.length && (
          <div className="border-t border-border py-10 text-center text-sm text-text-3">
            <Inbox className="mx-auto mb-3" />
            {t("empty")}
          </div>
        )}
        <ul>
          {visible.slice(0, limit).map((n) => {
            const row = links.get(n.id);
            const issued = n.direction === "issued";
            const Icon = issued ? ArrowUpRight : ArrowDownLeft;
            return (
              <li key={n.id} className="border-t border-border py-4 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-full bg-surface-2 p-2 text-accent">
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="break-words font-medium">
                      {n.name || n.model} · {n.number}
                    </p>
                    <p className="mt-1 text-xs text-text-3">
                      {displayDate(n.date)} · {n.model} · {t(n.direction)} · {t(n.identity)}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-medium tabular-nums">{real(n.cents)}</p>
                    <p className={n.cancelled ? "text-xs text-warn" : "text-xs text-text-3"}>
                      {row?.details.paidOn && !n.cancelled ? t(issued ? "receipt" : "payment") : t(status(n))}
                    </p>
                  </div>
                  {manage && ((!n.cancelled && !n.summary) || row) && (
                    <Button disabled={error} variant="secondary" size="sm" onClick={() => post(n)}>
                      {t(row ? "edit" : issued ? "income" : "expense")}
                    </Button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-3 sm:pl-12">
                  <span>{t(n.source)}</span>
                  <span className="break-all font-mono">{n.key}</span>
                  {n.source === "emissa" && (
                    <Link
                      className="text-accent"
                      href={(n.model === "NF-e" ? "/app/nfe/" : "/app/invoices/") + n.id}
                    >
                      {t("detail")} ↗
                    </Link>
                  )}
                  {n.source === "adn" &&
                    !issued &&
                    n.identity === "cnpj" &&
                    (["xml", "pdf"] as const).map((k) => (
                      <button
                        type="button"
                        key={k}
                        className="text-accent"
                        onClick={() => void download(n, k)}
                      >
                        {t(k)}
                      </button>
                    ))}
                  {n.cancelled && row && <span className="text-warn">{t("cancelReview")}</span>}
                  {n.summary && <span>{t("summaryHint")}</span>}
                </div>
              </li>
            );
          })}
        </ul>
        {visible.length > limit && (
          <Button variant="secondary" onClick={() => show(limit + 25)}>
            {t("more")}
          </Button>
        )}
      </Card>
    </>
  );
}
