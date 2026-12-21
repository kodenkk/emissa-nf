import type { ReactNode } from "react";

// A full page load keeps trackers from the landing page out of the questionnaire.
export function QuestionnaireLink({ children, className, exit = false }: {
  children: ReactNode;
  className?: string;
  exit?: boolean;
}) {
  return <a href={exit ? "/pt" : "/pt/questionario"} className={className}>{children}</a>;
}
