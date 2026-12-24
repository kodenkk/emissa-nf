# NotaPF para iPhone e Android

Abra `iosApp/NotaPF.xcodeproj` no Xcode ou a pasta `mobile` no Android Studio. O módulo `shared` usa Kotlin Multiplatform para compartilhar os dados, as regras de emissão e o cliente da API. A interface do iPhone usa SwiftUI e a do Android usa Jetpack Compose.

## Executar

- **iPhone** · No Mac com Apple Silicon, escolha o esquema `NotaPF` e um simulador com iOS 17 ou posterior. O Xcode compila o framework Kotlin durante o build. Para instalar em aparelho físico, configure o time de assinatura. O projeto Xcode está versionado. Ao alterar a estrutura dos arquivos, atualize `iosApp/project.yml` e rode `xcodegen generate --spec iosApp/project.yml`.
- **Android** · Use o JDK 21, a plataforma Android SDK 37 e um dispositivo com Android 8 ou posterior. Execute a configuração `androidApp` no Android Studio.

No terminal, a partir de `mobile`, com o JDK e o Android SDK configurados, rode:

```sh
./gradlew :shared:jvmTest :androidApp:assembleDebug
```

O APK de desenvolvimento fica em `androidApp/build/outputs/apk/debug/androidApp-debug.apk`.

## Animações

Os dois apps usam os SVGs de [Motion.xcassets](art/Motion.xcassets) e as mesmas curvas de animação em Kotlin.

- [WindFrame.kt](shared/src/commonMain/kotlin/br/com/kodenk/notapf/WindFrame.kt) movimenta as três camadas da nota original numa área de 520 × 520 unidades. No acesso, a nota sobe pelo canto inferior. No início, entra pela direita em arco. Ao mudar o mês, só há uma breve ondulação.
- [PrintFrame.kt](shared/src/commonMain/kotlin/br/com/kodenk/notapf/PrintFrame.kt) controla a impressão na revisão, no detalhe e no resultado da emissão. O desenho usa uma área de 240 × 240 unidades. Se alterar a curva de `Paper.svg`, ajuste também a posição das linhas em `rowX`.

Para conferir os movimentos, entre na demonstração, troque o mês e faça uma busca sem resultados. Depois simule uma emissão. O selo verde aparece no resultado autorizado e fica oculto em envios pendentes ou recuperados. Com a redução de movimento ativada, as ilustrações aparecem na posição final.

## Acesso e ambientes

Abra o app e informe seu e-mail para receber o código de seis dígitos. O login usa a sessão do NotaPF em `https://emissa-api.kodenk.com.br/v1`, com cookie e CSRF em memória. O app pede novo acesso ao reiniciar o processo. Em **Perfil**, selecione a conta e o ambiente. Uma troca de conta volta ao Teste.

Como alternativa, use uma chave pessoal do [painel](https://emissa.kodenk.com.br/pt/app/api-keys) com acesso a empresas e notas. A chave determina o ambiente e fica em memória. Nunca inclua credenciais no projeto. Para explorar sem conta, escolha **Explorar demonstração** e use os dados fictícios locais.

## Emissão

1. Confira a empresa em **Perfil**. Complete o cadastro e o certificado no painel quando necessário.
2. Em **Emitir NFS-e**, escolha o emissor e um cliente, informe um novo tomador ou selecione **Sem tomador** quando aplicável. Preencha a descrição e o valor. A competência padrão é hoje em São Paulo. O código de serviço pode seguir o cadastro do emissor.
3. Confira documentos, ambiente, valor e informações de cálculo devolvidas pela API. Produção pede confirmação adicional e pode consumir créditos. Use **Teste** para homologação.
4. Uma resposta de aceite pode deixar a nota na fila. Abra o detalhe e toque em **Atualizar situação**. O resumo mensal soma as notas autorizadas por competência. A atividade recente considera todos os meses.

Se a resposta se perder, use **Conferir envio pendente**. O aparelho conserva uma referência opaca por ambiente e emissor para consultar o histórico e reutilizar a mesma chave de idempotência antes de reenviar. A recuperação depende desse registro local. Ao mudar de aparelho ou reinstalar, confira o histórico no painel.
