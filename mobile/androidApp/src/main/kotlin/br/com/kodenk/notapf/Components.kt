package br.com.kodenk.notapf

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.unit.sp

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
        surface = Color.White, surfaceVariant = Color(0xFFEEF4FD), onSurfaceVariant = Color(0xFF526073)
    )
    MaterialTheme(colorScheme = colors, content = content)
}

@Composable
fun Primary(label: String, enabled: Boolean, icon: ImageVector = NotaIcons.PostAdd, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(17.dp))
            .background(if (enabled) brand else brand.copy(alpha = .55f))
            .clickable(enabled = enabled, role = androidx.compose.ui.semantics.Role.Button, onClick = onClick)
            .heightIn(min = 54.dp).padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(9.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, null, tint = Color.White)
        Text(label, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun Header(title: String, back: (() -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
        if (back != null) {
            IconButton(onClick = back) { Icon(NotaIcons.ArrowBack, "Voltar", tint = action) }
        }
        Text(title, Modifier.weight(1f), fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, color = ink)
        actions()
    }
}

@Composable
fun Field(
    label: String, value: String, onChange: (String) -> Unit,
    keyboard: KeyboardType = KeyboardType.Text, lines: Int = 1, enabled: Boolean = true, error: String? = null, modifier: Modifier = Modifier
) {
    OutlinedTextField(
        value, onChange, modifier = modifier.fillMaxWidth(), enabled = enabled,
        isError = error != null,
        supportingText = if (error == null) null else { { Text(error) } },
        label = { Text(label) }, shape = RoundedCornerShape(16.dp),
        keyboardOptions = KeyboardOptions(keyboardType = keyboard),
        visualTransformation = if (keyboard == KeyboardType.Password) PasswordVisualTransformation() else VisualTransformation.None,
        singleLine = lines == 1, minLines = lines,
        colors = OutlinedTextFieldDefaults.colors(unfocusedBorderColor = secondary.copy(alpha = .4f), unfocusedTextColor = ink)
    )
}

@Composable
fun Choice(label: String, selected: String, options: List<SheetChoice>, enabled: Boolean, change: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val current = options.find { it.id == selected }
    Box {
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(tint)
                .clickable(enabled && options.isNotEmpty()) { open = true }.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f)) {
                Text(label, color = secondary, style = MaterialTheme.typography.labelMedium)
                Text(current?.title ?: "Sem cadastro", color = ink, fontWeight = FontWeight.SemiBold)
                if (current != null && current.detail.isNotBlank()) Text(current.detail, color = secondary, fontSize = 13.sp)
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
        note.label, color = color, fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.SemiBold,
        modifier = Modifier.background(color.copy(alpha = .1f), RoundedCornerShape(20.dp)).padding(horizontal = 9.dp, vertical = 3.dp)
    )
}

@Composable
fun InvoiceRow(note: Invoice, open: (String) -> Unit) {
    val large = LocalDensity.current.fontScale > 1.25f
    Row(
        Modifier.fillMaxWidth().clickable { open(note.id) }.padding(vertical = 13.dp),
        horizontalArrangement = Arrangement.spacedBy(11.dp), verticalAlignment = Alignment.CenterVertically
    ) {
        if (!large) Box(Modifier.size(43.dp).background(tint, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
            Icon(NotaIcons.Description, null, tint = action)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(note.customer, color = ink, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 19.sp)
            Text(if (note.number.isEmpty()) note.date else "Nº ${note.number} · ${note.date}",
                color = secondary, style = MaterialTheme.typography.bodySmall)
            if (large) InvoiceAmount(note, Alignment.Start)
        }
        if (!large) InvoiceAmount(note, Alignment.End)
    }
    HorizontalDivider(Modifier.padding(start = if (large) 0.dp else 54.dp), color = secondary.copy(alpha = .14f))
}

@Composable
private fun InvoiceAmount(note: Invoice, alignment: Alignment.Horizontal) {
    Column(horizontalAlignment = alignment, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(note.amount, color = ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
        Status(note)
    }
}
