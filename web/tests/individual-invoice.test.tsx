// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, fireEvent, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { IndividualInvoice } from "@/components/dashboard/individual-invoice";
import type { Company } from "@/lib/types";
import { invoices } from "@/lib/api";
import { calculateNfeTaxes, createNfe } from "@/lib/nfe";
import messages from "@/messages/pt.json";
vi.mock("@/lib/api", () => ({ invoices: { calculate: vi.fn(), create: vi.fn() } }));
vi.mock("@/lib/nfe", () => ({ calculateNfeTaxes: vi.fn(), createNfe: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it.each(["pfae_services", "pfae_rental", "prpf"] as const)(
  "reviews before submitting %s, and links to processing",
  async (issuerKind) => {
    const rural = issuerKind === "prpf";
    const company = {
      issuerKind,
      id: "id",
      environment: "test",
      address: { state: "SP" },
      municipalityCode: "3550308",
    } as Company;
    const amount = { base: "980.00", amount: "8.82" };
    vi.mocked(invoices.calculate).mockResolvedValue({
      status: "ready",
      netReceivableAmount: "1000.00",
      taxes: { iss: amount, cbs: amount, ibsCity: amount, ibsState: amount },
    } as never);
    vi.mocked(calculateNfeTaxes).mockResolvedValue({
      totals: {
        ibsCbs: {
          vNFTot: "1000.00",
          icms: "20.00",
          base: "980.00",
          cbs: "8.82",
          ibsCity: "0.00",
          ibsState: "0.98",
        },
      },
    } as never);
    const send = rural ? createNfe : invoices.create;
    vi.mocked(send).mockResolvedValue({ id: "accepted" } as never);
    const { container } = render(
      <NextIntlClientProvider locale="pt" messages={messages}>
        <IndividualInvoice company={company} />
      </NextIntlClientProvider>,
    );
    const data: Record<string, string> = {
      price: "1000",
      quantity: "1",
      icms: "17",
      state: "SP",
      iss: "2",
      service: "010601",
      classCode: "000001",
      payment: "01",
      cib: "ABCDEFG1",
      document: "12345678000195",
      customer: "Teste",
      zip: "01001000",
      cityCode: "3550308",
      municipality: "3550308",
      nbs: "115010000",
      indicator: "100301",
      ncm: "10059010",
    };
    const form = container.querySelector("form")!;
    for (const el of form.querySelectorAll("input,select")) {
      const control = el as HTMLInputElement;
      if (control.type === "date") continue;
      if (control.type === "checkbox") fireEvent.click(control);
      else
        fireEvent.change(el, {
          target: { value: data[control.name] ?? (control.name === "" ? "other" : "Teste") },
        });
    }
    fireEvent.submit(form);
    await screen.findByText("Prévia da operação");
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByText("Enviar nota de teste")).toBeTruthy();
    fireEvent.submit(form);
    await waitFor(() =>
      expect(screen.getByText("Acompanhar nota").getAttribute("href")).toBe(
        (rural ? "/app/nfe/" : "/app/invoices/") + "accepted",
      ),
    );
    expect(send).toHaveBeenCalledTimes(1);
    const [body, key] = vi.mocked(send).mock.calls[0];
    expect(key).toBeTruthy();
    if ("service" in body)
      expect(body.service.fiscal?.classCode).toBe(issuerKind === "pfae_rental" ? "200027" : "000001");
    else expect(body.items[0].tax?.icmsRate).toBe(17);
  },
);
