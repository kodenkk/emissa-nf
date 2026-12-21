# Webhooks da Kodenk

Serviço independente para **uma conta Asaas de produção**. Recebe contratos de eventos v3 originais e entrega os mesmos bytes ao produto identificado. O serviço não precisa de chave financeira e não cria pagamentos. Use outro projeto, volume e segredos para outra conta ou ambiente.

## Identificação

| Produto | Evidência de origem | Eventos configurados |
| --- | --- | --- |
| NotaPF | Referência `emissa:<UUID>` | 10 |
| Locora | Referência `locora:<32 hexadecimais>` | 42 |
| Retrato Natalino | UUID de pedido e descrição exata do produto, mensagem padrão do Pix do Asaas ou item do checkout | 8 |

O mapa de [rotas](routes.mjs) fixa os destinos HTTPS e a lista de eventos. A associação entre produto e identificadores de pagamento, checkout, assinatura e QR Code Pix sobrevive ao reinício. Identificadores de cliente, e-mail e valor nunca identificam um produto. Eventos sem vínculo ficam em `unknown`. Uma referência incompatível resulta em `conflict`. Um vínculo posterior reconcilia eventos anteriores retidos. Antes da migração, reconcilie também os contratos ativos antigos que podem renovar sem referência. Ao criar novos fluxos, prefira referências explícitas de produto a descrições.

## Publicação

1. Execute `node --test kodenk-webhooks/router.test.mjs` com Node 24. Os testes usam dados fictícios. Suba apenas os arquivos de execução e de build desta pasta para um projeto próprio no Arcane da VPS-02, com o [Compose](compose.yml).
2. Configure `MODE=hold`, um `INGRESS_TOKEN` aleatório exclusivo, uma `STORAGE_KEY` de 32 bytes em hexadecimal e os tokens de destino `LOCORA_TOKEN` e `EMISSA_TOKEN`. O token do RetratoX vem de um único arquivo montado somente para leitura. Preserve a chave do banco junto do backup seguro do volume. Nunca inclua os valores na imagem, nas consultas ou no Git.
3. Faça o build e suba uma réplica. Confira a saúde do contêiner. Execute `node admin.mjs check` no contêiner para verificar a autenticação dos destinos com objetos vazios. O Locora e o RetratoX rejeitam um objeto vazio mesmo quando autenticado.
4. Teste `GET /health` pela rede interna. No túnel `kodenk` da rede `cloudflare-kodenk`, aponte somente o caminho `^/v1/asaas$` de `webhooks.kodenk.com.br` para `http://kodenk-webhooks:8080`. Verifique 401 para POST sem token e 400 para JSON vazio autenticado em `/v1/asaas`. O endpoint não devolve registros de fila. O modo `hold` guarda eventos e suspende os envios.
5. Confira as três listas e filas atuais. Configure um webhook sequencial v3 com o token central, os 42 tipos da união em `routes.mjs` e a URL HTTPS final. Mantenha o modo de espera durante a troca. Só desative os registros antigos depois de validar a entrada central. Preserve os registros para retorno. Confira a sobreposição pelos identificadores de evento. O Asaas e o roteador admitem reentrega, portanto os consumidores precisam manter idempotência.
6. Ative `MODE=live`, aplique o Compose e confira os logs e `node admin.mjs status`. Compare o primeiro evento natural da conta com o destino esperado. A troca não depende de uma cobrança de teste.

## Operação e recuperação

O HTTP 200 confirma a transação local no SQLite. A fila de cada produto tenta novamente em ordem, com espera crescente até uma hora. Após 30 falhas, a entrega passa para `failed` e libera a próxima. Um destino fora do ar não bloqueia os demais. O webhook central aceita apenas POST JSON de até 256 KiB com `asaas-access-token` correto. Os corpos aguardando envio ficam cifrados com AES-256-GCM. Sucessos e eventos fora da lista têm o corpo removido. A manutenção expira corpos retidos após 30 dias e remove o histórico sem corpo após 90 dias.

No terminal do serviço, `node admin.mjs status` exibe contagens e hashes de eventos. Verifique especialmente `unknown`, `conflict`, `failed`, `expired` e erros de armazenamento. Após conferir um vínculo diretamente no sistema de origem, use `node admin.mjs bind subscription/<id> locora` ou o equivalente com `checkout`, `payment`, `pix`, `emissa` ou `retrato`. O comando recusa mudar um vínculo existente. Para repetir uma entrega com falha após a correção do destino, use `node admin.mjs retry <hash>`. Os comandos ficam restritos ao contêiner.

Para voltar às rotas diretas, suspenda os envios com `hold`, reative os webhooks originais e só então desabilite o central. Preserve o volume e reconcilie qualquer evento do período de transição antes de liberar os próximos envios. Nunca reenfileire em lote sem comparar os identificadores.
