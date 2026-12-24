package br.com.kodenk.notapf

import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Mirror the iPhone's semantic text roles. Keep the user's font scaling in sp.
internal object NotaType {
    @OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
    private fun inter(weight: FontWeight) = Font(
        R.font.inter, weight = weight,
        variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight))
    )
    private val family = FontFamily(
        inter(FontWeight.Normal), inter(FontWeight.Medium),
        inter(FontWeight.SemiBold), inter(FontWeight.Bold)
    )

    private fun style(size: Int, height: Int, weight: FontWeight = FontWeight.Normal, tracking: Float = 0f) =
        TextStyle(fontFamily = family, fontSize = size.sp, lineHeight = height.sp,
            fontWeight = weight, letterSpacing = tracking.sp)

    val title = style(34, 41, FontWeight.Bold, -.85f)
    val amount = title.copy(fontFeatureSettings = "tnum")
    val heading = style(28, 34, FontWeight.Bold, -.65f)
    val section = style(22, 28, FontWeight.Bold, -.45f)
    val body = style(17, 22, tracking = -.28f)
    val emphasis = body.copy(fontWeight = FontWeight.SemiBold)
    val detail = style(15, 20, tracking = -.18f)
    val action = detail.copy(fontWeight = FontWeight.SemiBold)
    val label = detail.copy(fontWeight = FontWeight.Bold)
    val rowAmount = label.copy(fontFeatureSettings = "tnum")
    val hint = style(13, 18)
    val caption = style(12, 16)
    val eyebrow = style(11, 13, FontWeight.Bold, 1.3f)
    val tab = style(11, 14, FontWeight.SemiBold)
    val theme = Typography(
        displayLarge = title, displayMedium = title, displaySmall = title,
        headlineLarge = title, headlineMedium = heading, headlineSmall = section,
        titleLarge = section, titleMedium = emphasis, titleSmall = action,
        bodyLarge = body, bodyMedium = detail, bodySmall = caption,
        labelLarge = action, labelMedium = caption.copy(fontWeight = FontWeight.Medium), labelSmall = tab
    )
}

internal object NotaSpace {
    val page = 20.dp
    val section = 20.dp
    val card = 18.dp
    val group = 16.dp
    val row = 12.dp
    val field = 8.dp
    val primary = 54.dp
}

@Composable
internal fun BannerAmount(value: String) {
    val large = LocalDensity.current.fontScale > 1.25f
    BasicText(
        text = value, style = NotaType.amount.copy(color = Color.White),
        autoSize = if (large) null else TextAutoSize.StepBased(20.sp, 34.sp, 1.sp),
        maxLines = if (large) Int.MAX_VALUE else 1
    )
}
