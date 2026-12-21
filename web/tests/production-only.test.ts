import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/proxy/[...path]/route";
import { getFiscalEnvironment, setFiscalEnvironment } from "@/lib/api";

vi.mock("@/lib/fiscal-mode", () => ({ productionOnly: true }));
const origin = "http://localhost:4000";
const upstream = vi.fn<typeof fetch>();
const context = (route: string) => ({ params: Promise.resolve({ path: ["v1", ...route.split("/")] }) });
const headers = { origin, "x-corvo-environment": "live", "content-type": "application/json" };

beforeEach(() => {
  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("API_BASE_URL", "http://localhost:3000");
  upstream.mockReset().mockImplementation(async () => new Response("{}"));
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("ignores the saved sandbox preference and attempts to change it", () => {
  vi.stubGlobal("localStorage", { getItem: () => "test", setItem: vi.fn() });
  setFiscalEnvironment("test");
  expect(getFiscalEnvironment()).toBe("live");
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it.each(["test", "", "sandbox"])("rejects stale or ambiguous invoice requests (%s) before calling the API", async (environment) => {
  const request = new NextRequest(origin + "/api/proxy/v1/invoices", {
    method: "POST", headers: environment ? { ...headers, "x-corvo-environment": environment } : { origin }, body: "{}",
  });
  expect((await POST(request, context("invoices"))).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});

it.each(["auth/api-keys", "integrations/connections", "mcp/consent"])("requires explicit production for %s", async (route) => {
  const send = (environment?: string) => POST(new NextRequest(origin + "/api/proxy/v1/" + route, {
    method: "POST", headers, body: JSON.stringify({ decision: "allow", environment }),
  }), context(route));
  expect((await send("test")).status).toBe(403);
  expect((await send()).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
  expect((await send("live")).status).toBe(200);
});

it("blocks test query overrides and preserves the live header", async () => {
  const route = "integrations/operations";
  const list = (query: string) => GET(new NextRequest(origin + "/api/proxy/v1/" + route + query, { headers }), context(route));
  expect((await list("?environment=live&environment=test")).status).toBe(403);
  expect((await list("?environment=live")).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(new Headers(upstream.mock.calls[0][1]?.headers).get("x-corvo-environment")).toBe("live");
});
