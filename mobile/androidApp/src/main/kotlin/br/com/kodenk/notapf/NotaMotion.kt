package br.com.kodenk.notapf

import android.animation.ValueAnimator
import android.graphics.Bitmap
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.caverock.androidsvg.SVG
import kotlin.math.roundToInt
import kotlin.math.sin

// Save the entrance across lazy-list recycling and tab changes. Compose also
// applies the user's animator duration scale to all tween and spring timings.
@Composable
private fun entrance(duration: Int, delay: Int = 0, easing: Easing = LinearEasing): State<Float> {
    var shown by rememberSaveable { mutableStateOf(false) }
    val progress = remember { Animatable(if (shown || !ValueAnimator.areAnimatorsEnabled()) 1f else 0f) }
    LaunchedEffect(Unit) {
        shown = true
        if (progress.value < 1f) progress.animateTo(1f, tween(duration, delay, easing))
    }
    return progress.asState()
}

@Composable
internal fun Modifier.cardEntrance(index: Int): Modifier {
    val progress by entrance(330, index * 65, CubicBezierEasing(.2f, .75f, .25f, 1f))
    return graphicsLayer {
        translationY = (1f - progress) * 13.dp.toPx()
        alpha = .15f + .85f * progress
    }
}

@Composable
internal fun Modifier.pressFeedback(source: MutableInteractionSource): Modifier {
    val pressed by source.collectIsPressedAsState()
    val scale by animateFloatAsState(
        if (pressed) .965f else 1f,
        if (pressed) tween(80) else spring(.62f, 550f), label = "Pressão"
    )
    return graphicsLayer { scaleX = scale; scaleY = scale }
}

@Composable
internal fun MonthlyAmount(summary: Summary) {
    var displayed by remember { mutableDoubleStateOf(summary.cents.toDouble()) }
    LaunchedEffect(summary.cents) {
        val start = displayed
        val end = summary.cents.toDouble()
        if (start != end) {
            animate(0f, 1f, animationSpec = tween(510, easing = CubicBezierEasing(.25f, .1f, .25f, 1f))) { t, _ ->
                displayed = start + (end - start) * t
            }
            displayed = end
        }
    }
    Box(Modifier.clearAndSetSemantics { contentDescription = summary.amount }) {
        BannerAmount(summary.displayAmount(displayed))
    }
}

private fun android.content.res.AssetManager.layer(name: String, pixels: Int): ImageBitmap {
    val bitmap = Bitmap.createBitmap(pixels, pixels, Bitmap.Config.ARGB_8888)
    val svg = SVG.getFromAsset(this, "$name.imageset/$name.svg")
    svg.setDocumentWidth("100%")
    svg.setDocumentHeight("100%")
    svg.renderToCanvas(android.graphics.Canvas(bitmap))
    return bitmap.asImageBitmap()
}

@Composable
internal fun WindReceipt(modifier: Modifier, month: String? = null) {
    val assets = LocalContext.current.assets
    val lifted = month == null
    val progress by entrance(if (lifted) 1260 else 1460)
    var lastMonth by remember { mutableStateOf(month) }
    val ripple = remember { Animatable(1f) }
    LaunchedEffect(month) {
        if (month != lastMonth) {
            lastMonth = month
            ripple.snapTo(0f)
            ripple.animateTo(1f, tween(825, easing = LinearEasing))
        }
    }
    Spacer(modifier.drawWithCache {
        val pixels = size.width.roundToInt().coerceAtLeast(1)
        val back = assets.layer("TopFold", pixels)
        val curl = assets.layer("TailFold", pixels)
        val leaf = assets.layer("ReceiptLeaf", pixels)
        val unit = size.width / 520f
        val shoulder = Offset(242 * unit, 151 * unit)
        val tip = Offset(235 * unit, 464 * unit)
        onDrawBehind {
            val f = WindFrame(progress.toDouble(), lifted, ripple.value.toDouble())
            withTransform({
                translate(f.x.toFloat() * unit, f.y.toFloat() * unit)
                rotate(f.rotation.toFloat())
                scale(f.scaleX.toFloat(), f.scaleY.toFloat())
            }) {
                withTransform({
                    rotate(f.backAngle.toFloat(), shoulder)
                    scale(f.backWidth.toFloat(), 1f, shoulder)
                }) { drawImage(back) }
                withTransform({
                    rotate(f.tailAngle.toFloat(), tip)
                    scale(f.tailWidth.toFloat(), 1f, tip)
                }) { drawImage(curl) }
                drawImage(leaf)
            }
        }
    })
}

