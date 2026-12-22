package br.com.kodenk.notapf

import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.serialization.json.*

internal class UserError(message: String, val status: Int = 0) : Exception(message)
internal class SessionExpired : Exception()
internal const val API = "https://emissa-api.kodenk.com.br/v1"
internal const val PANEL = "https://emissa.kodenk.com.br"

internal expect fun platformClient(): HttpClient
internal fun io.ktor.client.HttpClientConfig<*>.configureApi() {
    followRedirects = false
    install(HttpTimeout) { requestTimeoutMillis = 25_000 }
}

private fun JsonObject.text(key: String) = (get(key) as? JsonPrimitive)?.contentOrNull
private fun JsonObject.required(key: String) = text(key) ?: throw UserError("Resposta incompleta da API.")
private fun JsonObject.rows(key: String) = (get(key) as? JsonArray).orEmpty().map { it.jsonObject }
private fun JsonObject.money(key: String): String? = text(key)?.let { raw ->
    readCents(raw.removePrefix("-"))?.let { (if (raw.startsWith("-")) "−" else "") + reais(it) }
}

private fun invoice(data: JsonObject): Invoice {
    val date = data.required("competenceDate").take(10)
    kotlinx.datetime.LocalDate.parse(date)
    val customer = data["customerSnapshot"] as? JsonObject
    return Invoice(
        id = data.required("id"), issuerId = data.required("companyId"),
        number = data.text("nfseNumber").orEmpty(),
        customer = customer?.text("name") ?: "Sem tomador",
        customerDocument = customer?.text("taxId").orEmpty(),
        service = (data["serviceSnapshot"] as? JsonObject)?.text("description") ?: "Serviço",
        competence = date,
        cents = readCents(data.required("amount")) ?: throw UserError("Valor inválido na resposta da API."),
        status = data.required("status"),
        reference = data.text("externalId").orEmpty(),
        reason = data.text("lastErrorMessage") ?: data.text("cancellationDescription").orEmpty()
    )
}

