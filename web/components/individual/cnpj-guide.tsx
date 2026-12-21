import { ArrowUpRight, BookOpen, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { REVENUE_GUIDE, type IndividualKind } from "@/lib/issuer-kind";

export function CnpjGuide({ kind }: { kind?: IndividualKind }) {
  const t = useTranslations("CnpjGuide");
  const individual = useTranslations("Individual");

  return (
    <details className="group/guide text-sm">
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-md font-medium text-accent focus-visible:outline-2 focus-visible:outline-accent">
        <BookOpen size={17} className="shrink-0" aria-hidden />
        {t("title")}
        <ChevronDown size={16} className="shrink-0 group-open/guide:rotate-180" aria-hidden />
      </summary>
      <div className="max-w-[68ch] space-y-4 pt-2 pb-3 leading-relaxed text-text-2">
        <p>{individual("a1")}</p>
        <ol className="list-decimal space-y-3 pl-5 marker:font-semibold marker:text-accent">
          <li className="pl-1">
            <p className="font-semibold text-text">{t("check")}</p>
            <p>{t(kind ?? "general")}</p>
            <a
              href="/pt/questionario"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              {individual("takeQuiz")} <ArrowUpRight size={15} aria-hidden />
            </a>
          </li>
          <li className="space-y-1 pl-1">
            <p className="font-semibold text-text">{t("request")}</p>
            <p>{t("access")}</p>
            {kind !== "prpf" && <p>{t("pfaeSteps")}</p>}
            {(!kind || kind === "prpf") && <p>{t("ruralSteps")}</p>}
          </li>
          <li className="pl-1">
            <p className="font-semibold text-text">{t("register")}</p>
            <p>{t("finish")}</p>
          </li>
        </ol>
        <a
          href={REVENUE_GUIDE}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-accent underline underline-offset-4"
        >
          {individual("official")} <ArrowUpRight size={15} className="shrink-0" aria-hidden />
        </a>
      </div>
    </details>
  );
}
