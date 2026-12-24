package br.com.kodenk.notapf

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

@Composable
fun Home(
    state: ScreenState, month: String, selectMonth: (String) -> Unit,
    recover: () -> Unit, emit: () -> Unit, open: (String) -> Unit,
    notes: (String) -> Unit, customers: () -> Unit, profile: () -> Unit, bottom: Dp
) {
    val ledger = state.ledger
    val enlarged = LocalDensity.current.fontScale > 1.25f
    LazyColumn(contentPadding = PaddingValues(NotaSpace.page, 12.dp, NotaSpace.page, bottom)) {
        item {
            FlowRow(Modifier.fillMaxWidth(), itemVerticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, maxItemsInEachRow = if (enlarged) 1 else 2) {
                Image(
                    painterResource(R.drawable.wordmark), "NotaPF",
                    Modifier.width(130.dp).background(Color.White, RoundedCornerShape(9.dp)).padding(6.dp)
                )
                Row(
                    Modifier.clip(RoundedCornerShape(28.dp)).background(tint).clickable(onClick = profile)
                        .heightIn(min = 48.dp).padding(horizontal = 12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(NotaIcons.AccountCircle, null, Modifier.size(19.dp), tint = action)
                    Text(state.environment, color = action, style = NotaType.detail, fontWeight = FontWeight.Medium)
                }
            }
            Spacer(Modifier.height(NotaSpace.group))
            SummaryCard(ledger.summaries(), month, selectMonth)
            Spacer(Modifier.height(NotaSpace.group))
            state.pendingIssuer?.let {
                TextButton(onClick = recover, enabled = !state.busy) { Text("Conferir envio pendente de ${it.name}") }
            }
            when {
                ledger.issuers.isEmpty() -> PanelLink("Cadastrar emissor no painel", "companies")
                state.canIssue -> Primary("Emitir NFS-e", state.canStart, onClick = emit)
                else -> Text("Acesso de consulta", color = secondary)
            }
            Spacer(Modifier.height(NotaSpace.group))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(NotaSpace.row),
                verticalArrangement = Arrangement.spacedBy(10.dp), maxItemsInEachRow = if (enlarged) 1 else 2
            ) {
                Shortcut(Modifier.weight(1f).cardEntrance(1), "Clientes", NotaIcons.PeopleAlt, ledger.customers.size, customers)
                Shortcut(Modifier.weight(1f).cardEntrance(2), "Pendentes", NotaIcons.Schedule, ledger.invoices.count { it.processing }) { notes("Pendentes") }
            }
            Spacer(Modifier.height(NotaSpace.group))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (month.isEmpty() || month == ledger.summaries().first().month) "Notas recentes" else "Recentes · todos os meses", Modifier.weight(1f), style = NotaType.section, color = ink)
                TextButton(onClick = { notes("Todas") }, contentPadding = PaddingValues(start = 4.dp)) {
                    Text("Ver todas", style = NotaType.action)
                }
            }
            if (ledger.invoices.isEmpty()) EmptyResults("Nenhuma nota emitida", NotaIcons.Description)
        }
        items(ledger.invoices.take(5), key = { it.id }) { InvoiceRow(it, open) }
    }
}

@Composable
private fun SummaryCard(choices: List<Summary>, selected: String, select: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val summary = choices.firstOrNull { it.month == selected } ?: choices.first()
    BoxWithConstraints(
        Modifier.fillMaxWidth().cardEntrance(0).clip(RoundedCornerShape(24.dp))
            .background(Brush.linearGradient(listOf(brand, Color(0xFF083DA6), brand)))
    ) {
        val showArt = LocalDensity.current.fontScale <= 1.25f && maxWidth >= 315.dp && summary.amount.length <= 13
        if (showArt) {
            WindReceipt(Modifier.align(Alignment.CenterEnd).size(136.dp), month = summary.month)
        }
        Column(Modifier.padding(horizontal = NotaSpace.page).padding(top = 10.dp, bottom = NotaSpace.page, end = if (showArt) 105.dp else 0.dp)) {
            Box {
                Row(
                    Modifier.clickable { expanded = true }.heightIn(min = 48.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(summary.month, color = Color.White, style = NotaType.action)
                    Icon(NotaIcons.ExpandMore, "Selecionar mês", Modifier.size(20.dp), tint = Color.White)
                }
                if (expanded) {
                    ChoiceSheet("Mês de referência", "Total emitido", choices.map {
                        SheetChoice(it.month, it.month, "${it.amount} · ${it.countLabel}")
                    }, summary.month, { expanded = false }, select)
                }
            }
            Spacer(Modifier.height(NotaSpace.field))
            Text("Total emitido", color = Color.White.copy(alpha = .9f), style = NotaType.detail)
            Spacer(Modifier.height(3.dp))
            MonthlyAmount(summary)
            Spacer(Modifier.height(NotaSpace.row))
            Row(
                Modifier.background(Color.White.copy(alpha = .16f), RoundedCornerShape(20.dp))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(NotaIcons.CheckCircle, null, Modifier.size(16.dp), tint = Color.White)
                Text(summary.countLabel, color = Color.White, style = NotaType.hint, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun Shortcut(modifier: Modifier, label: String, icon: ImageVector, count: Int, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    Column(
        modifier.pressFeedback(interaction).clip(RoundedCornerShape(18.dp)).background(tint)
            .clickable(interactionSource = interaction, indication = null, onClick = onClick).padding(NotaSpace.group),
        verticalArrangement = Arrangement.spacedBy(NotaSpace.field)
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Icon(icon, null, tint = action)
            Icon(NotaIcons.ChevronRight, null, tint = secondary, modifier = Modifier.size(19.dp))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(label, Modifier.weight(1f), color = ink, style = NotaType.action)
            Text(count.toString(), color = ink, style = NotaType.emphasis)
        }
    }
}
