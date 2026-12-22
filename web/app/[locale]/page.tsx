import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { LandingPage } from "@/components/landing/landing-page";
import { JsonLd } from "@/components/seo/json-ld";
import { individualFaqJsonLd } from "@/lib/landing-faq";
import { issuanceOffer } from "@/lib/issuance-offer";
import { SITE_COPY, SITE_URL, pageMetadata, pageUrl, seoLocale } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = seoLocale((await params).locale);
  const copy = SITE_COPY[locale];
  const metadata = pageMetadata({
    locale,
    title: copy.title,
    absoluteTitle: true,
    onlyLocale: "pt",
    description: copy.description,
    keywords: copy.keywords,
  });
  const image = { url: "/notapf-profissional-azul.webp", width: 1536, height: 1024, alt: copy.ogAlt };
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, images: [image] },
    twitter: { ...metadata.twitter, images: [image.url] },
  };
}

export default async function Page({ params }: Props) {
  const locale = seoLocale((await params).locale);
  setRequestLocale(locale);
  const copy = SITE_COPY[locale];

  const price = (issuanceOffer.monthlyCents / 100).toFixed(2);
  const software = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/#software`,
    name: "NotaPF",
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Emissão de notas fiscais",
    audience: { "@type": "Audience", audienceType: "Pessoas físicas no Brasil" },
    operatingSystem: "Web",
    description: copy.tagline,
    url: pageUrl(locale),
    inLanguage: locale === "pt" ? "pt-BR" : "en",
    provider: { "@id": `${SITE_URL}/#organization` },
    offers: locale === "pt" ? [{
      "@type": "Offer",
      name: issuanceOffer.title,
      url: SITE_URL + issuanceOffer.href,
      price,
      priceCurrency: "BRL",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price,
        priceCurrency: "BRL",
        referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "MON" },
      },
    }] : undefined,
  };

  return (
    <>
      <JsonLd data={software} />
      <JsonLd data={individualFaqJsonLd(locale)} />
      <LandingPage />
    </>
  );
}
