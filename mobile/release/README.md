# Distribuição interna do NotaPF

Use [NotaPF · Teste interno](https://github.com/kodenkk/emissa-nf/actions/workflows/mobile-internal.yml) para entregar o app `br.com.kodenk.notapf` aos testadores já cadastrados na Google Play e no TestFlight. O [workflow](../../.github/workflows/mobile-internal.yml) não cadastra pessoas, altera a ficha das lojas ou solicita revisão pública.

## Operação

1. Em **Actions → NotaPF · Teste interno → Run workflow**, escolha `main`. Informe uma versão como `0.1.1+2`. O primeiro trecho é a versão visível e o inteiro depois de `+` é o número do build nas duas lojas. Use um número de 1 a 9999 maior que os já enviados. O exemplo supõe que o último foi 1.
2. Escolha `both`, `android` ou `ios`. Rode `validate` para testar e compilar sem credenciais. Confira o commit no resumo da execução. Teste os fluxos de acesso e emissão simulada antes de distribuir.
3. Para distribuir, use **um** dos gatilhos abaixo. Verifique se a revisão continua a mesma. Um push comum na `main` não envia aplicativos.

| Gatilho | Execução em runners do GitHub | Resultado |
| --- | --- | --- |
| Manual · `validate` | Testes em Ubuntu, builds independentes no Ubuntu 24.04 para Android e macOS 26 para iPhone | Compilação Release sem envio. Não valida as credenciais. |
| Manual · `distribute` | Testes em Ubuntu, depois um job por plataforma selecionada | AAB assinado para `google-play-internal` e/ou IPA para `testflight-internal`. |
| Push de tag `mobile/v0.1.1+2` | Mesmo fluxo de distribuição, sempre para as duas lojas | Confere que o commit da tag pertence ao histórico de `origin/main`. |

Se o GitHub cancelar a espera por um Mac ARM64, escolha `ios` e `macos-26-intel` na execução manual da mesma revisão. O destino continua sendo o iPhone ARM64. Essa alternativa usa o compilador Kotlin 2.4.21 do projeto e deve ser removida antes de [migrar para Kotlin 2.5](https://kotlinlang.org/docs/native-target-support.html). Tags usam o Mac ARM64.

Para automatizar pela tag, use o SHA completo da revisão validada. O último comando inicia a distribuição. Nunca mova uma tag já enviada.

```sh
git fetch origin main --tags
git tag -a mobile/v0.1.1+2 <SHA_VALIDADO> -m "NotaPF 0.1.1 (2) interno"
git push origin refs/tags/mobile/v0.1.1+2
```

O fluxo usa Node 24, JDK 21, SDK Android 37.0 e o Gradle Wrapper do projeto. O iPhone usa Xcode no macOS. Cada runner é descartado com os arquivos de assinatura. O repositório é público e não recebe AAB, IPA, convite de treinamento ou chaves como artefatos. Os testes JVM usam dados locais. O teste conectado de treinamento, quando presente, exige convite separado e fica fora dessa execução.

## Ativação única

O botão depende do arquivo na branch padrão e de Actions habilitado no fork. A distribuição exige as duas configurações independentes abaixo. Em [Settings → Environments](https://github.com/kodenkk/emissa-nf/settings/environments), autorize somente a branch `main` e tags `mobile/v*` para os dois ambientes. Restrinja a criação, atualização e exclusão dessas tags aos responsáveis pelos lançamentos em um ruleset. A restrição é importante porque o workflow é lido da própria referência. Se precisar de aprovação humana, configure revisores no ambiente.

Coloque os valores confidenciais em **Environment secrets** e os demais em **Environment variables**. Para os arquivos binários, use Base64 em uma linha. Base64 não protege o conteúdo. Não cole chaves em comandos de terminal com histórico, logs ou arquivos versionados.

### Google Play · `google-play-internal`

- Confirme o cadastro do app, o Play App Signing, a primeira carga pelo Console e a [lista de testadores internos](https://support.google.com/googleplay/android-developer/answer/9845334?hl=pt-BR). A [API de edições](https://developers.google.com/android-publisher/edits) exige um app com pacote já enviado pelo console. Resolva os termos e pendências iniciais lá.
- Habilite a [Google Play Android Developer API](https://developers.google.com/android-publisher/getting_started). Dê à conta de serviço acesso ao NotaPF para visualizar o app e lançar em faixas de teste, sem permissão de produção.
- Configure [Workload Identity Federation para GitHub Actions](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines) com emissor `https://token.actions.githubusercontent.com`. Restrinja o provedor pelos claims `assertion.repository_id`, `assertion.repository_owner_id`, `assertion.environment == 'google-play-internal'` e pela referência e workflow autorizados. Conceda `roles/iam.workloadIdentityUser` na conta de serviço ao principal restrito do repositório. O job usa um token temporário com escopo `androidpublisher`.

| Tipo | Nome | Valor |
| --- | --- | --- |
| Secret | `ANDROID_UPLOAD_P12_BASE64` | PKCS#12 da chave de **envio** já cadastrada. |
| Secret | `ANDROID_UPLOAD_PASSWORD` | Senha do PKCS#12 e da entrada da chave. |
| Variável | `ANDROID_UPLOAD_ALIAS` | Alias da chave de envio. |
| Variável | `ANDROID_UPLOAD_SHA256` | SHA-256 do certificado de envio conferido no Play Console, com ou sem dois-pontos. |
| Variável | `GOOGLE_WORKLOAD_IDENTITY_PROVIDER` | Caminho completo `projects/NUMERO/locations/global/workloadIdentityPools/POOL/providers/PROVEDOR`. |
| Variável | `GOOGLE_PLAY_SERVICE_ACCOUNT` | E-mail da conta de serviço autorizada no Play Console. |

### TestFlight · `testflight-internal`

Cadastre o bundle ID e o app no App Store Connect. Crie um [grupo interno](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) com pelo menos um testador. Confira os grupos com distribuição automática, que também podem receber os builds. A automação consulta o grupo pelo nome e recusa grupos externos. O IPA é exportado como **TestFlight Internal Only** e não pode ser promovido à App Store.

| Tipo | Nome | Valor |
| --- | --- | --- |
| Secret | `IOS_DISTRIBUTION_P12_BASE64` | Certificado Apple Distribution e chave privada em PKCS#12. |
| Secret | `IOS_DISTRIBUTION_PASSWORD` | Senha do arquivo. |
| Secret | `IOS_PROFILE_BASE64` | Perfil App Store Connect `.mobileprovision` correspondente ao certificado e app. |
| Secret | `ASC_KEY_BASE64` | Arquivo `.p8` de uma chave de equipe do App Store Connect com acesso de App Manager para distribuir aos grupos. |
| Variável | `ASC_KEY_ID` e `ASC_ISSUER_ID` | Identificadores da chave e do emissor. |
| Variável | `TESTFLIGHT_GROUP` | Nome exato do grupo interno. |
| Variável opcional | `IOS_USES_NON_EXEMPT_ENCRYPTION` | `YES` ou `NO` apenas após confirmar a declaração de criptografia do aplicativo. Sem valor, a automação não declara e a Apple pode solicitar essa informação. |

## Confirmação e recuperação

O resumo identifica revisão e versão. A Play deve devolver o mesmo SHA-256 do AAB e confirmar o código com estado `completed` na faixa `internal` numa nova consulta. No iPhone, o fluxo verifica a assinatura e os dados do IPA, aguarda o processamento por até 30 minutos e confirma o build interno no grupo com estado `IN_BETA_TESTING`. Isso confirma o estado nas lojas. A instalação em um aparelho é uma verificação separada.

- As lojas são independentes. Se uma falhar **antes do envio**, use **Re-run failed jobs** na mesma revisão. Se a outra já estiver liberada, preserve-a. Não faça edições concorrentes no Play Console durante o envio.
- Após timeout ou falha **depois do envio**, confira antes se a loja recebeu o build. Resolva eventuais pendências de conformidade no App Store Connect e associe o build ao grupo interno se necessário. A automação recusa números já enviados para evitar publicar um pacote diferente como se fosse o mesmo.
- Para retirar um build problemático, pause o teste interno no Play Console ou expire o build no TestFlight. Para reverter código, restaure a revisão funcional na `main` e distribua um novo build com número maior. Não reutilize tags nem chaves descartáveis.

Para testar a lógica de publicação sem rede ou credenciais, execute `node --test mobile/release/*.test.mjs` na raiz. Os testes simulam as respostas das lojas, inclusive falhas de verificação.
