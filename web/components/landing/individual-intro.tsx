"use client";

import { QuestionnaireLink } from "@/components/landing/questionnaire-link";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { rememberLocale } from "@/components/locale-switcher";
import {
  ArrowRight, ArrowUpRight, BriefcaseBusiness,
  CalendarDays, Check, ClipboardCheck, ContactRound, FileCheck2, House, Plus, ShieldCheck, Sprout,
} from "lucide-react";
import { INDIVIDUAL_KINDS, REVENUE_GUIDE, registrationLink, type IndividualKind } from "@/lib/issuer-kind";
import { IndividualDemo, InvoiceTeaser } from "./individual-demo";
import { activityLinks } from "@/lib/activity-links";
import { issuanceOffer } from "@/lib/issuance-offer";

const icons = { pfae_services: BriefcaseBusiness, pfae_rental: House, prpf: Sprout };

const action = "inline-flex min-h-12 py-2 items-center justify-center gap-3 rounded-lg bg-accent px-5 text-[15px] font-semibold text-white transition-colors hover:bg-info active:bg-text";

function Introduction({ onChoose }: { onChoose: (registered: boolean) => void }) {
  const t = useTranslations("Individual");
  const pt = useLocale() === "pt";
  const lines = t("title").split("\n");
  return (
    <section className="relative isolate overflow-hidden bg-[#061b36] text-white">
      <div className="absolute inset-x-0 bottom-0 -z-10 h-[min(92vw,420px)] md:inset-y-0 md:left-auto md:h-full md:w-[78%]">
        <Image src="/notapf-profissional-azul.webp" alt="" fill preload sizes="(min-width: 768px) 78vw, 100vw"
          className="object-cover object-[65%_35%] md:object-[58%_30%]" />
        <div className="absolute inset-0 bg-linear-to-b from-[#061b36] via-[#061b36]/5 via-40% to-transparent md:bg-linear-to-r md:via-[#061b36]/70 md:via-25% md:to-66%" />
      </div>
      <div className="relative mx-auto max-w-[1248px] px-5 pt-10 pb-[min(82vw,370px)] sm:px-10 md:py-16 lg:py-[clamp(4rem,6vw,6rem)]">
        <p className="flex items-center gap-2.5 text-sm font-medium text-blue-100">
          <CalendarDays size={17} aria-hidden="true" />{t("badge")}
        </p>
        <h1 className="mt-5 text-[clamp(2rem,10.8vw,3.9rem)] leading-[1.02] font-semibold tracking-[-0.052em] whitespace-pre-line md:text-[clamp(2.6rem,5.45vw,5.1rem)]">
          {lines.slice(0, -1).join("\n")}{"\n"}<span className="font-serif font-normal tracking-[-0.045em] text-[#b8d9ff] italic">{lines.at(-1)}</span>
        </h1>
        <p className="mt-5 max-w-[46ch] text-pretty leading-relaxed text-blue-50 md:w-[50%] lg:text-[19px]">
          {t("intro")}
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 md:w-[60%] lg:mt-8">
          <QuestionnaireLink className="inline-flex min-h-13 items-center justify-center gap-3 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-info transition-colors hover:bg-blue-100">
            {t("explore")} <ArrowRight size={17} />
          </QuestionnaireLink>
          <a href="#pessoa-fisica" onClick={() => onChoose(true)} className="inline-flex min-h-11 items-center gap-2 text-[15px] font-medium hover:underline">
            {t("existing")} <ArrowRight size={16} />
          </a>
        </div>
        {pt && <>
          <p className="mt-4 flex items-center gap-2 text-sm text-blue-100"><ShieldCheck size={16} />Consulta grátis, sem CPF ou e-mail</p>
          <div className="absolute right-5 bottom-6 max-w-[calc(100%-2.5rem)] sm:right-10 md:bottom-10"><InvoiceTeaser /></div>
        </>}
      </div>
    </section>
  );
}

