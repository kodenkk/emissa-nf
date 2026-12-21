import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "pt"],
  defaultLocale: "pt",
  // The Portuguese-only home is handled separately by the proxy.
  localeDetection: true,
  // hreflang lives in the HTML and the sitemap (lib/seo.ts); a Link header would duplicate it.
  alternateLinks: false,
});
