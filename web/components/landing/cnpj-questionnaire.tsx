"use client";

import { useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, BriefcaseBusiness, Car, Check, ChevronDown,
  CircleCheck, CircleHelp, ClipboardList, House, LockKeyhole, RotateCcw,
  Sprout, UserRound, Wrench, type LucideIcon,
} from "lucide-react";
import { firstQuestion, workProfile, GUIDE_PDF, OCCUPATIONS, CNPJ_LAW, CNPJ_DECREE, type Question, type Result } from "@/lib/cnpj-questionnaire";
import { REVENUE_GUIDE, registrationLink } from "@/lib/issuer-kind";
import { rememberLocale } from "@/components/locale-switcher";
import { issuanceOffer } from "@/lib/issuance-offer";
import { jobs, scenarios } from "@/lib/individual-simulation";
import { TaxPreview } from "./individual-demo";

type Answer = { question: Question; choice: number; monthly: boolean };

function ResultSimulation({ result, history }: { result: Result; history: Answer[] }) {
  if (!result.profile || result.status === "unlikely" || result.status === "review") return null;
  const profession = history.find(answer => answer.question.searchPlaceholder);
  const label = profession?.question.options[profession.choice].label;
  const job = result.profile === "prpf" ? scenarios.rural.jobs[0]
    : result.profile === "pfae_rental" ? scenarios.rental.jobs[0]
    : jobs.find(item => item.label === label)?.label;
  // Do not silently substitute standard taxation for a special activity.
  if (label && !job && label !== "Outro trabalho") return null;
  return (
    <details className="group mt-5 rounded-2xl border border-accent-border bg-accent-surface px-3 sm:px-5">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 py-3 font-semibold text-accent">
        Simular os impostos da minha nota <ChevronDown size={18} className="shrink-0 group-open:rotate-180" />
      </summary>
      <div className="pb-4">
        <TaxPreview compact initialJob={job ?? ""} />
      </div>
    </details>
  );
}

function labelFor({ question, choice, monthly }: Answer) {
  const amount = monthly && question.monthly ? question.monthly[choice] : question.options[choice].label;
  if (!question.monthly) return amount;
  return amount + (monthly ? " · média por mês" : " · no ano");
}

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function matchingOptions(question: Question, query: string) {
  const options = question.options.map((option, index) => ({ ...option, index }));
  if (!question.searchPlaceholder || !query.trim()) return options;
  const words = normalize(query.trim()).split(/\s+/);
  return options.filter(({ label, keywords }) => {
    if (!keywords) return true; // Always allow “Outro trabalho”.
    const text = normalize(label + " " + keywords);
    return words.every(word => text.includes(word));
  });
}

const initialProfessions = 7;
const profileIcons = [BadgeCheck, BriefcaseBusiness, Wrench, Car, CircleHelp];
const icons = [BriefcaseBusiness, House, Sprout, UserRound, CircleHelp];
const button = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-info disabled:cursor-not-allowed disabled:bg-track disabled:text-text-3";
const outcomes: Record<Result["status"], { title: string; Icon: LucideIcon }> = {
  likely: { title: "Você provavelmente precisa do CNPJ técnico.", Icon: ClipboardList },
  unlikely: { title: "Você provavelmente não precisa do CNPJ técnico.", Icon: CircleCheck },
  review: { title: "Seu caso precisa de confirmação.", Icon: CircleHelp },
  registered: { title: "Você já tem o cadastro para essa atividade.", Icon: CircleCheck },
};

const privacyNote = "O questionário não pede CPF nem e-mail.";
const guidanceNote = "Esta é uma estimativa para a atividade que você escolheu. Se tiver outras rendas ou estiver perto do valor indicado, confirme a regra com a Receita.";

type Submission = { key: string; id: string; status: "pending" | "success" | "error" };

