"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { BriefcaseBusiness, House, Sprout, ArrowRight } from "lucide-react";
import { INDIVIDUAL_KINDS } from "@/lib/issuer-kind";
import { CnpjGuide } from "./cnpj-guide";
import { bookApi, type Book } from "@/lib/individual-book";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useProfiles, type Person } from "./profile-context";
import { IntegraPanel } from "./integra-panel";
import { DashboardIssuancePlan } from "./issuance-plan-preview";
import { Workspace } from "./workspace";

const icons = { prpf: Sprout, pfae_services: BriefcaseBusiness, pfae_rental: House };
export function IndividualDashboard({ section }: { section: string }) {
  const profiles = useProfiles()!;
  const { current, period, people } = profiles;
  const t = useTranslations("Book"),
    ti = useTranslations("Individual");
  const { can, session, fiscalEnvironment } = useAuth();
  const setup = section === "integra-contador";
  if (profiles.loading) return <p role="status">{t("loading")}</p>;
  if (profiles.failed) return <Button onClick={profiles.refresh}>{t("retry")}</Button>;
  if (setup && (!can("nfse.companies.manage") || session?.context.role !== "admin"))
    return <p role="alert">{t("permission")}</p>;
  if (setup && !current)
    return (
      <section className="dash-in space-y-5">
        <div className="space-y-1">
          <h1 className="text-[26px] font-semibold tracking-tight">{t("integra")}</h1>
          <p className="text-sm text-text-3">{t("integraFirst")}</p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {INDIVIDUAL_KINDS.map((kind) => {
            const Icon = icons[kind];
            return (
              <Link
                key={kind}
                href={"/app/companies?new=" + kind}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium transition-colors hover:border-accent"
              >
                <Icon size={18} className="shrink-0 text-accent" />
                <span>{ti(kind)}</span>
                <ArrowRight size={16} className="ml-auto shrink-0 text-text-3" />
              </Link>
            );
          })}
        </div>
        <IntegraPanel environment={fiscalEnvironment} />
      </section>
    );
  if (!current)
    return (
      <section className="space-y-6">
        <div>
          <h1 className="text-2xl font-medium">{ti("activity")}</h1>
          <CnpjGuide />
        </div>
        {can("nfse.companies.manage") ? (
          <>
            <div className="grid gap-4 lg:grid-cols-3">
              {INDIVIDUAL_KINDS.map((kind) => {
                const Icon = icons[kind];
                return (
                  <Link
                    href={"/app/companies?new=" + kind}
                    key={kind}
                    className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 hover:border-accent"
                  >
                    <Icon size={22} className="text-accent" />
                    <h2 className="font-semibold">{ti(kind)}</h2>
                    <p className="mb-3 text-sm text-text-3">{ti("guide." + kind)}</p>
                    <span className="mt-auto flex items-center gap-2 text-sm text-accent">
                      {ti("start")}
                      <ArrowRight size={16} />
                    </span>
                  </Link>
                );
              })}
            </div>
            <Link href="/app/companies?new=company" className="flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-accent hover:underline">
              {ti("registerBusiness")}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </>
        ) : (
          <p>{t("permission")}</p>
        )}
        {section === "inicio" && can("nfse.companies.manage") && <DashboardIssuancePlan />}
      </section>
    );
  const kind = current.issuerKind,
    Icon = icons[kind];
  const titles: Record<string, string> = {
    inicio: "home_" + kind,
    atividade: kind,
    contatos: kind === "prpf" ? "buyers" : kind === "pfae_rental" ? "tenants" : "clients",
    notas: "center",
    financeiro: "finance",
    irpf: "report",
    "integra-contador": "integra",
    agenda: "agenda",
  };
  return (
    <div className="dash-in space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-2 text-sm text-accent">
            <Icon size={17} />
            {ti(kind)}
          </div>
          <h1 className="text-[26px] font-semibold tracking-tight">{t(titles[section])}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-text-3">
            <span className="break-words">{current.legalName}</span> · {current.taxId}
            <Link className="underline underline-offset-4" href={"/app/companies/" + current.id}>
              {t("setup")}
            </Link>
          </div>
        </div>
        <div className="flex max-w-full flex-wrap gap-2">
          {people.length > 1 && (
            <select
              aria-label={ti("profile")}
              className="field max-w-full sm:max-w-56"
              value={current.id}
              onChange={(e) => profiles.choose(e.target.value)}
            >
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.legalName} · {t(p.issuerKind)} · {p.taxId}
                </option>
              ))}
            </select>
          )}
          {!setup && (
            <input
              aria-label={t("period")}
              type="month"
              min="2000-01"
              max="2099-12"
              value={period}
              onChange={(e) => {
                if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(e.target.value)) profiles.changePeriod(e.target.value);
              }}
              className="field max-w-full"
            />
          )}
        </div>
      </header>
      {section === "inicio" && <CnpjGuide kind={kind} />}
      {section === "inicio" && <DashboardIssuancePlan />}
      {can(kind === "prpf" ? "nfe.documents.view" : "nfse.invoices.view") ? (
        setup ? (
          <IntegraPanel key={current.id + current.environment} person={current} />
        ) : (
          <BookLoader
            key={current.id + section + period.slice(0, 4)}
            person={current}
            section={section}
            period={period}
          />
        )
      ) : (
        <p role="alert">{t("permission")}</p>
      )}
    </div>
  );
}

function BookLoader({ person, period, section }: { person: Person; period: string; section: string }) {
  const t = useTranslations("Book");
  const [book, setBook] = useState<Book>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const year = period.slice(0, 4);
  useEffect(() => {
    const abort = new AbortController();
    bookApi
      .get(person.id, year, abort.signal)
      .then((response) => {
        if (!abort.signal.aborted) setBook(response);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError(true);
      });
    return () => abort.abort();
  }, [person.id, year, attempt]);
  if (error)
    return (
      <Card className="space-y-3 p-5">
        <p role="alert">{t("failed")}</p>
        <Button
          onClick={() => {
            setError(false);
            retry((a) => a + 1);
          }}
        >
          {t("retry")}
        </Button>
      </Card>
    );
  if (!book)
    return (
      <p role="status" className="text-sm text-text-3">
        {t("loading")}
      </p>
    );
  return <Workspace key={period} {...{ person, period, section, book, setBook }} />;
}
