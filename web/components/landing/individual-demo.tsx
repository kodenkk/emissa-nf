"use client";

import { useState } from "react";
import { ArrowRight, ArrowUpRight, FileText, LockKeyhole } from "lucide-react";
import { defaultJob, jobs, parseAmount, parseLocalRate, scenarios, simulateInvoice, type Scenario } from "@/lib/individual-simulation";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";

const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percentages = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const percent = (rate: number) => percentages.format(rate) + "%";
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const brl = (cents: number) => money.format(cents / 100);
const sample = simulateInvoice(250000, 500, scenarios.professional.reduction, false);

export function InvoiceTeaser() {
  return (
    <a href="#simulacao" aria-label="Ver simulação da nota de exemplo" className="group flex w-fit max-w-full items-center gap-3 rounded-2xl bg-white px-4 py-3.5 text-text shadow-xl transition motion-safe:hover:-translate-y-1 sm:gap-4 sm:px-5 sm:py-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-surface text-accent"><FileText size={23} /></span>
      <span>
        <span className="block text-sm font-medium text-text-3">Nota de exemplo</span>
        <strong className="block text-2xl font-semibold tracking-tight">{brl(sample.total)}</strong>
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-border text-accent group-hover:bg-accent-surface sm:ml-2"><ArrowUpRight size={19} /></span>
    </a>
  );
}

function initialReduction(scenario: Scenario) {
  return ["professional", "health", "rental"].includes(scenario);
}

const field = "block min-h-12 w-full min-w-0 rounded-xl border border-accent-border bg-white px-3 text-base font-medium text-text focus:border-accent focus:outline-2 focus:outline-accent aria-invalid:border-danger";

