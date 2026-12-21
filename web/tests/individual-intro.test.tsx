// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it } from "vitest";
import { IndividualIntro } from "@/components/landing/individual-intro";
import { LandingPage } from "@/components/landing/landing-page";
import { INDIVIDUAL_KINDS } from "@/lib/issuer-kind";
import { individualFaqJsonLd } from "@/lib/landing-faq";
import { safeNextPath } from "@/lib/safe-next";
import { pickClientMessages } from "@/lib/client-messages";
import pt from "@/messages/pt.json";
import en from "@/messages/en.json";

afterEach(() => {
  cleanup();
  document.cookie = "NEXT_LOCALE=;path=/;max-age=0";
});

it("shows the API examples, including independent rounding of each IBS component", () => {
  render(<NextIntlClientProvider locale="pt" messages={pt}><IndividualIntro /></NextIntlClientProvider>);
  const demo = screen.getByRole("region", { name: "Quanto da sua nota vai para impostos?" });
  const activity = screen.getByRole("combobox", { name: "Profissão ou atividade" });
  expect(demo.textContent).toContain("2.674,56");
  fireEvent.click(screen.getByRole("checkbox", { name: "O valor já inclui IBS e CBS" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Preço sem IBS e CBS" }), { target: { value: "1000" } });
  expect(demo.textContent).toContain("1.069,82");
  fireEvent.change(activity, { target: { value: "Locador de imóvel comercial" } });
  expect(demo.textContent).toContain("1.031,50");
  expect(screen.queryByRole("textbox", { name: "ISS (%)" })).toBeNull();
  fireEvent.change(activity, { target: { value: "Produtor rural" } });
  expect(demo.textContent).toContain("1.087,16");
  expect(demo.textContent).toContain("ICMS");
  expect(demo.querySelector("form")).toBeNull();
});

it("preserves a gross payment and suppresses stale results on invalid input", () => {
  render(<NextIntlClientProvider locale="pt" messages={pt}><IndividualIntro /></NextIntlClientProvider>);
  const field = screen.getByRole("textbox", { name: "Valor recebido" });
  fireEvent.change(field, { target: { value: "R$ 2.500,00" } });
  expect(screen.getByText("Total recebido").nextElementSibling?.textContent).toContain("2.500,00");
  expect(screen.getByText("Diferença de arredondamento").nextElementSibling?.textContent).toContain("0,01");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Médico ou médica · CRM" } });
  expect(screen.getByText("CBS · 4,16%")).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: /Simular redução de 60%/ }));
  expect(screen.getByText("CBS · 10,4%")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "ISS (%)" }), { target: { value: "7" } });
  expect(screen.queryByText("Total recebido")).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "ISS (%)" }), { target: { value: "2,5" } });
  expect(screen.getByText("ISS incluído · 2,5%")).toBeTruthy();
  fireEvent.change(field, { target: { value: "-1,20" } });
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Total recebido")).toBeNull();
});

it.each([pt, en])("offers only the questionnaire in the activity guide without a CNPJ", (messages) => {
  const copy = messages.Individual;
  render(<NextIntlClientProvider locale={messages === pt ? "pt" : "en"} messages={pickClientMessages(messages)}><IndividualIntro /></NextIntlClientProvider>);
  expect(screen.getByRole("link", { name: copy.explore }).getAttribute("href")).toBe("/pt/questionario");
  fireEvent.click(screen.getByRole("radio", { name: copy.no }));
  for (const kind of INDIVIDUAL_KINDS) {
    fireEvent.click(screen.getByRole("radio", { name: copy.work[kind] }));
    expect(screen.getByText(copy.check[kind])).toBeTruthy();
    expect(screen.queryByRole("link", { name: copy.start })).toBeNull();
    const quiz = screen.getByRole("link", { name: copy.takeQuiz });
    expect(quiz.getAttribute("href")).toBe("/pt/questionario");
    expect(quiz.closest("#pessoa-fisica")?.querySelectorAll("a")).toHaveLength(1);
  }
  fireEvent.click(screen.getByRole("radio", { name: copy.yes }));
  expect(screen.queryByRole("link", { name: copy.takeQuiz })).toBeNull();
  expect(screen.getByText(copy.registeredGuide.prpf)).toBeTruthy();
  expect(screen.getByText(copy.testNote)).toBeTruthy();
});

it.each([pt, en])("keeps the selected activity through the sign-up link", (messages) => {
  render(<NextIntlClientProvider locale={messages === pt ? "pt" : "en"} messages={pickClientMessages(messages)}><IndividualIntro /></NextIntlClientProvider>);
  const copy = messages.Individual;
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(copy.title);
  fireEvent.click(screen.getByRole("link", { name: copy.existing }));
  for (const kind of INDIVIDUAL_KINDS) {
    fireEvent.click(screen.getByRole("radio", { name: copy.work[kind] }));
    expect(screen.getByText(copy.registeredGuide[kind])).toBeTruthy();
    const link = screen.getByRole("link", { name: copy.start }) as HTMLAnchorElement;
    expect(safeNextPath(new URL(link.href).searchParams.get("next"))).toBe("/app/companies?new=" + kind);
    link.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(link);
    expect(document.cookie).toContain("NEXT_LOCALE=" + (messages === pt ? "pt" : "en"));
  }
});

it("links the Portuguese home navigation to the monthly plan and its details", () => {
  render(<NextIntlClientProvider locale="pt" messages={pt}><LandingPage /></NextIntlClientProvider>);
  const plan = screen.getByRole("region", { name: "Plano de emissão de notas fiscais" });
  expect(screen.getByRole("link", { name: "Plano" }).getAttribute("href")).toBe("#" + plan.id);
  expect(plan.textContent).toContain("R$ 19,90 por mês");
  expect(plan.textContent).toContain("Inclui orientação passo a passo para abrir seu CNPJ técnico.");
  expect(screen.getByRole("link", { name: "Ver plano" }).getAttribute("href")).toBe("/pt/plano-emissao");
});

it.each([pt, en])("keeps the CNPJ guide and its searchable questions free of business offers", (messages) => {
  const locale = messages === pt ? "pt" : "en";
  const { container } = render(
    <NextIntlClientProvider locale={locale} messages={pickClientMessages(messages)}>
      <IndividualIntro />
    </NextIntlClientProvider>
  );
  expect(container.textContent).not.toMatch(/SDK|API|MEI|MCP|PFAE|PRPF/);
  expect(container.textContent?.match(/R\$ 19,90/g) ?? []).toHaveLength(locale === "pt" ? 1 : 0);
  expect(container.querySelector("#simulacao") !== null).toBe(locale === "pt");
  expect(container.querySelector("#pessoa-fisica")?.textContent).not.toContain("R$");
  expect(container.querySelector("#faq")?.textContent).not.toContain("R$");
  const visible = [...container.querySelectorAll("#faq details")].map((item) => ({
    name: item.querySelector("summary")!.textContent,
    acceptedAnswer: { text: item.querySelector("p")!.textContent },
  }));
  expect(visible).toHaveLength(4);
  expect(individualFaqJsonLd(locale).mainEntity).toMatchObject(visible);
});
