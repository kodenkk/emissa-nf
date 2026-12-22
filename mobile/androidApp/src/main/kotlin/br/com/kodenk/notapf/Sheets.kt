package br.com.kodenk.notapf

import androidx.compose.foundation.Image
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

data class SheetChoice(val id: String, val title: String, val detail: String = "")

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
            Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(caption.uppercase(), color = action, letterSpacing = 1.3.sp, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text(title, color = ink, fontWeight = FontWeight.Bold, fontSize = 26.sp, lineHeight = 32.sp)
                }
                IconButton(onClick = dismiss, colors = IconButtonDefaults.iconButtonColors(containerColor = tint)) {
                    Icon(NotaIcons.Add, "Fechar", Modifier.rotate(45f), tint = action)
                }
            }
            if (options.size > 6) Field("Buscar", search, { search = it })
            LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (matches.isEmpty()) item { Text("Nenhum resultado", color = secondary) }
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
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(item.title, color = if (active) action else ink, fontWeight = FontWeight.SemiBold)
                            if (item.detail.isNotEmpty()) Text(item.detail, color = secondary, fontSize = 14.sp)
                        }
                        if (active) Icon(NotaIcons.CheckCircle, null, tint = action)
                    }
                }
            }
        }
    }
}

@Composable
fun AmountBanner(amount: String, label: String) {
    BoxWithConstraints(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(brand, Color(0xFF083DA6), brand)))
    ) {
        val art = LocalDensity.current.fontScale <= 1.25f && maxWidth > 308.dp && amount.length <= 12
        if (art) Image(
            painterResource(R.drawable.receipt), null,
            Modifier.align(Alignment.CenterEnd).offset(x = 8.dp).size(106.dp).rotate(-13f)
        )
        Column(Modifier.padding(20.dp).padding(end = if (art) 77.dp else 0.dp)) {
            Text(label, color = Color.White, fontSize = 14.sp)
            Text(amount, color = Color.White, fontSize = 30.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
fun DetailGroup(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().border(1.dp, action.copy(alpha = .16f), RoundedCornerShape(18.dp)).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(15.dp), content = content
    )
}

@Composable
fun DetailField(label: String, value: String) {
    if (LocalDensity.current.fontScale > 1.25f) {
        Column {
            Text(label, color = secondary, fontSize = 14.sp)
            Text(value, color = ink, fontWeight = FontWeight.SemiBold)
        }
    } else {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(label, color = secondary, fontSize = 14.sp)
            Text(value, Modifier.weight(1f), color = ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                textAlign = androidx.compose.ui.text.style.TextAlign.End)
        }
    }
}