internal class NotaApi(
    private val key: String? = null,
    private val client: HttpClient = platformClient(),
    private val base: String = API,
    private val origin: String = PANEL,
) {
    private var cookie: String? = null
    private var csrf: String? = null
    var live = key?.startsWith("emissa_live_") == true
        private set
    val session get() = cookie != null
    var account = ""
        private set
    var tenant = ""
        private set
    var workspaces = emptyList<Workspace>()
        private set
    var canIssue = true
        private set

    private suspend fun request(
        path: String, payload: JsonObject? = null, idempotencyKey: String? = null,
        paginate: Boolean = false, cursor: String? = null, reference: String? = null,
    ): JsonObject {
        val response = client.request("$base/$path") {
            if (key != null) header("X-API-Key", key)
            else {
                header(HttpHeaders.Origin, origin)
                header("X-Corvo-Environment", if (live) "live" else "test")
                cookie?.let { header(HttpHeaders.Cookie, it) }
                if (payload != null) csrf?.let { header("X-CSRF-Token", it) }
            }
            header(HttpHeaders.CacheControl, "no-store")
            if (paginate) {
                parameter("limit", 200)
                cursor?.let { parameter("cursor", it) }
                reference?.let { parameter("externalId", it) }
            }
            if (payload != null) {
                method = HttpMethod.Post
                contentType(ContentType.Application.Json)
                if (idempotencyKey != null) header("Idempotency-Key", idempotencyKey)
                setBody(payload.toString())
            }
        }
        if (response.status == HttpStatusCode.NoContent) return buildJsonObject {}
        val raw = response.bodyAsText()
        val body = runCatching { Json.parseToJsonElement(raw).jsonObject }.getOrNull()
        if (!response.status.isSuccess()) {
            val status = response.status.value
            val code = body?.text("code")
            if (code == "CSRF_INVALID" || (status == 401 && !path.startsWith("auth/magic-link/"))) {
                throw SessionExpired()
            }
            val detail = body?.text("message")?.take(350)
            throw UserError(when (status) {
                401 -> "Código inválido ou expirado. Confira o e-mail ou solicite outro código."
                403 -> "Sem permissão para esta operação. Confira o acesso a empresas e notas no painel."
                409 -> "A operação está em conflito. Confira a tentativa anterior no histórico antes de continuar."
                429 -> "Limite de requisições atingido. Aguarde um instante."
                in 500..599 -> "O serviço está indisponível. Confira a conexão e tente novamente."
                else -> detail ?: "A API retornou o código $status. Confira os dados."
            }, status)
        }
        if (path == "auth/magic-link/verify") {
            val name = if (base.startsWith("https://")) "__Host-gf_session" else "gf_session_dev"
            cookie = response.headers.getAll(HttpHeaders.SetCookie).orEmpty()
                .map { it.substringBefore(';').trim() }.firstOrNull { it.startsWith("$name=") && it.length > name.length + 1 }
                ?: throw UserError("Não foi possível iniciar a sessão.")
        }
        return body ?: throw UserError("Resposta inválida do servidor.")
    }

    suspend fun requestCode(email: String): Challenge {
        val data = request("auth/magic-link/request", buildJsonObject { put("email", email) }).getValue("data").jsonObject
        return Challenge(email, data.required("challengeId"), data.required("resendAvailableAt"))
    }

    suspend fun verify(challenge: Challenge, code: String) {
        val verified = request("auth/magic-link/verify", buildJsonObject {
            put("email", challenge.email)
            put("challengeId", challenge.id)
            put("code", code)
        }).getValue("data").jsonObject
        csrf = verified.required("csrfToken")
        readSession(request("auth/session").getValue("data").jsonObject)
    }

    private fun readSession(data: JsonObject) {
        workspaces = data.rows("availableTenants").map {
            val id = it.required("tenantId")
            Workspace(id, it.text("establishmentName")?.takeIf(String::isNotBlank) ?: "Conta " + id.take(8))
        }
        csrf = data.required("csrfToken")
        account = data.getValue("profile").jsonObject.required("email")
        tenant = data.required("activeTenantId")
        canIssue = (data["permissions"] as? JsonArray).orEmpty().any { it.jsonPrimitive.content == "nfse.invoices.issue" }
    }

    suspend fun switchWorkspace(id: String): Ledger {
        if (!session || workspaces.none { it.id == id }) throw UserError("Escolha uma conta disponível.")
        try {
            readSession(request("auth/session/tenant", buildJsonObject { put("tenantId", id) }).getValue("data").jsonObject)
            if (id != tenant) throw SessionExpired()
            live = false
            return load()
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            // The server may already have switched. Never retain the previous ledger.
            throw SessionExpired()
        }
    }

    suspend fun logout() {
        if (session) request("auth/session/logout", buildJsonObject {})
    }

    private suspend fun <T> list(path: String, reference: String? = null, parse: (JsonObject) -> T): List<T> {
        val items = mutableListOf<T>()
        val seen = mutableSetOf<String>()
        var cursor: String? = null
        do {
            val page = request(path, paginate = true, cursor = cursor, reference = reference)
            page.getValue("data").jsonArray.mapTo(items) {
                val row = it.jsonObject
                if (row.text("environment")?.let { env -> env != (if (live) "live" else "test") } == true ||
                    (tenant.isNotBlank() && row.text("tenantId")?.let { it != tenant } == true)) {
                    throw UserError("Os dados não correspondem à conta e ao ambiente selecionados.")
                }
                parse(row)
            }
            val pagination = page.getValue("pagination").jsonObject
            cursor = if (pagination.getValue("hasMore").jsonPrimitive.boolean) pagination.required("nextCursor") else null
            if (cursor != null && !seen.add(cursor)) throw UserError("Paginação inválida. Atualize os dados.")
        } while (cursor != null)
        return items
    }

    suspend fun load() = Ledger(
        issuers = list("companies") {
            Issuer(it.required("id"), it.required("legalName"), it.required("taxId"),
                (it["setupGaps"] as? JsonArray).orEmpty().map { gap -> gap.jsonPrimitive.content })
        }.distinctBy { it.id },
        customers = list("customers") { Customer(it.required("taxId"), it.required("name")) }.distinctBy { it.taxId },
        invoices = list("invoices", parse = ::invoice).distinctBy { it.id }
    )

    suspend fun switchEnvironment(production: Boolean): Ledger {
        if (!session) throw UserError("O ambiente é definido pela chave.")
        val previous = live
        live = production
        try {
            return load()
        } catch (e: Exception) {
            live = previous
            throw e
        }
    }

    suspend fun calculate(draft: Draft): Calculation {
        val result = request("invoices/calculate", draft.payload()).getValue("data").jsonObject
        val pending = result.rows("pendingFields").map { it.required("field") + " · " + it.required("reason") }
        val blocking = (result["blocking"] as? JsonObject)?.text("message")
        if (result.text("status") != "ready" || blocking != null) {
            throw UserError((listOf(blocking ?: "Revise os dados e o cadastro do emissor.") + pending).joinToString("\n"))
        }
        return Calculation(
            result.money("netReceivableAmount"),
            result.rows("withholdings").map { row ->
                row.required("tax").uppercase() + " · " + (row.money("amount") ?: "Valor indisponível")
            },
            pending, result.rows("warnings").map { it.required("message") },
            result.text("disclaimer").orEmpty()
        )
    }

    suspend fun findAttempt(issuer: String, reference: String): Invoice? {
        val notes = list("invoices", reference, ::invoice)
        if (notes.isEmpty()) return null
        return notes.singleOrNull()?.takeIf { it.issuerId == issuer && it.reference == reference }
            ?: throw UserError("Há um conflito no histórico. Confira a referência no painel antes de continuar.")
    }

    suspend fun issue(draft: Draft): Invoice {
        val result = request("invoices", draft.payload(), draft.requestId)
        return invoice(result.getValue("data").jsonObject).also {
            if (it.issuerId != draft.issuer.id || it.reference != draft.requestId) {
                throw UserError("Resposta diferente da solicitação. Confira o histórico.")
            }
        }
    }

    fun close() {
        cookie = null
        csrf = null
        client.close()
    }
}

private fun Draft.payload() = buildJsonObject {
    put("companyId", issuer.id)
    put("externalId", requestId)
    put("competenceDate", competence)
    put("amount", cents / 100.0)
    putJsonObject("service") {
        put("description", service)
        if (serviceCode.isNotBlank()) put("code", serviceCode)
    }
    customer?.let {
        putJsonObject("customer") {
            put("taxId", it.taxId)
            put("name", it.name)
        }
    }
}
