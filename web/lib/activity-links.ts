export const activityLinks = [
  { slug: "cnpj-tecnico-advogado", label: "Advocacia" },
  { slug: "cnpj-tecnico-arquiteto", label: "Arquitetura" },
  { slug: "cnpj-tecnico-medico", label: "Medicina" },
  { slug: "cnpj-tecnico-psicologo", label: "Psicologia" },
  { slug: "cnpj-tecnico-dentista", label: "Odontologia" },
  { slug: "nota-fiscal-autonomo", label: "Serviços autônomos" },
  { slug: "nota-fiscal-aluguel", label: "Locação de imóveis" },
  { slug: "nota-fiscal-produtor-rural", label: "Produção rural" },
] as const;

export type GuideSlug = (typeof activityLinks)[number]["slug"];