export function TaxPreview({ initialJob = defaultJob, compact = false }: { initialJob?: string; compact?: boolean }) {
  const [job, setJob] = useState(initialJob);
  const scenario = jobs.find(item => item.label === job)?.scenario;
  const [amount, setAmount] = useState(compact ? "" : decimal.format(sample.total / 100));
  const [includesTaxes, setIncludesTaxes] = useState(true);
  const [reduced, setReduced] = useState(() => !!scenario && initialReduction(scenario));
  const [iss, setIss] = useState("5");
  const [icms, setIcms] = useState("17");
  const [touched, setTouched] = useState(false);
  const rural = scenario === "rural";
  const rental = scenario === "rental";
  const local = rural ? "ICMS" : "ISS";
  const config = scenario && scenarios[scenario];
  const reduction = config && reduced ? config.reduction : 0;
  const cents = parseAmount(amount);
  const rate = scenario ? parseLocalRate(rural ? icms : iss, scenario) : null;
  const invalidAmount = !cents && (touched || !!amount);
  const result = cents && rate !== null && scenario
    ? simulateInvoice(cents, rate, reduction, includesTaxes)
    : null;
  // Preserve the customer's actual payment even when no exact cent price produces it.
  const rounding = includesTaxes && cents && result ? cents - result.total : 0;

  return (
    <div className={"ph-no-capture ph-mask grid min-w-0 items-start gap-6 " + (compact ? "" : "lg:grid-cols-2 lg:gap-16")}>
      <div className="@container min-w-0">
        {!compact && <>
          <p className="font-semibold text-accent">Simulador de 2027</p>
          <h2 id="demo-title" className="mt-3 text-4xl font-semibold tracking-[-0.045em] text-balance lg:text-5xl">Quanto da sua nota vai para impostos?</h2>
        </>}
        <p className="mt-3 leading-relaxed text-text-3">Escolha sua atividade e informe o valor de uma única nota. A estimativa considera o regime regular de IBS e CBS.</p>
        <label className="mt-5 block font-semibold">
          Profissão ou atividade
          <select value={job} className={field + " mt-2"} onChange={event => {
            const selected = jobs.find(item => item.label === event.target.value);
            if (selected) {
              setJob(selected.label);
              setReduced(initialReduction(selected.scenario));
            }
          }}>
            <option value="" disabled>Escolha uma atividade</option>
            {jobs.map(item => <option key={item.label}>{item.label}</option>)}
          </select>
        </label>
        <div className="mt-5 grid items-end gap-3 @min-[320px]:grid-cols-[minmax(0,1fr)_auto]">
          <label className="block min-w-0 font-semibold">
            {includesTaxes ? "Valor recebido" : "Preço sem IBS e CBS"}
            <span className={"mt-2 flex min-h-13 items-center gap-2 rounded-xl border bg-white px-3 focus-within:outline-2 focus-within:outline-accent " + (invalidAmount ? "border-danger" : "border-accent-border")}>
              <span aria-hidden="true" className="text-text-3">R$</span>
              <input type="text" inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0,00"
                className="min-w-0 flex-1 py-2 text-lg font-semibold tabular-nums outline-none sm:text-xl"
                value={amount} aria-invalid={invalidAmount} aria-describedby={invalidAmount ? "amount-error" : "amount-hint"}
                onChange={event => setAmount(event.target.value)} onFocus={event => event.target.select()}
                onBlur={() => {
                  setTouched(true);
                  if (cents) setAmount(decimal.format(cents / 100));
                }} />
            </span>
          </label>
          {scenario && !rental && (
            <label className="block font-semibold @min-[320px]:w-22 @min-[400px]:w-26">
              {local} (%)
              <input className={field + " mt-2 min-h-13 tabular-nums"} type="text" inputMode="decimal" autoComplete="off"
                value={rural ? icms : iss} onChange={event => (rural ? setIcms : setIss)(event.target.value)}
                onFocus={event => event.target.select()} aria-invalid={rate === null}
                aria-describedby={rate === null ? "rate-error" : "local-hint"} />
            </label>
          )}
        </div>
        {invalidAmount && <p className="mt-2 text-sm text-danger" id="amount-error" role="alert">Digite um valor de R$ 0,01 a R$ 999.999.999,99, com até duas casas decimais.</p>}
        {scenario && rate === null && <p className="mt-2 text-sm text-danger" id="rate-error" role="alert">{rural ? "Informe o ICMS entre 0,01% e 99,99%." : "Informe o ISS entre 2% e 5%."} Use até duas casas decimais.</p>}
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium" id="amount-hint">
          <input type="checkbox" checked={includesTaxes} onChange={event => setIncludesTaxes(event.target.checked)} className="size-4 shrink-0 accent-accent" />
          O valor já inclui IBS e CBS
        </label>
        {result && (
          <p aria-hidden="true" className={"mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-3 text-sm font-semibold text-accent " + (compact ? "" : "lg:hidden")}>
            Tributos estimados <strong className="text-lg tabular-nums">{brl(result.tax)}</strong>
          </p>
        )}
        {scenario && !rental && <p className="text-sm leading-relaxed text-text-3" id="local-hint">
          {rural ? "Ajuste o ICMS conforme o produto e o estado. Usamos 17% como exemplo." : "Confira o ISS do seu município. Usamos 5% como exemplo. Este cálculo não cobre ISS fixo ou isenção."}
        </p>}
        {config && <div className="mt-4 border-t border-accent-border pt-3">
          {config.reduction > 0 && !rental ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={reduced} onChange={event => setReduced(event.target.checked)} />
              Simular redução de {config.reduction}% no IBS e na CBS
            </label>
          ) : <p className="mb-1 font-semibold">{rental ? "Redução de 70% no IBS e na CBS" : "IBS e CBS sem redução"}</p>}
          <p className="text-sm leading-relaxed text-text-3">{config.condition}</p>
        </div>}
        <p className="mt-4 flex items-center gap-2 text-sm text-text-3"><LockKeyhole size={15} className="shrink-0" />Cálculo no seu dispositivo, sem cadastro.</p>
      </div>
      <div className={"min-w-0 rounded-2xl border border-accent-border/70 bg-white " + (compact ? "p-4" : "p-5 shadow-[0_18px_50px_-24px_#12396645] sm:p-8 lg:sticky lg:top-24")}>
        <div className="flex items-center justify-between gap-3 border-b border-border-soft pb-4">
          <NotaPFWordmark width={96} />
          <span className="text-right text-sm font-medium text-text-3">Estimativa · 2027</span>
        </div>
        <div aria-live="polite" aria-atomic="true">
          {result && rate !== null ? <>
            <p className="mt-5 text-sm font-medium text-text-3">{job}</p>
            <h3 className="mt-2 text-base font-medium">Tributos estimados na nota</h3>
            <strong className="block text-[clamp(1.4rem,4vw,2.5rem)] leading-tight font-semibold tracking-tight wrap-anywhere text-accent tabular-nums">{brl(result.tax)}</strong>
            <dl className="mt-5 space-y-3 text-sm text-text-3 tabular-nums">
              <Line label="Preço antes de IBS e CBS" amount={result.price} />
              {!rental && <Line label={local + " incluído · " + percent(rate / 100)} amount={result.local} />}
              <Line label="Base de IBS e CBS" amount={result.base} />
              <Line label={"CBS · " + percent(result.cbsRate / 1000)} amount={result.cbs} />
              <Line label={"IBS estadual e municipal · " + percent(result.ibsRate / 1000)} amount={result.ibs} />
              {rounding !== 0 && <Line label="Diferença de arredondamento" amount={rounding} />}
              <Line label={includesTaxes ? "Total recebido" : "Total da nota"} amount={result.total + rounding} emphasis />
              <Line label="Após esses tributos" amount={result.total + rounding - result.tax} />
            </dl>
          </> : <p className="py-6 text-text-3">Selecione sua atividade e preencha os valores para ver a estimativa.</p>}
        </div>
        <p className="mt-5 text-sm leading-relaxed text-text-3">Antes de créditos, sem retenções, IRPF ou INSS. A simulação não determina se você deve pagar esses tributos.</p>
        {result && scenario && reduction > 0 && ["health", "education", "construction"].includes(scenario) &&
          <p className="mt-2 text-sm leading-relaxed text-warn">Essa redução está disponível para simulação. A emissão de notas pela NotaPF ainda não aplica esse benefício.</p>}
        <details className="mt-2 text-sm leading-relaxed text-text-3">
          <summary className="cursor-pointer py-2 font-semibold text-accent">Como é feito o cálculo?</summary>
          <p>O preço inclui o ISS ou ICMS, quando aplicável. Descontamos esse imposto para calcular a base. Sobre ela aplicamos a CBS de 10,4% e duas parcelas de IBS de 0,05%, com a redução selecionada e arredondamento separado.</p>
          <p className="mt-2">Se o valor já inclui IBS e CBS, buscamos o preço que mais se aproxima desse total e destacamos eventuais centavos de diferença. Caso contrário, somamos os dois ao preço informado.</p>
          <p className="mt-2">Consulte a <a className="text-accent underline" href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm" target="_blank" rel="noopener noreferrer">LC 214/2025</a> e a <a className="text-accent underline" href="https://legis.senado.gov.br/norma/44612226/publicacao/44616287" target="_blank" rel="noopener noreferrer">Resolução SF 61/2026</a>.</p>
        </details>
        {!compact && <a href="#plano" className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-accent hover:underline">Conhecer o plano <ArrowRight size={17} /></a>}
      </div>
    </div>
  );
}

function Line({ label, amount, emphasis }: { label: string; amount: number; emphasis?: boolean }) {
  return <div className={"flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1" + (emphasis ? " border-t border-dashed border-border pt-4 text-base font-semibold text-text" : "")}><dt>{label}</dt><dd className="ml-auto font-semibold text-text">{brl(amount)}</dd></div>;
}

export function IndividualDemo() {
  return (
    <section id="simulacao" className="scroll-mt-20 bg-[#edf4ff]" aria-labelledby="demo-title">
      <div className="mx-auto max-w-[1248px] px-5 py-12 sm:px-10 lg:py-20">
        <TaxPreview />
      </div>
    </section>
  );
}
