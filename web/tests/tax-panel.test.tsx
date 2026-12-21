// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/pt.json";
import { Workspace } from "@/components/individual/workspace";
import type { Person } from "@/components/individual/profile-context";
import { bookApi, type Assessment } from "@/lib/individual-book";

const holder = {
  id: "primary",
  legalName: "Ana",
  taxId: "123",
  issuerKind: "pfae_services",
  environment: "test",
} as Person;
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ can: () => true }) }));
vi.mock("@/components/individual/profile-context", () => ({
  useProfiles: () => ({
    people: [holder, { id: "other", legalName: "Ana rural", taxId: "456", issuerKind: "prpf" }],
  }),
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const calc = {
  income: 600000,
  base: 535040,
  deduction: 64960,
  usesSimple: false,
  before: 56263,
  reduction: 17975,
  tax: 38288,
};
function view(section = "irpf", person = holder) {
  const result = {
    supported: true,
    year: 2026,
    configured: true,
    profiles: [person.issuerKind],
    months: Array.from({ length: 12 }, () => ({
      own: { total: 0 },
      cl: calc,
      book: 0,
      excess: 0,
      brought: 0,
      carry: 0,
      darf: 38288,
      paid: 0,
      outstanding: 38288,
      inss: { own: 120000, complement: 0, retained: 0, base: 600000, companyBase: 0 },
    })),
    annual: { ...calc, credits: 0, balance: 38288, irrf: 0, carnePaid: 0 },
  } as Assessment;
  const read = vi.spyOn(bookApi, "assessment").mockResolvedValue(result);
  const save = vi.spyOn(bookApi, "save").mockImplementation(async (_, r) => ({ ...r, version: 1 }));
  render(
    <NextIntlClientProvider locale="pt" messages={messages}>
      <Workspace
        person={person}
        section={section}
        period="2026-12"
        book={{ records: [], documents: [] }}
        setBook={vi.fn()}
      />
    </NextIntlClientProvider>,
  );
  return { read, save };
}
describe("individual tax management", () => {
  it("persists monthly adjustment amounts in cents and displays the tax basis", async () => {
    const { save } = view();
    expect(await screen.findByText(/Apuração de tributos/)).toBeTruthy();
    fireEvent.click(screen.getByText("Carnê-Leão · DARF 0190"));
    expect(screen.getAllByText(/5.350,40/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Ajustar mês" }));
    const modal = within(screen.getByRole("dialog"));
    fireEvent.change(modal.getByLabelText(/Previdência oficial/), { target: { value: "649.60" } });
    fireEvent.click(modal.getByRole("button", { name: "Salvar e recalcular" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][1].details).toEqual({
      kind: "adjustment",
      name: "adjustment",
      period: "2026-12",
      pension: 64960,
    });
  });
  it("adds rural settings only after the other profile is selected", async () => {
    const { save } = view();
    fireEvent.click(await screen.findByRole("button", { name: "Configurar ano" }));
    const modal = within(screen.getByRole("dialog"));
    expect(modal.queryByText("Enquadramento rural")).toBeNull();
    fireEvent.click(modal.getByRole("checkbox", { name: /Ana rural/ }));
    fireEvent.change(modal.getByLabelText("Enquadramento rural"), { target: { value: "special" } });
    fireEvent.click(modal.getByRole("button", { name: "Salvar e recalcular" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][1].details).toMatchObject({
      links: ["other"],
      regime: "special",
      period: "2026",
    });
  });
  it("uses prior month amounts and only shows relevant deadlines for tenants", async () => {
    vi.spyOn(bookApi, "deadlines").mockResolvedValue({
      partial: false,
      checkedAt: null,
      items: [
        { kind: "inss", date: "2026-12-15", source: "https://www.gov.br", official: true },
        { kind: "carne", date: "2026-12-30", source: "https://www.gov.br", official: true },
      ],
    });
    view("agenda", { ...holder, issuerKind: "pfae_rental" });
    expect(await screen.findByText(/30\/12\/2026 · Carnê/)).toBeTruthy();
    expect(screen.getByText("2026-11")).toBeTruthy();
    expect(screen.getByText(/382,88/)).toBeTruthy();
    expect(screen.queryByText(/15\/12\/2026 · INSS/)).toBeNull();
  });
});
