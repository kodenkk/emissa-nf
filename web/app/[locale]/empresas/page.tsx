import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { BusinessLandingPage } from "@/components/landing/business-landing-page";
import { JsonLd } from "@/components/seo/json-ld";
import { faqPageJsonLd } from "@/lib/landing-faq";
import { paidPlanOffers } from "@/lib/pricing-jsonld";
import { BUSINESS_COPY, SITE_URL, pageMetadata, pageUrl, seoLocale } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

/** The FAQ answer about NF-e and NFC-e depends on NFE_PRODUCTION_ENABLED, read at runtime: look again every minute. */
export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = seoLocale((await params).locale);
  const copy = BUSINESS_COPY[locale];
  return pageMetadata({
    locale,
    path: "/empresas",
    title: copy.title,
    absoluteTitle: true,
    description: copy.description,
    keywords: copy.keywords,
  });
}

export default async function Page({ params }: Props) {
  const locale = seoLocale((await params).locale);
  setRequestLocale(locale);
  const copy = BUSINESS_COPY[locale];

  const software = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/empresas#software`,
    name: "NotaPF",
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "NFS-e",
    operatingSystem: "Web",
    description: copy.tagline,
    url: pageUrl(locale, "/empresas"),
    inLanguage: locale === "pt" ? "pt-BR" : "en",
    provider: { "@id": `${SITE_URL}/#organization` },
    featureList:
      locale === "pt"
        ? [
            "Emissão de NFS-e pelo padrão nacional para empresas",
            "MEI e Simples Nacional",
            "Cálculo de tributos antes de emitir",
            "Várias empresas na mesma conta",
            "Webhooks e envio de XML e PDF por e-mail",
            "Agentes de IA via MCP",
          ]
        : [
            "NFS-e issuance for companies on the national standard",
            "MEI and Simples Nacional",
            "Tax calculation before issuing",
            "Multiple companies in one account",
            "Webhooks and XML/PDF delivery by email",
            "AI agents through MCP",
          ],
    offers: [
      {
        "@type": "Offer",
        name: locale === "pt" ? "5 notas grátis" : "5 invoices free",
        price: "0",
        priceCurrency: "BRL",
        url: pageUrl(locale, "/empresas"),
      },
      ...paidPlanOffers(locale),
    ],
  };

  return (
    <>
      <JsonLd data={software} />
      <JsonLd data={faqPageJsonLd(locale)} />
      <BusinessLandingPage />
    </>
  );
}