function useQuestionnaireSharing() {
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<Submission["status"] | null>(null);
  const last = useRef<Submission | null>(null);

  function reset() {
    last.current = null;
    setStatus(null);
    setConsent(false);
  }

  async function submit(answers: Answer[]) {
    if (!consent) return;
    const choices = answers.map(answer => answer.choice);
    const monthly = answers.flatMap(({ monthly, question }, index) => monthly && question.monthly ? [index] : []);
    const key = JSON.stringify([choices, monthly]);
    const previous = last.current;
    if (previous?.key === key && previous.status !== "error") {
      setStatus(previous.status);
      return;
    }

    // Keep the same id on retry. A late response must not update a new evaluation.
    const attempt: Submission = { key, id: previous?.key === key ? previous.id : "", status: "pending" };
    last.current = attempt;
    setStatus("pending");
    try {
      if (!attempt.id) attempt.id = crypto.randomUUID();
      const response = await fetch("/api/proxy/v1/questionnaire", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: attempt.id, version: 1, consent, choices, monthly }),
        signal: AbortSignal.timeout(15000),
        keepalive: true,
      });
      attempt.status = response.status === 204 ? "success" : "error";
    } catch {
      attempt.status = "error";
    }
    if (last.current === attempt) setStatus(attempt.status);
  }

  return { consent, setConsent, status, submit, reset };
}

function PlanConclusion() {
  return (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold text-accent">
        <ClipboardList size={20} aria-hidden="true" /> Conclusão
      </div>
      <h2 className="mt-5 mb-6 text-balance text-[clamp(1.65rem,8.6vw,2.875rem)] leading-[1.08] font-[650] tracking-[-0.035em]">
        <span className="mb-1.5 block text-[clamp(1.125rem,4.5vw,1.375rem)] leading-[1.3] font-medium tracking-[-0.015em]">Você precisa ter um</span>{" "}
        <span className="block">CNPJ técnico</span>{" "}
        <span className="block text-accent">e emitir nota fiscal.</span>
      </h2>
      <a href={issuanceOffer.href} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 py-3 text-[clamp(15px,4.6vw,16px)] font-semibold text-white transition-colors hover:bg-info focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-accent sm:w-auto sm:gap-3 sm:px-5 sm:text-[17px]">
        Descubra como fazer <ArrowRight size={17} className="shrink-0" aria-hidden="true" />
      </a>
      <details open className="group mt-4.5 text-sm text-text-3">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 font-semibold text-accent hover:underline">
          Como chegamos a essa conclusão? <ChevronDown size={16} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <p className="mb-2 text-pretty">A estimativa considera a atividade que você informou. Se tiver outras rendas ou estiver perto do limite, confirme a regra com a <a href={REVENUE_GUIDE} target="_blank" rel="noopener noreferrer" className="hover:underline">Receita Federal</a>.</p>
        <p className="mb-2 text-pretty">
          Referência legal · <a href="https://www.planalto.gov.br/ccivil_03/constituicao/emendas/emc/emc132.htm" target="_blank" rel="noopener noreferrer" className="hover:underline">Emenda Constitucional nº 132/2023</a> e <a href={CNPJ_LAW} target="_blank" rel="noopener noreferrer" className="hover:underline">legislação relacionada</a>.
        </p>
      </details>
    </>
  );
}

