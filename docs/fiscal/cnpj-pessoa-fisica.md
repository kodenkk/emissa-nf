# Pessoa física com CNPJ na NotaPF

Abra **Cadastros**, escolha o titular e use **Calcular tributos**. Confira o destinatário, o enquadramento, os tributos e o total antes de solicitar a emissão. O link de acompanhamento mostra o resultado do processamento. Somente a autorização fiscal confirma a emissão. A inscrição e a verificação de obrigatoriedade permanecem externas à NotaPF.

| Atividade | `issuerKind` | Natureza jurídica esperada |
| --- | --- | --- |
| Autônomo ou profissional liberal | `pfae_services` | 413-8 |
| Locação de imóveis | `pfae_rental` | 413-8 |
| Produtor rural pessoa física | `prpf` | 412-0 |

Consulte o [guia da Receita Federal](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/programas-e-atividades/cnpj-da-pessoa-fisica/cnpj-da-pessoa-fisica) para verificar os critérios aplicáveis. A Receita [distingue as inscrições de PFAE e produtor rural](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/dezembro/rfb-disponibiliza-funcionalidades-para-pessoas-fisicas-com-atividade-economica-pfae-e-expansao-do-atendimento-ao-produtor-rural-prpf). O código 413-8 sozinho não determina a atividade.

## Cadastro

Em **Cadastros → Novo cadastro**, escolha a atividade e informe o CNPJ. Confira o nome do titular, o endereço e o município. Se a consulta pública não tiver os dados, é possível preenchê-los manualmente. O sistema verifica a compatibilidade da natureza jurídica quando o código está disponível. Essa consulta não comprova titularidade.

A API recebe `POST /v1/companies`. Envie `issuerKind`, `legalName` com o nome completo, `taxId` com o CNPJ e `municipalityCode` com o código IBGE de sete dígitos. Omita o regime empresarial e as alíquotas do Simples. O cadastro não solicita CPF. Cada CNPJ tem um perfil por conta e ambiente, sujeito aos limites de cadastro da conta. Nesta versão, o perfil registra uma atividade principal por CNPJ.

O retorno do cadastro tem `taxRegime: null`. O perfil de PF não exige enquadramento no Simples. O certificado A1 compatível com o CNPJ é necessário para assinar os documentos enviados ao fisco. Na venda rural, complete o endereço, a série e a inscrição estadual vinculada ao CNPJ na UF. Verifique a vinculação com a Sefaz conforme o [guia da Receita, perguntas 22 a 24](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/programas-e-atividades/cnpj-da-pessoa-fisica/cnpj_para_pessoas_fisicas_guia_perguntas_respostas_1.2.pdf).

## Gestão pelo painel

Em `/app`, escolha o titular e o mês. A escolha de cadastro vale para a aba, a conta e o ambiente em uso. Para alternar entre uma pessoa física e a visão empresarial de uma conta mista, use o atalho no topo do painel.

| Perfil | Como começar | Como acompanhar |
| --- | --- | --- |
| Autônomo ou profissional liberal | Cadastre clientes e serviços, com código nacional e preço quando disponíveis. | Lance a cobrança, confira a prévia da NFS-e e registre a data do recebimento. |
| Locador | Cadastre o imóvel, o locatário e o contrato com início, término opcional e vencimento. | Revise as sugestões de aluguel mês a mês. Em meses parciais, ajuste o valor e a data antes de salvar. Cada contrato aceita uma receita por competência. |
| Produtor rural | Cadastre propriedades, compradores e produtos com NCM e unidade. | Registre a venda e a quantidade. Confira o preço unitário antes de calcular a NF-e. |

O financeiro distingue caixa e documentos. Registre o pagamento na data em que ocorreu. Para conciliar uma receita já cadastrada, edite o lançamento e selecione a nota autorizada do ano. Se ainda não houver lançamento, crie-o a partir da nota. A conciliação aceita um recebimento integral por documento. A exclusão de um lançamento não cancela a nota. As notas canceladas deixam de compor os totais fiscais e os pagamentos registrados continuam no caixa até a revisão do titular.

O gráfico exibe seis meses de pagamentos. O relatório anual reúne os doze meses, os recebimentos, as despesas e os documentos autorizados do cadastro. A competência determina o mês da NFS-e e o horário de Brasília determina a data da NF-e no painel. Confira o ambiente no CSV antes de usar os dados e proteja o arquivo, que pode conter identificadores de terceiros.

Na agenda, selecione o dia e crie o lembrete. Consulte a [Agenda Tributária da Receita Federal](https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria) e confirme com o responsável fiscal quais prazos se aplicam ao titular. Os lembretes ficam no painel. A exportação serve de apoio à preparação do IRPF.

