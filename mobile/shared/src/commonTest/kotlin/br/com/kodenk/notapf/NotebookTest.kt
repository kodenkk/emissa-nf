package br.com.kodenk.notapf

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.*
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.*
import kotlin.test.*

@OptIn(ExperimentalCoroutinesApi::class)
class NotebookTest {
    @Test
    fun amountsAcceptBrazilianAndDecimalKeyboards() {
        assertEquals(123456L, readCents("1.234,56"))
        assertEquals(123456L, readCents("1234.56"))
        assertEquals(50L, readCents("0,5"))
        assertNull(readCents("12,345"))
        assertNull(readCents("-1"))
        assertNull(readCents("1.2.3"))
    }

    @Test
    fun amountsHideOnlyZeroCentavos() {
        assertEquals("R$ 0", reais(0))
        assertEquals("R$ 12.480", reais(1_248_000))
        assertEquals("R$ 0,05", reais(5))
        assertEquals("R$ 12.480,50", reais(1_248_050))
        assertEquals("R$ 1.234,56", reais(123456))
    }

    @Test
    fun formShowsBothIssuesAndClearsThemIndependently() {
        val empty = ServiceInput(" ", "")
        assertNotNull(empty.serviceError)
        assertNotNull(empty.amountError)
        val partial = ServiceInput("Design", "0")
        assertNull(partial.serviceError)
        assertNotNull(partial.amountError)
        val valid = ServiceInput("Design", "0,01")
        assertNull(valid.serviceError)
        assertNull(valid.amountError)
        assertEquals(1L, valid.cents)
    }

    @Test
    fun reviewDoesNotIssueAndDoubleTapCreatesOnlyOneNote() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val book = Notebook(MemoryStore())
        book.demo()
        try {
            val original = book.state.ledger
            book.review("demo", "", "Freela", "0", "", "", "", "")
            runCurrent()
            assertNotNull(book.state.error)
            assertNull(book.state.review)
            book.review("demo", "2", "Design", "150,25", "", "", "", "")
            runCurrent()
            assertEquals("Casa Silva", book.state.review?.customer?.name)
            assertEquals(original, book.state.ledger)
            book.issue(false)
            book.issue(false)
            runCurrent()
            assertEquals(original.invoices.size + 1, book.state.ledger.invoices.size)
            assertEquals("R$ 12.630,25", book.state.ledger.summaries().first().amount)
            assertEquals("R$ 150,25", book.state.receipt?.amount)
            assertEquals(1, book.state.ledger.search("", "Pendentes").size)
            book.finish()
            assertNull(book.state.receipt)
        } finally {
            book.close()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun sandboxUsesCursorAndKeepsIdempotencyKeyOnRetry() = runTest {
        val key = "emissa_test_fixture"
        val invoice = """{"id":"x","companyId":"a","externalId":"mobile-42","nfseNumber":8,"status":"authorized","amount":12.50,
            "competenceDate":"2026-12-02T00:00:00Z","customerSnapshot":null,"serviceSnapshot":{"description":"Design"}}"""
        var attempts = 0
        val engine = MockEngine { request ->
            assertEquals(key, request.headers["X-API-Key"])
            when (request.url.encodedPath) {
                "/v1/companies" -> respond("""{"data":[{"id":"a","legalName":"Lago","taxId":"1"}],"pagination":{"hasMore":false}}""")
                "/v1/customers" -> respond("""{"data":[],"pagination":{"hasMore":false}}""")
                "/v1/invoices/calculate" -> respond("""{"data":{"status":"ready","warnings":[]}}""")
                "/v1/invoices" -> when {
                    request.method.value == "POST" -> {
                        assertEquals("mobile-42", request.headers["Idempotency-Key"])
                        assertContains(request.body.toByteArray().decodeToString(), """"amount":12.5""")
                        attempts++
                        if (attempts == 1) respond("""{"message":"Tente novamente"}""", HttpStatusCode.ServiceUnavailable)
                        else respond("""{"data":$invoice}""", HttpStatusCode.Accepted)
                    }
                    request.url.parameters["cursor"] == "next" ->
                        respond("""{"data":[$invoice],"pagination":{"hasMore":false}}""")
                    else -> respond("""{"data":[],"pagination":{"hasMore":true,"nextCursor":"next"}}""")
                }
                else -> error("Unexpected route")
            }
        }
        val api = NotaApi(key, HttpClient(engine))
        try {
            val ledger = api.load()
            assertEquals("Sem tomador", ledger.invoices.single().customer)
            val draft = Draft(ledger.issuers.single(), null, "Design", 1250, "2026-12-02", "mobile-42")
            assertEquals("", api.calculate(draft).details)
            assertEquals(503, assertFailsWith<UserError> { api.issue(draft) }.status)
            assertEquals(1250L, api.issue(draft).cents)
        } finally {
            api.close()
        }
    }
}
