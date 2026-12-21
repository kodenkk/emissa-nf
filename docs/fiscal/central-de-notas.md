# Central de Notas Fiscais

Acesse **Central de Notas Fiscais** no painel de pessoa física em `/app/pessoa/notas`. Escolha o cadastro e o mês. Para pesquisar o ano do mês selecionado, use **Ano inteiro**. Há filtros por CPF ou CNPJ técnico do titular, movimento, tipo de nota e situação. A busca aceita nome, número e chave.

## Teste local

O arquivo `deploy/docker-compose.simulation.yml` seleciona os dois provedores fictícios. Em **Teste**, os cadastros de demonstração TESTESRV000182, TESTELOC000115 e TESTEAGR000100 mostram cinco exemplos cada no mês de criação do perfil. Os exemplos têm identificadores estáveis por perfil e não são gravados como notas autorizadas. Outros cadastros ficam fora da simulação de recebimento.

1. Selecione um dos três perfis e confira as duas emitidas e três recebidas simuladas. Uma das recebidas está cancelada. Também aparecem as notas locais do período.
2. Escolha **Lançar receita** para uma emitida ou **Lançar despesa** para uma recebida. Confira o valor integral e a classificação. Informe a data efetiva do recebimento ou pagamento e, quando aplicável, a data da operação e as retenções.
3. Salve e abra **Ver apuração**. Se o recebimento ocorreu em outro mês, selecione esse mês. Para o autônomo e o produtor, só marque a despesa como dedutível após verificar os requisitos. O perfil de locação usa as exclusões do aluguel no lançamento da receita. Consulte as [orientações da Receita sobre o Livro Caixa](https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/pagamento/carne-leao/deducoes).
4. A nota vinculada pode ser revista em **Ver lançamento**. Um cancelamento posterior exclui a nota da apuração e mantém o lançamento para revisão. A consolidação bloqueia chaves repetidas entre perfis.

A Central atualiza a lista enquanto a página está visível. **Atualizar lista** relê os registros locais. A coleta externa é independente da página. A simulação não autentica o contribuinte, não atesta cobertura do histórico e não gera protocolo oficial.

## Distribuição em homologação

O agendador adicional atende exclusivamente cadastros `test` autorizados no servidor. Por padrão está desligado. Com os simuladores ativos, ele encerra antes de ler credenciais. A consulta de NFS-e usa a [distribuição do ADN](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-apis-adn-sistema-nacional-nfse.pdf). A consulta de NF-e usa o [serviço de distribuição do Ambiente Nacional de homologação](https://hom.nfe.fazenda.gov.br/portal/webServices.aspx?AspxAutoDetectCookieSupport=1). O serviço só pode recuperar documentos disponibilizados para a identidade autenticada. Para NF-e emitidas, a fonte garantida na Central é o próprio NotaPF. Um resumo recebido fica indisponível para lançamento até que chegue a nota completa. Não há manifestação automática.

Para configurar uma instalação isolada de homologação, mantenha a produção desabilitada. Selecione `NFSE_TEST_PROVIDER=sefin` e/ou `NFE_TEST_PROVIDER=sefaz` apenas nessa instalação. Aponte `EMISSA_DISTRIBUTION_TEST_CONFIG` no worker para um arquivo JSON protegido, montado como somente leitura fora do repositório. Cada item identifica um vínculo autorizado pelo operador.

```json
[
  {
    "tenant": "<UUID da conta>",
    "company": "<UUID do perfil em teste>",
    "cnpj": "<CNPJ técnico cadastrado, sem máscara>",
    "cpf": "<CPF do titular, sem máscara>",
    "pfxFile": "/run/secrets/central/titular.pfx",
    "passwordFile": "/run/secrets/central/senha"
  }
]
```

A consulta do CNPJ usa o certificado próprio do cadastro. A do CPF usa o e-CPF A1 correspondente, sem reutilizar as credenciais do Integra Contador. Para consultar só o CNPJ, omita os três últimos campos. A NF-e requer a UF do cadastro. Mantenha o acesso aos arquivos restrito ao worker. Nunca coloque o conteúdo do PFX ou da senha no JSON.

O agendador verifica consultas pendentes a cada cinco minutos. O fluxo de NFS-e do CNPJ reutiliza o sincronizador do portal. Os demais fluxos têm cursores por conta, cadastro, ambiente, fonte e identidade. Após esgotar um lote ou encontrar falha, aguardam pelo menos 65 minutos. O NSU avança na mesma transação que grava os documentos. A Central preserva o aviso de erro enquanto exibe os dados disponíveis.

A integração com certificados reais exige validação externa. Não habilite o sincronizador global de produção para testar esta funcionalidade.
