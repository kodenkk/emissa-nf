package br.com.kodenk.notapf

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp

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
    val input = ServiceInput(service, amount)
    var editingDescription by remember { mutableStateOf(false) }
    val keyboardVisible = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    Column(Modifier.fillMaxSize().padding(horizontal = NotaSpace.page)) {
        key(draft != null) {
            Column(
                Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())
                    .padding(top = 28.dp, bottom = NotaSpace.card),
                verticalArrangement = Arrangement.spacedBy(NotaSpace.section)
            ) {
                SheetHeading(if (draft == null) "Nova NFS-e" else "Revisar NFS-e",
                    state.environment, back, editing = draft != null)
                if (draft == null) {
                    val shape = RoundedCornerShape(18.dp)
                    Column(Modifier.clip(shape).border(1.dp, action.copy(alpha = .16f), shape)) {
                        Choice("Emissor", NotaIcons.Building, issuer, state.ledger.issuers.map {
                            SheetChoice(it.id, it.name, it.taxId)
                        }, !state.busy, showDetail = state.connected) { issuer = it }
                        HorizontalDivider(Modifier.padding(start = 64.dp), color = action.copy(alpha = .16f))
                        Choice("Tomador", NotaIcons.Person, customer,
                            listOf(SheetChoice("", "Sem tomador"), SheetChoice("new", "Novo tomador")) +
                                state.ledger.customers.map {
                                    SheetChoice(it.taxId, it.name, if (state.connected) it.taxId else "")
                                }, !state.busy) { customer = it }
                    }
                    if (customer == "new") {
                        Field("Nome do tomador", name, { name = it }, prompt = "Nome completo ou razão social", enabled = !state.busy)
                        Field("CPF ou CNPJ", document, { document = it }, KeyboardType.Number, prompt = "Somente números", enabled = !state.busy)
                        Text("O cliente será salvo quando a nota for aceita.", color = secondary, style = NotaType.hint)
                    }
                    Field("Descrição do serviço", service, { service = it }, lines = 3, prompt = "Ex. Consultoria de design", enabled = !state.busy,
                        error = if (attempted) input.serviceError else null, modifier = Modifier.focusRequester(descriptionFocus)
                                .onFocusChanged { editingDescription = it.isFocused })
                    Field("Valor do serviço", amount, { amount = it }, KeyboardType.Decimal, money = true, prompt = "0,00", enabled = !state.busy,
                        error = if (attempted) input.amountError else null, modifier = Modifier.focusRequester(amountFocus))
                    TextButton(onClick = { advanced = !advanced }, modifier = Modifier.fillMaxWidth(),
                        contentPadding = PaddingValues(0.dp)) {
                        Icon(NotaIcons.Calendar, null, Modifier.size(19.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Competência e código do serviço", Modifier.weight(1f))
                        Icon(NotaIcons.ExpandMore, if (advanced) "Recolher" else "Expandir")
                    }
                    if (advanced) {
                        Field("Competência · AAAA-MM-DD", competence, { competence = it }, prompt = state.competenceToday, enabled = !state.busy)
                        Field("Código de serviço · opcional", code, { code = it }, KeyboardType.Number, prompt = "Padrão do emissor", enabled = !state.busy)
                    }
                    Text("Por padrão, a competência é hoje e o código segue o cadastro do emissor.", color = secondary, style = NotaType.hint)
                } else {
                    AmountBanner(draft.amount, "Valor do serviço")
                    DetailGroup {
                        DetailField("Emissor", draft.issuer.name)
                        if (state.connected) DetailField("Documento", draft.issuer.taxId)
                        HorizontalDivider(color = action.copy(alpha = .16f))
                        DetailField("Tomador", draft.customer?.name ?: "Sem tomador")
                        if (state.connected) draft.customer?.let { DetailField("CPF ou CNPJ", it.taxId) }
                        HorizontalDivider(color = action.copy(alpha = .16f))
                        DetailField("Serviço", draft.service)
                        DetailField("Competência", draft.date)
                        if (draft.serviceCode.isNotBlank()) DetailField("Código", draft.serviceCode)
                    }
                    Text(state.issueHint, color = secondary, style = NotaType.detail)
                    if (state.warnings.isNotEmpty()) Text(state.warnings, color = secondary)
                }
            }
        }
        Box(Modifier.padding(vertical = if (keyboardVisible) 0.dp else 10.dp)) {
            if (draft == null && keyboardVisible) {
                Row(Modifier.fillMaxWidth()) {
                    if (editingDescription) TextButton(onClick = { amountFocus.requestFocus() }) { Text("Próximo") }
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = { focus.clearFocus() }) { Text("OK") }
                }
            } else if (draft == null) {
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
                Primary(state.issueLabel, !state.busy) {
                    if (state.live) confirm = true else book.issue(false)
                }
            }
        }
    }
}
