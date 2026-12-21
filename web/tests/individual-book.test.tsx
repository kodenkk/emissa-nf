// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/pt.json";
import {
  bookApi,
  summary,
  csv,
  reportRows,
  expectedRents,
  type Details,
  type Row,
  type Book,
} from "@/lib/individual-book";
import { IndividualDashboard } from "@/components/individual/dashboard";
import { ProfileBoundary, type Person } from "@/components/individual/profile-context";
import { Workspace } from "@/components/individual/workspace";
import { billing, companies } from "@/lib/api";
import { INDIVIDUAL_KINDS, REVENUE_GUIDE } from "@/lib/issuer-kind";
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ tenantId: "a", fiscalEnvironment: "test", can: () => true }),
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
});
const row = (id: string, details: Details): Row => ({ id, details, version: 1 });
const note = {
  id: "doc",
  date: "2026-01-05",
  amount: "25.60",
  name: "Maria",
  number: "12",
  local: "1.00",
  ibs: "0.04",
  cbs: "0.10",
};
const income = row("income", {
  kind: "income",
  name: "Consulta",
  amount: 2560,
  date: "2026-01-05",
  paidOn: "2026-02-01",
  documentId: "doc",
  contactId: "client",
});
const expense = row("expense", {
  kind: "expense",
  name: "Aluguel",
  amount: 550,
  date: "2026-02-07",
  paidOn: "2026-02-10",
});
const contact = row("client", { kind: "contact", name: "Maria" });
const lease = row("lease", {
  kind: "contract",
  name: "Sala",
  contactId: "client",
  parentId: "property",
  date: "2026-02-01",
  end: "2026-04-16",
  dueDay: 31,
  amount: 100000,
});
const book = { records: [contact, income, expense], documents: [note] };
const people = INDIVIDUAL_KINDS.map(
  (issuerKind, i) =>
    ({ issuerKind, legalName: "Ana " + i, taxId: "100" + i, id: String(i), environment: "test" }) as Person,
);
function expectPlanPreview() {
  const preview = within(screen.getByRole("region", { name: "Plano de emissão de notas fiscais" }));
  expect(preview.getByText("R$ 19,90").closest("p")?.textContent).toBe("R$ 19,90 por mês");
  expect(preview.getByText("Em breve")).toBeTruthy();
  expect(preview.getByText("Inclui orientação passo a passo para abrir seu CNPJ técnico.")).toBeTruthy();
  expect(preview.getByText(/não gera cobranças/)).toBeTruthy();
  expect(preview.queryByRole("button")).toBeNull();
  expect(preview.queryByRole("link")).toBeNull();
}

