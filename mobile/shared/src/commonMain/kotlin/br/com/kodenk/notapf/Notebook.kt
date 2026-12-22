package br.com.kodenk.notapf

import kotlinx.coroutines.*
import kotlinx.datetime.LocalDate
import kotlin.time.Clock
import kotlin.time.Instant
import kotlin.uuid.Uuid

// A single opaque operation ID per issuer and environment. Never persist credentials or the invoice.
interface AttemptStore {
    fun read(slot: String): String?
    fun save(slot: String, reference: String?): Boolean
}

data class Challenge(val email: String, val id: String, val resendAt: String) {
    fun secondsToResend(): Int = (Instant.parse(resendAt) - Clock.System.now()).inWholeSeconds.coerceIn(0, 3600).toInt()
}

data class Calculation(
    val net: String? = null,
    val withholdings: List<String> = emptyList(),
    val pending: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val disclaimer: String = "",
) {
    val details get() = buildList {
        net?.let { add("Líquido estimado · $it") }
        withholdings.forEach { add("Retenção · $it") }
        pending.forEach { add("Pendente · $it") }
        addAll(warnings)
        if (disclaimer.isNotBlank()) add(disclaimer)
    }.joinToString("\n\n")
}

data class Draft(
    val issuer: Issuer,
    val customer: Customer?,
    val service: String,
    val cents: Long,
    val competence: String,
    internal val requestId: String,
    val serviceCode: String = "",
) {
    val amount get() = reais(cents)
    val date get() = dateLabel(competence)
}

class ServiceInput(service: String, amount: String) {
    internal val cents = readCents(amount)?.takeIf { it > 0 }
    val serviceError = if (service.isBlank()) "Descreva o serviço prestado." else null
    val amountError = if (cents == null) "Informe um valor positivo com até duas casas decimais." else null
}

data class Workspace(val id: String, val name: String)

data class ScreenState(
    val ledger: Ledger,
    val signedOut: Boolean = false,
    val connected: Boolean = false,
    val live: Boolean = false,
    val account: String = "",
    val canIssue: Boolean = true,
    val tenant: String = "",
    val workspaces: List<Workspace> = emptyList(),
    val challenge: Challenge? = null,
    val busy: Boolean = false,
    val error: String? = null,
    val review: Draft? = null,
    val warnings: String = "",
    val receipt: Invoice? = null,
    val pendingIssuer: Issuer? = null,
    val recovered: Boolean = false,
) {
    val environment get() = when {
        !connected -> "Demonstração"
        live -> "Produção"
        else -> "Teste"
    }
    val issueLabel get() = when {
        !connected -> "Simular emissão"
        live -> "Emitir em produção"
        else -> "Emitir em teste"
    }
    val issueHint get() = if (live) "Produção · Esta emissão pode gerar uma nota com valor fiscal e consumir crédito."
        else "Esta nota não terá valor fiscal."
    val canStart get() = canIssue && ledger.issuers.isNotEmpty() && !busy
    val competenceToday get() = today()
}

