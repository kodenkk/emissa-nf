package br.com.kodenk.notapf

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.PathFillType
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
    // The tab silhouettes keep their weight against transparent backgrounds.
    private fun solid(name: String, path: String) =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
            addPath(pathData = PathParser().parsePathString(path).toNodes(),
                fill = SolidColor(Color.Black), pathFillType = PathFillType.EvenOdd)
        }.build()

    val TabHome = solid("HomeTab", "M1 10L11 2Q12 1 13 2L23 10Q24 11 22.5 12L12 4L1.5 12Q0 11 1 10Z M4 11.5L12 5.5L20 11.5V20Q20 21 19 21H14V14H10V21H5Q4 21 4 20Z")
    val TabNotes = solid("NotesTab", "M6 1H14V6Q14 8 16 8H21V21Q21 23 19 23H6Q4 23 4 21V3Q4 1 6 1Z M15.5 1.5L20.5 6.5H15.5Z M7.5 11H17.5V12.5H7.5Z M7.5 15H15V16.5H7.5Z")
    val TabClients = solid("ClientsTab", "M11 8a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0Z M20 8.5a3 3 0 1 1-6 0a3 3 0 1 1 6 0Z M0 19Q0 13 7.5 13T15 19Q15 20 14 20H1Q0 20 0 19Z M14 13.7Q23 12 24 19Q24 20 23 20H16.5Q17 16 14 13.7Z")
    val TabProfile = solid("ProfileTab", "M23 12a11 11 0 1 1-22 0a11 11 0 1 1 22 0Z M16 9a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z M5 18Q6 14 12 14T19 18Q12 24 5 18Z")
    val Mail = outline("Mail", "M4 5H20Q22 5 22 7V17Q22 19 20 19H4Q2 19 2 17V7Q2 5 4 5ZM3 6L12 13L21 6M3 18L9 11M21 18L15 11")
    val Lock = outline("Lock", "M6 10H18Q20 10 20 12V20Q20 22 18 22H6Q4 22 4 20V12Q4 10 6 10ZM7 10V7a5 5 0 0 1 10 0v3M12 15V17")
    val Building = outline("Building", "M3 21H21M5 21V3H15V21M15 9H20V21M8 7H9M12 7H12.2M8 11H9M12 11H12.2M8 15H9M12 15H12.2")
    val Person = outline("Person", "M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0ZM4 21Q4 14 12 14T20 21Z")
    val Calendar = outline("Calendar", "M5 5H19Q21 5 21 7V19Q21 21 19 21H5Q3 21 3 19V7Q3 5 5 5ZM3 10H21M8 3V7M16 3V7")
    val Search = outline("Search", "M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0ZM16 16l5 5")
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
