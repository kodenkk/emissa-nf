import type { GuideSlug } from "@/lib/activity-links";

type Guide = {
  title: string;
  description: string;
  question: string;
  example: string;
  checklist: string[];
  scope: string;
  health?: boolean;
};

const healthScope = "O simulador permite estimar a redução de 60% para serviços elegíveis do Anexo III. A emissão pela NotaPF ainda não aplica essa redução. Confira a classificação do serviço. O recibo Receita Saúde é feito no canal da Receita Federal.";
const serviceScope = "A NotaPF permite conferir a prévia de serviços locais com ISS percentual de 2% a 5%, sem retenções. Casos de ISS fixo ou com retenções precisam de outro fluxo.";

export const guides: Record<GuideSlug, Guide> = {
  "cnpj-tecnico-advogado": {
    title: "CNPJ técnico para advogados em 2027",
    description: "Atende clientes em nome próprio e também trabalha em uma sociedade? Veja como separar os honorários e conferir os requisitos para emitir nota como pessoa física.",
    question: "Quem contratou e quem prestou o serviço?",
    example: "Se um cliente contratou você diretamente para uma consulta e outro contratou a sociedade para um processo, confira os dois contratos em separado. Identifique a quem pertencem os honorários antes de escolher o emitente.",
    checklist: ["Contrato de honorários e identificação do prestador", "Dados do cliente e valor de cada serviço", "Inscrição na OAB e regras de ISS do município"],
    scope: serviceScope,
  },
  "cnpj-tecnico-arquiteto": {
    title: "CNPJ técnico para arquitetos em 2027",
    description: "Veja como organizar os dados de um projeto de arquitetura, separar os serviços contratados e conferir a prévia da nota fiscal de pessoa física.",
    question: "O contrato cobre o projeto ou a execução da obra?",
    example: "Um projeto de interiores e a execução de uma reforma podem ter tratamentos diferentes. Confira o escopo e o local de cada serviço. A simulação da NotaPF considera apenas um projeto elegível à redução de 30% sobre as alíquotas de IBS e CBS.",
    checklist: ["Proposta aprovada, etapas e valores do projeto", "Registro profissional e documento de responsabilidade técnica, quando aplicável", "Município de prestação e código do serviço"],
    scope: serviceScope,
  },
  "cnpj-tecnico-medico": {
    title: "CNPJ técnico para médicos em 2027",
    description: "Entenda como organizar consultas particulares, pagamentos e atendimentos por clínica para verificar as obrigações de quem trabalha como pessoa física.",
    question: "O paciente pagou a você ou à clínica?",
    example: "Em uma consulta particular paga diretamente ao médico pessoa física, identifique o paciente e quem pagou. Se a clínica recebeu e faturou o atendimento, verifique os documentos da clínica separadamente.",
    checklist: ["Datas das consultas e dos pagamentos", "Identificação do paciente e do pagador", "Registro profissional e comprovantes dos repasses da clínica"],
    scope: healthScope, health: true,
  },
  "cnpj-tecnico-psicologo": {
    title: "CNPJ técnico para psicólogos em 2027",
    description: "Confira como organizar sessões particulares, pagamentos mensais e recibos de psicologia para avaliar a necessidade do CNPJ da pessoa física.",
    question: "Como registrar sessões pagas em conjunto?",
    example: "Se uma família paga quatro sessões em uma única transferência, registre a data do pagamento e identifique o pagador e o beneficiário. Para organizar os documentos fiscais, mantenha o conteúdo clínico das sessões separado.",
    checklist: ["Datas dos atendimentos e valor recebido", "Dados de quem pagou e de quem recebeu o atendimento", "Registro no conselho e regras da prefeitura"],
    scope: healthScope, health: true,
  },
  "cnpj-tecnico-dentista": {
    title: "CNPJ técnico para dentistas em 2027",
    description: "Veja como separar parcelas de tratamentos odontológicos, recibos e dados do consultório para conferir o cadastro fiscal de pessoa física.",
    question: "Como acompanhar um tratamento parcelado?",
    example: "Se o paciente paga um tratamento em três parcelas diretamente a você, registre cada recebimento com sua data e seu valor. Confira em separado o que foi faturado por uma clínica ou recebido de um convênio.",
    checklist: ["Orçamento aprovado e condições de pagamento", "Pagador, paciente e comprovantes de cada parcela", "Registro no conselho e identificação do prestador"],
    scope: healthScope, health: true,
  },
  "nota-fiscal-autonomo": {
    title: "Nota fiscal para autônomos em 2027",
    description: "Trabalha por conta própria? Confira como reunir os dados dos serviços, verificar o CNPJ técnico e preparar a primeira nota fiscal de pessoa física.",
    question: "Você recebe de mais de um cliente?",
    example: "Quem dá aulas particulares para várias famílias pode começar somando os valores dos serviços no ano, mesmo quando os pagamentos chegam por meios diferentes. Para cada nota, identifique o contratante e o serviço correspondente.",
    checklist: ["Atividade exercida e receita anual", "Identificação e endereço do cliente", "Descrição, valor e município do serviço"],
    scope: serviceScope,
  },
  "nota-fiscal-aluguel": {
    title: "Nota fiscal de aluguel para pessoa física",
    description: "Aluga imóveis em seu nome? Veja quais dados dos contratos e recebimentos reunir para conferir o CNPJ técnico e a emissão de notas em 2027.",
    question: "Como organizar os aluguéis do ano?",
    example: "Se você aluga apartamentos e uma sala comercial, organize cada imóvel em uma linha, com os valores recebidos por ano. Separe o aluguel de condomínio e IPTU. Confira a quantidade de imóveis distintos e as receitas do ano anterior e do atual.",
    checklist: ["Contratos, titularidade e uso de cada imóvel", "Cadastro Imobiliário Brasileiro (CIB) e município", "Valores por imóvel, datas de pagamento e dados do inquilino"],
    scope: "O fluxo de locação da NotaPF contempla aluguel comum de um imóvel por nota, com titular único e sem encargos adicionais. Não inclui aluguel por temporada.",
  },
  "nota-fiscal-produtor-rural": {
    title: "Nota fiscal do produtor rural pessoa física",
    description: "Confira os dados da propriedade e da venda de produção própria antes de preparar a NF-e rural e consultar a situação da inscrição estadual.",
    question: "A produção é própria e a venda ocorre no mesmo estado?",
    example: "Para uma venda à cooperativa local, confira a origem da mercadoria, a unidade de medida e o destino. Se parte do lote foi comprada para revenda ou segue para outro estado, separe essa operação antes de conferir a tributação.",
    checklist: ["Cadastro do estabelecimento rural e inscrição estadual", "Produto, classificação fiscal (NCM), quantidade e preço", "Documento e endereço do comprador e estado de destino"],
    scope: "O exemplo da NotaPF considera produção nacional própria, venda interna com CFOP 5101 e ICMS integral. Confira o enquadramento e a habilitação na Sefaz do estado.",
  },
};
