import { useState } from "react";
import { ChartBar } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { QuestionnaireGroup } from "@/lib/platform-admin";

export const titles = {
  likely: "Provavelmente precisa",
  unlikely: "Provavelmente não precisa",
  review: "Precisa confirmar",
  registered: "Já tem CNPJ",
};

const colors = {
  likely: "var(--accent)",
  unlikely: "var(--info)",
  review: "var(--warn)",
  registered: "var(--text-4)",
};
const outcomes = Object.keys(titles) as QuestionnaireGroup["outcome"][];
const number = new Intl.NumberFormat("pt-BR");
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const top = 5;

export function field(row: QuestionnaireGroup, name: NonNullable<QuestionnaireGroup["answers"][number]["field"]>) {
  return row.answers.find(answer => answer.field === name)?.answer;
}

type Profession = { name: string; count: number; likely: number };

function summarize(rows: QuestionnaireGroup[]) {
  const counts = { likely: 0, unlikely: 0, review: 0, registered: 0 };
  const professions = new Map<string, Profession>();
  let total = 0;
  let unspecified = 0;
  for (const row of rows) {
    total += row.count;
    counts[row.outcome] += row.count;
    const name = field(row, "profession");
    if (!name || name === "Outro trabalho") {
      unspecified += row.count;
      continue;
    }
    const job = professions.get(name) ?? { name, count: 0, likely: 0 };
    job.count += row.count;
    if (row.outcome === "likely") job.likely += row.count;
    professions.set(name, job);
  }
  const ranking = [...professions.values()].sort((a, b) =>
    b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));
  return { counts, ranking, total, unspecified };
}

function ProfessionChart({ ranking, unspecified }: { ranking: Profession[]; unspecified: number }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? ranking : ranking.slice(0, top);
  return (
    <Card className="min-w-0 p-5">
      <h2 className="font-semibold">Profissões com mais respostas</h2>
      {ranking.length ? (
        <>
          <table className="mt-4 w-full table-fixed text-sm tabular-nums" aria-label="Avaliações por profissão">
            <thead className="text-right text-xs text-text-2">
              <tr>
                <th scope="col" className="text-left font-medium">Profissão</th>
                <th scope="col" className="w-24 font-medium text-accent">Provavelmente precisa</th>
                <th scope="col" className="w-14 font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(job => (
                <tr key={job.name} className="align-bottom">
                  <th scope="row" className="pt-3 text-left font-medium">
                    <span className="block pr-2 [overflow-wrap:anywhere]">{job.name}</span>
                    <span aria-hidden="true" className="mt-1.5 block h-2 overflow-hidden rounded-full bg-border-soft">
                      <span className="block h-full overflow-hidden rounded-full bg-text-4/65" style={{ width: 100 * job.count / ranking[0].count + "%" }}>
                        <span className="block h-full bg-accent" style={{ width: 100 * job.likely / job.count + "%" }} />
                      </span>
                    </span>
                  </th>
                  <td className="pb-3.5 text-right text-accent">{number.format(job.likely)}</td>
                  <td className="pb-3.5 text-right font-semibold">{number.format(job.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {ranking.length > top && (
            <button type="button" aria-expanded={expanded} className="mt-2 min-h-11 cursor-pointer text-sm font-semibold text-accent" onClick={() => setExpanded(!expanded)}>
              {expanded ? "Ver só as 5 primeiras" : `Ver todas as ${ranking.length} profissões`}
            </button>
          )}
          {unspecified > 0 && (
            <p className="mt-4 text-sm text-text-2">
              {number.format(unspecified)} {unspecified === 1 ? "avaliação sem profissão específica ficou fora da lista." : "avaliações sem profissão específica ficaram fora da lista."}
            </p>
          )}
        </>
      ) : (
        <div className="flex min-h-36 flex-col items-center justify-center gap-3 text-center text-sm text-text-2 @min-[48rem]:min-h-80">
          <ChartBar size={32} aria-hidden="true" className="text-text-4" />
          <p className="max-w-[32ch]">{unspecified
            ? "As avaliações selecionadas não informam uma profissão específica."
            : "As profissões aparecerão aqui quando houver respostas."}</p>
        </div>
      )}
    </Card>
  );
}

export function QuestionnaireCharts({ rows }: { rows: QuestionnaireGroup[] }) {
  const { counts, ranking, total, unspecified } = summarize(rows);
  let cumulative = 0;
  const segments = total === 0 ? [] : outcomes.map(key => {
    const start = cumulative;
    cumulative += counts[key];
    return `${colors[key]} ${100 * start / total}% ${100 * cumulative / total}%`;
  });
  return (
    <div className="@container">
      <div className="grid gap-5 @min-[48rem]:grid-cols-[2fr_3fr]">
        <Card className="min-w-0 self-start p-5 tabular-nums">
          <h2 className="font-semibold">Necessidade de CNPJ técnico</h2>
          <div aria-hidden="true" className="mx-auto my-5 size-40 max-w-full rounded-full bg-border p-3.5"
            style={total ? { backgroundImage: `conic-gradient(${segments.join(", ")})` } : undefined}>
            <div className="flex size-full flex-col items-center justify-center rounded-full bg-surface">
              <strong className="text-3xl tracking-tight">{number.format(total)}</strong>
              <span className="text-sm text-text-2">{total === 1 ? "avaliação" : "avaliações"}</span>
            </div>
          </div>
          <dl className="space-y-3 text-sm">
            {outcomes.map(key => (
              <div className="flex items-center justify-between gap-2" key={key}>
                <dt className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[key] }} />
                  {titles[key]}
                </dt>
                <dd className={key === "likely" ? "shrink-0 font-semibold text-accent" : "shrink-0 font-medium"}>
                  {number.format(counts[key])}{total > 0 && ` (${percent.format(counts[key] / total)})`}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
        <ProfessionChart ranking={ranking} unspecified={unspecified} />
      </div>
    </div>
  );
}
