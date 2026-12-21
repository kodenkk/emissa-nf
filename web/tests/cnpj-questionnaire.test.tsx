// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CnpjQuestionnaire } from "@/components/landing/cnpj-questionnaire";
import { firstQuestion, workProfile, type Question, type Result } from "@/lib/cnpj-questionnaire";
import { registrationLink } from "@/lib/issuer-kind";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function follow(steps: number[]) {
  let current: Question | Result = firstQuestion;
  for (const index of steps) {
    if ("status" in current) throw new Error("Unexpected early outcome");
    current = current.options[index].to;
  }
  if (!("status" in current)) throw new Error("Unanswered: " + current.title);
  return current;
}

const independent = [0, 0, 0];
const cleaner = [...independent, 2, 0];
const driver = [...independent, 3, 0];
const allJobs = workProfile.options[4].to as Question;
const other = [...independent, 4, allJobs.options.length - 1];
const rental = [1, 0, 0];
const rural = [2, 0, 0, 0, 0];
it.each<[string, number[], Result["status"]]>([
  ["salary only", [3], "unlikely"],
  ["other situations", [4], "review"],
  ["services already registered", [0, 1], "registered"],
  ["unsure about existing number can continue", [0, 2, 0, 0, 0], "likely"],
  ["services under the regular regime", [...cleaner, 0, 0, 0, 1], "likely"],
  ["occasional service", [0, 0, 1], "review"],
  ["services invoiced only by a company", [0, 0, 2], "unlikely"],
  ["individual work alongside company", [0, 0, 3], "review"],
  ["mixed services", [...other, 2], "review"],
  ["annual revenue at or above 55k", [...cleaner, 1], "likely"],
  ["eligible low revenue", [...cleaner, 0, 0, 0, 0], "unlikely"],
  ["lawyer", [...independent, 0, 1], "likely"],
  ["freelance photographer", [...independent, 1, 2, 0, 0, 0, 0], "unlikely"],
  ["freight driver", [...independent, 3, 4], "review"],
  ["unknown occupation", [...other, 3, 0], "review"],
  ["shareholder", [...cleaner, 0, 1], "likely"],
  ["two stores", [...cleaner, 0, 0, 1], "likely"],
  ["private transport below 220k", [...driver, 0, 0, 0, 0], "unlikely"],
  ["private transport at or above 220k", [...driver, 1], "likely"],
  ["up to 3 properties and no current year trigger", [...rental, 0, 0], "unlikely"],
  ["4 properties and previous year above threshold", [...rental, 1, 0], "likely"],
  ["4 properties but below the thresholds", [...rental, 1, 1, 1, 1], "unlikely"],
  ["current year threshold crossed", [...rental, 0, 1, 0], "likely"],
  ["current year unknown income", [...rental, 0, 1, 2], "review"],
  ["current year unknown properties", [...rental, 0, 2], "review"],
  ["uncertain adjusted amount", [...rental, 1, 2], "review"],
  ["farm under regular regime", [...rural, 0, 2], "likely"],
  ["already paying before assessment", [...rural, 0, 1], "review"],
  ["vertical integration only", [2, 0, 1, 0], "unlikely"],
  ["farm started mid-year", [2, 0, 0, 1], "review"],
  ["farm with partners", [2, 0, 0, 0, 1], "review"],
  ["farm below annual limit", [...rural, 0, 0], "unlikely"],
  ["farm exactly at limit or uncertain", [...rural, 1], "review"],
  ["farm excess up to 20%", [...rural, 2], "likely"],
  ["farm excess above 20%", [...rural, 3], "likely"],
])("%s", (_description, steps, status) => expect(follow(steps).status).toBe(status));

it("every branch terminates with a reason and a next step", () => {
  function visit(node: Question | Result, seen: Set<Question>) {
    if ("status" in node) {
      expect(node.reason).toBeTruthy();
      expect(node.next).toBeTruthy();
      return;
    }
    expect(seen.has(node)).toBe(false);
    if (node.monthly) expect(node.monthly).toHaveLength(node.options.length);
    expect(node.options.length).toBeGreaterThan(1);
    expect([node.title, node.hint, ...node.options.map(o => o.label)].join(" ")).not.toMatch(/\bIBS\b|\bCBS\b|regime regular|nanoempreendedor|simples nacional|\bMEI\b|receita bruta|anexo XI|impedimento|contribuinte|contador para|20%/i);
    for (const option of node.options) visit(option.to, new Set([...seen, node]));
  }
  visit(firstQuestion, new Set());
});

