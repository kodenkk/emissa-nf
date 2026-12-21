import { existsSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BrandPage, { generateMetadata } from "@/app/[locale]/brand/page";
import { NotaPFLogo, NotaPFWordmark } from "@/components/ui/notapf-logo";
import { rootMetadata } from "@/lib/root-metadata";
import { API_EXAMPLES, KEY_SETUP } from "@/components/landing/api-examples";
import pt from "@/messages/pt.json";
import en from "@/messages/en.json";

describe("NotaPF brand", () => {
  it("keeps the public copy and all nine landing examples on NotaPF", () => {
    for (const locale of [pt, en]) {
      const copy: string[] = [];
      JSON.stringify(locale, (_, value) => {
        if (typeof value === "string") copy.push(value);
        return value;
      });
      expect(copy.filter((text) => /corvo/i.test(text) || /\b(?:Emissa|EMISSA)\b/.test(text))).toEqual([]);
      expect(copy.some((text) => text.includes("NotaPF"))).toBe(true);
      expect(copy.some((text) => text.includes("administrativo@ajesolucoestec.com.br"))).toBe(true);
    }
    expect(KEY_SETUP).toContain("EMISSA_API_KEY");
    expect(Object.values(API_EXAMPLES)).toHaveLength(9);
    for (const example of Object.values(API_EXAMPLES)) {
      expect(example).toContain("https://emissa-api.kodenk.com.br/v1/companies");
      expect(example).toContain("EMISSA_API_KEY");
      expect(example).not.toMatch(/corvo/i);
    }
  });

  it.each([["pt", "Identidade visual"], ["en", "Brand guidelines"]])("offers the localized guide and usable downloads in %s", async (locale, heading) => {
    const props = { params: Promise.resolve({ locale }) };
    const html = renderToStaticMarkup(await BrandPage(props));
    expect(html).toContain(heading);
    expect(html).toContain('href="/brand/notapf.zip"');
    const assets = [...html.matchAll(/(?:href|src)="(\/brand\/[^"]+)"/g)].map(match => match[1]);
    expect(assets.length).toBeGreaterThan(10);
    for (const file of assets) expect(existsSync(join(process.cwd(), "public", file)), file).toBe(true);
    expect((await generateMetadata(props)).openGraph?.siteName).toBe("NotaPF");
    expect(rootMetadata.title).toMatchObject({ template: "%s | NotaPF" });
  });

  it("uses the full wordmark once and switches to the compact PF at small sizes", () => {
    const wordmark = renderToStaticMarkup(<NotaPFWordmark />);
    expect(wordmark).toContain('alt="NotaPF"');
    expect(wordmark).toContain("notapf-azul.svg");
    expect(wordmark.match(/<img /g)).toHaveLength(1);
    expect(renderToStaticMarkup(<NotaPFLogo size={18} />)).toContain("simbolo-compacto-azul.svg");
    expect(renderToStaticMarkup(<NotaPFLogo size={40} />)).toContain("simbolo-azul.svg");
  });
});
