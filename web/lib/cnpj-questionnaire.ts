import { REVENUE_GUIDE, type IndividualKind } from "./issuer-kind";

// Triagem para o ano de 2027. Conferir os limites ao atualizar o guia da Receita.
export const GUIDE_PDF = REVENUE_GUIDE.slice(0, REVENUE_GUIDE.lastIndexOf("/")) +
  "/cnpj_para_pessoas_fisicas_guia_perguntas_respostas_1.2.pdf";
export const CNPJ_LAW = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm";
export const CNPJ_DECREE = "https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm";

export const OCCUPATIONS = "https://www8.receita.fazenda.gov.br/SimplesNacional/Arquivos/manual/Anexo_XI.pdf";

export type Result = {
  status: "likely" | "unlikely" | "review" | "registered";
  reason: string;
  next: string;
  checkOccupation?: boolean;
  profile?: IndividualKind;
};

export type Question = {
  title: string;
  hint: string;
  explanation?: { title: string; text: string };
  searchPlaceholder?: string;
  monthly?: string[];
  preferAnnual?: boolean;
  options: { label: string; examples?: string; keywords?: string; to: Question | Result }[];
};

function question(title: string, hint: string, ...choices: [string, Question | Result][]): Question {
  return { title, hint, options: choices.map(([label, to]) => ({ label, to })) };
}

function review(reason: string, next: string): Result {
  return { status: "review", reason, next };
}

function likely(reason: string, profile: IndividualKind): Result {
  return {
    status: "likely", reason, profile,
    next: profile === "prpf"
      ? "Confira na Receita quando pedir o CNPJ e quais locais de produção cadastrar. Se já tem um número rural, veja se pode usá-lo."
      : "Confira quais documentos você precisa reunir para pedir seu CNPJ técnico. Se já tem um número, confirme se pode usá-lo nessa atividade.",
  };
}

function unlikely(reason: string, next: string): Result {
  return { status: "unlikely", reason, next };
}

function registration(profile: IndividualKind, followUp: Question): Question {
  return question(
    "Você já tem um CNPJ técnico para essa atividade?",
    "É o CNPJ que você pediu em seu nome, sem abrir empresa. Se só tem o de uma empresa, marque “Ainda não”.",
    ["Ainda não", followUp],
    ["Sim, já tenho", {
      status: "registered", profile,
      reason: "Você já tem um número para essa atividade. Não precisa pedir o mesmo cadastro de novo.",
      next: "Veja se o número está ativo na Receita e se o endereço está certo. Depois, use esse CNPJ na NotaPF.",
    }],
    ["Tenho um número, mas não sei se serve", followUp],
  );
}

// A opção voluntária só precisa ser perguntada quando puder mudar uma dispensa.
function voluntary(profile: "prpf" | "pfae_services", exemption: Result): Question {
  const check = question(
    profile === "prpf" ? "Você já pagava os novos impostos ou pediu para começar a pagar?" : "Você pediu à Receita para começar a pagar os novos impostos?",
    "Se você nunca fez esse pedido nem pagou esses impostos, marque “Não”.",
    ["Não", exemption],
    ["Fiz o pedido e a Receita confirmou", likely("Você escolheu pagar esses impostos. Nesse caso, pode precisar do CNPJ mesmo recebendo pouco.", profile)],
    ["Não tenho certeza", review("Precisamos saber se existe um pedido aprovado em seu nome.", "Procure nas mensagens da Receita uma confirmação sobre IBS e CBS. Se alguém cuida disso para você, pergunte se fez esse pedido.")],
  );
  if (profile === "prpf") {
    check.options.splice(1, 0, {
      label: "Eu já pagava esses impostos sobre a produção",
      to: review("Se você já pagava esses impostos, a regra pode ser diferente.", "Confira nos comprovantes se aparecem pagamentos de IBS ou CBS pela produção. Se aparecerem, confirme sua situação com a Receita."),
    });
  }
  return {
    ...check,
    explanation: {
      title: "Que impostos são esses?",
      text: "São os novos impostos sobre vendas e serviços, chamados IBS e CBS. O pedido é uma escolha de pagar esses impostos mesmo sem ter obrigação. Declarar o Imposto de Renda não conta como pedido.",
    },
  };
}

