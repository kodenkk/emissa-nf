export const INDIVIDUAL_KINDS = ["pfae_services", "pfae_rental", "prpf"] as const;
export type IndividualKind = (typeof INDIVIDUAL_KINDS)[number];
export type IssuerKind = IndividualKind | "company";
export const REVENUE_GUIDE = "https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/programas-e-atividades/cnpj-da-pessoa-fisica/cnpj-da-pessoa-fisica";

export function individualKind(raw?: string | null) {
  return INDIVIDUAL_KINDS.find((value) => value === raw);
}

export function registrationLink(kind: IndividualKind) {
  return "/login?mode=signup&next=" + encodeURIComponent("/app/companies?new=" + kind);
}

export function issuerMatches(kind: IssuerKind, nature?: string) {
  if (!nature) return true;
  if (nature === "4138") return kind === "pfae_services" || kind === "pfae_rental";
  if (nature === "4120") return kind === "prpf";
  return kind === "company";
}

export function businessIssuer(item: { issuerKind?: IssuerKind }) {
  return (item.issuerKind ?? "company") === "company";
}
