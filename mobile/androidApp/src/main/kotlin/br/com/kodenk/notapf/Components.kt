package br.com.kodenk.notapf

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp

val brand = Color(0xFF0C50C5)
val ink @Composable get() = MaterialTheme.colorScheme.onBackground
val secondary @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val action @Composable get() = MaterialTheme.colorScheme.primary
val paper @Composable get() = MaterialTheme.colorScheme.background
val tint @Composable get() = MaterialTheme.colorScheme.surfaceVariant

@Composable
fun NotaPFTheme(content: @Composable () -> Unit) {
    val colors = if (isSystemInDarkTheme()) darkColorScheme(
        primary = Color(0xFFAACBFF), background = Color(0xFF09162B), onBackground = Color(0xFFF1F6FF),
        surface = Color(0xFF09162B), surfaceVariant = Color(0xFF152845), onSurfaceVariant = Color(0xFFB8C8DF)
    ) else lightColorScheme(
        primary = brand, background = Color.White, onBackground = Color(0xFF071D41),
        surface = Color.White, surfaceVariant = Color(0xFFEEF4FD), onSurfaceVariant = Color(0xFF455468)
    )
    MaterialTheme(colorScheme = colors, typography = NotaType.theme, content = content)
}

@Composable
fun Primary(label: String, enabled: Boolean, icon: ImageVector = NotaIcons.PostAdd, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    Row(
        Modifier.fillMaxWidth().pressFeedback(interaction).clip(RoundedCornerShape(17.dp))
            .background(if (enabled) brand else tint)
            .clickable(interactionSource = interaction, indication = null, enabled = enabled,
                role = androidx.compose.ui.semantics.Role.Button, onClick = onClick)
            .heightIn(min = NotaSpace.primary).padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(NotaSpace.field, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        val foreground = if (enabled) Color.White else secondary
        Icon(icon, null, Modifier.size(20.dp), tint = foreground)
        Text(label, color = foreground, style = NotaType.emphasis, textAlign = TextAlign.Center)
    }
}

@Composable
fun LibraryHeader(title: String, actions: @Composable RowScope.() -> Unit = {}) {
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().padding(top = 8.dp).heightIn(min = 48.dp),
            horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically, content = actions)
        Text(title, Modifier.semantics { heading() }, style = NotaType.title, color = ink)
    }
}

@Composable
fun Field(
    label: String, value: String, onChange: (String) -> Unit,
    keyboard: KeyboardType = KeyboardType.Text, lines: Int = 1, enabled: Boolean = true,
    error: String? = null, modifier: Modifier = Modifier, prompt: String = "",
    icon: ImageVector? = null, money: Boolean = false
) {
    val textStyle = if (money) NotaType.heading.copy(fontFeatureSettings = "tnum") else NotaType.body
    Column(verticalArrangement = Arrangement.spacedBy(NotaSpace.field)) {
        Text(label, color = ink, style = NotaType.label)
        OutlinedTextField(
            value, onChange, modifier = modifier.fillMaxWidth().semantics { contentDescription = label },
            enabled = enabled, isError = error != null,
            textStyle = textStyle, placeholder = { Text(prompt, style = textStyle, color = secondary) },
            leadingIcon = icon?.let { { Icon(it, null, Modifier.size(20.dp), tint = action) } },
            prefix = if (money) { { Text("R$ ", style = textStyle, color = action) } } else null,
            shape = RoundedCornerShape(18.dp),
            keyboardOptions = KeyboardOptions(keyboardType = keyboard),
            visualTransformation = if (keyboard == KeyboardType.Password) PasswordVisualTransformation() else VisualTransformation.None,
            singleLine = lines == 1, minLines = lines,
            colors = OutlinedTextFieldDefaults.colors(
                unfocusedBorderColor = action.copy(alpha = .20f), focusedBorderColor = action,
                unfocusedTextColor = ink, focusedTextColor = ink
            )
        )
        if (error != null) Text(error, style = NotaType.hint, color = MaterialTheme.colorScheme.error)
    }
}

@Composable
fun Choice(label: String, icon: ImageVector, selected: String, options: List<SheetChoice>, enabled: Boolean,
           showDetail: Boolean = true, change: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val current = options.find { it.id == selected }
    Box {
        Row(
            Modifier.fillMaxWidth()
                .clickable(enabled && options.isNotEmpty()) { open = true }.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(NotaSpace.row)
        ) {
            Box(Modifier.size(38.dp).background(tint, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                Icon(icon, null, Modifier.size(20.dp), tint = action)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(label, color = secondary, style = MaterialTheme.typography.labelMedium)
                Text(current?.title ?: "Sem cadastro", color = ink, style = NotaType.emphasis)
                if (showDetail && current != null && current.detail.isNotBlank()) Text(current.detail, color = secondary, style = NotaType.caption)
            }
            Icon(NotaIcons.ExpandMore, null, tint = action)
        }
        if (open) ChoiceSheet(label, "Nova NFS-e", options, selected, { open = false }, change)
    }
}

@Composable
fun Status(note: Invoice) {
    val color = when {
        note.authorized -> if (isSystemInDarkTheme()) Color(0xFF7ED89A) else Color(0xFF116B32)
        note.processing -> action
        else -> secondary
    }
    Text(
        note.label, color = color, style = NotaType.caption, fontWeight = FontWeight.SemiBold,
        modifier = Modifier.background(color.copy(alpha = .1f), RoundedCornerShape(20.dp)).padding(horizontal = 8.dp, vertical = 3.dp)
    )
}

@Composable
fun InvoiceRow(note: Invoice, open: (String) -> Unit, chevron: Boolean = false) {
    val large = LocalDensity.current.fontScale > 1.25f
    Row(
        Modifier.fillMaxWidth().clickable { open(note.id) }.padding(vertical = NotaSpace.row),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically
    ) {
        if (!large) Box(Modifier.size(42.dp).background(tint, RoundedCornerShape(13.dp)), contentAlignment = Alignment.Center) {
            Icon(NotaIcons.Description, null, Modifier.size(21.dp), tint = action)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(note.customer, color = ink, style = NotaType.label)
            Text(if (note.number.isEmpty()) note.date else "Nº ${note.number} · ${note.date}",
                color = secondary, style = MaterialTheme.typography.bodySmall)
            if (large) InvoiceAmount(note, Alignment.Start)
        }
        if (!large) InvoiceAmount(note, Alignment.End)
        if (chevron) Icon(NotaIcons.ChevronRight, null, Modifier.size(15.dp), tint = secondary.copy(alpha = .6f))
    }
    HorizontalDivider(Modifier.padding(start = if (large) 0.dp else 52.dp), color = secondary.copy(alpha = .14f))
}

@Composable
private fun InvoiceAmount(note: Invoice, alignment: Alignment.Horizontal) {
    Column(horizontalAlignment = alignment, verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(note.amount, color = ink, style = NotaType.rowAmount)
        Status(note)
    }
}