// Serviços. LC 214, arts. 21 e 26, IV e § 10. Guia da Receita, págs. 8 a 11.
const businessReview = review(
  "Precisamos saber como você trabalha e quem recebe o pagamento.",
  "Olhe um recibo ou contrato recente. Veja se aparece o seu nome ou o nome da empresa e refaça a avaliação.",
);
const workPlaces = question(
  "Você tem dois ou mais locais fixos para o seu negócio?",
  "Por exemplo, duas lojas ou dois salões, mesmo que alugados. A casa dos clientes não conta.",
  ["Não, tenho um só ou nenhum", voluntary("pfae_services", unlikely(
    "Para o seu tipo de trabalho, o valor que você espera receber fica abaixo do limite que exige esse cadastro.",
    "Guarde os recibos. Se começar a ganhar mais ou mudar de trabalho, refaça as perguntas.",
  ))],
  ["Sim, tenho dois ou mais", likely("Quem mantém mais de um ponto próprio para o negócio pode precisar do CNPJ mesmo recebendo pouco.", "pfae_services")],
  ["Não sei se conta", review("A dúvida é se você tem mais de um ponto próprio.", "Separe os endereços onde mantém seu negócio. Deixe de fora os locais dos clientes. Se ainda tiver dúvida, confirme com a Receita.")],
);
const company = question(
  "Seu nome aparece como dono, sócio ou administrador de uma empresa?",
  "Se você só trabalha como funcionário, marque “Não”.",
  ["Não", workPlaces],
  ["Sim", likely("Ter uma empresa, ser sócio ou administrar uma empresa em seu nome pode mudar a regra para os serviços que você faz por fora.", "pfae_services")],
  ["Não tenho certeza", review("Precisamos saber se a empresa está no seu nome.", "Confira quem aparece como dono, sócio ou administrador nos documentos da empresa. Depois, volte aqui.")],
);

function serviceRevenue(transport: boolean, below: Question | Result): Question {
  const annual = transport ? 220000 : 55000;
  const perMonth = Math.floor(annual / 12);
  const money = (n: number) => "R$ " + n.toLocaleString("pt-BR");
  return {
    ...question(
      "Quanto você espera receber em 2027?",
      transport ? "Conte o valor das corridas e entregas antes de descontar os gastos. Já ajustamos os valores para esse trabalho."
        : "Some o que seus clientes pagam antes de descontar os gastos. Deixe de fora o salário do seu emprego.",
      ["Menos de " + money(annual), below],
      [money(annual) + " ou mais", likely("Pela sua estimativa, você deve receber " + money(annual) + " ou mais no ano. Esse valor já pode exigir o cadastro.", "pfae_services")],
      ["Ainda não sei", review("O valor que você espera receber pode mudar a resposta.", "Veja quanto entrou nos últimos meses. Se o valor variar muito, escolha “No ano” e use uma estimativa para 2027.")],
    ),
    monthly: ["Até " + money(perMonth), "A partir de " + money(perMonth + 1), "Ainda não sei"],
  };
}
const standardIncome = serviceRevenue(false, company);
const driverIncome = serviceRevenue(true, company);
const unknownJob = serviceRevenue(false, {
  ...review("Ainda precisamos identificar o tipo de trabalho. O valor que você recebe é só uma parte da resposta.",
    "Procure o nome do seu trabalho na lista da Receita. Se não encontrar, pergunte à Receita como ela chama esse serviço."),
  checkOccupation: true,
});
const freightReview = review("O transporte de cargas tem regras próprias.", "Procure por “transportador” no guia da Receita e confira como funciona o cadastro para fretes.");
const otherWork = question(
  "Que tipo de serviço você faz?",
  "Escolha o que mais se parece com o seu dia a dia.",
  ["Só faço corridas particulares ou entregas", serviceRevenue(true, {
    ...review("Precisamos confirmar qual tipo de transporte você faz.", "Confira o nome do seu trabalho na lista da Receita. Fretes de carga e entregas rápidas podem ter regras diferentes."),
    checkOccupation: true,
  })],
  ["Faço fretes de carga ou trabalho em cartório", review("Esse tipo de trabalho tem regras próprias.", "No guia da Receita, procure por “transportador” ou “cartório” e confira o seu caso.")],
  ["Faço vários tipos de serviço", review("Para quem faz mais de um tipo de trabalho, pode ser preciso juntar os valores de formas diferentes.", "Separe o que recebeu por tipo de serviço. Consulte a Receita com esses valores antes de pedir o CNPJ.")],
  ["Faço outro tipo de serviço", unknownJob],
);

// Atalhos para ocupações frequentes do Anexo XI. Uma busca sem resultado
// nunca significa que a atividade está excluída.
const professional = likely("Para esse trabalho, receber pouco não basta para ficar sem o cadastro. Como você trabalha em seu nome, confira a inscrição na Receita.", "pfae_services");
// O perfil orienta a busca. A regra fiscal pertence à atividade escolhida.
type Job = [label: string, keywords: string, to: Question | Result];

