// Regime regular, competência 2027. LC 214/2025 (arts. 12, 344 e 347)
// e Resolução SF 61/2026. Valores em centavos, ISS/ICMS em centésimos de %.
export const scenarios = {
  professional: {
    reduction: 30,
    condition: "Serviço ligado à habilitação profissional e fiscalizado por conselho (art. 127).",
    jobs: [
      "Advogado ou advogada · OAB", "Arquiteto ou arquiteta · CAU", "Contador ou contadora · CRC",
      "Engenheiro ou engenheira · CREA", "Administrador", "Agrônomo", "Assistente social",
      "Bibliotecário", "Biólogo", "Economista", "Economista doméstico", "Estatístico",
      "Médico veterinário", "Museólogo", "Profissional de educação física", "Químico",
      "Relações públicas", "Técnico agrícola", "Técnico industrial", "Zootecnista",
    ],
  },
  health: {
    reduction: 60,
    condition: "Somente para serviços de saúde listados no Anexo III (art. 130). Confira o código NBS do atendimento.",
    jobs: ["Biomédico", "Cuidador de idosos ou enfermos", "Dentista · CRO", "Enfermeiro", "Fisioterapeuta", "Fonoaudiólogo", "Médico ou médica · CRM", "Nutricionista", "Psicólogo ou psicóloga · CRP"],
  },
  education: {
    reduction: 60,
    condition: "Apenas para serviços de educação listados no Anexo II (art. 129). Uma aula particular não garante a redução.",
    jobs: ["Professor ou professora particular"],
  },
  construction: {
    reduction: 50,
    condition: "Somente quando o contrato se enquadra como construção civil (arts. 252 e 261). Reparos avulsos podem seguir outra regra.",
    jobs: ["Pedreiro", "Eletricista de casas ou lojas", "Encanador", "Pintor de paredes"],
  },
  standard: {
    reduction: 0,
    condition: "Serviço sujeito às alíquotas integrais, sem benefício específico.",
    jobs: [
      "Barbeiro", "Cabeleireiro ou cabeleireira", "Consultor ou consultora", "Costureiro ou costureira de roupas",
      "Designer gráfico", "Diarista", "Esteticista", "Fotógrafo ou fotógrafa",
      "Jardineiro ou jardineira", "Manicure ou pedicure", "Maquiador ou maquiadora", "Mecânico de carros ou motos",
      "Programador ou programadora de software", "Técnico de manutenção de computadores", "Outro serviço sem redução",
    ],
  },
  rental: {
    reduction: 70,
    condition: "Locação comum de imóvel comercial por contribuinte do regime regular, sem encargos adicionais (art. 261).",
    jobs: ["Locador de imóvel comercial"],
  },
  rural: {
    reduction: 60,
    condition: "Venda interna de produção própria. A redução depende do enquadramento como produto in natura elegível (art. 137).",
    jobs: ["Produtor rural"],
  },
};

export type Scenario = keyof typeof scenarios;
export const jobs = Object.entries(scenarios).flatMap(([key, group]) =>
  group.jobs.map(label => ({ label, scenario: key as Scenario })),
).sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

export const defaultJob = "Arquiteto ou arquiteta · CAU";

// Accept plain reais and pasted Brazilian currency. Reject malformed grouping,
// extra decimal places, signs and scientific notation instead of guessing.
export function parseAmount(input: string): number | null {
  const text = input.trim().replace(/^R\$\s*/i, "");
  if (!/^(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/.test(text)
    && !/^\d{1,9}\.\d{1,2}$/.test(text)) return null;
  const normalized = /^\d+\.\d{1,2}$/.test(text) ? text : text.replaceAll(".", "").replace(",", ".");
  const [whole, fraction = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function parseLocalRate(input: string, scenario: Scenario) {
  if (scenario === "rental") return 0;
  if (!/^\d{1,2}([.,]\d{1,2})?$/.test(input.trim())) return null;
  const rate = parseAmount(input);
  if (rate === null || rate <= 0) return null;
  if (scenario !== "rural" && (rate < 200 || rate > 500)) return null;
  return rate;
}

export function simulateInvoice(amount: number, localRate: number, reduction: number, includesTaxes: boolean) {
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 99_999_999_999 ||
      !Number.isInteger(localRate) || localRate < 0 || localRate >= 10_000 ||
      ![0, 30, 50, 60, 70].includes(reduction)) throw new RangeError("Parâmetros de simulação inválidos");

  // Rates in thousandths of a percent. The IBS shares round independently, like the API.
  const cbsRate = 10400 * (100 - reduction) / 100;
  const ibsRate = 50 * (100 - reduction) / 100;
  function fromPrice(price: number) {
    const local = Math.round(price * localRate / 10_000);
    const base = price - local;
    const cbs = Math.round(base * cbsRate / 100_000);
    const ibs = 2 * Math.round(base * ibsRate / 100_000);
    const total = price + cbs + ibs;
    return { price, local, base, cbs, ibs, total, tax: local + cbs + ibs, cbsRate, ibsRate: 2 * ibsRate };
  }
  if (!includesTaxes) return fromPrice(amount);

  // The total is strictly increasing. Some cents are skipped at rounding boundaries.
  // Pick the closest realizable invoice and disclose any difference in the preview.
  let low = 1;
  let high = amount;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (fromPrice(mid).total < amount) low = mid + 1;
    else high = mid;
  }
  const upper = fromPrice(low);
  if (upper.total === amount || low === 1) return upper;
  const lower = fromPrice(low - 1);
  return amount - lower.total <= upper.total - amount ? lower : upper;
}
