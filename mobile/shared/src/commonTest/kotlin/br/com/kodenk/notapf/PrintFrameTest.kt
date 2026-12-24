package br.com.kodenk.notapf

import kotlin.test.*

class PrintFrameTest {
    @Test fun paperFeedsForwardThenTheCheckFinishes() {
        var previous = 172.0
        for (ms in 0..1400 step 8) {
            val frame = PrintFrame(ms.toDouble())
            assertTrue(frame.top in 8.0..previous)
            assertTrue(frame.check in 0.0..frame.seal)
            for (row in 0..7) {
                val y = frame.rowY(row)
                if (y >= 172) assertEquals(0.0, frame.rowOpacity(y))
            }
            previous = frame.top
        }
        assertEquals(8.0, previous, 0.001)
        assertEquals(1.0, PrintFrame(1330.0).check)
    }

    @Test fun totalsPreserveTheExactLedgerAmount() {
        val summary = Summary("Junho", 123456L, 1)
        assertEquals("R$ 0", summary.displayAmount(0.0))
        assertEquals("R$ 1.000", summary.displayAmount(100000.0))
        assertEquals("R$ 1.234,56", summary.displayAmount(summary.cents.toDouble()))
        assertEquals("R$ 1.234,56", summary.amount)
    }
}