## Apuração de pessoa física em 2026

Em **Tributos e IRPF**, selecione o ano e o mês no topo. Abra **Configurar ano** e confira o regime de contribuição, a forma de apuração rural, os dependentes e os demais rendimentos, créditos e deduções anuais. Para consolidar atividades do mesmo CPF, escolha um cadastro principal e marque os demais nele. Só as movimentações dos cadastros escolhidos entram na consolidação. O sistema usa os parâmetros e ajustes do cadastro principal. Volte a ele para consultar o consolidado. Um titular precisa conferir os vínculos porque o CNPJ sozinho não comprova a identidade do CPF.

Em **Financeiro**, registre cada operação uma vez. O caixa usa o valor lançado. Se o recebimento for líquido, informe o bruto antes de retenções na receita. Selecione a fonte pagadora, especialmente quando o pagador tem CNPJ técnico. Na ausência de seleção, CPF sugere pessoa física e CNPJ sugere pessoa jurídica. Sem documento ou classificação, o painel indica pendência. Revise as operações marcadas como excluídas. A emissão de uma nota isolada não comprova recebimento.

Em **Ajustar mês**, indique previdência e pensão pagas e dedutíveis, principal do Carnê-Leão já pago para a competência e, quando aplicável, base previdenciária de outros vínculos e remuneração pessoal do produtor. Evite deduzir duas vezes a mesma contribuição ou utilizar no Carnê-Leão uma dedução já aproveitada na fonte. Os parâmetros anuais de dependentes valem para todos os meses. Para situações em que mudem ao longo do ano ou já tenham sido aproveitados na fonte, faça a conferência individual.

| Cálculo | Tratamento |
| --- | --- |
| IRPF anual | Compara deduções legais com desconto simplificado, aplica redução anual e desconta créditos informados. O saldo usa os valores registrados no ano, sem projeção de meses futuros. |
| Carnê-Leão | Considera serviços e aluguéis recebidos de pessoas físicas e do exterior em reais. Aplica tabela mensal, redução, deduções e transporte de DARF inferior a R$ 10. O Livro Caixa do autônomo usa apenas as despesas marcadas e transporta excesso até dezembro. No aluguel, informe os encargos excluíveis na própria receita. |
| INSS | Separa a contribuição própria, a previsão de retenção em empresa comum e a complementação ao mínimo. A base mensal considera o teto disponível após outros vínculos. A retenção efetiva informada entra no ajuste anual. O plano simplificado exige elegibilidade. Aluguel isolado não gera base de serviço. |
| Produção rural | Usa o recebimento para o resultado anual. O resultado efetivo considera custeio e investimentos marcados e prejuízo informado. A opção por 20% da receita bruta requer conferir a perda de compensação de prejuízos. |
| Funrural e Senar | Usa a data de comercialização, inclusive em venda a prazo. Sem ela, a data de recebimento serve de estimativa sinalizada. Separa responsabilidade própria e sub-rogação. O regime geral muda em abril de 2026. Segurado especial e opção pela folha têm tratamento separado. |

O sistema calcula o ajuste progressivo convencional de 2026. A tributação mínima de altas rendas, a folha de salários, regimes especiais fora dos descritos e exportações rurais exigem revisão separada. Converta os rendimentos do exterior antes de lançar. A memória de cálculo em CSV é consolidada e o relatório de caixa abaixo dela cobre o cadastro ativo.

## Guias e encargos

Em **Tributos e IRPF**, escolha a competência de origem e a data de pagamento. Ao consolidar vários perfis, utilize o mesmo perfil principal para apurar e registrar o principal pago. Evite emitir separadamente as mesmas obrigações em perfis vinculados. A emissão de PDF não baixa o débito nem movimenta dinheiro.

