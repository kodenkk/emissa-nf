import { describe, expect, it } from "vitest";
import { isoDay, periodBounds } from "@/lib/received-nfse";
import { permissionForPath } from "@/lib/route-permissions";
import { proxyRoutes } from "@/lib/proxy-routes";

const allowed = (path: string) => proxyRoutes.some(([pattern, methods]) => pattern.test(path) && methods.includes("GET"));

describe("received NFS-e", () => {
  it("turns the typed days into the whole first and last day", () => {
    const { from, to } = periodBounds("2026-12-01", "2026-12-10");
    expect(new Date(from!).getDate()).toBe(1);
    expect(new Date(from!).getHours()).toBe(0);
    expect(new Date(to!).getDate()).toBe(10);
    expect(new Date(to!).getHours()).toBe(23);
  });

  it("leaves out a day that is empty or not a date", () => {
    expect(periodBounds("", "nope")).toEqual({});
  });

  it("writes a local day as YYYY-MM-DD", () => {
    expect(isoDay(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("opens the page with the invoice view permission and lets the proxy through", () => {
    expect(permissionForPath("/app/received")).toBe("nfse.invoices.view");
    expect(allowed("companies/abc/received-nfse")).toBe(true);
    expect(allowed("companies/abc/received-nfse/def/pdf")).toBe(true);
    expect(allowed("companies/abc/received-nfse/def/xml")).toBe(true);
    expect(allowed("companies/abc/received-nfse/def/zip")).toBe(false);
  });
});
