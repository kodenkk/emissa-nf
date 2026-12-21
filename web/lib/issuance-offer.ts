// O servidor confirma o preço antes de abrir a assinatura.
const monthlyCents = 1990;

export const issuanceOffer = {
  href: "/pt/plano-emissao",
  checkout: "/app/billing?plano=emissao",
  title: "Plano de emissão de notas fiscais",
  guidance: "Inclui orientação passo a passo para abrir seu CNPJ técnico.",
  monthlyCents,
  monthlyNotes: 20,
  price: `R$ ${(monthlyCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
  period: "por mês",
} as const;