- O DARF 0190 usa o saldo do Carnê-Leão. A GPS usa a contribuição própria e desconta o principal já pago. Confira os [códigos do INSS](https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-codigos-de-pagamento-de-contribuicao-previdenciaria). Para contribuição mista ou complementação sobre remuneração de empresa, confira o enquadramento no INSS.
- As guias locais são preenchidas em duas vias, sem código de barras ou Pix. Verifique os valores no [Sicalc](https://sicalc.receita.fazenda.gov.br/sicalc/rapido) ou no [SAL](https://sal.rfb.gov.br/). No ambiente de teste, os arquivos levam o aviso de simulação. CPF e NIT informados no formulário não são gravados na escrituração.
- A estimativa de [multa](https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/pagamentos-e-parcelamentos/pagamento-em-atraso/como-calcular-multa-de-mora-acrescimos-legais) é de 0,33% ao dia até 20%. Para DARF a contagem começa no primeiro dia útil seguinte. Para [GPS](https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/pagamentos-e-parcelamentos/emissao-e-pagamento-de-darf-das-gps-e-dae/gps-guia-da-previdencia-social-orientacoes-1/incidencia-de-acrescimos-legais) o sistema considera dias corridos. Os [juros de mora](https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/pagamentos-e-parcelamentos/pagamento-em-atraso/como-calcular-juros-de-mora-acrescimos-legais) somam a Selic mensal da série SGS 4390 do Banco Central entre os meses de vencimento e pagamento e 1% no mês do pagamento, quando posterior. Confira prorrogações locais. Multa por atraso na entrega de declaração tem lançamento próprio.
- O ajuste anual de 2026 depende da publicação do calendário de 2027. O modelo 0211 exige cota única integral, conferida com a declaração entregue e sem pagamentos anteriores. Use [Meu Imposto de Renda](https://www.gov.br/pt-br/servicos/declarar-meu-imposto-de-renda) para entregar a DIRPF e gerar cotas parceladas. A escrituração do [Carnê-Leão Web](https://www.gov.br/pt-br/servicos/apurar-carne-leao) é feita no canal oficial.
- A comercialização rural por conta própria entra na estimativa. Os valores de responsabilidade do adquirente ficam separados. O DARF da DCTFWeb abrange a declaração mensal inteira e pode incluir outros débitos. Para abatimentos de pagamentos prévios, acesse o e-CAC.

## Integra Contador

Acesse **Integra Contador** no menu ou em **Tributos e IRPF**. Selecione o perfil de prestação de serviços, locação ou produção rural e confira o ambiente. Cada conexão pertence a uma conta, a um perfil e a um ambiente. A consolidação de lançamentos entre perfis não compartilha certificados nem autorizações.

1. Entre como administrador da conta com permissão de gestão e acesso aos documentos do perfil. Informe o CPF do titular e o CNPJ do procurador que contratou o Serpro. O CNPJ técnico identifica o perfil e pode ser diferente do CNPJ contratante.
2. Informe Consumer Key, Consumer Secret, o e-CNPJ A1 do procurador em formato PFX ou P12 de até 256 KB e a senha. Em teste, use dados fictícios. O NotaPF verifica localmente a chave privada, a validade e o CNPJ do certificado, sem consultar o Serpro.
3. Em produção, confirme a consulta e selecione **Verificar e salvar**. A autenticação precisa funcionar antes da gravação. A [consulta das procurações](https://apicenter.estaleiro.serpro.gov.br/documentacao/api-integra-contador/pt/solucoes/integra-procuracoes/procuracoes/servicos/obter_procuracao/) retorna as autorizações do CPF para o procurador. Verifique a validade do serviço 00103, exigido para a DCTFWeb segundo a [tabela de serviços e procurações](https://apicenter.estaleiro.serpro.gov.br/documentacao/api-integra-contador/pt/servicos_vs_procuracoes/). Se a consulta falhar ou faltar autorização vigente, a DCTFWeb permanece bloqueada. O Sicalc pode ser utilizado com autenticação válida.
4. Para conceder ou cancelar poderes, use o [portal da Receita](https://www.gov.br/pt-br/servicos/cadastrar-ou-cancelar-procuracao-para-acesso-ao-e-cac). Após a confirmação pelo procurador, clique em **Verificar novamente**. A tela mostra a última verificação. A Receita pode recusar uma operação se a autorização tiver sido revogada depois da consulta.

O servidor cifra a configuração com AES-256-GCM e a chave da instalação `SECRETS_ENCRYPTION_KEY`. Preserve essa chave em local protegido nos processos de recuperação. Somente o administrador que cadastrou a conexão pode utilizá-la. Outro administrador autorizado pode substituí-la com novas credenciais ou removê-la. A remoção local preserva os recibos e as autorizações na Receita.

### Instalações gerenciadas por arquivo

Se houver uma entrada de produção no arquivo do servidor, ela tem precedência e a tela indica o gerenciamento externo. Nessa modalidade, o Serpro verifica os poderes ao executar cada operação.

Monte um diretório de segredos somente para leitura no serviço `api`, fora do repositório. Defina `EMISSA_SERPRO_CONFIG` com o caminho absoluto do JSON dentro do contêiner. Com Docker Compose, inclua a sobreposição opcional `deploy/docker-compose.integra-contador.yml` e aponte `EMISSA_INTEGRA_DIR` para o diretório no host contendo `profiles.json` e o PFX. Cada chave corresponde ao UUID em minúsculas de um perfil. O exemplo contém somente marcadores.

```json
{
  "<uuid-do-perfil>": {
    "tenantId": "<uuid-da-conta>",
    "operatorId": "<authUserId-do-administrador>",
    "cpf": "<11-digitos>",
    "contractor": "<cnpj-do-procurador>",
    "consumerKey": "<chave-serpro>",
    "consumerSecret": "<segredo-serpro>",
    "pfxFile": "/run/secrets/integra/procurador.pfx",
    "passphrase": "<senha-do-pfx>"
  }
}
```

Somente o administrador indicado com sessão web e permissão de gestão pode chamar o Serpro. Confirme os vínculos antes de habilitar. O [Sicalc](https://apicenter.estaleiro.serpro.gov.br/documentacao/api-integra-contador/pt/solucoes/integra-sicalc/sicalc/servicos/consolidar_emitir_um_darf/) fornece o PDF oficial do 0190 e o total oficial prevalece sobre a estimativa. Consultas e emissões podem ter custo no contrato.

Quando aplicável, feche os eventos de origem no eSocial ou na EFD-Reinf. O NotaPF consulta o XML da [DCTFWeb](https://apicenter.estaleiro.serpro.gov.br/documentacao/api-integra-contador/pt/solucoes/integra-dctfweb/dctfweb/servicos/entregar_declaracao/) em andamento da categoria PF_MENSAL. Revise todo o XML, inclusive CPF, débitos e competência. A confirmação explícita dispara nova consulta, assinatura e transmissão. O sistema guarda o resumo criptográfico, operador, período, horário e número do recibo retornado. Uma reserva única por conta, ambiente, CPF e competência impede repetição mesmo entre perfis vinculados. Se faltar resposta, consulte o recibo e reconcilie no e-CAC. A reserva permanece bloqueada. Retificações e recuperação de envios inconclusivos são feitas pelo canal oficial.

Na **Agenda fiscal**, os prazos são do mês de vencimento. O cálculo mensal exibido vem da competência anterior. A agenda consulta páginas públicas da Receita Federal na abertura e ao retomar o foco, com cache de seis horas. Enquanto aberta, renova a consulta a cada seis horas ou após quinze minutos em caso de falha parcial. As consultas externas usam apenas ano e mês. Prazos baseados no calendário bancário nacional ficam identificados como previsão. A declaração anual e as quotas dependem da publicação oficial. Confira prorrogações e feriados locais.

### Referências usadas na apuração

- [Tabelas de 2026](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026) e [exemplos de redução do IRPF](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/exemplos-de-aplicacao-da-lei-15-270-2025).
- [Rendimentos do Carnê-Leão](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/pagamento/carne-leao/rendimentos), [deduções](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/pagamento/carne-leao/deducoes) e [pagamento](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/pagamento/carne-leao/pagar).
- [Tabela mensal do INSS](https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal), [contribuições de pessoas físicas](https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/tributos/contribuicoes-previdenciarias-pf) e [Lei 8.212](https://www.planalto.gov.br/ccivil_03/leis/l8212compilado.htm).
- [Orientação sobre o resultado rural](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/manuais/orientacao-tributaria/irpf-atividade-rural.pdf) e [atualização do evento R-2055](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/perguntas-frequentes/sped/efd-reinf/efdr/2-eventos-da-efd-reinf/2-6-2-quais-contribuicoes-sao).

## Operações implementadas na emissão

Use apenas para contribuinte do regime regular de IBS e CBS em operações nacionais sem retenções ou outros regimes especiais. A escolha dos códigos fiscais, da alíquota local e do redutor social é declarada pelo titular. O sistema verifica formato e compatibilidade com os casos implementados. A elegibilidade para benefícios e a legislação estadual ou municipal exigem conferência específica.

| Perfil | Documento e condições | Cálculo |
| --- | --- | --- |
| Serviços | NFS-e no município do prestador, ISS percentual de 2% a 5%, classe 000001 ou 200052/200056 quando aplicável | ISS sobre o preço após desconto incondicional. Base de IBS e CBS líquida do ISS. Redução de 30% apenas nas duas classes específicas |
| Locação | NFS-e 99.03.01, um imóvel de titular único com CIB, locação comum residencial ou não residencial, sem encargos agregados | Sem ISS. Redução de 70% das alíquotas de IBS e CBS. Na residencial, dedução do saldo mensal informado, limitado à base |
| Produção rural | NF-e modelo 55, venda interna de produção nacional própria, CFOP 5101, CRT 3, ICMS CST 00, sem incidência de PIS e Cofins | ICMS sobre a operação. IBS e CBS sobre a base líquida de ICMS. Classe 000001 integral ou 200036 com redução de 60% para produtos elegíveis in natura |

O preço informado já inclui o ISS ou ICMS e exclui IBS e CBS. A prévia calcula o destaque por operação, antes da apuração e dos créditos. Consulte IRPF, Carnê-Leão, INSS e Funrural na área de apuração. Ficam fora do escopo da emissão ISS fixo, retenções, locação por temporada ou em copropriedade, ICMS diferido ou substituição tributária, vendas interestaduais e NFC-e de PF. O redutor residencial deve corresponder ao saldo atualizado do mês e do imóvel. A NotaPF não atualiza esse valor pelo IPCA nem controla o saldo entre notas.

## Prévia e emissão pela API

1. Envie `POST /v1/invoices/calculate` com `companyId` no ambiente do perfil. Informe os valores em reais e as alíquotas em pontos percentuais. A prévia não consome numeração.
2. Para NFS-e, inclua `customer` com nome, CPF ou CNPJ e endereço nacional completo, `competenceDate`, `amount` e `service` com descrição, código de seis dígitos e município. Preencha `service.fiscal` com `regularIndividual: true`, `nbsCode`, `operationIndicator`, `classCode` e `cst` igual aos três primeiros dígitos da classe. Nos serviços, informe `issRate`. Na locação, use classe 200027, indicador 020101, `propertyCib` com oito caracteres, NBS 110021000 para residencial ou 110022000 para não residencial. Apenas na residencial, informe `socialDeduction`, inclusive se for zero.
3. Para NF-e, envie `type: "nfe"`, os itens e a identificação do produtor. Cada item exige NCM, CFOP, quantidade, preço unitário e `tax` com `regularIndividual: true`, `classCode` e `icmsRate`. Confira `totals.ibsCbs`, incluindo `vNFTot`. Para emitir, complete destinatário, identificação dos produtos e pagamentos pelo total calculado.
4. Envie `POST /v1/invoices` com `Idempotency-Key` exclusiva para a operação. Em caso de falha de comunicação, repita com a mesma chave e os mesmos dados. Consulte `GET /v1/invoices/{id}` antes de considerar a nota autorizada.

## Competência e referências

O cálculo usa a data de competência para NFS-e e a data local da emissão para NF-e. Os componentes são arredondados em centavos por item, e o IBS soma os componentes estadual e municipal. Em 2026 a prévia pressupõe cumprimento das obrigações acessórias e não soma o destaque ao preço. Em 2027 soma os valores de IBS e CBS. A versão limita o cálculo aos dois exercícios.

- [LC 214/2025](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm), arts. 12, 127, 137, 260, 261 e 343 a 348, e [Resolução do Senado 61/2026](https://legis.senado.gov.br/norma/44612226/publicacao/44616287). A implementação usa CBS de 0,9% e IBS estadual de 0,1% em 2026. Para 2027 aplica CBS de 10,4% a partir da referência de 10,5% menos 0,1 ponto percentual, e IBS de 0,05% para cada esfera.
- [Perguntas frequentes da NFS-e, tema 16](https://www.gov.br/nfse/pt-br/perguntas-frequentes), [indicadores de operação](https://dfe-portal.svrs.rs.gov.br/CFF/TabelaIndicadoresDosLocaisDeOperacao) e [tabelas de classificação](https://moc.sped.fazenda.pr.gov.br/NFe_ABI/TabelasECodigos.html). A locação exige o leiaute NT 009 com os grupos de locação e unidade imobiliária, incluídos antes da validação e da assinatura.

## Homologação

Os testes locais cobrem cálculo, validação XSD, assinatura de DPS com certificado temporário, montagem da NF-e e envio simulado pelo painel. Ainda falta comprovar a autorização externa na Sefin e na Sefaz de cada operação com dados habilitados. Para essa etapa, use ambiente `test` com `NFSE_TEST_PROVIDER=sefin` e `NFE_TEST_PROVIDER=sefaz`. Confira a resposta do autorizador, o XML autorizado e o cancelamento. O provedor `fake` não comprova homologação.

A emissão de PF em produção permanece desativada por padrão. A liberação depende de `INDIVIDUAL_ISSUANCE_LIVE=true` na API e no worker após validação dos fluxos, e de `NFE_PRODUCTION_ENABLED=true` para NF-e. A prévia permanece disponível com esses controles desligados.
