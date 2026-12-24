package br.com.kodenk.notapf

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

@Composable
fun PanelLink(title: String, path: String) {
    val uri = LocalUriHandler.current
    TextButton(onClick = { uri.openUri("https://emissa.kodenk.com.br/pt/app/$path") }) { Text(title) }
}

@Composable
fun Access(state: ScreenState, book: Notebook) {
    var email by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var token by remember { mutableStateOf("") }
    var useKey by remember { mutableStateOf(false) }
    val challenge = state.challenge
    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(NotaSpace.page),
        verticalArrangement = Arrangement.spacedBy(NotaSpace.section)
    ) {
        Image(painterResource(R.drawable.wordmark), "NotaPF",
            Modifier.width(141.dp).background(Color.White, RoundedCornerShape(10.dp)).padding(8.dp))
        AmountBanner("Sua NFS-e", "Emissão e consulta", wind = true)
        if (challenge != null) {
            Text("Confira seu e-mail", style = NotaType.heading, color = ink)
            Text("Digite os seis números enviados para ${challenge.email}.", color = secondary)
            Field("Código de acesso", code, { code = it.filter(Char::isDigit).take(6) }, KeyboardType.NumberPassword, prompt = "6 dígitos", icon = NotaIcons.Lock, enabled = !state.busy)
            Primary("Entrar", !state.busy && code.length == 6, NotaIcons.ArrowCircleRight) { book.verify(code) }
            var remaining by remember(challenge) { mutableIntStateOf(challenge.secondsToResend()) }
            LaunchedEffect(challenge) {
                while (remaining > 0) {
                    delay(1000)
                    remaining = challenge.secondsToResend()
                }
            }
            TextButton(enabled = !state.busy && remaining == 0, onClick = { code = ""; book.requestCode(challenge.email) }) {
                Text(if (remaining == 0) "Reenviar código" else "Reenviar em $remaining s")
            }
            TextButton(enabled = !state.busy, onClick = { code = ""; book.resetCode() }) { Text("Alterar e-mail") }
        } else {
            Text("Acesse sua conta", style = NotaType.heading, color = ink)
            if (useKey) {
                Field("Chave da API", token, { token = it }, KeyboardType.Password, prompt = "Cole sua chave", icon = NotaIcons.Lock, enabled = !state.busy)
                Text("A chave define o ambiente. Ela precisa de acesso a empresas e notas e fica apenas na memória desta sessão.", color = secondary, style = NotaType.detail)
                PanelLink("Painel → Chaves de API", "api-keys")
                Primary("Conectar", !state.busy && token.isNotBlank(), NotaIcons.Link) { book.connect(token) }
            } else {
                Text("Receba um código por e-mail. O acesso começa no ambiente de teste.", color = secondary)
                Field("Seu e-mail", email, { email = it }, KeyboardType.Email, prompt = "voce@exemplo.com", icon = NotaIcons.Mail, enabled = !state.busy)
                Primary("Receber código", !state.busy && email.isNotBlank(), NotaIcons.Mail) { book.requestCode(email) }
            }
            Column {
                TextButton(enabled = !state.busy, onClick = { token = ""; useKey = !useKey }, modifier = Modifier.fillMaxWidth()) {
                    Text(if (useKey) "Entrar com e-mail" else "Usar chave da API")
                }
                TextButton(enabled = !state.busy, onClick = book::demo, modifier = Modifier.fillMaxWidth()) {
                    Text("Explorar demonstração")
                }
            }
        }
    }
}
