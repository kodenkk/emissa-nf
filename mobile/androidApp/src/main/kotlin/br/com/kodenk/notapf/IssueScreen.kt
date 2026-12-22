package br.com.kodenk.notapf

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun IssueScreen(state: ScreenState, book: Notebook, initialCustomer: String, back: () -> Unit, dirty: (Boolean) -> Unit) {
    var issuer by rememberSaveable { mutableStateOf(state.ledger.issuers.firstOrNull()?.id.orEmpty()) }
    var customer by rememberSaveable { mutableStateOf(initialCustomer) }
    var service by rememberSaveable { mutableStateOf("") }
    var amount by rememberSaveable { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("") }
    var document by rememberSaveable { mutableStateOf("") }
    var competence by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var advanced by rememberSaveable { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    val changed = customer != initialCustomer || listOf(service, amount, name, document, competence, code).any { it.isNotEmpty() }
    LaunchedEffect(changed) { dirty(changed) }
    val focus = LocalFocusManager.current
    var attempted by rememberSaveable { mutableStateOf(false) }
    val descriptionFocus = remember { FocusRequester() }
    val amountFocus = remember { FocusRequester() }
    val draft = state.review
    val receipt = state.receipt
    if (receipt != null) {
        Details(receipt, state, book, back)
        return
    }
    if (confirm && draft != null) AlertDialog(
        onDismissRequest = { confirm = false }, containerColor = paper,
        title = { Text("Emitir em produção?", color = ink) },
        text = { Text("${draft.amount} · ${draft.issuer.name}\n${state.issueHint}", color = ink) },
        confirmButton = { TextButton(onClick = { confirm = false; book.issue(true) }) { Text("Confirmar emissão") } },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text("Cancelar") } }
    )
    key(draft != null) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(15.dp)
        ) {
            Header(if (draft == null) "Nova NFS-e" else "Revisar NFS-e", back)
            Text(state.environment, color = action, fontWeight = FontWeight.Bold)
            if (draft == null) {
                val input = ServiceInput(service, amount)
                Choice("Emissor", issuer, state.ledger.issuers.map {
                    SheetChoice(it.id, it.name, if (state.connected) it.taxId else "")
                }, !state.busy) { issuer = it }
                Choice("Tomador", customer, listOf(SheetChoice("", "Sem tomador"), SheetChoice("new", "Novo tomador")) + state.ledger.customers.map {
                    SheetChoice(it.taxId, it.name, if (state.connected) it.taxId else "")
                }, !state.busy) { customer = it }
                if (customer == "new") {
                    Field("Nome do tomador", name, { name = it }, enabled = !state.busy)
                    Field("CPF ou CNPJ", document, { document = it }, KeyboardType.Number, enabled = !state.busy)
                    Text("O cliente será salvo quando a nota for aceita.", color = secondary, fontSize = 14.sp)
                }
                Field("Descrição do serviço", service, { service = it }, lines = 3, enabled = !state.busy,
                    error = if (attempted) input.serviceError else null, modifier = Modifier.focusRequester(descriptionFocus))
                Field("Valor do serviço (R$)", amount, { amount = it }, KeyboardType.Decimal, enabled = !state.busy,
                    error = if (attempted) input.amountError else null, modifier = Modifier.focusRequester(amountFocus))
                TextButton(onClick = { advanced = !advanced }) { Text("Competência e código do serviço") }
                if (advanced) {
                    Field("Competência · AAAA-MM-DD", competence, { competence = it }, enabled = !state.busy)
                    Field("Código de serviço · opcional", code, { code = it }, KeyboardType.Number, enabled = !state.busy)
                }
                Text("Por padrão, a competência é hoje e o código segue o cadastro do emissor.", color = secondary, fontSize = 14.sp)
                Primary("Revisar nota", !state.busy, NotaIcons.ArrowCircleRight) {
                    attempted = true
                    when {
                        input.serviceError != null -> descriptionFocus.requestFocus()
                        input.amountError != null -> amountFocus.requestFocus()
                        else -> {
                            focus.clearFocus()
                            book.review(issuer, customer, service, amount, name, document, competence, code)
                        }
                    }
                }
            } else {
                AmountBanner(draft.amount, "Valor do serviço")
                DetailGroup {
                    DetailField("Emissor", draft.issuer.name)
                    if (state.connected) DetailField("Documento", draft.issuer.taxId)
                    DetailField("Tomador", draft.customer?.name ?: "Sem tomador")
                    if (state.connected) draft.customer?.let { DetailField("CPF ou CNPJ", it.taxId) }
                    DetailField("Serviço", draft.service)
                    DetailField("Competência", draft.date)
                    if (draft.serviceCode.isNotBlank()) DetailField("Código", draft.serviceCode)
                }
                Text(state.issueHint, color = secondary, fontSize = 14.sp)
                if (state.warnings.isNotEmpty()) Text(state.warnings, color = secondary)
                Primary(state.issueLabel, !state.busy) {
                    if (state.live) confirm = true else book.issue(false)
                }
            }
        }
    }
}
