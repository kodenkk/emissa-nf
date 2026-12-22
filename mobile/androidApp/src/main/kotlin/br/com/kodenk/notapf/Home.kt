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
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun Home(
    state: ScreenState, month: String, selectMonth: (String) -> Unit,
    recover: () -> Unit, emit: () -> Unit, open: (String) -> Unit,
    notes: (String) -> Unit, customers: () -> Unit, profile: () -> Unit
) {
    val ledger = state.ledger
    val enlarged = LocalDensity.current.fontScale > 1.25f
    LazyColumn(contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp)) {
        item {
            FlowRow(Modifier.fillMaxWidth(), itemVerticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, maxItemsInEachRow = if (enlarged) 1 else 2) {
                Image(
                    painterResource(R.drawable.wordmark), "NotaPF",
                    Modifier.width(128.dp).background(Color.White, RoundedCornerShape(9.dp)).padding(6.dp)
                )
                Row(
                    Modifier.clip(RoundedCornerShape(28.dp)).background(tint).clickable(onClick = profile)
                        .heightIn(min = 48.dp).padding(horizontal = 12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(NotaIcons.AccountCircle, null, Modifier.size(19.dp), tint = action)
                    Text(state.environment, color = action, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                }
            }
            Spacer(Modifier.height(18.dp))
            SummaryCard(ledger.summaries(), month, selectMonth)
            Spacer(Modifier.height(16.dp))
            state.pendingIssuer?.let {
                TextButton(onClick = recover, enabled = !state.busy) { Text("Conferir envio pendente de ${it.name}") }
            }
            when {
                ledger.issuers.isEmpty() -> PanelLink("Cadastrar emissor no painel", "companies")
                state.canIssue -> Primary("Emitir NFS-e", state.canStart, onClick = emit)
                else -> Text("Acesso de consulta", color = secondary)
            }
            Spacer(Modifier.height(14.dp))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp), maxItemsInEachRow = if (enlarged) 1 else 2
            ) {
                Shortcut(Modifier.weight(1f), "Clientes", NotaIcons.PeopleAlt, ledger.customers.size, customers)
                Shortcut(Modifier.weight(1f), "Pendentes", NotaIcons.Schedule, ledger.invoices.count { it.processing }) { notes("Pendentes") }
            }
            Spacer(Modifier.height(17.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (month.isEmpty() || month == ledger.summaries().first().month) "Notas recentes" else "Recentes · todos os meses", Modifier.weight(1f), fontSize = 22.sp, fontWeight = FontWeight.Bold, color = ink)
                TextButton(onClick = { notes("Todas") }) { Text("Ver todas", fontWeight = FontWeight.SemiBold) }
            }
            if (ledger.invoices.isEmpty()) Text("Nenhuma nota emitida.", color = secondary)
        }
        items(ledger.invoices.take(5), key = { it.id }) { InvoiceRow(it, open) }
    }
}

@Composable
private fun SummaryCard(choices: List<Summary>, selected: String, select: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val summary = choices.firstOrNull { it.month == selected } ?: choices.first()
    BoxWithConstraints(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp))
            .background(Brush.linearGradient(listOf(brand, Color(0xFF083DA6), brand)))
    ) {
        val showArt = LocalDensity.current.fontScale <= 1.25f && maxWidth >= 315.dp
        if (showArt) {
            Image(
                painterResource(R.drawable.receipt), null,
                Modifier.align(Alignment.CenterEnd).offset(x = 18.dp).size(136.dp).rotate(-11f)
            )
        }
        Column(Modifier.padding(horizontal = 20.dp, vertical = 16.dp).padding(end = if (showArt) 92.dp else 0.dp)) {
            Box {
                Row(
                    Modifier.clickable { expanded = true }.heightIn(min = 48.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(summary.month, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Icon(NotaIcons.ExpandMore, "Selecionar mês", Modifier.size(20.dp), tint = Color.White)
                }
                if (expanded) {
                    ChoiceSheet("Mês de referência", "Total emitido", choices.map {
                        SheetChoice(it.month, it.month, "${it.amount} · ${it.countLabel}")
                    }, summary.month, { expanded = false }, select)
                }
            }
            Spacer(Modifier.height(7.dp))
            Text("Total emitido", color = Color.White.copy(alpha = .9f), fontSize = 14.sp)
            Text(
                summary.amount, color = Color.White, fontWeight = FontWeight.Bold, lineHeight = 37.sp,
                fontSize = if (showArt && this@BoxWithConstraints.maxWidth < 360.dp) 26.sp else 31.sp
            )
            Spacer(Modifier.height(14.dp))
            Row(
                Modifier.background(Color.White.copy(alpha = .16f), RoundedCornerShape(20.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(NotaIcons.CheckCircle, null, Modifier.size(16.dp), tint = Color.White)
                Text(summary.countLabel, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun Shortcut(modifier: Modifier, label: String, icon: ImageVector, count: Int, onClick: () -> Unit) {
    Column(
        modifier.clip(RoundedCornerShape(18.dp)).background(tint).clickable(onClick = onClick).padding(15.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp)
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Icon(icon, null, tint = action)
            Icon(NotaIcons.ChevronRight, null, tint = secondary, modifier = Modifier.size(19.dp))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(label, Modifier.weight(1f), color = ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
            Text(count.toString(), color = ink, fontWeight = FontWeight.Bold)
        }
    }
}
