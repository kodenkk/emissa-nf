// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { QuestionnaireGroup } from "@/lib/platform-admin";
import { afterEach, expect, it, vi } from "vitest";
import QuestionnaireAdmin from "@/app/(dashboard)/app/admin/questionario/page";

const report = vi.hoisted(() => vi.fn());
vi.mock("@/lib/platform-admin", () => ({ platformAdmin: { questionnaire: report } }));
afterEach(cleanup);

function group(name: string, count: number, outcome: QuestionnaireGroup["outcome"]): QuestionnaireGroup {
  return {
    outcome, count, latest: "2026-12-16",
    answers: [
      { field: "activity", question: "Fonte", answer: "Serviços" },
      { field: "profession", question: "Profissão", answer: name },
      { question: "Receita", answer: outcome === "likely" ? "Faixa maior" : "Faixa menor" },
    ],
  };
}

it("combines groups by profession, separating likely results from other outcomes", async () => {
  report.mockResolvedValueOnce([
    group("Outro trabalho", 6, "review"),
    group("Pedreiro", 4, "likely"),
    group("Diarista", 3, "unlikely"),
    group("Diarista", 2, "likely"),
    { outcome: "registered", count: 1, latest: "2026-12-15", answers: [
      { field: "activity", question: "Fonte", answer: "Aluguel" },
    ] },
  ]);
  render(<QuestionnaireAdmin />);
  const table = await screen.findByRole("table", { name: "Avaliações por profissão" });
  const rows = within(table).getAllByRole("row").slice(1);
  expect(rows.map(row => Array.from(row.querySelectorAll("th,td"), cell => cell.textContent)))
    .toEqual([["Diarista", "2", "5"], ["Pedreiro", "4", "4"]]);
  expect(screen.getByText(/7 avaliações sem profissão/)).toBeTruthy();
  expect(screen.getAllByText("6 (37,5%)")).toHaveLength(2);
  expect(screen.getByText("1 (6,3%)")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "likely" } });
  expect(screen.getByText("6 (100%)")).toBeTruthy();
  expect(within(table).getAllByRole("rowheader").map(cell => cell.textContent)).toEqual(["Pedreiro", "Diarista"]);
  fireEvent.change(screen.getByLabelText("Atividade"), { target: { value: "Aluguel" } });
  expect(screen.getByText(/Nenhuma resposta corresponde/)).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  fireEvent.click(screen.getByText("Limpar filtros"));
  expect(screen.getByText("16 de 16 avaliações no período")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Atividade"), { target: { value: "Aluguel" } });
  expect(screen.getByText(/não informam uma profissão/)).toBeTruthy();
  expect(screen.getByText("1 (100%)")).toBeTruthy();
});

it("ranks all groups independently of pagination and expands beyond the first five jobs", async () => {
  report.mockResolvedValueOnce(Array.from({ length: 21 }, (_, i) => group("Profissão " + (i + 1), 21 - i, "likely")));
  render(<QuestionnaireAdmin />);
  const table = await screen.findByRole("table");
  expect(within(table).getAllByRole("rowheader")).toHaveLength(5);
  fireEvent.click(screen.getByRole("button", { name: "Ver todas as 21 profissões" }));
  expect(within(table).getByText("Profissão 21")).toBeTruthy();
  expect(screen.getByText("231 (100%)")).toBeTruthy();
  fireEvent.click(screen.getByText("Ver só as 5 primeiras"));
  expect(within(table).getAllByRole("rowheader")).toHaveLength(5);
});

it("counts submissions, filters occupations and changes the period", async () => {
  report.mockResolvedValueOnce([
    { outcome: "likely", latest: "2026-12-15", count: 3, answers: [
      { field: "activity", question: "Fonte", answer: "Serviços" },
      { field: "profession", question: "Trabalho", answer: "Médico ou médica · CRM" },
    ] },
    { outcome: "review", latest: "2026-12-14", count: 2, answers: [{ field: "activity", question: "Fonte", answer: "Aluguel" }] },
  ]).mockResolvedValueOnce([]);
  render(<QuestionnaireAdmin />);
  expect(await screen.findByText("5 de 5 avaliações no período")).toBeTruthy();
  expect(screen.getByText("3 (60%)")).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "medico" } });
  expect(screen.getByText("3 de 5 avaliações no período")).toBeTruthy();
  expect(screen.getByText("3 envios")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Período"), { target: { value: "7" } });
  expect(await screen.findByText(/Nenhuma avaliação compartilhada/)).toBeTruthy();
  expect(report).toHaveBeenLastCalledWith("7", expect.any(AbortSignal));
});