const councilJobs: Job[] = [
  ["Médico ou médica · CRM", "medicina", professional],
  ["Advogado ou advogada · OAB", "advocacia", professional],
  ["Engenheiro ou engenheira · CREA", "engenharia", professional],
  ["Dentista · CRO", "odontologia", professional],
  ["Psicólogo ou psicóloga · CRP", "psicologia", professional],
  ["Contador ou contadora · CRC", "contabilidade", professional],
  ["Arquiteto ou arquiteta · CAU", "arquitetura", professional],
];
const freelanceJobs: Job[] = [
  ["Designer gráfico", "design gráfica identidade visual", professional],
  ["Programador ou programadora de software", "desenvolvedor desenvolvedora programação sistemas", professional],
  ["Fotógrafo ou fotógrafa", "fotografia fotos", standardIncome],
  ["Professor ou professora particular", "aulas reforço", standardIncome],
  ["Consultor ou consultora", "consultoria", unknownJob],
  ["Técnico de manutenção de computadores", "informática conserto computador", standardIncome],
  ["Cuidador de idosos ou enfermos", "cuidadora", standardIncome],
];
const manualJobs: Job[] = [
  ["Diarista", "faxina faxineira limpeza", standardIncome],
  ["Pedreiro", "pedreira alvenaria", standardIncome],
  ["Eletricista de casas ou lojas", "elétrica", standardIncome],
  ["Manicure ou pedicure", "unhas", standardIncome],
  ["Cabeleireiro ou cabeleireira", "salão cabelo", standardIncome],
  ["Barbeiro", "barbearia", standardIncome],
  ["Costureiro ou costureira de roupas", "costura", standardIncome],
  ["Encanador", "hidráulica", standardIncome],
  ["Esteticista", "estética", standardIncome],
  ["Jardineiro ou jardineira", "jardinagem", standardIncome],
  ["Maquiador ou maquiadora", "maquiagem", standardIncome],
  ["Mecânico de carros ou motos", "mecânica oficina", standardIncome],
  ["Pintor de paredes", "pintura pintora", standardIncome],
];
const transportJobs: Job[] = [
  ["Motorista de corridas particulares", "motorista aplicativo uber 99 passageiro", driverIncome],
  ["Entregador de moto ou bicicleta", "motoboy bike entregadora ifood aplicativo", driverIncome],
  ["Taxista", "táxi", driverIncome],
  ["Mototaxista", "moto táxi", driverIncome],
  ["Motorista de frete de cargas", "caminhão caminhoneiro caminhoneira transporte de cargas", freightReview],
];

function professions(jobs: Job[], searchPlaceholder: string): Question {
  return {
    title: "Qual é a sua profissão?",
    hint: "Escolha o trabalho que você faz. Se faz vários tipos de serviço, marque “Outro trabalho”.",
    searchPlaceholder,
    options: [
      ...jobs.map(([label, keywords, to]) => ({ label, keywords, to })),
      { label: "Outro trabalho", to: otherWork },
    ],
  };
}

const allJobs = [...councilJobs, ...freelanceJobs, ...manualJobs, ...transportJobs]
  .sort(([a], [b]) => a.localeCompare(b, "pt-BR"));

export const workProfile: Question = {
  title: "Qual é o seu perfil profissional?",
  hint: "Escolha o grupo que mais combina com o seu trabalho. Na próxima tela, você escolhe a profissão.",
  options: [
    {
      label: "Profissional com registro em conselho",
      examples: "Médico, advogado, engenheiro, psicólogo ou dentista",
      to: professions(councilJobs, "Ex. médico, OAB ou CREA"),
    },
    {
      label: "Profissional autônomo ou prestador de serviços",
      examples: "Designer, programador, fotógrafo ou professor particular",
      to: professions(freelanceJobs, "Ex. designer ou professor"),
    },
    {
      label: "Serviços gerais e trabalhos manuais",
      examples: "Diarista, pedreiro, eletricista, manicure ou cabeleireiro",
      to: professions(manualJobs, "Ex. faxina ou eletricista"),
    },
    {
      label: "Transporte e entregas",
      examples: "Motorista de aplicativo, taxista, motoboy ou entregador",
      to: professions(transportJobs, "Ex. motorista ou motoboy"),
    },
    {
      label: "Outro perfil ou não tenho certeza",
      examples: "Busque entre as profissões de todos os grupos",
      to: professions(allJobs, "Digite o nome da sua profissão"),
    },
  ],
};

