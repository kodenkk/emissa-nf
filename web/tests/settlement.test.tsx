// @vitest-environment jsdom
import { afterEach, describe, it, vi, expect } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/pt.json";
import { SettlementPanel } from "@/components/individual/settlement-panel";
import type { Person } from "@/components/individual/profile-context";
import { settlementApi, type Settlement } from "@/lib/settlement";
import { saveBlob } from "@/lib/download";
import * as downloads from "@/lib/settlement";
import * as book from "@/lib/individual-book";
import { ApiError } from "@/lib/api";

vi.mock("@/lib/download", () => ({ saveBlob: vi.fn() }));

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ session: { context: { role: "admin" } } }) }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function setup(test: boolean, manage = true, annual?: Person["issuerKind"], issue: "forecast" | null = null) {
  if (annual) vi.spyOn(book, "today").mockReturnValue("2027-06-02");
  const value: Settlement = {
    dctfEnabled: !test,
    cpfEnd: test ? null : "3344",
    test,
    filing: null,
    items: [
      {
        code: annual ? "0211" : "0190",
        kind: annual ? "quota" : "carne",
        due: annual ? "2027-05-31" : "2026-02-27",
        review: false,
        principal: 10000,
        confirmed: !issue,
        issue,
        fingerprint: "abc",
        result: {
          days: 2,
          fine: 66,
          fineRate: 0.66,
          interest: 100,
          interestRate: 1,
          total: 10166,
          series: [],
        },
      },
    ],
  };
  vi.spyOn(settlementApi, "preview").mockResolvedValue(value);
  const perform = vi
    .spyOn(settlementApi, "perform")
    .mockResolvedValue({ xml: "<example/>", fingerprint: "reviewed" });
  render(
    <NextIntlClientProvider locale="pt" messages={messages}>
      <SettlementPanel
        person={
          {
            id: "primary",
            legalName: "Teste",
            issuerKind: annual ?? "pfae_rental",
            environment: test ? "test" : "live",
          } as Person
        }
        rows={[]}
        manage={manage}
        period="2026-01"
      />
    </NextIntlClientProvider>,
  );
  return perform;
}
describe("guias e DCTFWeb", () => {
  it.each(["pfae_services", "pfae_rental", "prpf"] as const)(
    "confirms an official annual guide for %s before downloading",
    async (profile) => {
      const perform = setup(false, true, profile);
      const download = vi.spyOn(downloads, "downloadPdf").mockImplementation(() => {});
      fireEvent.click(await screen.findByText("Emitir DARF 0211 pelo Sicalc"));
      const submit = screen.getByRole("button", { name: "Confirmar emissão oficial" }) as HTMLButtonElement;
      expect(submit.disabled).toBe(true);
      expect(perform).not.toHaveBeenCalled();
      expect(screen.getByText(/ano-calendário 2026/)).toBeTruthy();
      fireEvent.click(screen.getByRole("checkbox", { name: /Entreguei a declaração/ }));
      perform.mockResolvedValueOnce({ pdf: "verified", total: 10166 });
      fireEvent.click(submit);
      await waitFor(() => expect(download).toHaveBeenCalledWith("darf-0211-2026-2027-06-02", "verified"));
      expect(perform).toHaveBeenCalledExactlyOnceWith("primary", "guide", {
        period: "2026-01",
        date: "2027-06-02",
        kind: "quota",
        fingerprint: "abc",
        official: true,
        singleQuota: true,
      });
    },
  );
  it.each([true, false])("hides official issuance for simulation or a forecast, test=%s", async (test) => {
    setup(test, true, "prpf", test ? null : "forecast");
    await screen.findByText(/IRPF anual · cota única/);
    expect(screen.queryByText("Emitir DARF 0211 pelo Sicalc")).toBeNull();
  });
  it.each(["server", "total"])("rejects a mismatched official quota (%s)", async (reason) => {
    const perform = setup(false, true, "prpf");
    const download = vi.spyOn(downloads, "downloadPdf").mockImplementation(() => {});
    fireEvent.click(await screen.findByText("Emitir DARF 0211 pelo Sicalc"));
    fireEvent.click(screen.getByRole("checkbox", { name: /Entreguei a declaração/ }));
    if (reason === "server")
      perform.mockRejectedValueOnce(new ApiError(502, "invalid", "SICALC_QUOTA_INVALID"));
    else perform.mockResolvedValueOnce({ pdf: "mismatch", total: 10167 });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar emissão oficial" }));
    await screen.findByText(/O download foi bloqueado/);
    expect(download).not.toHaveBeenCalled();
  });
  it.each(["DIRPF", "DCTFWeb"])("reviews and confirms a local %s receipt", async (form) => {
    const perform = setup(true);
    perform.mockResolvedValueOnce({ summary: "Prévia de teste", fingerprint: "hash" });
    fireEvent.click(await screen.findByText(new RegExp("Simular " + form)));
    await screen.findByText("Prévia de teste");
    expect(perform).toHaveBeenCalledOnce();
    perform.mockResolvedValueOnce({ summary: "Prévia de teste", fingerprint: "hash", receipt: "TESTE-0001" });
    fireEvent.click(screen.getByText("Confirmar transmissão simulada"));
    await screen.findByText(/TESTE-0001/);
    expect(perform).toHaveBeenLastCalledWith("primary", "filing", {
      period: "2026-01",
      form,
      action: "simulate-send",
      fingerprint: "hash",
      confirmation: "SIMULAR " + form + " " + (form === "DIRPF" ? "2026" : "2026-01"),
    });
    fireEvent.click(screen.getByText("Baixar recibo simulado"));
    expect(saveBlob).toHaveBeenLastCalledWith(expect.any(Blob), form + "-TESTE-0001.txt");
  });
  it("identifies a simulation and does not transmit on load", async () => {
    const perform = setup(true);
    expect(await screen.findByText("Simular PDF")).toBeTruthy();
    expect(screen.getByText(/101,66/)).toBeTruthy();
    expect(screen.queryByText("Revisar DCTFWeb")).toBeNull();
    expect(perform).not.toHaveBeenCalled();
  });
  it("requires manual confirmation of the exact declaration", async () => {
    const perform = setup(false);
    fireEvent.click(await screen.findByText("Revisar DCTFWeb"));
    await screen.findByText("<example/>");
    const submit = screen.getByText("Assinar e transmitir").closest("button")!;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Para autorizar/), { target: { value: "TRANSMITIR 2026-01" } });
    perform.mockResolvedValueOnce({ receipt: "00123" });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(perform).toHaveBeenLastCalledWith("primary", "filing", {
        action: "send",
        period: "2026-01",
        confirmation: "TRANSMITIR 2026-01",
        fingerprint: "reviewed",
      }),
    );
    expect(await screen.findByText(/00123/)).toBeTruthy();
  });
  it("does not offer guide or filing actions to readers", async () => {
    setup(false, false);
    await screen.findByText(/101,66/);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
