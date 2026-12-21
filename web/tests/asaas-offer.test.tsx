// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AsaasOfferCard } from "@/components/billing/asaas-offer";
import { billing } from "@/lib/api";
import { safeNextPath } from "@/lib/safe-next";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ can: () => true, fiscalEnvironment: "live" }) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const offer = { enabled: true, sandbox: true, amount: 1990, notes: 20, legacy: false, status: "available" } as const;

it("resumes the exact offer and only opens the hosted page after an explicit click", async () => {
  expect(safeNextPath("/app/billing?plano=emissao")).toBe("/app/billing?plano=emissao");
  expect(safeNextPath("/app/billing?asaas=sucesso")).toBeNull();
  const url = "https://sandbox.asaas.com/checkoutSession/show?id=abc";
  const start = vi.spyOn(billing, "subscribeAsaas").mockResolvedValue({url});
  const redirect = vi.fn();
  render(<AsaasOfferCard offer={offer} onRefresh={vi.fn()} redirect={redirect} />);
  expect(screen.getByText("20 notas por mês")).toBeTruthy();
  expect(screen.getByText("R$ 19,90")).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Assinar pelo Asaas"}));
  await waitFor(() => expect(redirect).toHaveBeenCalledWith(url));
});

it("requires confirmation to stop renewal and reloads billing", async () => {
  const cancel = vi.spyOn(billing, "cancelAsaas").mockResolvedValue({cancelled:true});
  const refresh = vi.fn();
  render(<AsaasOfferCard offer={{...offer,status:"active"}} onRefresh={refresh} redirect={vi.fn()} />);
  fireEvent.click(screen.getByText("Cancelar renovação"));
  expect(cancel).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Confirmar cancelamento"));
  await waitFor(()=>expect(refresh).toHaveBeenCalledOnce());
  expect(cancel).toHaveBeenCalledOnce();
});

it("does not redirect to another host", async () => {
  vi.spyOn(billing, "subscribeAsaas").mockResolvedValue({url:"https://evil.example/checkoutSession/show?id=abc"});
  const redirect = vi.fn();
  render(<AsaasOfferCard offer={{...offer,status:"pending"}} onRefresh={vi.fn()} redirect={redirect} />);
  fireEvent.click(screen.getByText("Retomar checkout"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(redirect).not.toHaveBeenCalled();
});
