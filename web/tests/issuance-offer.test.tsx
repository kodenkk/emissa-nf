// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import IssuancePlanPage from "@/app/[locale]/plano-emissao/page";

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
afterEach(cleanup);

it("offers the R$ 19,90 plan with signup only and no payment step", () => {
  render(<IssuancePlanPage />);
  expect(screen.getByText("R$ 19,90").closest("p")?.textContent).toBe("R$ 19,90 por mês");
  expect(screen.getByText(/não ativa uma assinatura/)).toBeTruthy();
  expect(screen.getByText(/20 notas fiscais por mês/)).toBeTruthy();
  for (const name of ["Criar conta", "Entrar"]) {
    const url = new URL((screen.getByRole("link", { name }) as HTMLAnchorElement).href);
    expect(url.searchParams.get("mode")).toBe(name === "Entrar" ? "login" : "signup");
    expect(url.searchParams.get("next")).toBe("/app/billing?plano=emissao");
  }
});
