"use client";

import { useEffect, useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { platformAdmin, type QuestionnaireGroup } from "@/lib/platform-admin";
import { field, QuestionnaireCharts, titles } from "./charts";

const total = (rows: QuestionnaireGroup[]) => rows.reduce((sum, row) => sum + row.count, 0);
const control = "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text";
const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Report({ rows }: { rows: QuestionnaireGroup[] }) {
  const [activity, setActivity] = useState("");
  const [outcome, setOutcome] = useState("");
  const [search, setSearch] = useState("");
  const activities = [...new Set(rows.map(row => field(row, "activity")))].filter(Boolean);
  const filtered = rows.filter(row => (!activity || field(row, "activity") === activity) &&
    (!outcome || row.outcome === outcome) &&
    normalize([field(row, "profile"), field(row, "profession")].join(" ")).includes(normalize(search.trim())));
  const count = total(filtered);
  const periodTotal = total(rows);

  if (!rows.length) return (
    <>
      <p role="status">Nenhuma avaliação compartilhada neste período.</p>
      <QuestionnaireCharts rows={rows} />
    </>
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <select className={control} aria-label="Atividade" value={activity} onChange={e => setActivity(e.target.value)}>
          <option value="">Todas as atividades</option>
          {activities.map(label => <option key={label}>{label}</option>)}
        </select>
        <select className={control} aria-label="Resultado" value={outcome} onChange={e => setOutcome(e.target.value)}>
          <option value="">Todos os resultados</option>
          {Object.entries(titles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <input className={control} type="search" aria-label="Perfil ou profissão" placeholder="Buscar perfil ou profissão" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p role="status">{count ? `${count} de ${periodTotal} ${periodTotal === 1 ? "avaliação" : "avaliações"} no período` : "Nenhuma resposta corresponde aos filtros."}</p>
        {(activity || outcome || search) && (
          <button type="button" className="cursor-pointer font-semibold text-accent" onClick={() => {
            setActivity(""); setOutcome(""); setSearch("");
          }}>Limpar filtros</button>
        )}
      </div>
      {count > 0 && (
        <>
          <QuestionnaireCharts rows={filtered} />
          <ResponseList rows={filtered} />
        </>
      )}
    </>
  );
}

function ResponseList({ rows }: { rows: QuestionnaireGroup[] }) {
  const [limit, setLimit] = useState(20);
  return (
      <Card className="ph-no-capture ph-mask divide-y divide-border">
        <div className="p-5">
          <h2 className="font-semibold">Respostas mais frequentes</h2>
          <p className="mt-1 text-sm text-text-3">Respostas iguais aparecem juntas. Abra uma linha para ver as perguntas e as escolhas.</p>
        </div>
        {rows.slice(0, limit).map(row => (
          <details key={JSON.stringify(row.answers)} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold">{field(row, "profession") ?? field(row, "activity")}</h3>
                <p className="mt-1 text-sm text-text-3">{titles[row.outcome]} · Última em {row.latest.split("-").reverse().join("/")}</p>
              </div>
              <span className="text-sm font-semibold">{row.count} {row.count === 1 ? "envio" : "envios"}</span>
              <ChevronDown size={16} className="group-open:rotate-180" />
            </summary>
            <dl className="grid gap-3 px-5 pb-5 text-sm">
              {row.answers.map(({ question, answer }, i) => (
                <div key={i}><dt className="text-text-3">{question}</dt><dd className="font-medium">{answer}</dd></div>
              ))}
            </dl>
          </details>
        ))}
        {rows.length > limit && <button type="button" className="w-full cursor-pointer p-4 text-sm font-semibold text-accent" onClick={() => setLimit(limit + 20)}>Ver mais respostas</button>}
      </Card>
  );
}

export default function QuestionnaireAdmin() {
  const [days, setDays] = useState("30");
  const [refresh, setRefresh] = useState(0);
  const [rows, setRows] = useState<QuestionnaireGroup[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    platformAdmin.questionnaire(days, controller.signal).then(
      data => { if (!controller.signal.aborted) setRows(data); },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [days, refresh]);

  function reload(period: string) {
    setRows(null);
    setFailed(false);
    setDays(period);
    setRefresh(value => value + 1);
  }

  return (
    <div className="ph-no-capture ph-mask flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader title="Questionário de CNPJ técnico" />
        <div className="flex items-center gap-3">
          <select className={control} aria-label="Período" value={days} onChange={e => reload(e.target.value)}>
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="all">Todo o período</option>
          </select>
          <button type="button" onClick={() => reload(days)} className="cursor-pointer p-3" aria-label="Atualizar"><RefreshCw size={18} /></button>
        </div>
      </div>
      <p className="text-sm text-text-3">Apenas avaliações compartilhadas voluntariamente. Uma pessoa pode fazer mais de um envio.</p>
      {failed ? <p role="alert">Não foi possível carregar as respostas. Tente atualizar.</p> :
        rows ? <Report rows={rows} /> : <p role="status">Carregando respostas…</p>}
    </div>
  );
}
