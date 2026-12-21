# Assinatura da NotaPF pelo Asaas

O plano `emissao` custa **R$ 19,90 por mês e inclui 20 notas por conta a cada ciclo**. A pessoa entra em `/pt/plano-emissao`, cria uma conta ou faz login e escolhe **Assinar pelo Asaas** no painel. O [checkout recorrente do Asaas](https://docs.asaas.com/docs/checkout-com-assinatura-recorrente) recebe os dados do cartão. O cadastro continua gratuito.

## Assinaturas em produção

Na VPS-02, a API e o worker de `emissa-prod` usam `DEPLOYMENT_MODE=cloud`. Apenas a API recebe a chave e o token do Asaas. Nela, use `PAYMENT_ALLOWED_PROVIDERS=asaas`, `PAYMENT_DEFAULT_PROVIDER=asaas`, `ASAAS_ENVIRONMENT=production` e `ASAAS_WEBHOOK_ONLY=false`. O worker usa a mesma imagem com a lista de provedores vazia. A política de cadastro permanece independente da cobrança.

A conta compartilhada de produção usa um único webhook do Asaas em `https://webhooks.kodenk.com.br/v1/asaas`. O [roteador da Kodenk](../kodenk-webhooks/README.md) identifica o produto e entrega os eventos da NotaPF em `https://emissa-api.kodenk.com.br/v1/webhooks/asaas` com o token exclusivo desse destino. Mantenha o cadastro direto desativado. Ao rotacionar o token da NotaPF, atualize também `EMISSA_TOKEN` no roteador.

Verifique `billingEnabled=true` em `/v1/config` e HTTP 401 para notificações sem token. Para testar diretamente o receptor da NotaPF com o token correto, envie um JSON vazio e verifique HTTP 200 com `received=true`. Essa verificação não gera movimentação financeira. O histórico do Asaas confirma a entrada central. Consulte o roteador para conferir o destino e a resposta do produto.

O plano só é liberado depois que a API confere o pagamento no Asaas. O retorno do navegador não comprova o pagamento. A mudança para cobrança por assinatura não cadastra cartões nem cria assinaturas para contas existentes. O plano antigo `self-hosted` não concede franquia mensal no modo cloud. Não reinicie uma imagem em modo `self_hosted` depois da ativação, pois ela pode reatribuir os planos das contas.

## Preparar a homologação

Use uma instalação cloud com banco separado de produção. As confirmações do sandbox também liberam o plano no banco dessa instalação. A distribuição `self_hosted` mantém a cobrança desativada.

1. Na conta Asaas compartilhada com o Locora, use uma chave compatível com o ambiente escolhido. Reserve um token de webhook exclusivo para a NotaPF. Guarde os dois segredos no servidor da API. Não use variáveis `NEXT_PUBLIC_*`, o repositório ou o navegador para armazená-los.
2. Configure as variáveis abaixo. Troque o endereço pela origem HTTPS do site, sem barra no fim. Defina um token aleatório de 32 a 255 caracteres, diferente da chave de API.
3. Aplique as migrações normais do projeto, incluindo `CreatePaymentIntents1792640000000`. Ao iniciar, a API cadastra o plano se ainda não existir. A integração usa a tabela de pagamentos existente.
4. No painel do Asaas, [cadastre um webhook](https://docs.asaas.com/docs/create-new-webhook-via-web-application) em `https://<domínio-da-api>/v1/webhooks/asaas`, com o token de autenticação igual a `ASAAS_WEBHOOK_TOKEN`. Habilite o envio sequencial e os eventos listados a seguir. A API valida o cabeçalho `asaas-access-token`.

```dotenv
DEPLOYMENT_MODE=cloud
PAYMENT_ALLOWED_PROVIDERS=asaas
PAYMENT_DEFAULT_PROVIDER=asaas
ASAAS_ENVIRONMENT=sandbox
ASAAS_WEB_ORIGIN=https://app.exemplo.com.br
ASAAS_API_KEY=<chave-do-sandbox>
ASAAS_WEBHOOK_TOKEN=<segredo-independente>
```

Para manter Stripe ou Woovi, preserve os provedores e as credenciais em uso e acrescente `asaas` a `PAYMENT_ALLOWED_PROVIDERS`. O checkout Asaas é exclusivo do plano de emissão. Os outros planos e as compras avulsas continuam nos fluxos existentes.

| Eventos | Comportamento |
| --- | --- |
| `CHECKOUT_CREATED`, `CHECKOUT_EXPIRED`, `CHECKOUT_CANCELED` | Recuperam ou encerram a tentativa de pagamento. |
| `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED` | A API [confere a cobrança](https://docs.asaas.com/docs/webhook-para-cobrancas) no Asaas e registra uma mensalidade por identificador de pagamento. |
| `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CHARGEBACK_DISPUTE` | Marcam o pagamento já registrado e alertam a operação para revisão manual do acesso. |
| `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED` | Encerram a renovação preservando o período pago. |

## Cadastro pela API na conta compartilhada

Como alternativa ao cadastro manual, use [a API de webhooks do Asaas](https://docs.asaas.com/docs/criar-novo-webhook-pela-api) com permissões `WEBHOOK:READ` e `WEBHOOK:WRITE`. O script só cria o webhook da NotaPF quando a URL e o nome estão livres. Não altera nem remove webhooks existentes.

No arquivo privado do ambiente escolhido, defina `ASAAS_API_ORIGIN` com a origem HTTPS pública da API, sem caminho nem barra final, e `ASAAS_WEBHOOK_EMAIL` com o e-mail de alertas de entrega. O destino deve estar sob seu controle. O script envia o token exclusivo da NotaPF a esse endereço para testar a autenticação. A chave da API vai apenas ao Asaas.

Para homologação, a partir da raiz do projeto, execute primeiro a verificação. A opção `--apply` faz o cadastro e consulta a configuração resultante.

```sh
node --env-file=deploy/.env.asaas.local api/scripts/provision-asaas-webhook.mjs
node --env-file=deploy/.env.asaas.local api/scripts/provision-asaas-webhook.mjs --apply
```

O endereço local `http://127.0.0.1:4317/v1/webhooks/asaas` serve para testes locais. Para entrega externa, publique somente essa rota de homologação em HTTPS. Mantenha o banco e a caixa de e-mail de teste em rede privada. Não aponte o webhook de produção para a instalação local. Confirme a entrega no histórico do Asaas após o cadastro.

## Validar antes de receber dinheiro

- Com permissão de gerenciar cobrança, confira o aviso de teste, o valor, as 20 notas e a abertura de `sandbox.asaas.com`. Use os dados de teste do Asaas.
- Antes de pagar, confirme que retomar o checkout abre a mesma sessão. Voltar ao painel ou acessar a URL de sucesso não libera o plano.
- Conclua uma assinatura de teste. Confira o histórico, a franquia e o período. Reenvie o evento e verifique que o pagamento e a franquia não se duplicaram. Confira também a próxima competência.
- Use **Cancelar renovação** e confirme. Verifique a [remoção da assinatura](https://docs.asaas.com/reference/remover-assinatura) no Asaas e o acesso ao período já pago.
- Se uma tentativa ficar pendente após uma falha de rede, confira a referência `emissa:<uuid>` no painel do Asaas e reenvie o evento correspondente. Uma tentativa de resultado incerto permanece bloqueada para evitar outra assinatura. Se não houver evento, a operação precisa reconciliar a tentativa antes de repetir a compra.
- Em produção configure `ASAAS_ENVIRONMENT=production`, a origem pública, uma chave de produção e um token de webhook próprio. Na conta compartilhada da Kodenk, mantenha somente o roteador central ativo. Mantenha os bancos e segredos de homologação separados.