function answer(name: string) {
  fireEvent.click(screen.getByRole("radio", { name }));
  fireEvent.click(screen.getByRole("button", { name: /Continuar|Ver resultado/ }));
}

const consentBox = () => screen.getByRole("checkbox", { name: /Autorizo a NotaPF/ }) as HTMLInputElement;

function startWithConsent() {
  const post = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", post);
  render(<CnpjQuestionnaire />);
  fireEvent.click(consentBox());
  return post;
}

it("blocks empty choices, restores the previous answer, discards obsolete branches and restarts", () => {
  startWithConsent();
  expect(screen.getByRole("button", { name: "Continuar" }).hasAttribute("disabled")).toBe(true);
  answer("Alugo imóveis");
  answer("Ainda não");
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(screen.getByRole("radio", { name: "Ainda não", checked: true })).toBeTruthy();
  answer("Sim, já tenho");
  expect(screen.getByRole("link", { name: "Cadastrar na NotaPF" }).getAttribute("href")).toBe(registrationLink("pfae_rental"));
  fireEvent.click(screen.getByRole("button", { name: "Alterar resposta 1" }));
  answer("Recebo apenas salário como empregado");
  expect(screen.getByText(/provavelmente não precisa/)).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Descubra como fazer" })).toBeNull();
  expect(screen.queryByText(/Inclui orientação passo a passo/)).toBeNull();
  expect(screen.queryByText("Alugo imóveis")).toBeNull();
  expect(screen.queryByText("Cadastrar na NotaPF")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Refazer questionário" }));
  expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  expect(screen.getByText(firstQuestion.title)).toBeTruthy();
});


function startJob() {
  const post = startWithConsent();
  answer("Presto serviços por conta própria");
  answer("Ainda não");
  answer("Atendo clientes em meu nome como parte do meu trabalho");
  return post;
}

const clickButton = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it("leads to the plan from the concise conclusion and opens its explanation by default", () => {
  const post = startJob();
  answer("Profissional com registro em conselho");
  answer("Médico ou médica · CRM");
  expect(screen.getByText("Conclusão")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Você precisa ter um CNPJ técnico e emitir nota fiscal." })).toBeTruthy();
  const offer = screen.getByRole("link", { name: "Descubra como fazer" });
  expect(offer.getAttribute("href")).toBe("/pt/plano-emissao");
  expect(offer.getAttribute("target")).toBe("_blank");
  expect(offer.getAttribute("rel")).toContain("noopener");
  const summary = screen.getByText("Como chegamos a essa conclusão?");
  expect(summary.closest("details")?.open).toBe(true);
  expect(screen.getByText(/Emenda Constitucional nº 132/)).toBeTruthy();
  fireEvent.click(summary);
  expect(summary.closest("details")?.open).toBe(false);
  expect(screen.queryByText(/O que fazer agora|Simular os impostos|R\$ 19,90|Inclui orientação/)).toBeNull();
  expect(screen.queryByRole("link", { name: /Pedir o CNPJ/i })).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});

it("keeps the plan conclusion for qualifying rentals and removes it on a revised answer", () => {
  startWithConsent();
  answer("Alugo imóveis");
  answer("Ainda não");
  answer("Só alugo por mês, para morar ou trabalhar");
  answer("4 imóveis ou mais");
  answer("Bem acima de R$ 21.708");
  expect(screen.getByRole("link", { name: "Descubra como fazer" })).toBeTruthy();
  clickButton("Alterar resposta 5");
  answer("Perto disso ou não sei");
  expect(screen.getByText(/caso precisa de confirmação/)).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Descubra como fazer" })).toBeNull();
});

it("keeps rural guidance even when registration is likely", () => {
  startWithConsent();
  answer("Vendo minha produção rural");
  answer("Ainda não");
  answer("Produzo e vendo por minha conta");
  answer("Sim, desde o início do ano ou antes");
  answer("Não");
  answer("Mais de R$ 4.320.000");
  expect(screen.getByText(/quais locais de produção cadastrar/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Ver o guia da Receita" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Descubra como fazer" })).toBeNull();
});

it("looks up a job without accents and keeps the job and period when editing", () => {
  startJob();
  answer("Serviços gerais e trabalhos manuais");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "mecanico" } });
  answer("Mecânico de carros ou motos");
  fireEvent.click(screen.getByRole("radio", { name: "Até R$ 4.583" }));
  clickButton("No ano");
  expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  answer("R$ 55.000 ou mais");
  expect(screen.getByText("R$ 55.000 ou mais · no ano")).toBeTruthy();
  clickButton("Alterar resposta 6");
  expect(screen.getByRole("radio", { name: "R$ 55.000 ou mais", checked: true })).toBeTruthy();
  clickButton("Voltar");
  expect(screen.getByRole("radio", { name: "Mecânico de carros ou motos", checked: true })).toBeTruthy();
  clickButton("Voltar");
  answer("Transporte e entregas");
  expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  expect(screen.queryByText("Mecânico de carros ou motos")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "motoboy" } });
  answer("Entregador de moto ou bicicleta");
  expect(screen.getByText("Até R$ 18.333")).toBeTruthy();
  clickButton("No ano");
  answer("R$ 220.000 ou mais");
  expect(screen.getByText("e emitir nota fiscal.")).toBeTruthy();
});

