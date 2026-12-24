package br.com.kodenk.notapf

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

data class SheetChoice(val id: String, val title: String, val detail: String = "")

@Composable
fun SheetHeading(title: String, caption: String, close: () -> Unit, editing: Boolean = false) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(NotaSpace.row)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(caption.uppercase(), color = action, style = NotaType.eyebrow)
            Text(title, color = ink, style = NotaType.heading)
        }
        if (editing) {
            TextButton(onClick = close, colors = ButtonDefaults.textButtonColors(containerColor = tint)) { Text("Editar") }
        } else {
            IconButton(onClick = close, colors = IconButtonDefaults.iconButtonColors(containerColor = tint)) {
                Icon(NotaIcons.Add, "Fechar", Modifier.rotate(45f), tint = action)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChoiceSheet(
    title: String, caption: String, options: List<SheetChoice>, selected: String,
    dismiss: () -> Unit, select: (String) -> Unit
) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var search by remember { mutableStateOf("") }
    val matches = options.filter { it.title.contains(search, true) || it.detail.contains(search, true) }
    ModalBottomSheet(
        onDismissRequest = dismiss, sheetState = sheet, containerColor = paper,
        shape = RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp),
        dragHandle = { BottomSheetDefaults.DragHandle(color = secondary.copy(alpha = .4f)) }
    ) {
        Column(
            Modifier.fillMaxWidth().then(if (options.size > 6) Modifier.fillMaxHeight(.94f) else Modifier)
                .padding(horizontal = NotaSpace.page).padding(bottom = NotaSpace.section),
            verticalArrangement = Arrangement.spacedBy(NotaSpace.row)
        ) {
            SheetHeading(title, caption, dismiss)
            if (options.size > 6) SearchField("Buscar", search, { search = it })
            LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (matches.isEmpty()) item { EmptyResults("Nenhum resultado", NotaIcons.Description) { search = "" } }
                items(matches, key = { it.id }) { item ->
                    val active = selected == item.id
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
                            .background(if (active) tint else paper)
                            .selectable(active, role = Role.RadioButton) {
                                select(item.id)
                                scope.launch { sheet.hide() }.invokeOnCompletion {
                                    if (!sheet.isVisible) dismiss()
                                }
                            }.heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 13.dp),
                        horizontalArrangement = Arrangement.spacedBy(NotaSpace.row),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(item.title, color = if (active) action else ink, style = NotaType.emphasis)
                            if (item.detail.isNotEmpty()) Text(item.detail, color = secondary, style = NotaType.detail)
                        }
                        if (active) Icon(NotaIcons.CheckCircle, null, Modifier.size(21.dp), tint = action)
                        else Box(Modifier.size(19.dp).border(1.5.dp, secondary.copy(alpha = .55f), RoundedCornerShape(50)))
                    }
                }
            }
        }
    }
}

@Composable
fun AmountBanner(amount: String, label: String, authorized: Boolean = false, wind: Boolean = false) {
    BoxWithConstraints(
        Modifier.fillMaxWidth().heightIn(min = 106.dp).cardEntrance(0).clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(brand, Color(0xFF083DA6), brand)))
    ) {
        val art = LocalDensity.current.fontScale <= 1.25f && maxWidth > 308.dp && amount.length <= 12
        if (art) {
            val illustration = Modifier.align(Alignment.CenterEnd).size(94.dp)
            if (wind) WindReceipt(illustration) else PrintingReceipt(illustration, authorized)
        }
        Column(Modifier.padding(NotaSpace.page).padding(end = if (art) 80.dp else 0.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Text(label, color = Color.White, style = NotaType.detail)
            BannerAmount(amount)
        }
    }
}

@Composable
fun DetailGroup(index: Int = 1, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().cardEntrance(index).border(1.dp, action.copy(alpha = .16f), RoundedCornerShape(18.dp)).padding(NotaSpace.card),
        verticalArrangement = Arrangement.spacedBy(NotaSpace.group), content = content
    )
}

@Composable
fun DetailField(label: String, value: String) {
    if (LocalDensity.current.fontScale > 1.25f) {
        Column {
            Text(label, color = secondary, style = NotaType.detail)
            Text(value, color = ink, style = NotaType.action)
        }
    } else {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(NotaSpace.row)) {
            Text(label, color = secondary, style = NotaType.detail)
            Text(value, Modifier.weight(1f), color = ink, style = NotaType.detail, fontWeight = FontWeight.SemiBold,
                textAlign = androidx.compose.ui.text.style.TextAlign.End)
        }
    }
}
