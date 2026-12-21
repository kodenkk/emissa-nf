import { notFound } from "next/navigation";
import Link from "next/link";
import { setRequestLocale } from "next-intl/server";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";
import { QuestionnaireLink } from "@/components/landing/questionnaire-link";
import { activityLinks } from "@/lib/activity-links";
import { REVENUE_GUIDE } from "@/lib/issuer-kind";
import { pageMetadata } from "@/lib/seo";
import { guides } from "./guides";

type Props = { params: Promise<{ locale: string; activity: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return activityLinks.map(({ slug }) => ({ locale: "pt", activity: slug }));
}

async function getGuide(params: Props["params"]) {
  const { locale, activity } = await params;
  const link = activityLinks.find(({ slug }) => slug === activity);
  if (!link || locale !== "pt") notFound();
  return { ...guides[link.slug], ...link };
}

export async function generateMetadata({ params }: Props) {
  const guide = await getGuide(params);
  return pageMetadata({
    locale: "pt", onlyLocale: "pt", type: "article", path: "/" + guide.slug,
    title: guide.title, description: guide.description, sharedImage: false,
  });
}

export default async function ActivityPage({ params }: Props) {
  const guide = await getGuide(params);
  setRequestLocale("pt");
  return (
    <div className="mx-auto max-w-[1120px] px-5 pb-16 sm:px-10">
      <header className="flex items-center justify-between gap-3 py-6">
        <Link href="/pt"><NotaPFWordmark width={100} /></Link>
        <Link href="/pt#guias" className="flex items-center gap-2 text-sm font-medium text-accent hover:underline"><ArrowLeft size={16} />Todos os guias</Link>
      </header>
      <main>
        <div className="border-y border-border py-10 sm:py-16">
          <p className="font-semibold text-accent">Pessoa física · {guide.label}</p>
          <h1 className="mt-4 max-w-[23ch] text-balance text-4xl leading-[1.05] font-semibold tracking-[-0.045em] sm:text-6xl">{guide.title}</h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-text-3">{guide.description}</p>
        </div>
        <div className="mt-10 grid items-start gap-9 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
          <article className="space-y-5 leading-relaxed text-text-2">
            <h2 className="text-2xl font-semibold tracking-tight text-text">{guide.question}</h2>
            <p>{guide.example}</p>
            {guide.health && <p>Para atendimentos particulares de pessoa física sujeitos ao Receita Saúde, emita um recibo por pagamento. Confira separadamente a exigência de nota fiscal para a sua atividade.</p>}
            <h2 className="text-2xl font-semibold tracking-tight text-text">O que conferir na NotaPF</h2>
            <p>{guide.scope}</p>
            <p>A emissão com valor fiscal depende de certificado digital, autorizações fiscais e liberação pela NotaPF.</p>
            <div className="flex flex-col items-start gap-3 text-sm text-accent underline underline-offset-4">
              <a href={REVENUE_GUIDE}>CNPJ da pessoa física na Receita Federal</a>
              <a href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm">Lei Complementar 214/2025</a>
              {guide.health && <a href="https://normas.receita.fazenda.gov.br/sijut2consulta/normas.receisulta/link.action?idAto=142017&visao=compilado">Receita Saúde · IN RFB 2.240/2024</a>}
            </div>
          </article>
          <aside className="rounded-2xl bg-accent-surface p-6 sm:p-8">
            <h2 className="text-xl font-semibold">O que separar</h2>
            <ul className="my-5 space-y-4">{guide.checklist.map(item => (
              <li key={item} className="flex gap-3"><Check className="mt-1 shrink-0 text-accent" size={17} />{item}</li>
            ))}</ul>
            <p className="mb-4 border-t border-accent-border pt-5 text-sm leading-relaxed">A necessidade de CNPJ depende da sua situação. Consulte uma estimativa grátis, sem CPF ou e-mail.</p>
            <QuestionnaireLink className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 font-semibold text-white hover:bg-info">Preciso de CNPJ? <ArrowRight size={18} /></QuestionnaireLink>
          </aside>
        </div>
      </main>
    </div>
  );
}