@Composable
internal fun PrintingReceipt(modifier: Modifier, authorized: Boolean = false) {
    val assets = LocalContext.current.assets
    val duration = if (authorized) 1330 else 1035
    val progress by key(authorized) { entrance(duration) }
    // Rasterize the shared SVGs only when the drawing size changes, never per frame.
    Spacer(modifier.drawWithCache {
        val pixels = size.width.roundToInt().coerceAtLeast(1)
        val printer = assets.layer("Printer", pixels)
        val paper = assets.layer("Paper", pixels)
        onDrawBehind {
            val frame = PrintFrame(progress.toDouble() * duration)
            rotate(frame.tilt.toFloat()) {
                drawImage(printer)
                val unit = size.width / 240f
                val top = frame.top.toFloat()
                val teeth = Path().apply {
                    moveTo(0f, top * unit)
                    for (i in 1..48) lineTo(i * 5 * unit, (top + (i % 2) * 4) * unit)
                    lineTo(size.width, 172 * unit)
                    lineTo(0f, 172 * unit)
                    close()
                }
                clipPath(teeth) {
                    drawImage(paper)
                    scale(unit, unit, Offset.Zero) {
                        for (index in 0..7) {
                            val y = frame.rowY(index)
                            if (y > 171) continue
                            val x = frame.rowX(y).toFloat()
                            val strong = index == 0 || index == 7
                            drawLine(if (strong) Color(0xFF5888EC) else Color(0xFFA6C1F5),
                                Offset(x, y.toFloat()), Offset(x + frame.rowWidth(index).toFloat(), y.toFloat()),
                                if (strong) 8f else 5.5f, StrokeCap.Round, alpha = frame.rowOpacity(y).toFloat())
                        }
                    }
                }
            }
            if (authorized && frame.seal > 0) {
                scale(size.width / 240f, size.width / 240f, Offset.Zero) { successSeal(frame) }
            }
        }
    })
}

private fun DrawScope.successSeal(frame: PrintFrame) {
    val center = Offset(186f, 161f)
    val radius = 39f * frame.seal.toFloat()
    drawCircle(Color.White, radius, center)
    drawCircle(Color(0xFF108454), radius * .89f, center)
    val t = frame.check.toFloat()
    if (t > 0f) {
        val tick = Path().apply { moveTo(168f, 161f); lineTo(181f, 174f); lineTo(205f, 148f) }
        val measure = PathMeasure().apply { setPath(tick, false) }
        val stroke = Path()
        measure.getSegment(0f, measure.length * t, stroke, true)
        drawPath(stroke, Color.White, style = Stroke(8f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

@Composable
internal fun EmptyArtwork(icon: ImageVector) {
    val progress by entrance(835)
    val primary = action
    val surface = paper
    Box(Modifier.size(70.dp).background(tint, CircleShape), contentAlignment = Alignment.Center) {
        Icon(icon, null, Modifier.size(32.dp).offset((-4).dp, (-3).dp), tint = primary)
        Canvas(Modifier.fillMaxSize()) {
            val t = progress
            val x = 49f - 29f * sin(Math.PI * t).toFloat()
            val y = 48f - 15f * sin(Math.PI * t * t).toFloat()
            scale(size.width / 70, size.height / 70, Offset.Zero) {
                drawLine(primary, Offset(x, y), Offset(x + 15, y + 15), 5f, StrokeCap.Round)
                drawCircle(surface.copy(alpha = .90f), 11f, Offset(x, y))
                drawCircle(primary, 11f, Offset(x, y), style = Stroke(3.5f))
                drawLine(primary.copy(alpha = .5f), Offset(x - 5, y - 2), Offset(x - 2, y - 5), 2.5f, StrokeCap.Round)
            }
        }
    }
}