function IssuancePlan() {
  return (
    <section id="plano" aria-labelledby="plano-titulo" className="scroll-mt-20 bg-[#071d41] text-white">
      <div className="mx-auto grid max-w-[1248px] items-center gap-9 px-5 py-14 sm:px-10 lg:grid-cols-[1.3fr_1fr] lg:gap-24 lg:py-20">
        <div>
          <h2 id="plano-titulo" className="text-4xl leading-tight font-semibold tracking-[-0.04em] text-balance lg:text-5xl">{issuanceOffer.title}</h2>
          <ul className="my-6 space-y-3 text-blue-50 sm:text-lg">
            {[issuanceOffer.guidance, "Cadastre clientes e consulte o histórico das notas.", "Revise os tributos e o total antes de enviar.", "Acompanhe a autorização de cada nota no painel."].map(line => (
              <li className="flex items-start gap-3" key={line}><Check className="mt-1 shrink-0 text-blue-200" size={18} />{line}</li>
            ))}
          </ul>
          <p className="max-w-lg text-sm leading-relaxed text-blue-100">A inscrição na Receita é gratuita. A emissão pela NotaPF depende da operação atendida, de certificado digital, das autorizações fiscais e da liberação da sua conta.</p>
        </div>
        <div className="rounded-2xl bg-white p-6 text-text sm:p-9">
          <p className="flex flex-wrap items-baseline gap-2"><strong className="text-5xl font-semibold tracking-[-0.055em]">{issuanceOffer.price}</strong>{" "}{issuanceOffer.period}</p>
          <a href={issuanceOffer.href} className={action + " mt-6 w-full"}>Ver plano <ArrowRight size={17} /></a>
          <p className="mt-4 text-center text-sm text-text-3">Criar a conta é grátis e não ativa uma assinatura.</p>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    [ClipboardCheck, "Confira se precisa do CNPJ", "Responda ao questionário. Se precisar do cadastro, faça a inscrição gratuita na Receita Federal."],
    [ContactRound, "Configure sua atividade", "Informe seu CNPJ técnico, confira os requisitos fiscais e cadastre os dados de quem vai receber a nota."],
    [FileCheck2, "Revise e acompanhe", "Confira os tributos e o total. Com a emissão liberada, envie a nota e acompanhe o resultado no painel."],
  ] as const;
  return (
    <section id="como-funciona" className="mx-auto max-w-[1248px] scroll-mt-20 px-5 py-14 sm:px-10 lg:py-20">
      <h2 className="text-4xl font-semibold tracking-[-0.045em] lg:text-5xl">Como emitir nota fiscal como pessoa física</h2>
      <ol className="mt-9 grid gap-8 md:grid-cols-3">
        {steps.map(([Icon, title, copy], index) => (
          <li key={title}>
            <div className="flex items-center gap-4 text-accent" aria-hidden="true">
              <Icon size={30} strokeWidth={1.6} /><span className="h-px flex-1 bg-accent-border" /><span className="font-mono text-sm">0{index + 1}</span>
            </div>
            <h3 className="mt-5 text-xl font-semibold tracking-tight">{title}</h3>
            <p className="mt-2 leading-relaxed text-text-3">{copy}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ActivityGuide({ hasCnpj, onChoose }: {
  hasCnpj: boolean;
  onChoose: (registered: boolean) => void;
}) {
  const t = useTranslations("Individual");
  const locale = useLocale();
  const [kind, setKind] = useState<IndividualKind>("pfae_services");

  return (
    <section id="pessoa-fisica" className="scroll-mt-20 border-b border-border bg-white text-text">
      <div className="mx-auto grid max-w-[1248px] items-center gap-8 px-5 py-14 sm:px-10 lg:grid-cols-2 lg:gap-20 lg:py-20">
        <div>
          <h2 className="text-balance text-4xl leading-[1.06] font-semibold tracking-[-0.04em] lg:text-5xl">{t("guideTitle")}</h2>
          <p className="mt-4 max-w-[48ch] leading-relaxed text-text-3">{t("detail")}</p>
          <fieldset className="mt-7 flex min-w-0 flex-col gap-2">
            <legend className="mb-3 font-semibold">{t("activityQuestion")}</legend>
            {INDIVIDUAL_KINDS.map((key) => {
              const Icon = icons[key];
              const active = key === kind;
              return (
                <label key={key} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-accent ${active ? "border-accent bg-accent-surface" : "border-border hover:border-accent"}`}>
                  <input className="sr-only" type="radio" name="activity" checked={active} onChange={() => setKind(key)} value={key} />
                  <Icon className="shrink-0" size={20} />
                  <span className="flex-1 text-[15px] font-medium">{t("work." + key)}</span>
                  <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border ${active ? "border-accent bg-accent text-white" : "border-border-strong"}`}>
                    {active && <Check size={13} strokeWidth={3} />}
                  </span>
                </label>
              );
            })}
          </fieldset>
          <fieldset className="mt-6 flex gap-5">
            <legend className="mb-2 font-semibold">{t("hasCnpj")}</legend>
            {[false, true].map((value) => (
              <label key={String(value)} className="flex min-h-11 cursor-pointer items-center gap-2">
                <input className="size-5 scheme-light accent-accent" type="radio" name="registration" checked={hasCnpj === value} onChange={() => onChoose(value)} />
                {t(value ? "yes" : "no")}
              </label>
            ))}
          </fieldset>
        </div>
        <div aria-live="polite" aria-atomic="true" className="rounded-2xl bg-accent-surface p-6 text-text sm:p-9">
          <p className="text-sm font-medium text-accent">{t("nextStep")}</p>
          <h3 className="mt-4 text-2xl font-semibold tracking-tight">{t(hasCnpj ? "ready" : "verify")}</h3>
          <p className="mt-3 leading-relaxed text-text-2">{t((hasCnpj ? "registeredGuide." : "check.") + kind)}</p>
          <p className="my-6 border-t border-border pt-5 text-sm leading-relaxed text-text-3">{t(hasCnpj ? "testNote" : "advice")}</p>
          {hasCnpj ? (
            <Link href={registrationLink(kind)} onClick={() => rememberLocale(locale)} className={action}>
              {t("start")} <ArrowRight size={17} />
            </Link>
          ) : (
            <QuestionnaireLink className={action}>{t("takeQuiz")} <ArrowRight size={17} /></QuestionnaireLink>
          )}
        </div>
      </div>
    </section>
  );
}

export function IndividualIntro() {
  const t = useTranslations("Individual");
  const locale = useLocale();
  const [hasCnpj, setHasCnpj] = useState(false);
  return (
    <>
      <Introduction onChoose={setHasCnpj} />
      <ActivityGuide hasCnpj={hasCnpj} onChoose={setHasCnpj} />
      {locale === "pt" && <>
        <HowItWorks />
        <IndividualDemo />
        <section id="guias" className="mx-auto max-w-[1248px] scroll-mt-20 px-5 py-14 sm:px-10 lg:py-20">
          <h2 className="text-4xl font-semibold tracking-[-0.045em] lg:text-5xl">CNPJ técnico e nota fiscal por atividade</h2>
          <p className="mt-3 text-text-3">Veja quais documentos separar e o que conferir no seu caso.</p>
          <div className="mt-7 grid gap-x-12 sm:grid-cols-2">
            {activityLinks.map(({ slug, label }) => (
              <Link key={slug} href={"/pt/" + slug} prefetch={false} className="group flex items-center justify-between gap-2 border-b border-border py-5 font-semibold text-accent hover:text-info">
                {label}<ArrowUpRight className="transition-transform motion-safe:group-hover:translate-x-1" size={18} />
              </Link>
            ))}
          </div>
        </section>
        <IssuancePlan />
      </>}
      <section id="faq" className="mx-auto grid max-w-[1248px] scroll-mt-20 gap-8 px-5 py-14 sm:px-10 lg:grid-cols-[2fr_3fr] lg:gap-16 lg:py-20">
        <div>
          <h2 id="cnpj" className="scroll-mt-24 text-balance text-3xl font-semibold tracking-tight">{t("faq")}</h2>
          <p className="mt-4 leading-relaxed text-text-2">{t("timing")}</p>
          <a className="mt-4 inline-flex items-center gap-1 text-sm text-accent hover:underline" href={REVENUE_GUIDE} target="_blank" rel="noopener noreferrer">{t("official")} <ArrowUpRight size={14} /></a>
        </div>
        <div className="divide-y divide-border">
          {[1, 2, 3, 4].map((n) => (
            <details key={n} open={n === 1} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 font-medium text-accent hover:underline">{t("q" + n)}<Plus size={17} className="shrink-0 group-open:rotate-45" /></summary>
              <p className="pb-5 pr-5 text-[15px] leading-relaxed text-text-2">{t("a" + n)}</p>
            </details>
          ))}
        </div>
      </section>
      {locale === "pt" && (
        <section className="bg-accent-surface">
          <div className="mx-auto flex max-w-[1248px] flex-wrap items-center justify-between gap-6 px-5 py-12 sm:px-10">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Pronto para organizar suas notas?</h2>
              <p className="mt-2 text-text-3">Crie sua conta e cadastre a sua atividade sem cobrança.</p>
            </div>
            <Link href="/login?mode=signup" className={action}>Criar conta grátis <ArrowRight size={17} /></Link>
          </div>
        </section>
      )}
    </>
  );
}
