import { QuestionnaireLink } from "@/components/landing/questionnaire-link";
import { setRequestLocale } from "next-intl/server";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";
import { pageMetadata } from "@/lib/seo";
import { CnpjQuestionnaire } from "@/components/landing/cnpj-questionnaire";
import { X } from "lucide-react";

export const metadata = pageMetadata({
  locale: "pt",
  onlyLocale: "pt",
  path: "/questionario",
  title: "Preciso de CNPJ técnico em 2027?",
  description: "Responda a perguntas sobre sua atividade como pessoa física. Veja quais regras podem se aplicar a você e o que conferir com a Receita Federal.",
  sharedImage: false,
});

export default function QuestionnairePage() {
  setRequestLocale("pt");
  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-4 sm:px-10">
          <QuestionnaireLink exit><NotaPFWordmark /></QuestionnaireLink>
          <QuestionnaireLink exit className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent hover:underline">
            Sair do guia <X size={17} />
          </QuestionnaireLink>
        </div>
      </header>
      <CnpjQuestionnaire />
    </div>
  );
}