describe("individual cash book", () => {
  it("explains both registration paths before the first profile is chosen", async () => {
    vi.spyOn(companies, "list").mockResolvedValue({ items: [], hasMore: false } as never);
    render(
      <NextIntlClientProvider locale="pt" messages={messages}>
        <ProfileBoundary><IndividualDashboard section="inicio" /></ProfileBoundary>
      </NextIntlClientProvider>,
    );
    fireEvent.click(await screen.findByText(messages.CnpjGuide.title));
    expect(screen.getByText(messages.CnpjGuide.pfaeSteps)).toBeTruthy();
    expect(screen.getByText(messages.CnpjGuide.ruralSteps)).toBeTruthy();
    const quiz = screen.getByRole("link", { name: messages.Individual.takeQuiz });
    expect(quiz.getAttribute("href")).toBe("/pt/questionario");
    expect(quiz.getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: messages.Individual.official }).getAttribute("href")).toBe(REVENUE_GUIDE);
  });
  it("previews the plan before registration without loading a subscription or starting checkout", async () => {
    vi.spyOn(companies, "list").mockResolvedValue({ items: [], hasMore: false } as never);
    const plan = vi.spyOn(billing, "plan");
    const { rerender } = render(
      <NextIntlClientProvider locale="pt" messages={messages}>
        <ProfileBoundary><IndividualDashboard section="inicio" /></ProfileBoundary>
      </NextIntlClientProvider>,
    );
    await screen.findByText("Em breve");
    expectPlanPreview();
    expect(plan).not.toHaveBeenCalled();
    rerender(
      <NextIntlClientProvider locale="pt" messages={messages}>
        <ProfileBoundary><IndividualDashboard section="contatos" /></ProfileBoundary>
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText("R$ 19,90")).toBeNull();
  });
  it("keeps authorized invoices separate from actual payments and expenses", () => {
    expect(summary(book, "2026-01")).toMatchObject({ taxes: 114, billed: 2560, net: 0 });
    expect(summary(book, "2026-02")).toMatchObject({ income: 2560, expense: 550, net: 2010, billed: 0 });
    expect(summary(book, "2026")).toMatchObject({ net: 2010, count: 1 });
    expect(reportRows(book.records, "2026")[0]).toContain("Maria");
    expect(csv([['=HYPERLINK("x")', "A;B"]])).toContain(`"'=HYPERLINK(""x"")";"A;B"`);
  });
  it("caps rent due dates and recognizes an existing charge", () => {
    const [rent] = expectedRents([lease], "2026-02");
    expect(rent).toMatchObject({ date: "2026-02-28", amount: 100000, period: "2026-02" });
    expect(expectedRents([lease, row("paid", rent)], "2026-02")).toHaveLength(0);
    expect(expectedRents([lease], "2026-04")[0].date).toEqual("2026-04-16");
    expect(expectedRents([lease], "2026-05")).toHaveLength(0);
  });
  it("changes dashboard, actions and query on profile switch", async () => {
    vi.spyOn(companies, "list").mockResolvedValue({ items: people } as never);
    const get = vi.spyOn(bookApi, "get").mockResolvedValue({ records: [], documents: [] });
    render(
      <NextIntlClientProvider locale="pt" messages={messages}>
        <ProfileBoundary>
          <IndividualDashboard section="inicio" />
        </ProfileBoundary>
      </NextIntlClientProvider>,
    );
    await screen.findByText("Meus serviços");
    fireEvent.click(screen.getByText(messages.CnpjGuide.title));
    for (const [i, title] of ["Meus serviços", "Meus aluguéis", "Minha produção rural"].entries()) {
      fireEvent.change(screen.getByRole("combobox"), { target: { value: String(i) } });
      await screen.findByText(title);
      expect(screen.getByText(messages.CnpjGuide[INDIVIDUAL_KINDS[i]])).toBeTruthy();
      expectPlanPreview();
      await screen.findByRole("button", { name: i === 2 ? /emitir NF-e/ : /emitir NFS-e/ });
      expect(get.mock.calls.at(-1)?.[0]).toBe(String(i));
    }
  });
});
function view(i: number, section: string, data: Book) {
  const setBook = vi.fn();
  render(
    <NextIntlClientProvider locale="pt" messages={messages}>
      <Workspace person={people[i]} period="2026-02" section={section} book={data} setBook={setBook} />
    </NextIntlClientProvider>,
  );
  return setBook;
}
describe("invoice center", () => {
  it.each([0,1,2])("filters, reconciles and preserves the fiscal link for profile %i", async (i) => {
    const base = {id:"expense-note", name:"Fornecedor Norte", number:"T102", date:"2026-02-02", key:"SIM-A", identity:"cpf", direction:"received", model:"NF-e", source:"simulation", cents:14580, cancelled:false} as const;
    const read = vi.spyOn(bookApi,"notes").mockResolvedValue({simulated:true,status:[],notes:[
      base, {...base, id:"cancel",key:"SIM-B",name:"Cancelada Centro",cancelled:true},
      {...base,id:"sale",key:"SIM-C",name:"Cliente Sul",identity:"cnpj",direction:"issued"},
      {...base,id:"partial",key:"SIM-D",name:"Loja",summary:true},
    ]});
    const save = vi.spyOn(bookApi,"save").mockImplementation(async (_,r)=>({...r,version:1}));
    const update=view(i,"notas",{records:[],documents:[]});
    expect(await screen.findByText("Simulação ativa")).toBeTruthy();
    expect(read.mock.calls[0].slice(0,2)).toEqual([String(i),"2026"]);
    expect(screen.getAllByRole("button",{name:"Lançar despesa"})).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Documento do titular"),{target:{value:"cpf"}});
    expect(screen.queryByText(/Cliente Sul/)).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"),{target:{value:"SIM-A"}});
    expect(screen.queryByText(/Cancelada Centro/)).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"Lançar despesa"}));
    const dialog=within(screen.getByRole("dialog"));
    expect(dialog.getByDisplayValue("145.80").hasAttribute("readonly")).toBe(true);
    fireEvent.click(dialog.getByRole("button",{name:"Salvar"}));
    await waitFor(()=>expect(update).toHaveBeenCalled());
    expect(save.mock.calls[0][1].details).toMatchObject({documentId:base.id,kind:"expense",amount:14580});
    expect(save.mock.calls[0][1].details.deductible).toBeUndefined();
    expect(save.mock.calls[0][1].details.paidOn).toBeUndefined();
  });
});
describe("profile management", () => {
  it("prepares and saves the monthly charge with its tenant and lease", async () => {
    const save = vi
      .spyOn(bookApi, "save")
      .mockImplementation(async (_, record) => ({ ...record, version: 1 }));
    const update = view(1, "atividade", { records: [contact, lease], documents: [] });
    fireEvent.click(screen.getByRole("button", { name: "Lançar receita" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByDisplayValue("1000.00")).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(save.mock.calls[0][1].details).toMatchObject({
      amount: 100000,
      parentId: "lease",
      contactId: "client",
      period: "2026-02",
      date: "2026-02-28",
    });
  });
  it("prefills the NF-e with the product without sending", () => {
    view(2, "atividade", {
      records: [
        row("p", { kind: "product", name: "Milho", reference: "10059010", unit: "KG", amount: 1450 }),
      ],
      documents: [],
    });
    fireEvent.click(screen.getByRole("button", { name: "Emitir nota" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByDisplayValue("Milho")).toBeTruthy();
    expect(dialog.getByDisplayValue("10059010")).toBeTruthy();
    expect(dialog.getByDisplayValue("14.50")).toBeTruthy();
  });
  it("uses product price and quantity to fill the rural sale amount", () => {
    view(2, "atividade", {
      records: [row("p", { kind: "product", name: "Milho", unit: "KG", amount: 1450 })],
      documents: [],
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Venda" })[0]);
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Quantidade vendida"), { target: { value: "2.5" } });
    fireEvent.click(dialog.getByRole("button", { name: /Usar pre/ }));
    expect(dialog.getByDisplayValue("36.25")).toBeTruthy();
  });
  it("links the existing authorized invoice exactly once", async () => {
    const save = vi
      .spyOn(bookApi, "save")
      .mockImplementation(async (_, record) => ({ ...record, version: 1 }));
    const update = view(0, "financeiro", { records: [], documents: [{ ...note, date: "2026-02-01" }] });
    fireEvent.click(screen.getByRole("button", { name: "Lançar receita" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(save.mock.calls[0][1].details).toMatchObject({ amount: 2560, documentId: "doc" });
  });
  it("shows previous overdue reminders and provides per-profile templates", () => {
    view(2, "agenda", {
      records: [row("t", { kind: "task", name: "Conferir recibos", date: "2020-01-04" })],
      documents: [],
    });
    expect(screen.getByText("Conferir recibos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /12\/02\/2026/ }));
    fireEvent.click(screen.getByRole("button", { name: "Conferir vendas e despesas rurais" }));
    expect(screen.getByDisplayValue("2026-02-12")).toBeTruthy();
    expect(screen.getByDisplayValue("Conferir vendas e despesas rurais")).toBeTruthy();
  });
  it("shows twelve months and annual totals", () => {
    view(0, "irpf", book);
    expect(screen.getAllByRole("row")).toHaveLength(14);
    expect(screen.getByText(/Dados de teste/)).toBeTruthy();
  });
});