const services = question(
  "Como você trabalha?",
  "Pense nos serviços que faz por conta própria, mesmo que também tenha um emprego.",
  ["Atendo clientes em meu nome como parte do meu trabalho", workProfile],
  ["Só fiz um serviço uma vez", review("Um trabalho feito uma única vez pode ter uma regra diferente.", "Confira no contrato o que você fez e por quanto tempo. Se foi um serviço da sua profissão, volte e escolha a primeira opção.")],
  ["Faço tudo pela minha empresa", unlikely("Você recebe por esses serviços só pela empresa. Isso, por si só, não exige outro CNPJ em seu nome.", "Se começar a atender clientes também em seu nome, refaça a avaliação.")],
  ["Recebo pela minha empresa e também por fora", review("Precisamos separar o trabalho da empresa do que você faz em seu nome.", "Confira nos recibos quais serviços saíram no seu nome e quais saíram pela empresa. Pergunte à Receita se precisa de outro número para os serviços por fora.")],
  ["Não sei dizer", businessReview],
);

// Aluguéis. LC 214, art. 251. Decreto 12.955, art. 382.
// Referência de outubro de 2026. Perto dos valores, pedir confirmação.
const rentReview = review(
  "Falta conferir quanto dos aluguéis ficou com você. O valor usado pela Receita muda com a inflação.",
  "Confira os pagamentos de cada imóvel e conte só a sua parte. Se ficar perto do valor indicado, confirme o limite mais recente com a Receita.",
);
const countReview = review("A quantidade de imóveis pode mudar a resposta.", "Liste os endereços dos imóveis que você alugou. Conte cada imóvel uma vez, mesmo que tenha trocado de inquilino.");
const rentEstimate: Question = {
  ...question(
    "Quanto você espera receber de aluguel em 2027?",
    "Conte só a sua parte de todos os aluguéis juntos. Os valores são aproximados e mudam com a inflação.",
    ["Bem acima de R$ 312.600", likely("Você espera alugar pelo menos quatro imóveis e receber o suficiente para precisar do cadastro durante 2027. A data depende de quanto você realmente receber.", "pfae_rental")],
    ["Bem abaixo de R$ 312.600", unlikely("Mesmo com quatro imóveis ou mais, o valor que você espera receber fica abaixo do que exigiria o cadastro durante 2027.", "Acompanhe os aluguéis. Se o valor subir, refaça a avaliação.")],
    ["Perto disso ou não sei", rentReview],
  ),
  monthly: ["Bem acima de R$ 26.050", "Bem abaixo de R$ 26.050", "Perto disso ou não sei"],
};
const rentDuringYear = question(
  "Quantos imóveis você espera alugar em 2027?",
  "Conte casas, apartamentos, salas e outros imóveis. Se não pretende alugar nenhum, marque “Até 3 imóveis”.",
  ["Até 3 imóveis", unlikely(
    "Pelas respostas, os aluguéis de 2026 não exigem esse cadastro e você espera alugar no máximo três imóveis em 2027.",
    "Se passar a alugar quatro ou mais imóveis, confira quanto recebe e refaça a avaliação.",
  )],
  ["4 imóveis ou mais", rentEstimate],
  ["Ainda não sei", review("Pelas respostas, você não precisa do cadastro no início de 2027. Isso pode mudar durante o ano.", "Quando souber quantos imóveis vai alugar em 2027, volte a esta pergunta.")],
);
const rentIncome: Question = {
  ...question(
    "Quanto você recebeu de aluguel em 2026?",
    "Junte todos os aluguéis. Se dividir com outra pessoa, conte só a sua parte. Os valores são aproximados e mudam com a inflação.",
    ["Bem acima de R$ 260.500", likely("Você alugou pelo menos quatro imóveis em 2026 e recebeu acima do valor de referência. Juntas, essas duas respostas indicam que pode precisar do cadastro em 2027.", "pfae_rental")],
    ["Bem abaixo de R$ 260.500", rentDuringYear],
    ["Perto disso ou não sei", rentReview],
  ),
  monthly: ["Bem acima de R$ 21.708", "Bem abaixo de R$ 21.708", "Perto disso ou não sei"],
};
const rentals = question(
  "Como você aluga seus imóveis?",
  "Pense nos imóveis que são seus, mesmo que tenha outro dono junto com você.",
  ["Só alugo por mês, para morar ou trabalhar", question(
    "Quantos imóveis diferentes você alugou em 2026?",
    "Se mudou o inquilino, o imóvel continua contando uma vez só. Se ainda não alugava, escolha “Até 3 imóveis”.",
    ["Até 3 imóveis", rentDuringYear],
    ["4 imóveis ou mais", rentIncome],
    ["Não sei como contar", countReview],
  )],
  ["Alugo por temporada, vendo ou construo imóveis", review("Aluguéis por temporada, vendas e construções têm detalhes que podem mudar a resposta.", "Separe os contratos por imóvel, com datas e valores. Consulte a Receita sobre o tipo de contrato antes de pedir o cadastro.")],
  ["De outro jeito ou não sei", review("Precisamos saber o tipo de aluguel.", "Confira no contrato o prazo e para que o imóvel é usado. Se for para moradia ou trabalho por mês, volte à primeira opção. Se tiver outro uso, consulte a Receita.")],
);

