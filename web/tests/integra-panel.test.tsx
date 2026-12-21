// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/pt.json";
import { IntegraPanel } from "@/components/individual/integra-panel";
import type { Person } from "@/components/individual/profile-context";
import { integraApi, type IntegraConfig } from "@/lib/integra-contador";
import { ApiError } from "@/lib/api";

const saved = {
  state: "saved",
  revision: "old",
  mine: true,
  expired: false,
  cpfEnd: "4725",
  contractor: "11222333000181",
  certificateUntil: "2099-01-01T00:00:00Z",
  checkedAt: null,
  dctfUntil: null,
  grantChecked: false,
  dctfEnabled: false,
} as const;
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function show(kind: string, live = false, config: IntegraConfig = { state: "empty" }) {
  vi.spyOn(integraApi, "get").mockResolvedValue(config);
  const person = {
    id: kind,
    issuerKind: kind,
    legalName: "Teste",
    environment: live ? "live" : "test",
  } as Person;
  return render(
    <NextIntlClientProvider locale="pt" messages={messages}>
      <IntegraPanel person={person} />
    </NextIntlClientProvider>,
  );
}
function fill() {
  for (const [label, value] of [
    ["CPF do titular", "52998224725"],
    ["CNPJ do procurador", "11222333000181"],
    ["Consumer Key", "testKey"],
    ["Consumer Secret", "testSecret"],
    ["Senha do certificado", "testPassword"],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  const file = screen.getByLabelText("Arquivo e-CNPJ") as HTMLInputElement;
  fireEvent.change(file, { target: { files: [new File(["example"], "cert.pfx")] } });
}
describe("Integra Contador", () => {
  it("locks all credentials until the profile exists", () => {
    const get = vi.spyOn(integraApi, "get");
    render(
      <NextIntlClientProvider locale="pt" messages={messages}>
        <IntegraPanel environment="test" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByLabelText("Consumer Secret").matches(":disabled")).toBe(true);
    expect(get).not.toHaveBeenCalled();
  });
  it.each(["pfae_services", "pfae_rental", "prpf"])(
    "uses the active profile and hides credentials after save for %s",
    async (kind) => {
      show(kind);
      await screen.findByText("Validar A1 e salvar");
      const save = vi.spyOn(integraApi, "save").mockResolvedValue(saved);
      const get = FormData.prototype.get;
      vi.spyOn(FormData.prototype, "get").mockImplementation(function (this: FormData, name) {
        return name === "pfx" ? new File(["demo"], "demo.pfx") : get.call(this, name);
      });
      fill();
      // jsdom does not update the native file input's validity when files are injected.
      fireEvent.submit(screen.getByText("Validar A1 e salvar").closest("form")!);
      await screen.findByText("Configuração salva");
      expect(save).toHaveBeenCalledWith(
        kind,
        expect.objectContaining({
          cpf: "52998224725",
          contractor: "11222333000181",
          confirmLive: false,
          revision: "new",
          pfx: "ZGVtbw==",
        }),
      );
      expect(screen.queryByDisplayValue("testSecret")).toBeNull();
      expect(screen.queryByText("Verificar novamente")).toBeNull();
    },
  );
  it("keeps a failed update in place and asks for explicit consent in live mode", async () => {
    show("prpf", true, saved);
    fireEvent.click(await screen.findByText("Substituir credenciais"));
    const checkbox = screen.getByRole("checkbox") as HTMLInputElement;
    expect(checkbox.required).toBe(true);
    expect(checkbox.checked).toBe(false);
    fireEvent.click(screen.getByText("Cancelar"));
    const check = vi.spyOn(integraApi, "check").mockRejectedValue(new ApiError(502, "ignored"));
    fireEvent.click(screen.getByText("Verificar novamente"));
    await screen.findByRole("alert");
    expect(check).toHaveBeenCalledWith("prpf", "old");
    expect(screen.getByText("Configuração salva")).toBeTruthy();
  });
  it("shows the grant expiration and requires confirmation before disconnecting", async () => {
    show("pfae_services", true, {
      ...saved,
      grantChecked: true,
      checkedAt: "2026-12-16",
      dctfUntil: "2099-12-31",
      dctfEnabled: true,
    });
    expect(await screen.findByText("DCTFWeb autorizada")).toBeTruthy();
    const remove = vi.spyOn(integraApi, "remove").mockResolvedValue({ state: "empty" });
    fireEvent.click(screen.getByText("Desconectar"));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Excluir conexão"));
    await waitFor(() => expect(remove).toHaveBeenCalledWith("pfae_services", "old"));
    await screen.findByText("Conexão excluída deste perfil.");
  });
  it("preserves server-managed settings", async () => {
    show("prpf", true, { state: "managed", mine: true });
    await screen.findByText(/gerenciada no servidor/);
    expect(screen.queryByLabelText("Consumer Key")).toBeNull();
  });
});