// All actions are serialized on the main thread. UI state never contains keys, session cookies or CSRF tokens.
class Notebook internal constructor(
    private val attempts: AttemptStore,
    private val createApi: (String?) -> NotaApi,
) {
    constructor(attempts: AttemptStore) : this(attempts, { NotaApi(it) })

    private val scope = MainScope()
    private var api: NotaApi? = null
    private var observer: ((ScreenState) -> Unit)? = null
    private val initial = ScreenState(Ledger(emptyList(), emptyList(), emptyList()), signedOut = true, canIssue = false)
    var state = initial
        private set(value) {
            field = value
            observer?.invoke(value)
        }

    fun observe(callback: (ScreenState) -> Unit) {
        observer = callback
        callback(state)
    }

    private fun execute(action: suspend () -> Unit) {
        if (state.busy) return
        state = state.copy(busy = true, error = null)
        scope.launch {
            try {
                action()
            } catch (e: CancellationException) {
                throw e
            } catch (_: SessionExpired) {
                api?.close()
                api = null
                state = initial.copy(error = "A sessão ou a chave não é válida. Entre novamente.")
            } catch (e: UserError) {
                state = state.copy(error = e.message)
            } catch (_: Exception) {
                state = state.copy(error = "Não foi possível concluir a solicitação. Confira a conexão e tente novamente.")
            } finally {
                state = state.copy(busy = false)
            }
        }
    }

    fun demo() {
        if (!state.busy && state.signedOut) state = ScreenState(sampleLedger())
    }

    fun requestCode(email: String) = execute {
        val address = email.trim()
        if (!Regex("""[^@\s]+@[^@\s]+\.[^@\s]+""").matches(address)) throw UserError("Informe um e-mail válido.")
        val candidate = createApi(null)
        try {
            state = state.copy(challenge = candidate.requestCode(address))
        } finally { candidate.close() }
    }

    fun resetCode() {
        if (!state.busy) state = state.copy(challenge = null, error = null)
    }

    fun verify(code: String) = execute {
        val challenge = state.challenge ?: throw UserError("Solicite um novo código.")
        if (!Regex("[0-9]{6}").matches(code)) throw UserError("Digite os seis números recebidos por e-mail.")
        connectTo(createApi(null)) { it.verify(challenge, code) }
    }

    fun connect(key: String) = execute {
        val token = key.trim()
        if (!Regex("emissa_(test|live)_[A-Za-z0-9_-]+").matches(token)) {
            throw UserError("Use uma chave emissa_test_ ou emissa_live_ do painel NotaPF.")
        }
        connectTo(createApi(token)) {}
    }

    private suspend fun connectTo(candidate: NotaApi, login: suspend (NotaApi) -> Unit) {
        try {
            login(candidate)
            val ledger = candidate.load()
            val next = connected(candidate, ledger)
            api?.close()
            api = candidate
            state = next
        } finally {
            if (api !== candidate) {
                try { if (candidate.session) candidate.logout() } catch (_: Exception) { /* Discard the session locally. */ }
                candidate.close()
            }
        }
    }

    private fun connected(remote: NotaApi, ledger: Ledger) = ScreenState(
        ledger, connected = true, live = remote.live, busy = true, account = remote.account,
        tenant = remote.tenant, workspaces = remote.workspaces,
        canIssue = remote.canIssue, pendingIssuer = outstanding(ledger, remote.live)
    )

    private fun slot(id: String, live: Boolean = state.live) = (if (live) "live-" else "test-") + id
    private fun outstanding(ledger: Ledger, live: Boolean) =
        ledger.issuers.firstOrNull { attempts.read(slot(it.id, live)) != null }

    fun switchWorkspace(id: String) = execute {
        val remote = api ?: return@execute
        if (state.review != null || state.receipt != null) throw UserError("Feche a emissão antes de trocar de conta.")
        state = connected(remote, remote.switchWorkspace(id))
    }

    fun switchEnvironment(production: Boolean) = execute {
        val remote = api ?: return@execute
        if (state.review != null || state.receipt != null) throw UserError("Feche a emissão antes de trocar de ambiente.")
        state = connected(remote, remote.switchEnvironment(production))
    }

    fun disconnect() = execute {
        val remote = api
        try {
            remote?.logout()
            state = initial
        } catch (_: Exception) {
            state = initial.copy(error = "Os dados foram removidos deste aparelho. Não foi possível confirmar a saída no servidor.")
        } finally {
            remote?.close()
            api = null
        }
    }

    fun refresh() {
        val remote = api ?: return
        execute {
            val updated = remote.load()
            val current = state.receipt
            state = state.copy(ledger = updated, receipt = updated.invoices.find { it.id == current?.id } ?: current)
        }
    }

    fun dismissError() { state = state.copy(error = null) }

    fun review(
        issuerId: String, customerId: String, service: String, amount: String,
        newName: String, newDocument: String, competence: String, serviceCode: String,
    ) = execute {
        if (!state.canIssue) throw UserError("Esta conta não tem permissão para emitir notas.")
        val issuer = state.ledger.issuers.find { it.id == issuerId }
            ?: throw UserError("Cadastre uma empresa emissora no painel.")
        val customer = when (customerId) {
            "" -> null
            "new" -> {
                val document = newDocument.filter { it in '0'..'9' }
                if (document.length !in listOf(11, 14) || newDocument.any { !it.isDigit() && it !in "./- " }) {
                    throw UserError("Informe um CPF ou CNPJ com 11 ou 14 dígitos.")
                }
                if (newName.isBlank()) throw UserError("Informe o nome do tomador.")
                Customer(document, newName.trim())
            }
            else -> state.ledger.customers.find { it.taxId == customerId } ?: throw UserError("Selecione o cliente novamente.")
        }
        val input = ServiceInput(service, amount)
        input.serviceError?.let { throw UserError(it) }
        val cents = input.cents ?: throw UserError(requireNotNull(input.amountError))
        val date = competence.ifBlank { today() }
        if (!Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}").matches(date) ||
            runCatching { LocalDate.parse(date) }.isFailure || date > today()) {
            throw UserError("Informe uma competência válida até hoje, no formato AAAA-MM-DD.")
        }
        if (serviceCode.isNotBlank() && !Regex("[0-9]{6}").matches(serviceCode)) {
            throw UserError("O código do serviço deve conter seis dígitos.")
        }
        val prior = if (state.connected) attempts.read(slot(issuer.id)) else null
        if (prior != null && recover(issuer, prior)) return@execute
        val draft = Draft(issuer, customer, service.trim(), cents, date, prior ?: "mobile-${Uuid.random()}", serviceCode.trim())
        val calculation = api?.calculate(draft)
        val details = listOfNotNull(
            if (prior != null) "O envio anterior não foi localizado. Vamos reutilizar a referência para evitar duplicação." else null,
            calculation?.details?.takeIf { it.isNotBlank() }
        ).joinToString("\n\n")
        state = state.copy(review = draft, warnings = details)
    }

    fun edit() {
        if (!state.busy) state = state.copy(review = null, warnings = "", error = null)
    }

    fun finish() {
        if (!state.busy) state = state.copy(review = null, warnings = "", error = null, receipt = null, recovered = false)
    }

    // An interrupted POST may have committed. Look it up before any retry, even after app restart.
    private suspend fun recover(issuer: Issuer, reference: String): Boolean {
        val remote = api ?: return false
        val note = remote.findAttempt(issuer.id, reference) ?: return false
        complete(note, recovered = true)
        return true
    }

    fun checkPending() = execute {
        val issuer = state.pendingIssuer ?: return@execute
        val reference = attempts.read(slot(issuer.id)) ?: return@execute
        if (!recover(issuer, reference)) {
            throw UserError("Envio ainda não localizado. Confira o histórico antes de tentar novamente. O identificador será reutilizado.")
        }
    }

    private fun complete(note: Invoice, recovered: Boolean) {
        val prior = state.ledger
        val customer = state.review?.customer?.takeUnless { recovered }
        val customers = if (customer == null) prior.customers else
            listOf(customer) + prior.customers.filterNot { it.taxId == customer.taxId }
        val ledger = prior.copy(customers = customers, invoices = listOf(note) + prior.invoices.filterNot { it.id == note.id })
        if (state.connected) attempts.save(slot(note.issuerId), null)
        state = state.copy(ledger = ledger, review = null, warnings = "", receipt = note, recovered = recovered,
            pendingIssuer = if (state.connected) outstanding(ledger, state.live) else null)
    }

    fun issue(confirmProduction: Boolean) {
        val draft = state.review ?: return
        execute {
            if (state.live && !confirmProduction) throw UserError("Confirme a emissão em produção.")
            val remote = api
            if (remote == null) {
                if (state.connected || state.signedOut) throw SessionExpired()
                complete(Invoice(
                    draft.requestId, draft.issuer.id, (99 + state.ledger.invoices.size).toString(),
                    draft.customer?.name ?: "Sem tomador", draft.service, draft.competence, draft.cents, "authorized"
                ), recovered = false)
                return@execute
            }
            val key = slot(draft.issuer.id)
            val prior = attempts.read(key)
            if (prior != null) {
                if (recover(draft.issuer, prior)) return@execute
                if (prior != draft.requestId) throw UserError("Revise a nota para recuperar o envio pendente.")
            }
            if (!attempts.save(key, draft.requestId)) throw UserError("Não foi possível registrar a tentativa neste aparelho. Nenhuma nota enviada.")
            state = state.copy(pendingIssuer = draft.issuer)
            try {
                complete(remote.issue(draft), recovered = false)
            } catch (e: SessionExpired) {
                throw e
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (e is UserError && e.status in listOf(400, 403, 422, 429)) {
                    if (prior == null) attempts.save(key, null)
                    state = state.copy(pendingIssuer = outstanding(state.ledger, state.live))
                    throw e
                }
                throw UserError("Não foi possível confirmar o envio. Confira o histórico. Ao tentar novamente, o app consulta o servidor antes de reenviar.")
            }
        }
    }

    fun close() {
        observer = null
        scope.cancel()
        api?.close()
    }
}