function Guidance({ result, history }: { result: Result; history: Answer[] }) {
  if (result.status === "likely" && result.profile !== "prpf" && !result.checkOccupation) {
    return <PlanConclusion />;
  }
  const { title, Icon } = outcomes[result.status];
  return (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold text-accent">
        <Icon size={20} /> Resultado para 2027
      </div>
      <h2 className="mt-4 text-balance text-[clamp(1.65rem,3vw,2.25rem)] leading-[1.1] font-semibold tracking-tight">{title}</h2>
      <p className="mt-4 leading-relaxed text-text-2">{result.reason}</p>
      <div className="my-5 rounded-xl bg-accent-surface p-4 sm:p-5">
        <h3 className="font-semibold">O que fazer agora</h3>
        <p className="mt-1.5 text-[15px] leading-relaxed">{result.next}</p>
      </div>
      {result.status === "registered" && result.profile ? (
        <a href={registrationLink(result.profile)} onClick={() => rememberLocale("pt")} className={button}>
          Cadastrar na NotaPF <ArrowRight size={17} />
        </a>
      ) : (
        <a href={result.checkOccupation ? OCCUPATIONS : REVENUE_GUIDE} target="_blank" rel="noopener noreferrer" className={button}>
          {result.checkOccupation ? "Ver lista de trabalhos (PDF)" : "Ver o guia da Receita"} <ArrowUpRight size={17} />
        </a>
      )}
      <p className="mt-5 text-sm leading-relaxed text-text-3">
        {guidanceNote}
      </p>
      <details className="group mt-4 text-sm">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-accent">
          De onde vêm essas informações? <ChevronDown size={16} className="group-open:rotate-180" />
        </summary>
        <p className="mb-3 leading-relaxed">Referências de dezembro de 2026 para 2027. As regras e os valores podem mudar. O questionário não abre um CNPJ nem substitui uma consulta à Receita.</p>
        <ul className="space-y-3 text-accent underline underline-offset-4">
          <li><a href={GUIDE_PDF} target="_blank" rel="noopener noreferrer">Guia da Receita Federal, versão 1.2 (PDF)</a></li>
          <li><a href={CNPJ_LAW} target="_blank" rel="noopener noreferrer">Lei Complementar 214, arts. 6, 21, 26, 164 e 251</a></li>
          <li><a href={CNPJ_DECREE} target="_blank" rel="noopener noreferrer">Decreto 12.955, arts. 25, 105, 239 e 382</a></li>
        </ul>
      </details>
      <ResultSimulation result={result} history={history} />
    </>
  );
}

