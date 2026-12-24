package br.com.kodenk.notapf

import kotlinx.datetime.LocalDate
import kotlinx.datetime.TimeZone
import kotlinx.datetime.toLocalDateTime
import kotlin.math.roundToLong
import kotlin.time.Clock

internal fun today(): String = Clock.System.now()
    .toLocalDateTime(TimeZone.of("America/Sao_Paulo")).date.toString()

private val months = listOf(
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
)

internal fun dateLabel(iso: String): String {
    val month = months[iso.substring(5, 7).toInt() - 1].take(3).lowercase()
    return "${iso.substring(8, 10)} de $month · ${iso.take(4)}"
}

private val decimal = Regex("""(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)(?:,[0-9]{1,2})?""")
private val decimalPoint = Regex("""[0-9]+\.[0-9]{1,2}""")

internal fun readCents(input: String): Long? {
    val value = input.trim()
    val normalized = when {
        decimal.matches(value) -> value.replace(".", "").replace(',', '.')
        decimalPoint.matches(value) -> value
        else -> return null
    }
    val whole = normalized.substringBefore('.').toLongOrNull() ?: return null
    if (whole > 999_999_999_999) return null
    return whole * 100 + normalized.substringAfter('.', "").padEnd(2, '0').toInt()
}

internal fun reais(cents: Long): String {
    val whole = (cents / 100).toString().reversed().chunked(3).joinToString(".").reversed()
    val fraction = cents % 100
    if (fraction == 0L) return "R$ $whole"
    return "R$ $whole,${fraction.toString().padStart(2, '0')}"
}

data class Issuer(val id: String, val name: String, val taxId: String, val gaps: List<String> = emptyList()) {
    val setupHint get() = gaps.joinToString(", ") {
        when (it) {
            "certificate" -> "certificado A1"
            "municipality_code" -> "município"
            else -> it
        }
    }
}
data class Customer(val taxId: String, val name: String) {
    val initials: String
        get() = name.split(' ').filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1) }.uppercase()
}

data class Invoice(
    val id: String,
    val issuerId: String,
    val number: String,
    val customer: String,
    val service: String,
    val competence: String,
    val cents: Long,
    val status: String,
    val reason: String = "",
    val customerDocument: String = "",
    val reference: String = "",
) {
    val title get() = if (number.isEmpty()) "NFS-e" else "NFS-e nº $number"
    val amount get() = reais(cents)
    val date get() = dateLabel(competence)
    val authorized get() = status == "authorized"
    val processing get() = status in listOf("queued", "processing", "retry_pending", "cancelling", "manual_review", "reconciliation_required")
    val guidance get() = when (status) {
        "queued", "processing", "retry_pending" -> "Aguarde a resposta e atualize a situação. Evite reenviar a nota."
        "manual_review" -> "Confira a pendência no painel antes de continuar."
        "reconciliation_required" -> "O envio ainda precisa de confirmação. Consulte a conciliação no painel e evite emitir novamente."
        "cancelling" -> "O cancelamento aguarda confirmação. Atualize a situação em instantes."
        "cancelled" -> "O cancelamento foi confirmado."
        "rejected", "failed" -> "Confira o motivo e os dados do emissor no painel antes de tentar outra emissão."
        "authorized" -> ""
        else -> "Verifique a situação atual no painel."
    }
    val label get() = when (status) {
        "authorized" -> "Autorizada"
        "queued" -> "Na fila"
        "processing" -> "Processando"
        "retry_pending" -> "Aguardando"
        "cancelling" -> "Cancelando"
        "cancelled" -> "Cancelada"
        "rejected" -> "Rejeitada"
        "failed" -> "Falhou"
        "manual_review" -> "Em revisão"
        "reconciliation_required" -> "A conciliar"
        else -> "A verificar"
    }
}

data class Summary(val month: String, val cents: Long, val count: Int) {
    val amount get() = reais(cents)
    fun displayAmount(animatedCents: Double) = if (animatedCents == cents.toDouble()) amount else reais(animatedCents.roundToLong())
    val countLabel get() = if (count == 1) "1 autorizada" else "$count autorizadas"
}

data class Ledger(
    val issuers: List<Issuer>,
    val customers: List<Customer>,
    val invoices: List<Invoice>,
) {
    fun summaries(): List<Summary> {
        val byMonth = invoices.groupBy { it.competence.take(7) }
        return (byMonth.keys + today().take(7)).sortedDescending().map { key ->
            val authorized = byMonth[key].orEmpty().filter { it.authorized }
            val month = months[key.takeLast(2).toInt() - 1]
            Summary("$month ${key.take(4)}", authorized.sumOf { it.cents }, authorized.size)
        }
    }

    fun search(query: String, filter: String): List<Invoice> {
        val term = query.trim()
        val document = term.filter(Char::isDigit)
        return invoices.filter {
            val match = when (filter) {
                "Autorizadas" -> it.authorized
                "Pendentes" -> it.processing
                else -> true
            }
            match && (it.customer.contains(term, ignoreCase = true) || it.number.contains(term) ||
                it.service.contains(term, ignoreCase = true) ||
                (document.length >= 3 && it.customerDocument.filter(Char::isDigit).contains(document)))
        }
    }
}

internal fun sampleLedger(): Ledger {
    val issuer = Issuer("demo", "Estúdio Lago", "11.222.333/0001-81")
    val clients = listOf(
        Customer("1", "Estúdio Aurora"), Customer("2", "Casa Silva"), Customer("3", "Café Serra"),
        Customer("4", "Oficina Norte"), Customer("5", "Jardim Arquitetura")
    )
    val date = LocalDate.parse(today())
    val previous = LocalDate.fromEpochDays(date.toEpochDays() - date.day)
    fun sample(number: Int, client: Int, service: String, amount: Long, day: Int, status: String = "authorized"): Invoice {
        val competence = if (day == 0) previous else LocalDate(date.year, date.month, minOf(day, date.day))
        return Invoice(
            "demo-$number", issuer.id, if (status == "authorized") number.toString() else "",
            clients[client].name, service, competence.toString(), amount, status
        )
    }
    return Ledger(listOf(issuer), clients, listOf(
        sample(108, 0, "Design de interfaces", 480000, 18),
        sample(107, 1, "Consultoria", 368000, 15),
        sample(106, 2, "Identidade visual", 120000, 12),
        sample(105, 4, "Projeto gráfico", 57000, 11, "processing"),
        sample(104, 3, "Direção de arte", 105000, 10),
        sample(103, 0, "Desenvolvimento", 60000, 8),
        sample(102, 2, "Fotografia", 45000, 6),
        sample(101, 4, "Ilustração", 40000, 4),
        sample(100, 1, "Consultoria", 30000, 1),
        sample(99, 0, "Projeto editorial", 260000, 0)
    ))
}
