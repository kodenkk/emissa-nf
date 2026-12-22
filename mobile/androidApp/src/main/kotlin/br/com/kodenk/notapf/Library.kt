package br.com.kodenk.notapf

import androidx.compose.foundation.background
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun Notes(
    state: ScreenState, query: String, filter: String, onQuery: (String) -> Unit, onFilter: (String) -> Unit,
    open: (String) -> Unit, emit: () -> Unit, refresh: () -> Unit
) {
    val results = remember(state.ledger, query, filter) { state.ledger.search(query, filter) }
    Column(Modifier.padding(horizontal = 20.dp)) {
        Header("Notas") {
            if (state.connected) IconButton(onClick = refresh, enabled = !state.busy) {
                Icon(NotaIcons.Refresh, "Atualizar", tint = action)
            }
            IconButton(onClick = emit, enabled = state.canStart) { Icon(NotaIcons.Add, "Emitir NFS-e", tint = action) }
        }
        Field("Cliente, número ou serviço", query, onQuery)
        FlowRow(Modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("Todas", "Autorizadas", "Pendentes").forEach { label ->
                val selected = label == filter
                Text(
                    label, modifier = Modifier.clip(RoundedCornerShape(22.dp))
                        .background(if (selected) tint else paper).selectable(selected, role = Role.Tab) { onFilter(label) }
                        .heightIn(min = 48.dp)
                        .padding(horizontal = 10.dp, vertical = 13.dp),
                    color = if (selected) action else secondary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold
                )
            }
        }
        if (results.isEmpty()) Text("Nenhuma nota encontrada.", color = secondary)
        LazyColumn { items(results, key = { it.id }) { InvoiceRow(it, open) } }
    }
}

@Composable
fun Customers(state: ScreenState, query: String, search: (String) -> Unit, start: (String) -> Unit) {
    val clients = state.ledger.customers.filter { it.name.contains(query, true) || it.taxId.contains(query) }
    Column(Modifier.padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Header("Clientes") {
            IconButton(onClick = { start("new") }, enabled = state.canStart) { Icon(NotaIcons.Add, "Novo tomador", tint = action) }
        }
        Field("Buscar cliente", query, search)
        if (clients.isEmpty()) Text("Nenhum cliente encontrado.", color = secondary)
        LazyColumn {
            items(clients, key = { it.taxId }) { client ->
                Row(
                    Modifier.fillMaxWidth().clickable(state.canStart) { start(client.taxId) }.padding(vertical = 13.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(13.dp)
                ) {
                    Box(Modifier.size(46.dp).background(tint, CircleShape), contentAlignment = Alignment.Center) {
                        Text(client.initials, color = action, fontWeight = FontWeight.Bold)
                    }
                    Column(Modifier.weight(1f)) {
                        Text(client.name, color = ink, fontWeight = FontWeight.SemiBold)
                        if (state.connected) Text(client.taxId, color = secondary, fontSize = 14.sp)
                    }
                    Icon(NotaIcons.PostAdd, "Emitir para este cliente", tint = action)
                }
            }
        }
    }
}

@Composable
fun Profile(state: ScreenState, book: Notebook) {
    var choose by remember { mutableStateOf(false) }
    Column(
        Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(15.dp)
    ) {
        Header("Perfil")
        DataRow("Ambiente", state.environment)
        if (!state.connected) Text("Os dados de demonstração ficam disponíveis durante esta sessão.", color = secondary)
        if (state.ledger.issuers.isEmpty()) Text("Cadastre um emissor no painel NotaPF.", color = secondary)
        state.ledger.issuers.forEach {
            DataRow(it.name, it.taxId)
            if (it.setupHint.isNotEmpty()) Text("Verifique no painel · ${it.setupHint}", color = secondary)
        }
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
            PanelLink("Gerenciar emissores", "companies")
            Primary("Atualizar dados", !state.busy, NotaIcons.Refresh, book::refresh)
            TextButton(onClick = book::disconnect, enabled = !state.busy) { Text("Desconectar") }
        } else {
            Primary("Entrar na minha conta", !state.busy, NotaIcons.AccountCircle, book::disconnect)
        }
    }
}

@Composable
fun DataRow(label: String, value: String) {
    Column(
        Modifier.fillMaxWidth().background(tint, RoundedCornerShape(16.dp)).padding(15.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Text(label, color = secondary, style = MaterialTheme.typography.labelMedium)
        Text(value, color = ink, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
fun Details(note: Invoice, state: ScreenState, book: Notebook, back: () -> Unit) {
    Column(
        Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Header(note.title, back)
        if (state.recovered) Text("Envio anterior localizado. Nenhuma nova nota foi enviada.", color = action)
        AmountBanner(note.amount, "Valor da nota")
        DetailGroup {
            Status(note)
            if (note.reason.isNotBlank()) Text(note.reason, color = secondary)
            if (note.guidance.isNotEmpty()) Text(note.guidance, color = secondary)
            DetailField("Emissor", state.ledger.issuers.find { it.id == note.issuerId }?.name ?: note.issuerId)
            DetailField("Tomador", note.customer)
            if (note.customerDocument.isNotBlank()) DetailField("CPF ou CNPJ", note.customerDocument)
            DetailField("Serviço", note.service)
            DetailField("Competência", note.date)
            DetailField("Ambiente", state.environment)
        }
        if (state.connected && !note.authorized) PanelLink("Abrir painel de notas", "invoices")
        if (state.connected) Primary("Atualizar situação", !state.busy, NotaIcons.Refresh, book::refresh)
        if (state.receipt != null) Primary("Concluir", !state.busy, NotaIcons.Check, back)
    }
}
