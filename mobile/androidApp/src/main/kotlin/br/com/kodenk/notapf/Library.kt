package br.com.kodenk.notapf

import androidx.compose.foundation.background
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.selectable
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign

@Composable
private fun AddButton(label: String, enabled: Boolean, onClick: () -> Unit) {
    IconButton(
        onClick = onClick, enabled = enabled,
        colors = IconButtonDefaults.iconButtonColors(
            containerColor = brand, contentColor = Color.White, disabledContainerColor = tint, disabledContentColor = secondary
        )
    ) { Icon(NotaIcons.Add, label) }
}

@Composable
fun SearchField(prompt: String, query: String, change: (String) -> Unit) {
    BasicTextField(
        value = query, onValueChange = change,
        modifier = Modifier.fillMaxWidth().semantics { contentDescription = prompt },
        textStyle = NotaType.body.copy(color = ink), singleLine = true, cursorBrush = SolidColor(action),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        decorationBox = { input ->
            Row(
                Modifier.fillMaxWidth().background(secondary.copy(alpha = .10f), CircleShape)
                    .heightIn(min = 48.dp).padding(start = 14.dp, end = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(NotaSpace.field),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(NotaIcons.Search, null, Modifier.size(20.dp), tint = action)
                Box(Modifier.weight(1f).padding(vertical = 8.dp)) {
                    if (query.isEmpty()) Text(prompt, color = secondary, style = NotaType.body)
                    input()
                }
                if (query.isNotEmpty()) IconButton(onClick = { change("") }) {
                    Icon(NotaIcons.Add, "Limpar busca", Modifier.rotate(45f), tint = action)
                }
            }
        }
    )
}

@Composable
fun EmptyResults(title: String, icon: ImageVector, reset: (() -> Unit)? = null) {
    Column(
        Modifier.fillMaxWidth().padding(vertical = NotaSpace.card),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(NotaSpace.row)
    ) {
        Icon(icon, null, Modifier.size(56.dp).background(tint, CircleShape).padding(15.dp), tint = action)
        Text(title, style = NotaType.emphasis, color = ink, textAlign = TextAlign.Center)
        if (reset != null) TextButton(onClick = reset, colors = ButtonDefaults.textButtonColors(containerColor = tint)) {
            Text("Limpar filtros")
        }
    }
}

@Composable
private fun SituationFilter(filter: String, onFilter: (String) -> Unit) {
    val options = listOf("Todas", "Autorizadas", "Pendentes")
    BoxWithConstraints(Modifier.fillMaxWidth().padding(vertical = 14.dp)) {
        if (LocalDensity.current.fontScale > 1.12f || maxWidth < 320.dp) {
            var open by remember { mutableStateOf(false) }
            TextButton(onClick = { open = true }, colors = ButtonDefaults.textButtonColors(containerColor = tint)) {
                Text("Situação · $filter")
                Icon(NotaIcons.ExpandMore, null)
            }
            if (open) ChoiceSheet("Situação", "Notas", options.map { SheetChoice(it, it) }, filter, { open = false }, onFilter)
        } else {
            Box(contentAlignment = Alignment.Center) {
                Spacer(Modifier.fillMaxWidth().height(34.dp).background(action.copy(alpha = .12f), CircleShape))
                Row(Modifier.fillMaxWidth().selectableGroup().padding(horizontal = 2.dp)) {
                    options.forEach { label ->
                        val selected = label == filter
                        Box(Modifier.weight(1f).heightIn(min = 48.dp).selectable(selected, role = Role.Tab) { onFilter(label) },
                            contentAlignment = Alignment.Center) {
                            Text(
                                label, Modifier.fillMaxWidth().background(if (selected) brand else Color.Transparent, CircleShape)
                                    .padding(vertical = 6.dp),
                                color = if (selected) Color.White else ink, style = NotaType.hint,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun Notes(
    state: ScreenState, query: String, filter: String, onQuery: (String) -> Unit, onFilter: (String) -> Unit,
    open: (String) -> Unit, emit: () -> Unit, refresh: () -> Unit, bottom: Dp
) {
    val results = remember(state.ledger, query, filter) { state.ledger.search(query, filter) }
    LazyColumn(Modifier.padding(horizontal = NotaSpace.page), contentPadding = PaddingValues(bottom = bottom)) {
        item {
            LibraryHeader("Notas") {
                if (state.connected) IconButton(onClick = refresh, enabled = !state.busy) {
                    Icon(NotaIcons.Refresh, "Atualizar", tint = action)
                }
                AddButton("Emitir NFS-e", state.canStart, emit)
            }
            Spacer(Modifier.height(NotaSpace.field))
            SearchField("Cliente, número ou serviço", query, onQuery)
            SituationFilter(filter, onFilter)
        }
        if (results.isEmpty()) item {
            EmptyResults("Nenhuma nota encontrada", NotaIcons.Search,
                if (query.isEmpty() && filter == "Todas") null else { { onQuery(""); onFilter("Todas") } })
        }
        items(results, key = { it.id }) { InvoiceRow(it, open, chevron = true) }
    }
}

@Composable
fun Customers(state: ScreenState, query: String, search: (String) -> Unit, start: (String) -> Unit, bottom: Dp) {
    val clients = state.ledger.customers.filter { it.name.contains(query, true) || it.taxId.contains(query) }
    Column(Modifier.padding(horizontal = NotaSpace.page), verticalArrangement = Arrangement.spacedBy(NotaSpace.field)) {
        LibraryHeader("Clientes") {
            AddButton("Novo tomador", state.canStart) { start("new") }
        }
        SearchField("Buscar cliente", query, search)
        LazyColumn(contentPadding = PaddingValues(bottom = bottom)) {
            if (clients.isEmpty()) item {
                EmptyResults(if (query.isEmpty()) "Nenhum cliente salvo" else "Nenhum cliente encontrado",
                    NotaIcons.PeopleAlt, if (query.isEmpty()) null else { { search("") } })
            }
            items(clients, key = { it.taxId }) { client ->
                Row(
                    Modifier.fillMaxWidth().clickable(state.canStart) { start(client.taxId) }.padding(vertical = NotaSpace.row),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(NotaSpace.row)
                ) {
                    Box(Modifier.size(46.dp).background(tint, CircleShape), contentAlignment = Alignment.Center) {
                        Text(client.initials, color = action, fontWeight = FontWeight.Bold)
                    }
                    Column(Modifier.weight(1f)) {
                        Text(client.name, color = ink, fontWeight = FontWeight.SemiBold)
                        if (state.connected) Text(client.taxId, color = secondary, style = NotaType.detail)
                    }
                    Icon(NotaIcons.PostAdd, "Emitir para este cliente", tint = action)
                }
                HorizontalDivider(Modifier.padding(start = 58.dp), color = action.copy(alpha = .16f))
            }
        }
    }
}

@Composable
fun Profile(state: ScreenState, book: Notebook, bottom: Dp) {
    var choose by remember { mutableStateOf(false) }
    Column(
        Modifier.verticalScroll(rememberScrollState()).padding(horizontal = NotaSpace.page).padding(bottom = bottom),
        verticalArrangement = Arrangement.spacedBy(NotaSpace.section)
    ) {
        LibraryHeader("Perfil")
        DetailGroup {
            Row(
                Modifier.background(tint, RoundedCornerShape(16.dp)).padding(horizontal = 12.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(NotaIcons.TabProfile, null, Modifier.size(20.dp), tint = action)
                Text(state.environment, color = action, style = NotaType.emphasis)
            }
            if (!state.connected) Text("Os dados de demonstração ficam disponíveis durante esta sessão.", color = secondary, style = NotaType.detail)
            if (state.connected) {
                if (state.account.isNotEmpty()) {
                    Text(state.account, color = ink)
                    if (state.workspaces.size > 1) {
                        TextButton(onClick = { choose = true }, enabled = !state.busy) {
                            Text(state.workspaces.find { it.id == state.tenant }?.name ?: "Trocar de conta")
                        }
                        if (choose) ChoiceSheet("Trocar de conta", "Perfil", state.workspaces.map {
                            SheetChoice(it.id, it.name, it.id.take(8))
                        }, state.tenant, { choose = false }, book::switchWorkspace)
                    }
                    TextButton(onClick = { book.switchEnvironment(!state.live) }, enabled = !state.busy) {
                        Text(if (state.live) "Usar ambiente de teste" else "Usar ambiente de produção")
                    }
                }
                TextButton(onClick = book::refresh, enabled = !state.busy) { Text("Atualizar dados") }
                TextButton(onClick = book::disconnect, enabled = !state.busy) {
                    Text("Desconectar", color = MaterialTheme.colorScheme.error)
                }
            }
        }
        Text("Emissores", color = ink, style = NotaType.emphasis)
        DetailGroup {
            if (state.ledger.issuers.isEmpty()) Text("Cadastre um emissor no painel NotaPF.", color = secondary)
            state.ledger.issuers.forEach {
                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text(it.name, color = ink, style = NotaType.emphasis)
                    if (it.setupHint.isNotEmpty()) Text("Verifique no painel · ${it.setupHint}", color = secondary, style = NotaType.detail)
                    Text(it.taxId, color = secondary, style = NotaType.detail)
                }
            }
        }
        if (state.connected) PanelLink("Gerenciar emissores", "companies")
        else Primary("Entrar na minha conta", !state.busy, NotaIcons.Person, book::disconnect)
    }
}

@Composable
fun Details(note: Invoice, state: ScreenState, book: Notebook, back: () -> Unit, bottom: Dp = NotaSpace.card) {
    val receipt = state.receipt != null
    Column(Modifier.fillMaxSize().padding(horizontal = NotaSpace.page)) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState())
                .padding(top = if (receipt) 28.dp else NotaSpace.page, bottom = bottom),
            verticalArrangement = Arrangement.spacedBy(NotaSpace.section)
        ) {
            if (receipt) SheetHeading(note.title, state.environment, back)
            else Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = back, colors = IconButtonDefaults.iconButtonColors(containerColor = tint)) {
                    Icon(NotaIcons.ArrowBack, "Voltar", tint = action)
                }
                Text(note.title, Modifier.weight(1f), color = ink, style = NotaType.emphasis, textAlign = TextAlign.Center)
                Spacer(Modifier.width(48.dp))
            }
            if (state.recovered) Text("Envio anterior localizado. Nenhuma nova nota foi enviada.", color = action)
            AmountBanner(note.amount, "Valor da nota")
            DetailGroup {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Situação", Modifier.weight(1f), color = ink, style = NotaType.detail)
                    Status(note)
                }
                if (note.reason.isNotBlank()) Text(note.reason, color = secondary, style = NotaType.detail)
                if (note.guidance.isNotEmpty()) Text(note.guidance, color = secondary, style = NotaType.detail)
                HorizontalDivider(color = action.copy(alpha = .16f))
                DetailField("Emissor", state.ledger.issuers.find { it.id == note.issuerId }?.name ?: note.issuerId)
                DetailField("Tomador", note.customer)
                if (note.customerDocument.isNotBlank()) DetailField("CPF ou CNPJ", note.customerDocument)
                HorizontalDivider(color = action.copy(alpha = .16f))
                DetailField("Serviço", note.service)
                DetailField("Competência", note.date)
                DetailField("Ambiente", state.environment)
            }
            if (state.connected && !note.authorized) PanelLink("Abrir painel de notas", "invoices")
            if (state.connected) Primary("Atualizar situação", !state.busy, NotaIcons.Refresh, book::refresh)
        }
        if (receipt) Box(Modifier.padding(vertical = 10.dp)) {
            Primary("Concluir", !state.busy, NotaIcons.Check, back)
        }
    }
}
