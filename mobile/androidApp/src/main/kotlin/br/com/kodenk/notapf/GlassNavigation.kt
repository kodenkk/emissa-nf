package br.com.kodenk.notapf

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.kyant.backdrop.Backdrop
import com.kyant.backdrop.drawBackdrop
import com.kyant.backdrop.effects.blur
import com.kyant.backdrop.effects.lens
import com.kyant.backdrop.highlight.Highlight
import com.kyant.backdrop.isRenderEffectSupported
import com.kyant.backdrop.shadow.Shadow
import kotlin.math.roundToInt

internal enum class Tab(val title: String, val icon: androidx.compose.ui.graphics.vector.ImageVector) {
    Home("Início", NotaIcons.TabHome),
    Notes("Notas", NotaIcons.TabNotes),
    Customers("Clientes", NotaIcons.TabClients),
    Profile("Perfil", NotaIcons.TabProfile)
}

@Composable
internal fun GlassNavigation(active: Tab, backdrop: Backdrop, modifier: Modifier, select: (Tab) -> Unit) {
    val dark = isSystemInDarkTheme()
    val base = paper
    val blue = action
    val surface = if (isRenderEffectSupported()) {
        Modifier.drawBackdrop(
            backdrop = backdrop,
            shape = { CircleShape },
            effects = {
                blur(2.5.dp.toPx())
                // Backdrop skips the refraction shader on API 31–32.
                lens(18.dp.toPx(), 23.dp.toPx())
            },
            highlight = { Highlight(width = .75.dp, alpha = if (dark) .52f else 1f) },
            shadow = { Shadow(radius = 16.dp, color = Color(0xFF041B42).copy(alpha = if (dark) .38f else .14f)) },
            onDrawSurface = {
                // Clear edges show the refracted content, with extra contrast under the labels.
                drawRect(Brush.verticalGradient(
                    0f to Color.White.copy(alpha = if (dark) .08f else .18f),
                    .42f to base.copy(alpha = if (dark) .53f else .38f),
                    .80f to base.copy(alpha = if (dark) .62f else .48f),
                    1f to base.copy(alpha = .10f)
                ))
            }
        )
    } else {
        Modifier.shadow(10.dp, CircleShape).background(base, CircleShape)
    }

    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    var drag by remember { mutableStateOf<Float?>(null) }
    val currentSelect by rememberUpdatedState(select)
    val position = animateFloatAsState(drag ?: active.ordinal.toFloat(), spring(.82f, 720f), label = "Aba ativa")
    val stretch = animateFloatAsState(if (drag != null) 1.12f else 1f, spring(.65f, 500f), label = "Lente")
    Box(
        modifier.widthIn(max = 460.dp).fillMaxWidth().padding(horizontal = 20.dp, vertical = 7.dp)
            .then(surface).border(.5.dp, Color.White.copy(alpha = if (dark) .22f else .72f), CircleShape).padding(4.dp)
    ) {
        // Measure the row with the user's font size, then place the lens behind it.
        BoxWithConstraints(Modifier.matchParentSize()) {
            val cell = maxWidth / Tab.entries.size
            Box(
                Modifier.offset { IntOffset((cell.toPx() * position.value).roundToInt(), 0) }
                    .width(cell).fillMaxHeight()
                    .graphicsLayer {
                        scaleX = stretch.value
                        scaleY = 1f + (stretch.value - 1f) * .45f
                    }
                    .background(if (dark) Color.White.copy(alpha = .15f) else Color(0x12071D41), CircleShape)
            )
        }
        Row(
            Modifier.fillMaxWidth().selectableGroup().pointerInput(rtl) {
                fun index(x: Float): Float {
                    val fraction = x / size.width
                    val offset = if (rtl) 1f - fraction else fraction
                    return (offset * Tab.entries.size - .5f).coerceIn(0f, Tab.entries.lastIndex.toFloat())
                }
                detectHorizontalDragGestures(
                    onDragStart = { drag = index(it.x) },
                    onHorizontalDrag = { change, _ -> drag = index(change.position.x) },
                    onDragEnd = {
                        drag?.let { currentSelect(Tab.entries[it.roundToInt()]) }
                        drag = null
                    },
                    onDragCancel = { drag = null }
                )
            },
            verticalAlignment = Alignment.CenterVertically
        ) {
            Tab.entries.forEach { item ->
                val selected = item == active
                val interaction = remember { MutableInteractionSource() }
                val pressed by interaction.collectIsPressedAsState()
                val scale = animateFloatAsState(if (pressed) .9f else 1f, spring(.6f, 600f), label = "Toque")
                val color = if ((drag?.roundToInt() ?: active.ordinal) == item.ordinal) blue else ink
                Column(
                    Modifier.weight(1f).selectable(
                        selected = selected, role = Role.Tab, interactionSource = interaction,
                        indication = null, onClick = { select(item) }
                    ).heightIn(min = 54.dp).graphicsLayer {
                        scaleX = scale.value
                        scaleY = scale.value
                    }
                        .padding(vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(item.icon, null, Modifier.size(25.dp), tint = color)
                    Text(item.title, color = color, style = NotaType.tab, textAlign = TextAlign.Center,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold)
                }
            }
        }
    }
}
