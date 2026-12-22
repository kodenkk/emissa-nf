package br.com.kodenk.notapf

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import kotlinx.serialization.json.*
import kotlin.test.*

internal class MemoryStore : AttemptStore {
    val values = mutableMapOf<String, String>()
    override fun read(slot: String) = values[slot]
    override fun save(slot: String, reference: String?): Boolean {
        if (reference == null) values.remove(slot) else values[slot] = reference
        return true
    }
}

private const val company = """{"id":"issuer","legalName":"Empresa","taxId":"1"}"""
private const val ready = """{"data":{"status":"ready","netReceivableAmount":"117.50","withholdings":[{"tax":"iss","amount":"2.50"}],"pendingFields":[{"field":"CPF","reason":"verificar"}],"warnings":[{"message":"Aviso"}]}}"""
private fun page(rows: String = "") = """{"data":[$rows],"pagination":{"hasMore":false}}"""
private fun note(id: String) = """{"id":"note","externalId":"$id","companyId":"issuer","amount":120,"competenceDate":"2026-12-01","serviceSnapshot":{"description":"Design"},"status":"queued"}"""

@OptIn(ExperimentalCoroutinesApi::class)
class ConnectionTest {
    private suspend fun Notebook.settle() {
        withContext(Dispatchers.Default) {
            withTimeout(5_000) {
                while (withContext(Dispatchers.Main) { state.busy }) delay(5)
            }
        }
    }

    @Test
    fun acceptedWithoutResponseReconcilesAfterRestart() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val store = MemoryStore()
        var accepted: String? = null
        var posts = 0
        fun fresh() = Notebook(store) { token ->
            NotaApi(token, HttpClient(MockEngine { req ->
                when (req.url.encodedPath) {
                    "/v1/companies" -> respond(page(company))
                    "/v1/customers" -> respond(page())
                    "/v1/invoices/calculate" -> respond(ready)
                    "/v1/invoices" -> if (req.method == HttpMethod.Post) {
                        posts++
                        accepted = req.headers["Idempotency-Key"]
                        assertEquals(accepted, Json.parseToJsonElement(req.body.toByteArray().decodeToString()).jsonObject["externalId"]?.jsonPrimitive?.content)
                        respond("unavailable", HttpStatusCode.ServiceUnavailable)
                    } else {
                        if (req.url.parameters["externalId"] != null) assertEquals(accepted, req.url.parameters["externalId"])
                        respond(page(accepted?.let(::note).orEmpty()))
                    }
                    else -> error("Unexpected path")
                }
            }))
        }
        try {
            val first = fresh()
            first.connect("emissa_test_fixture")
            first.settle()
            assertTrue(first.state.connected)
            first.review("issuer", "", "Design", "120", "", "", "", "")
            first.settle()
            assertContains(first.state.warnings, "117,50")
            assertContains(first.state.warnings, "ISS · R$ 2,50")
            assertContains(first.state.warnings, "CPF")
            first.issue(false)
            first.settle()
            assertNotNull(first.state.error)
            assertNotNull(store.read("test-issuer"))
            first.finish()
            first.close()
            val second = fresh()
            second.connect("emissa_test_fixture")
            second.settle()
            assertNotNull(second.state.pendingIssuer)
            second.review("issuer", "", "Design", "120", "", "", "", "")
            second.settle()
            assertTrue(second.state.recovered)
            assertEquals("queued", second.state.receipt?.status)
            assertEquals(1, second.state.ledger.invoices.size)
            assertEquals(1, posts)
            assertNull(store.read("test-issuer"))
            second.close()
        } finally { Dispatchers.resetMain() }
    }

    @Test
    fun sessionIsIsolatedAndRequiresExplicitProductionConfirmation() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        var expired = false
        var posts = 0
        val book = Notebook(MemoryStore()) { _ ->
            NotaApi(null, HttpClient(MockEngine { req ->
                val path = req.url.encodedPath
                assertNull(req.headers["X-API-Key"])
                if (!path.contains("magic-link")) assertEquals("__Host-gf_session=fixture", req.headers["Cookie"])
                if (expired) return@MockEngine respond("{}", HttpStatusCode.Unauthorized)
                when (path) {
                    "/v1/auth/magic-link/request" -> respond("""{"data":{"challengeId":"one","resendAvailableAt":"2026-01-01T00:00:00Z"}}""")
                    "/v1/auth/magic-link/verify" -> respond("""{"data":{"csrfToken":"initial"}}""",
                        headers = headersOf("Set-Cookie","__Host-gf_session=fixture; Path=/; Secure; HttpOnly"))
                    "/v1/auth/session" -> respond("""{"data":{"csrfToken":"next","profile":{"email":"test@example.org"},"activeTenantId":"A","permissions":["nfse.invoices.issue"]}}""")
                    "/v1/companies" -> respond(page(company))
                    "/v1/customers" -> respond(page())
                    "/v1/invoices/calculate" -> {
                        assertEquals("next", req.headers["X-CSRF-Token"])
                        assertEquals("live", req.headers["X-Corvo-Environment"])
                        assertEquals(PANEL, req.headers["Origin"])
                        respond(ready)
                    }
                    "/v1/invoices" -> if (req.method == HttpMethod.Get) respond(page()) else {
                        posts++
                        respond("""{"data":${note(req.headers["Idempotency-Key"]!!)}}""")
                    }
                    else -> error("Unexpected path")
                }
            }))
        }
        try {
            book.requestCode("test@example.org")
            book.settle()
            book.verify("123456")
            book.settle()
            assertTrue(book.state.connected)
            assertFalse(book.state.live)
            book.switchEnvironment(true)
            book.settle()
            assertTrue(book.state.live)
            book.review("issuer","new","Design","120","Tomador","529.982.247-25","","010101")
            book.settle()
            assertEquals("52998224725", book.state.review?.customer?.taxId)
            book.issue(false)
            book.settle()
            assertEquals(0, posts)
            book.issue(true)
            book.settle()
            assertEquals(1, posts)
            expired = true
            book.refresh()
            book.settle()
            assertTrue(book.state.signedOut)
            assertTrue(book.state.ledger.invoices.isEmpty())
            assertNull(book.state.receipt)
        } finally { book.close(); Dispatchers.resetMain() }
    }

    @Test
    fun everyUnresolvedStatusIsActionable() {
        val sample = sampleLedger().invoices.first()
        val pending = listOf("queued","retry_pending","processing","cancelling","manual_review","reconciliation_required")
        val ledger = sampleLedger().copy(invoices = (pending + listOf("cancelled","failed","rejected")).map { sample.copy(status = it) })
        assertEquals(pending, ledger.search("", "Pendentes").map { it.status })
        assertTrue(ledger.invoices.all { it.guidance.isNotBlank() })
    }
}