it("lets a cleaner finish without consulting a list or calculating annual income", () => {
  startJob();
  answer("Serviços gerais e trabalhos manuais");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "faxina" } });
  answer("Diarista");
  answer("Até R$ 4.583");
  answer("Não");
  answer("Não, tenho um só ou nenhum");
  const help = screen.getByText("Que impostos são esses?");
  expect(help.closest("details")?.open).toBe(false);
  fireEvent.click(help);
  expect(help.closest("details")?.open).toBe(true);
  answer("Não");
  expect(screen.getByText(/provavelmente não precisa/)).toBeTruthy();
  expect(screen.getByText("Até R$ 4.583 · média por mês")).toBeTruthy();
});

it("does not turn an unsuccessful search into a requirement", () => {
  startJob();
  answer("Outro perfil ou não tenho certeza");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "xyz" } });
  answer("Outro trabalho");
  answer("Faço outro tipo de serviço");
  answer("Até R$ 4.583");
  expect(screen.getByText(/caso precisa de confirmação/)).toBeTruthy();
});

it("keeps uncertain rental estimates open for confirmation", () => {
  startWithConsent();
  answer("Alugo imóveis");
  answer("Ainda não");
  answer("Só alugo por mês, para morar ou trabalhar");
  answer("4 imóveis ou mais");
  answer("Bem abaixo de R$ 21.708");
  answer("4 imóveis ou mais");
  expect(screen.getByText("Bem acima de R$ 26.050")).toBeTruthy();
  answer("Perto disso ou não sei");
  expect(screen.getByText(/caso precisa de confirmação/)).toBeTruthy();
});

it("shows council professions, supports abbreviations and does not decide from the profile alone", () => {
  startJob();
  expect(screen.getByText("Qual é o seu perfil profissional?")).toBeTruthy();
  expect(screen.queryByRole("searchbox")).toBeNull();
  answer("Profissional com registro em conselho");
  expect(screen.getByText("Qual é a sua profissão?")).toBeTruthy();
  expect(screen.getByText("Arquiteto ou arquiteta · CAU")).toBeTruthy();
  expect(screen.queryByText("Diarista")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "crm" } });
  answer("Médico ou médica · CRM");
  expect(screen.getByText("e emitir nota fiscal.")).toBeTruthy();
  clickButton("Alterar resposta 4");
  answer("Profissional autônomo ou prestador de serviços");
  expect(screen.getByText("Fotógrafo ou fotógrafa")).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "CRM" } });
  expect(screen.queryByText("Médico ou médica · CRM")).toBeNull();
  answer("Outro trabalho");
  expect(screen.getByText("Que tipo de serviço você faz?")).toBeTruthy();
});