export function CnpjQuestionnaire() {
  const sharing = useQuestionnaireSharing();
  const [history, setHistory] = useState<Answer[]>([]);
  const [choice, setChoice] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [monthly, setMonthly] = useState(true);
  const panel = useRef<HTMLDivElement>(null);
  const last = history.at(-1);
  const current = last ? last.question.options[last.choice].to : firstQuestion;
  const canAdvance = choice !== null && sharing.consent;
  const step = "status" in current ? 2 : last ? 1 : 0;
  const first = history[0];
  const activity = first && first.question.options[first.choice].label;

  const matches = "status" in current ? [] : matchingOptions(current, query);
  const collapsed = "searchPlaceholder" in current && !expanded && !query.trim() && matches.length > initialProfessions + 1;
  const options = collapsed ? [...matches.slice(0, initialProfessions), ...matches.slice(-1)] : matches;
  const context = "searchPlaceholder" in current && last ? last.question.options[last.choice].label : activity;

  function navigate(answers: Answer[], previous?: Answer) {
    setHistory(answers);
    setChoice(previous?.choice ?? null);
    setQuery("");
    setExpanded((previous?.choice ?? -1) >= initialProfessions);
    const answer = answers.at(-1);
    const next = answer?.question.options[answer.choice].to;
    setMonthly(previous?.monthly ?? !(next && "preferAnnual" in next && next.preferAnnual));
    // Keep each new question in view, including when editing a long summary.
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      if (panel.current && panel.current.getBoundingClientRect().top < 0) {
        panel.current.scrollIntoView({ block: "start", behavior: "instant" });
      }
    });
  }

  function edit(index: number) {
    navigate(history.slice(0, index), history[index]);
  }

  return (
    <main className="ph-no-capture ph-mask mx-auto grid max-w-[1200px] items-start gap-6 px-4 py-7 sm:px-10 sm:py-12 lg:grid-cols-[0.8fr_1.25fr] lg:gap-16 lg:py-16">
      <div className="px-1 lg:pt-5">
        <p className="text-sm font-medium text-accent">Pessoa física · 2027</p>
        <h1 className="mt-2 text-balance text-3xl leading-[1.06] font-semibold tracking-[-0.04em] sm:text-4xl lg:mt-4 lg:text-[clamp(2.6rem,4vw,3.5rem)]">
          Preciso de um <span className="text-accent">CNPJ técnico?</span>
        </h1>
        <ol aria-label="Etapas" className="mt-6 flex justify-between gap-2 sm:justify-start sm:gap-7 lg:mt-10 lg:flex-col lg:gap-5">
          {["Atividade", "Perguntas", "Resultado"].map((label, index) => (
            <li key={label} aria-current={index === step ? "step" : undefined}
              className={`flex items-center gap-1.5 text-xs font-medium sm:gap-3 sm:text-base ${index === step ? "text-accent" : "text-text-3"}`}>
              <span aria-hidden className={`grid size-6 place-items-center rounded-full border text-xs sm:size-8 sm:text-sm ${index <= step ? "border-accent bg-accent font-semibold text-white" : "border-border-strong"}`}>
                {index < step ? <Check size={15} /> : index + 1}
              </span>
              {label}
            </li>
          ))}
        </ol>
        <p className="mt-8 hidden max-w-[31ch] items-start gap-2.5 text-sm leading-relaxed text-text-3 lg:flex">
          <LockKeyhole size={16} className="mt-1 shrink-0" />{privacyNote}
        </p>
      </div>

      <div ref={panel} tabIndex={-1} aria-label="Questionário sobre CNPJ técnico" role="region"
        className="min-w-0 scroll-mt-4 rounded-2xl border border-border bg-surface p-5 text-text shadow-[0_4px_20px_rgba(7,29,65,0.07)] scheme-light focus:outline-none sm:p-9">
        {"status" in current ? (
          <>
            <Guidance result={current} history={history} />
            {sharing.consent && sharing.status && (
              <div className="my-4 text-sm">
                {sharing.status === "error" ? (
                  <div role="alert" className="text-danger">
                    Não foi possível confirmar o envio das respostas. Seu resultado continua disponível.
                    <button type="button" onClick={() => void sharing.submit(history)}
                      className="block min-h-11 cursor-pointer font-semibold underline">Tentar novamente</button>
                  </div>
                ) : (
                  <p role="status" className="flex items-center gap-2 text-ok">
                    {sharing.status === "success" && <CircleCheck size={16} />}
                    {sharing.status === "success" ? "Respostas salvas pela NotaPF." : "Salvando suas respostas…"}
                  </p>
                )}
              </div>
            )}
            <section className="mt-3 border-t border-border pt-5">
              <h3 className="font-semibold">Suas respostas</h3>
              <ol className="mt-1 divide-y divide-border">
                {history.map((answer, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="text-text-3">{answer.question.title}</p>
                      <p className="mt-1 font-medium">{labelFor(answer)}</p>
                    </div>
                    <button type="button" onClick={() => edit(i)} aria-label={`Alterar resposta ${i + 1}`} className="min-h-11 cursor-pointer font-semibold text-accent hover:underline">Alterar</button>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={() => { sharing.reset(); navigate([]); }} className="mt-3 flex min-h-11 cursor-pointer items-center gap-2 font-semibold hover:underline">
                <RotateCcw size={16} /> Refazer questionário
              </button>
            </section>
          </>
        ) : (
          <form key={history.length} onSubmit={(event) => {
            event.preventDefault();
            if (!canAdvance) return;
            const answers = [...history, { question: current, choice, monthly }];
            if ("status" in current.options[choice].to) void sharing.submit(answers);
            navigate(answers);
          }}>
            <div aria-live="polite" aria-atomic="true">
              <p className="text-sm font-semibold text-accent">Pergunta {history.length + 1}{context && " · " + context}</p>
              <h2 id="question-title" className="mt-3 text-balance text-[clamp(1.5rem,2.5vw,2rem)] leading-[1.15] font-semibold tracking-tight">{current.title}</h2>
              <p id="question-hint" className="mt-3 text-[15px] leading-relaxed text-text-2">{current.hint}</p>
            </div>
            {current.explanation && (
              <details className="group mt-2 text-sm">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-accent">
                  {current.explanation.title} <ChevronDown size={16} className="group-open:rotate-180" />
                </summary>
                <p className="leading-relaxed text-text-2">{current.explanation.text}</p>
              </details>
            )}
            {current.searchPlaceholder && (
              <div className="mt-4">
                <input type="search" autoComplete="off" aria-label="Buscar profissão" placeholder={current.searchPlaceholder}
                  value={query} onChange={event => { setQuery(event.target.value); setChoice(null); }}
                  className="min-h-12 w-full rounded-lg border border-border-strong bg-white px-3 text-base placeholder:text-text-4 focus-visible:ring-2 focus-visible:ring-accent" />
                <p aria-live="polite" className="mt-2 text-sm text-text-2">
                  {options.length === 1 ? "Tente outra palavra, volte para mudar de perfil ou escolha “Outro trabalho”." : "Sugestões de profissão"}
                </p>
              </div>
            )}
            {current.monthly && (
              <div className="mt-5">
                <div role="group" aria-label="Como comparar os valores" className="flex gap-1 rounded-xl bg-track p-1">
                  {["Por mês", "No ano"].map((period, index) => {
                    const active = monthly === (index === 0);
                    return (
                      <button key={period} type="button" aria-pressed={active}
                        onClick={() => { if (!active) { setMonthly(!monthly); setChoice(null); } }}
                        className={`min-h-11 flex-1 cursor-pointer rounded-lg text-sm font-semibold ${active ? "bg-white text-accent shadow-sm" : "text-text-2"}`}>
                        {period}
                      </button>
                    );
                  })}
                </div>
                <p id="period-hint" aria-live="polite" className="mt-3 text-sm text-text-2">
                  {monthly ? "Use a média dos 12 meses. Se o valor muda muito ou fica perto do limite, escolha “No ano”." : "Considere o total de janeiro a dezembro."}
                </p>
              </div>
            )}
            <fieldset aria-labelledby="question-title" aria-describedby={current.monthly ? "question-hint period-hint" : "question-hint"} className="mt-4 grid min-w-0 gap-2.5">
              {options.map(option => {
                const { index } = option;
                const selected = choice === index;
                const Icon = current === firstQuestion ? icons[index] : current === workProfile ? profileIcons[index] : null;
                return (
                  <label key={option.label} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-accent has-focus-visible:ring-offset-2 sm:px-4 ${selected ? "border-accent bg-accent-surface" : "border-border bg-white hover:border-accent"}`}>
                    <input type="radio" name="answer" aria-label={option.examples ? option.label : undefined} aria-describedby={option.examples ? "example-" + index : undefined} className="sr-only" checked={selected} onChange={() => setChoice(index)} />
                    {Icon && <Icon className="shrink-0 text-accent" size={20} />}
                    <span className="min-w-0 flex-1 text-[15px] font-medium">
                      {monthly && current.monthly ? current.monthly[index] : option.label}
                      {option.examples && (
                        <span id={"example-" + index} className="mt-1 block text-sm font-normal text-text-2">{option.examples}</span>
                      )}
                    </span>
                    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border ${selected ? "border-accent bg-accent text-white" : "border-border-strong"}`}>
                      {selected && <Check size={13} strokeWidth={3} />}
                    </span>
                  </label>
                );
              })}
              {collapsed && (
                <button type="button" onClick={() => setExpanded(true)}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 text-sm font-semibold text-accent hover:underline">
                  Ver mais profissões <ChevronDown size={16} />
                </button>
              )}
            </fieldset>
            {current === firstQuestion && (
              <label className="mt-5 flex cursor-pointer items-start gap-3 border-t border-border pt-4 text-sm leading-relaxed">
                <input type="checkbox" required autoComplete="off" checked={sharing.consent}
                  onChange={event => sharing.setConsent(event.target.checked)}
                  className="mt-0.5 size-5 shrink-0 cursor-pointer accent-accent" />
                <span>
                  <span className="font-medium">Autorizo a NotaPF a salvar e analisar minhas respostas e o resultado para melhorar o serviço.</span>
                  <span className="mt-1 block text-text-2">Esta autorização é obrigatória para avançar. O envio acontece ao clicar em “Ver resultado” e inclui a faixa de renda, se informada.</span>
                </span>
              </label>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              {last && <button type="button" onClick={() => edit(history.length - 1)} className="flex min-h-11 cursor-pointer items-center gap-1 text-sm font-semibold hover:underline">
                <ArrowLeft size={16} /> Voltar
              </button>}
              <button disabled={!canAdvance} className={button + " ml-auto cursor-pointer"}>
                {choice !== null && "status" in current.options[choice].to ? "Ver resultado" : "Continuar"} <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}
      </div>
      <p className="flex items-center gap-2 text-xs text-text-3 lg:hidden">
        <LockKeyhole size={14} className="shrink-0" /> {privacyNote}
      </p>
    </main>
  );
}