// Produção rural. LC 214, arts. 164 e 165. Decreto 12.955, arts. 239 a 243.
const ruralExemption = voluntary("prpf", unlikely(
  "Pelas suas respostas, você pode ficar sem esse cadastro para a produção rural em 2027.",
  "Acompanhe suas vendas durante o ano. Mesmo sem o CNPJ, você pode precisar emitir nota fiscal. Confira as regras do seu estado.",
));
const ruralIncome: Question = {
  ...question(
    "Quanto você vendeu da sua produção em 2026?",
    "Some as vendas antes de tirar os gastos. Deixe de fora a venda de terra e de máquinas.",
    ["Menos de R$ 3.600.000", ruralExemption],
    ["Exatamente R$ 3.600.000 ou não sei", review("O total de vendas do ano faz diferença.", "Confira as notas de venda de 2026. Se a soma deu exatamente R$ 3.600.000, confirme a regra com a Receita.")],
    ["Mais de R$ 3.600.000 até R$ 4.320.000", likely("Suas vendas de 2026 passaram de R$ 3.600.000. Nessa faixa, você pode precisar do cadastro a partir de 2027.", "prpf")],
    ["Mais de R$ 4.320.000", likely("Pelo valor das vendas, você pode precisar do cadastro antes mesmo de 2027. Confira em que mês as vendas passaram do limite.", "prpf")],
  ),
  monthly: ["Menos de R$ 300 mil", "Exatamente R$ 300 mil ou não sei", "Mais de R$ 300 mil até R$ 360 mil", "Mais de R$ 360 mil"],
  preferAnnual: true,
};
const farmPartners = question(
  "Você produz com sócios ou faz parte de outra empresa rural?",
  "Pense se outra pessoa divide o negócio com você ou se você é dono ou sócio de outra empresa do campo.",
  ["Não", ruralIncome],
  ["Sim ou não tenho certeza", review("Pode ser preciso somar vendas de mais de um negócio rural.", "Separe as vendas de cada negócio e confira com a Receita quais entram na conta.")],
);
const farming = question(
  "Como funciona a sua produção?",
  "Em alguns contratos, uma empresa fornece os animais ou materiais e recebe a produção de volta. Isso é chamado de integração.",
  ["Produzo e vendo por minha conta", question(
    "Você já produzia no começo de janeiro de 2026?",
    "Se começou depois, a quantidade de meses pode mudar a conta.",
    ["Sim, desde o início do ano ou antes", farmPartners],
    ["Comecei depois ou ainda vou começar", review("O valor usado para quem começa durante o ano depende da data de início.", "Confira quando começou a produzir e quanto vendeu desde então. Com essas informações, peça à Receita o valor para o seu primeiro ano.")],
    ["Não lembro", review("A data de início muda a conta do primeiro ano.", "Procure a primeira nota de venda e o documento de início da produção. Depois, volte a esta pergunta.")],
  )],
  ["Toda a produção é por contrato de integração", ruralExemption],
  ["Faço os dois ou não sei", review("O tipo de contrato pode mudar a resposta.", "Procure a palavra “integração” no contrato. Se tiver vendas por fora desse contrato, separe os valores e confirme com a Receita.")],
);

export const firstQuestion = question(
  "De onde vem a sua renda?",
  "Escolha uma opção. Se você faz mais de uma coisa, pode voltar depois e testar outra.",
  ["Presto serviços por conta própria", registration("pfae_services", services)],
  ["Alugo imóveis", registration("pfae_rental", rentals)],
  ["Vendo minha produção rural", registration("prpf", farming)],
  ["Recebo apenas salário como empregado", unlikely("Só receber salário de um emprego não exige um CNPJ técnico.", "Se começar a trabalhar por conta própria, volte aqui e avalie esse trabalho.")],
  ["Outra situação", review("Estas perguntas cobrem serviços, aluguel, produção rural e salário.", "Consulte o guia da Receita e procure o nome do seu trabalho ou da sua fonte de renda.")],
);
