import Link from "next/link";
import { setRequestLocale } from "next-intl/server";
import { Check, ReceiptText } from "lucide-react";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";
import { issuanceOffer } from "@/lib/issuance-offer";
import { pageMetadata } from "@/lib/seo";
import { AccountLink } from "./account-link";

export const metadata = pageMetadata({
  locale: "pt",
  onlyLocale: "pt",
  path: "/plano-emissao",
  title: issuanceOffer.title,
  description: "Conheça o plano da NotaPF para emitir notas fiscais com seu CNPJ técnico. Crie sua conta sem cobrança.",
  sharedImage: false,
});

export default function IssuancePlanPage() {
  setRequestLocale("pt");
  return (
    <div className="flex min-h-svh flex-col bg-bg text-text">
      <header className="border-b border-border">
        <nav className="mx-auto flex max-w-[1160px] items-center justify-between gap-4 px-5 py-4 sm:px-10">
          <Link href="/pt"><NotaPFWordmark /></Link>
          <AccountLink mode="login" />
        </nav>
      </header>
      <main className="mx-auto grid w-full max-w-[1160px] flex-1 items-center gap-8 px-5 py-10 sm:px-10 md:grid-cols-[1.2fr_1fr] md:gap-12 md:py-16 lg:gap-24">
        <div>
          <h1 className="text-balance text-[clamp(2.25rem,5vw,4.25rem)] leading-[1.05] font-semibold tracking-[-0.045em] text-text">
            EMITA Notas fiscais com seu <span className="text-accent">CNPJ técnico</span>
          </h1>
          <ul className="mt-6 space-y-3 text-text-2 sm:text-lg">
            {[
              "Siga o passo a passo para emitir seu CNPJ técnico.",
              "Veja como obter a inscrição municipal na sua cidade.",
              "Conte com orientação e preço especial para emitir seu certificado digital A1.",
              "Cadastre seus clientes.",
              "Confira os tributos antes de enviar a nota.",
              "Consulte as notas emitidas no painel.",
            ].map(item => (
              <li key={item} className="flex items-start gap-3">
                <Check size={18} className="mt-1 shrink-0 text-accent" aria-hidden="true" />{item}
              </li>
            ))}
          </ul>
          <p className="mt-5 max-w-lg text-sm leading-relaxed text-text-3">A emissão com valor fiscal depende da operação atendida, de certificado digital, de autorizações fiscais e da liberação da NotaPF.</p>
        </div>
        <section className="rounded-2xl border border-accent-border bg-paper p-6 text-ink sm:p-8 lg:p-10" aria-labelledby="offer-title">
          <ReceiptText size={32} className="text-accent" aria-hidden="true" />
          <h2 id="offer-title" className="mt-4 text-xl font-semibold tracking-tight">{issuanceOffer.title}</h2>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-5xl font-semibold text-accent tracking-[-0.05em] whitespace-nowrap sm:text-6xl">{issuanceOffer.price}</span>{" "}
            <span className="text-lg font-medium text-text-3">{issuanceOffer.period}</span>
          </p>
          <p className="mt-5 border-t border-dashed border-accent-border pt-5 text-[15px] leading-relaxed text-text-3">
            Emita até {issuanceOffer.monthlyNotes} notas fiscais por mês e receba orientação passo a passo para reunir os documentos necessários, abrir seu CNPJ técnico e configurar sua conta.
          </p>
          <AccountLink mode="signup" />
          <p className="mt-3 text-center text-sm text-text-3">Criar a conta é grátis e não ativa uma assinatura.</p>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1160px] flex-wrap gap-x-6 gap-y-3 px-5 py-5 text-sm text-text-3 sm:px-10">
          <Link href="/pt/terms" className="hover:text-accent">Termos de uso</Link>
          <Link href="/pt/privacy" className="hover:text-accent">Privacidade</Link>
        </div>
      </footer>
    </div>
  );
}