it("allows browsing every profile together and preserves the same decision for the same job", () => {
  startJob();
  answer("Outro perfil ou não tenho certeza");
  clickButton("Ver mais profissões");
  expect(screen.getByText("Médico ou médica · CRM")).toBeTruthy();
  expect(screen.getByText("Entregador de moto ou bicicleta")).toBeTruthy();
  expect(screen.getByText("Professor ou professora particular")).toBeTruthy();
  answer("Diarista");
  expect(screen.getByText("Até R$ 4.583")).toBeTruthy();
});

it.each([
  ["Alugo imóveis", "Continuar"],
  ["Outra situação", "Ver resultado"],
])("requires explicit consent for %s, including direct form submissions", (option, action) => {
  const post = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", post);
  render(<CnpjQuestionnaire />);
  expect(consentBox().checked).toBe(false);
  expect(consentBox().required).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: option }));
  const button = screen.getByRole("button", { name: action }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.submit(button.form!);
  expect(screen.getByText(firstQuestion.title)).toBeTruthy();
  fireEvent.click(consentBox());
  expect(button.disabled).toBe(false);
  fireEvent.click(consentBox());
  expect(button.disabled).toBe(true);
  expect(post).not.toHaveBeenCalled();
});

it("blocks progress again if consent is withdrawn on returning to the first question", () => {
  const post = startWithConsent();
  answer("Alugo imóveis");
  clickButton("Voltar");
  expect(consentBox().checked).toBe(true);
  fireEvent.click(consentBox());
  expect(screen.getByRole("button", { name: "Continuar" }).hasAttribute("disabled")).toBe(true);
  answer("Outra situação");
  expect(screen.getByText(firstQuestion.title)).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
});

it("automatically shares the last answer on a one-step result and resets consent on restart", async () => {
  const post = startWithConsent();
  fireEvent.click(screen.getByRole("radio", { name: "Outra situação" }));
  expect(post).not.toHaveBeenCalled();
  clickButton("Ver resultado");
  expect(await screen.findByText("Respostas salvas pela NotaPF.")).toBeTruthy();
  expect(JSON.parse(String(post.mock.calls[0][1]?.body))).toEqual({
    id: expect.any(String), version: 1, consent: true, choices: [4], monthly: [],
  });
  clickButton("Alterar resposta 1");
  clickButton("Ver resultado");
  expect(post).toHaveBeenCalledTimes(1);
  clickButton("Refazer questionário");
  expect(consentBox().checked).toBe(false);
  answer("Outra situação");
  expect(screen.getByRole("button", { name: "Ver resultado" }).hasAttribute("disabled")).toBe(true);
  expect(screen.queryByText("Respostas salvas pela NotaPF.")).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});

it("sends only on completion and retries the same authorized answers without the search text", async () => {
  const post = vi.fn<typeof fetch>()
    .mockRejectedValueOnce(new Error("timeout"))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", post);
  render(<CnpjQuestionnaire />);
  fireEvent.click(consentBox());
  answer("Presto serviços por conta própria");
  answer("Ainda não");
  answer("Atendo clientes em meu nome como parte do meu trabalho");
  answer("Serviços gerais e trabalhos manuais");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "faxina" } });
  answer("Diarista");
  expect(post).not.toHaveBeenCalled();
  answer("A partir de R$ 4.584");
  expect(screen.getByText("e emitir nota fiscal.")).toBeTruthy();
  expect(await screen.findByRole("alert")).toBeTruthy();
  clickButton("Tentar novamente");
  expect(await screen.findByText("Respostas salvas pela NotaPF.")).toBeTruthy();
  expect(post).toHaveBeenCalledTimes(2);
  const [url, request] = post.mock.calls[1];
  expect(url).toBe("/api/proxy/v1/questionnaire");
  expect(request?.credentials).toBe("omit");
  expect(request?.body).toBe(post.mock.calls[0][1]?.body);
  expect(JSON.parse(String(request?.body))).toEqual({
    id: expect.any(String), version: 1, consent: true, choices: [...cleaner, 1], monthly: [5],
  });
});
