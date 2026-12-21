import { QuestionnaireLink } from "@/components/landing/questionnaire-link";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { IndividualIntro } from "@/components/landing/individual-intro";
import { IndividualNav } from "./individual-nav";
import { CookiePreferencesButton } from "@/components/landing/cookie-preferences-button";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";

export function LandingPage() {
  const locale = useLocale();
  const nav = useTranslations("Nav");
  const footer = useTranslations("Footer");
  return (
    <div className="min-h-screen bg-bg font-sans text-text">
      <header className="sticky top-0 z-50 border-b border-border-soft bg-bg">
        {locale === "pt" ? <IndividualNav /> : <nav className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-4 sm:px-10">
          <Link href="#inicio"><NotaPFWordmark /></Link>
          <div className="flex items-center gap-3 text-sm font-medium text-accent sm:gap-4 md:gap-7">
            <QuestionnaireLink className="hidden hover:underline sm:block">Questionário</QuestionnaireLink>
            <a className="hidden hover:underline sm:block" href="#pessoa-fisica">{nav("guide")}</a>
            <a className="hidden hover:underline sm:block" href="#faq">{nav("questions")}</a>
            <Link href="/login?mode=login" className="rounded-lg border border-accent px-4 py-2.5 text-accent hover:bg-hover">
              {nav("signIn")}
            </Link>
          </div>
        </nav>}
      </header>
      <main id="inicio" className="scroll-mt-20">
        <IndividualIntro />
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1248px] flex-wrap items-center justify-between gap-5 px-5 py-8 text-sm text-text-3 sm:px-10">
          <span>{footer("brand")}</span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href={`/${locale}/terms`} className="hover:text-accent">{footer("terms")}</Link>
            <Link href={`/${locale}/privacy`} className="hover:text-accent">{footer("privacy")}</Link>
            <CookiePreferencesButton label={footer("cookiePreferences")} />
          </div>
        </div>
      </footer>
    </div>
  );
}
