package br.com.kodenk.notapf

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

object NotaIcons {
    private fun outline(name: String, path: String) =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
            addPath(
                pathData = PathParser().parsePathString(path).toNodes(),
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round
            )
        }.build()

    private const val circle = "M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0Z"
    private const val page = "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5v5h5"
    val Home = outline("Home", "M3 10l9-7 9 7v9q0 2-2 2h-4v-6H9v6H5q-2 0-2-2Z")
    val Description = outline("Invoice", "$page M9 12h6m-6 4h4")
    val PostAdd = outline("NewInvoice", "$page M9 14h6m-3-3v6")
    val PeopleAlt = outline("Customers", "M12 8a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0Z M2 20q0-6 6.5-6t6.5 6 M16 5q5 3 0 6m1 3q5 1 5 6")
    val AccountCircle = outline("Profile", "$circle M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0Z M6 18q6-6.5 12 0")
    val Schedule = outline("Clock", "$circle M12 7v5l3 2")
    val Refresh = outline("Refresh", "M20 10a8 8 0 1 0-1 6 M20 5v5h-5")
    val ArrowBack = outline("Back", "M20 12H4m7-7-7 7 7 7")
    val ArrowCircleRight = outline("Next", "$circle M8 12h8m-4-4 4 4-4 4")
    val CheckCircle = outline("Approved", "$circle M8 12l3 3 5-6")
    val Check = outline("Done", "M4 12l5 5L20 6")
    val Add = outline("Add", "M5 12h14m-7-7v14")
    val ChevronRight = outline("Open", "M9 6l6 6-6 6")
    val ExpandMore = outline("Expand", "M6 9l6 6 6-6")
    val Link = outline("Link", "M10 6H8a6 6 0 0 0 0 12h2M14 6h2a6 6 0 0 1 0 12h-2M8 12h8")
}
