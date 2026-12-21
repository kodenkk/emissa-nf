"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/api-errors";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { displayDate, real, today, type Row } from "@/lib/individual-book";
import { downloadPdf, settlementApi, type Debt, type Settlement } from "@/lib/settlement";
import type { Person } from "./profile-context";
import { FilingSimulation } from "./filing-simulation";

type Props = { person: Person; period: string; rows: Row[]; manage: boolean };
const portals = {
  carne: "https://sicalc.receita.fazenda.gov.br/sicalc/rapido",
  inss: "https://sal.rfb.gov.br/",
  rural: "https://cav.receita.fazenda.gov.br/",
  quota: "https://www.gov.br/pt-br/servicos/declarar-meu-imposto-de-renda",
};
const amount = (n?: number | null) => (n == null ? "—" : real(n));
export function SettlementPanel(props: Props) {
  if (!props.period.startsWith("2026-")) return null;
  return <Panel key={[props.person.id, props.person.environment, props.period].join("/")} {...props} />;
}
function Panel({ person, period, rows, manage }: Props) {
  const t = useTranslations("Settlement");
  const errors = useTranslations("ApiErrors");
  const { session } = useAuth();
  const [date, setDate] = useState(() => today());
  const [version, refresh] = useState(0);
  const [data, setData] = useState<{ date: string; rows: Row[]; value: Settlement | null }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, select] = useState<Debt>();
  const [annual, setAnnual] = useState<Debt>();
  const [single, setSingle] = useState(false);
  const [review, setReview] = useState<{ xml: string; fingerprint: string }>();
  const [confirmation, confirm] = useState("");
  const current = data?.date === date && data.rows === rows ? data.value : undefined;
  useEffect(() => {
    if (!date) return;
    const abort = new AbortController();
    settlementApi
      .preview(person.id, period, date, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) setData({ date, rows, value });
      })
      .catch(() => {
        if (!abort.signal.aborted) setData({ date, rows, value: null });
      });
    return () => abort.abort();
  }, [person.id, period, date, rows, version]);
  function reload() {
    setData(undefined);
    refresh((n) => n + 1);
  }
  async function run(action: "guide" | "filing", payload: Record<string, unknown>) {
    if (busy || !manage || !current) return;
    setError("");
    setMessage("");
    setBusy(true);
    const sending = payload.action === "send";
    try {
      const result = await settlementApi.perform(person.id, action, { period, ...payload });
      const officialQuota = payload.official && payload.kind === "quota";
      if (officialQuota && (!result.pdf || !annual?.result?.total || result.total !== annual.result.total)) {
        setError(errors("sicalc_quota_invalid"));
        return;
      }
      if (result.pdf) {
        downloadPdf(
          officialQuota
            ? ["darf-0211", period.slice(0, 4), date].join("-")
            : [current.test ? "simulacao" : "notapf", payload.kind ?? payload.action, period, date].join("-"),
          result.pdf,
        );
        setMessage(result.total ? t("generated") + " " + real(result.total) : t("downloaded"));
        select(undefined);
        setAnnual(undefined);
      } else if (result.xml && result.fingerprint) {
        confirm("");
        setReview({ xml: result.xml, fingerprint: result.fingerprint });
      } else if (result.receipt) setMessage(t("receipt") + " " + result.receipt);
      else throw Error();
    } catch (cause) {
      setError(
        payload.official && payload.kind === "quota"
          ? apiErrorMessage(
              cause,
              (key) => errors.has(key),
              (key) => errors(key),
              t("quotaError"),
            )
          : t(sending ? "uncertain" : action === "guide" && !payload.official ? "invalid" : "externalError"),
      );
    } finally {
      if (sending) {
        setReview(undefined);
        reload();
      }
      setBusy(false);
    }
  }
  function make(row: Debt, extra: Record<string, unknown> = {}) {
    return run("guide", { kind: row.kind, fingerprint: row.fingerprint, date, ...extra });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (selected)
      void make(selected, { ...Object.fromEntries(fields), singleQuota: fields.has("singleQuota") });
  }
  const feedback = error ? (
    <p className="text-sm text-danger" role="alert">
      {error}
    </p>
  ) : null;
  const enabled = manage && current?.cpfEnd && !current.test && period < today().slice(0, 7);
  const canIssueAnnual = enabled && person.environment === "live" && session?.context.role === "admin";
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-medium tracking-tight">
            {t("title")} · {displayDate(period)}
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-text-3">{t("hint")}</p>
        </div>
        <label>
          <span className="field-label">{t("payment")}</span>
          <input
            type="date"
            className="field"
            value={date}
            min={period + "-01"}
            disabled={busy}
            onChange={(e) => {
              setDate(e.target.value);
              setMessage("");
              setError("");
            }}
          />
        </label>
      </div>
      {!date || current === null ? (
        <div className="text-sm text-warn">
          {t("failed")}{" "}
          <Button size="sm" onClick={reload}>
            {t("retry")}
          </Button>
        </div>
      ) : !current ? (
        <p role="status" className="text-sm text-text-3">
          {t("loading")}
        </p>
      ) : (
        <>
          {current.test && <p className="text-xs text-warn">{t("simulation")}</p>}
          <div className="divide-y divide-border border-y border-border">
            {current.items.map((row) => {
              const r = row.result;
              const canPrint =
                manage &&
                (current.test || row.kind !== "rural") &&
                row.principal > 0 &&
                r?.total != null &&
                !row.review &&
                (!row.issue ||
                  (current.test && ["settings", "forecast", "open", "date"].includes(row.issue)));
              return (
                <section key={row.kind} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-medium">
                        {t(row.kind)} · {row.code}
                      </h3>
                      <p className="text-xs text-text-3">
                        {row.due
                          ? t(row.confirmed ? "due" : "estimate") + " " + displayDate(row.due)
                          : t("awaiting")}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={portals[row.kind]}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        {t("link_" + row.kind)} ↗
                      </a>
                      {canPrint && (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setError("");
                            if (current.test) void make(row);
                            else select(row);
                          }}
                        >
                          {t(current.test ? "sample" : "manual")}
                        </Button>
                      )}
                      {enabled && row.kind === "carne" && !row.issue && (
                        <Button
                          variant="accent"
                          size="sm"
                          disabled={busy}
                          onClick={() => make(row, { official: true })}
                        >
                          {t("sicalc")}
                        </Button>
                      )}
                      {canIssueAnnual &&
                        row.kind === "quota" &&
                        row.confirmed &&
                        row.due &&
                        canPrint &&
                        !row.issue && (
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setMessage("");
                              setError("");
                              setSingle(false);
                              setAnnual(row);
                            }}
                          >
                            {t("quotaOfficial")}
                          </Button>
                        )}
                    </div>
                  </div>
                  {row.principal > 0 && (
                    <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums md:grid-cols-4">
                      {(
                        [
                          ["principal", row.principal],
                          ["fine", r?.fine],
                          ["interest", r?.interest],
                          ["total", r?.total],
                        ] as const
                      ).map(([k, value]) => (
                        <div key={k}>
                          <dt className="text-xs text-text-3">{t(k)}</dt>
                          <dd className={k === "total" ? "font-semibold" : ""}>{amount(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {r && r.days > 0 && row.principal > 0 && (
                    <details className="text-xs leading-relaxed text-text-3">
                      <summary className="cursor-pointer">
                        {t("days", { days: r.days })} · {t("fine")} {r.fineRate}% · {t("interest")}{" "}
                        {r.interestRate == null ? "—" : r.interestRate + "%"}
                      </summary>
                      <p>{t("formula")}</p>
                      {r.series.map((x) => (
                        <span key={x.month} className="mr-3">
                          {displayDate(x.month)} · {x.rate === null ? "—" : x.rate + "%"}
                        </span>
                      ))}
                    </details>
                  )}
                  {row.issue && (
                    <p className={"text-xs " + (row.issue === "empty" ? "text-text-3" : "text-warn")}>
                      {t(row.issue)}
                    </p>
                  )}
                </section>
              );
            })}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">{t("declarations")}</h3>
              {manage && session?.context.role === "admin" && (
                <Link
                  className="text-sm font-medium text-accent hover:underline"
                  href="/app/pessoa/integra-contador"
                >
                  {t("setup")} →
                </Link>
              )}
            </div>
            <p className="max-w-3xl text-xs leading-relaxed text-text-3">{t("annual")}</p>
            <div className="flex flex-wrap gap-4 text-sm text-accent">
              <a href={portals.quota} target="_blank" rel="noreferrer">
                {t("link_quota")} ↗
              </a>
              {person.issuerKind !== "prpf" && (
                <a
                  href="https://www.gov.br/pt-br/servicos/apurar-carne-leao"
                  target="_blank"
                  rel="noreferrer"
                >
                  Carnê-Leão Web ↗
                </a>
              )}
            </div>
            <p className="max-w-3xl text-xs leading-relaxed text-text-3">{t("dctf")}</p>
            {current.test ? (
              manage &&
              session?.context.role === "admin" &&
              person.environment === "test" && <FilingSimulation person={person} period={period} />
            ) : enabled && current.dctfEnabled ? (
              <div className="space-y-2">
                <p className="text-sm">
                  DCTFWeb · CPF ***.***.*{current.cpfEnd!.slice(0, 2)}-{current.cpfEnd!.slice(2)}
                </p>
                {current.filing && (
                  <p className="text-sm">
                    {current.filing.receipt ? t("receipt") + " " + current.filing.receipt : t("uncertain")}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {!current.filing && (
                    <Button size="sm" disabled={busy} onClick={() => run("filing", { action: "review" })}>
                      {t("check")}
                    </Button>
                  )}
                  <Button size="sm" disabled={busy} onClick={() => run("filing", { action: "receipt" })}>
                    {t("getReceipt")}
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => run("filing", { action: "darf", date })}>
                    {t("whole")}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-text-3">
                {t(current.cpfEnd ? (current.dctfEnabled ? "open" : "permissionPending") : "disabled")}{" "}
                <a href={portals.rural} target="_blank" rel="noreferrer" className="text-accent">
                  e-CAC ↗
                </a>
              </p>
            )}
          </div>
        </>
      )}
      {!selected && !review && !annual && feedback}
      {annual && (
        <Modal
          open
          title={t("quotaOfficial")}
          onClose={() => {
            if (!busy) {
              setAnnual(undefined);
              setError("");
            }
          }}
        >
          <div className="space-y-4 text-sm">
            <p className="font-medium">
              {person.legalName} · CPF ****{current?.cpfEnd}
            </p>
            <p>{t("quotaReview", { year: period.slice(0, 4) })}</p>
            <dl className="space-y-2 border-y border-border py-3 tabular-nums">
              {(
                [
                  ["due", displayDate(annual.due!)],
                  ["payment", displayDate(date)],
                  ["principal", amount(annual.principal)],
                  ["fine", amount(annual.result?.fine)],
                  ["interest", amount(annual.result?.interest)],
                  ["total", amount(annual.result?.total)],
                ] as const
              ).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-3">
                  <dt>{t(key)}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={single}
                disabled={busy}
                onChange={(event) => setSingle(event.target.checked)}
              />
              {t("single")}
            </label>
            {feedback}
            <Button
              variant="accent"
              loading={busy}
              disabled={
                !single ||
                !canIssueAnnual ||
                !current?.items.some((row) => row.fingerprint === annual.fingerprint)
              }
              onClick={() => make(annual, { official: true, singleQuota: true })}
            >
              {t("quotaConfirm")}
            </Button>
          </div>
        </Modal>
      )}
      {message && (
        <p className="text-sm" role="status">
          {message}
        </p>
      )}
      {selected && (
        <Modal
          open
          title={t(selected.kind) + " · " + selected.code}
          onClose={() => {
            if (!busy) {
              select(undefined);
              setError("");
            }
          }}
        >
          <form className="space-y-3" onSubmit={submit}>
            <p className="text-sm">
              {displayDate(date)} · {amount(selected.result?.total)}
            </p>
            <p className="text-xs text-text-3">{t("instructions")}</p>
            <label className="block">
              <span className="field-label">{t("name")}</span>
              <input
                name="name"
                className="field w-full"
                required
                maxLength={80}
                defaultValue={person.legalName}
              />
            </label>
            <label className="block">
              <span className="field-label">{selected.kind === "inss" ? "NIT / PIS / PASEP" : "CPF"}</span>
              <input
                className="field w-full"
                name="identifier"
                inputMode="numeric"
                maxLength={11}
                pattern="[0-9]{11}"
                required
              />
            </label>
            <label className="block">
              <span className="field-label">{t("phone")}</span>
              <input
                className="field w-full"
                name="phone"
                inputMode="numeric"
                pattern="[0-9]{10,11}"
                maxLength={11}
                required
              />
            </label>
            {selected.kind === "inss" && (
              <label className="block">
                <span className="field-label">{t("address")}</span>
                <input name="address" className="field w-full" required maxLength={110} />
              </label>
            )}
            {selected.kind === "quota" && (
              <label className="block text-sm">
                <input type="checkbox" name="singleQuota" required /> {t("single")}
              </label>
            )}
            {feedback}
            <Button variant="accent" type="submit" loading={busy}>
              {t("generate")}
            </Button>
          </form>
        </Modal>
      )}
      {review && (
        <Modal
          wide
          open
          title={"DCTFWeb · " + displayDate(period)}
          onClose={() => {
            if (!busy) setReview(undefined);
          }}
        >
          <div className="space-y-3">
            <p className="text-sm">{t("warning", { name: person.legalName })}</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-border p-3 text-xs">
              {review.xml}
            </pre>
            <label className="block">
              <span className="field-label">
                {t("confirm")} TRANSMITIR {period}
              </span>
              <input
                className="field w-full"
                autoComplete="off"
                value={confirmation}
                onChange={(e) => confirm(e.target.value)}
              />
            </label>
            <Button
              variant="accent"
              loading={busy}
              disabled={confirmation !== "TRANSMITIR " + period}
              onClick={() => run("filing", { action: "send", confirmation, fingerprint: review.fingerprint })}
            >
              {t("send")}
            </Button>
          </div>
        </Modal>
      )}
    </Card>
  );
}
