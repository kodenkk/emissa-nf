# Respostas do questionário de CNPJ técnico

Na primeira pergunta em `/pt/questionario`, a autorização para guardar e analisar as respostas começa desmarcada. Para liberar **Continuar** ou **Ver resultado**, é preciso selecionar uma resposta e marcar a autorização. Voltar à primeira pergunta e desmarcar a caixa bloqueia novamente o avanço. O envio das respostas só ocorre ao clicar em **Ver resultado**. **Refazer questionário** inicia outra avaliação com a autorização desmarcada.

## Consulta pela equipe

Acesse **Admin → Questionário** em `/app/admin/questionario`. O relatório considera os últimos 30 dias por padrão. Também há opções para 7 dias, 90 dias e todo o período. O dia de referência segue o horário de Brasília. Filtre por atividade, resultado, perfil ou profissão e expanda cada combinação para ver as respostas.

O gráfico de resultados mostra a quantidade e o percentual de cada resultado entre as avaliações filtradas. Para ver a estimativa de necessidade de CNPJ técnico, consulte **Provavelmente precisa**. Os casos que precisam de confirmação aparecem separados.

O ranking soma os envios de cada profissão, mesmo quando as outras respostas variam. A barra inteira representa o total da profissão e o trecho verde destaca quantos tiveram o resultado **Provavelmente precisa**. A lista começa pelas cinco profissões mais frequentes e pode ser expandida. As avaliações sem profissão ou com a escolha **Outro trabalho** entram apenas no gráfico geral e nos detalhes.

Os totais representam avaliações compartilhadas. Uma nova combinação de respostas após uma edição pode gerar outra avaliação se a autorização continuar marcada. Reabrir o último resultado sem mudar as respostas não duplica o envio. Ao repetir uma tentativa de envio após falha de rede, o navegador reutiliza o identificador daquela tentativa para evitar duplicidade.

O acesso exige uma sessão administrativa da plataforma com e-mail verificado em `PLATFORM_ADMIN_EMAILS`. Essa função também permite acessar dados de clientes e conceder créditos. Não há uma permissão exclusiva de leitura do questionário. Sem administrador autorizado, a coleta continua disponível e o relatório permanece restrito.

## Dados e manutenção

A migração `1794700000008-QuestionnaireResponses` cria a tabela `questionnaire_responses`. Cada envio guarda um identificador aleatório, a versão do questionário, o dia, as respostas selecionadas e o resultado. O registro não inclui nome, CPF, e-mail, IP, sessão, busca digitada nem identificação da conta. Uma faixa de renda pode estar entre as respostas. A tabela não tem expiração automática.

A API valida as escolhas em `POST /v1/questionnaire`, exige aceite explícito e reconstrói os textos e o resultado pelo catálogo da versão. A consulta administrativa `GET /v1/platform/questionnaire` agrupa respostas idênticas.

Com Node 24, use `node web/scripts/build-questionnaire.mjs --check` na raiz para conferir se o catálogo corresponde ao fluxo. Antes de publicar mudanças na ordem ou no significado das opções, crie uma nova versão do catálogo e do envio, preserve a interpretação da versão anterior na API e atualize os testes. Os relatórios usam os textos gravados na data de cada envio.
