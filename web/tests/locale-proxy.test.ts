import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isBot, proxy } from "@/proxy";
import { localizedAlternates } from "@/lib/seo";
import { activityLinks } from "@/lib/activity-links";

const request = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(`https://emissa.kodenk.com.br${path}`, { headers });

describe("locale proxy", () => {
  it.each(activityLinks)("serves the Portuguese guide $slug and redirects aliases", ({ slug }) => {
    expect(proxy(request("/pt/" + slug)).status).toBe(200);
    for (const prefix of ["/", "/en/"]) {
      expect(proxy(request(prefix + slug)).headers.get("location")).toBe("https://emissa.kodenk.com.br/pt/" + slug);
    }
  });
  it("sends an www alias root to www and the locale in one hop", () => {
    const response = proxy(new NextRequest("https://www.emissa.kodenk.com.br/"));
    expect(response.status).toBe(307);
    const loc = new URL(response.headers.get("location")!);
    expect(loc.origin).toBe("https://emissa.kodenk.com.br");
    expect(loc.pathname).toBe("/pt");
  });

  it("sends the root to /pt when the browser sends no Accept-Language", () => {
    const response = proxy(request("/"));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/pt");
  });

  it("keeps the home in Portuguese for English browsers", () => {
    const response = proxy(request("/", { "accept-language": "en-US,en;q=0.9" }));
    expect(new URL(response.headers.get("location")!).pathname).toBe("/pt");
  });

  it.each(["/", "/en", "/en/"])("sends %s to the Portuguese home even with an English preference", (path) => {
    const response = proxy(request(path + "?utm_source=teste", { cookie: "NEXT_LOCALE=en" }));
    expect(response.headers.get("location")).toBe("https://emissa.kodenk.com.br/pt?utm_source=teste");
  });

  it.each(["/questionario", "/en/questionario", "/en/questionario/"])("keeps %s in Portuguese", (path) => {
    const response = proxy(request(path, { cookie: "NEXT_LOCALE=en" }));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://emissa.kodenk.com.br/pt/questionario");
  });

  it.each(["/plano-emissao", "/en/plano-emissao", "/en/plano-emissao/"])("keeps the offer at %s in Portuguese", (path) => {
    const response = proxy(request(path, { cookie: "NEXT_LOCALE=en" }));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://emissa.kodenk.com.br/pt/plano-emissao");
  });

  it("sends the root to /pt for Portuguese browsers", () => {
    const response = proxy(request("/", { "accept-language": "pt-BR,pt;q=0.9,en;q=0.8" }));
    expect(new URL(response.headers.get("location")!).pathname).toBe("/pt");
  });

  it("does not set a language cookie for crawlers", () => {
    const response = proxy(request("/", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }));
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(new URL(response.headers.get("location")!).pathname).toBe("/pt");
  });

  it("sends crawlers from the root to /pt with a permanent 308", () => {
    const response = proxy(request("/", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://emissa.kodenk.com.br/pt");
  });

  it("does not send a hreflang Link header that could disagree with the HTML", () => {
    const response = proxy(request("/pt"));
    expect(response.headers.get("link")).toBeNull();
  });

  it("recognises AI crawlers and real browsers", () => {
    expect(isBot("GPTBot/1.1")).toBe(true);
    expect(isBot("ClaudeBot/1.0")).toBe(true);
    expect(isBot("Mozilla/5.0 (Macintosh) Safari/605.1.15")).toBe(false);
    expect(isBot(null)).toBe(false);
  });

  it("uses /pt as x-default in the HTML alternates", () => {
    expect(localizedAlternates("en", "").languages["x-default"]).toBe("https://emissa.kodenk.com.br/pt");
  });
});
