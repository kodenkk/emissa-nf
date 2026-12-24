package br.com.kodenk.notapf

import kotlin.test.*

class WindFrameTest {
    @Test fun bothRoutesSettleOnTheSameDrawing() {
        for (lift in listOf(false, true)) {
            val frame = WindFrame(1.0, lift, 1.0)
            with(frame) {
                assertEquals(0.0, x, 0.0001)
                assertEquals(0.0, y, 0.0001)
                assertEquals(-10.0, rotation, 0.0001)
                for (width in listOf(scaleX, scaleY, backWidth, tailWidth)) assertEquals(1.0, width, 0.0001)
                assertEquals(0.0, backAngle, 0.0001)
                assertEquals(0.0, tailAngle, 0.0001)
            }
        }
    }

    @Test fun monthChangeDoesNotReplayTheEntrance() {
        for (step in 0..100) {
            val wave = WindFrame(1.0, false, step / 100.0)
            assertTrue(wave.x in 0.0..26.0 && wave.y in -28.0..0.0)
            val flight = WindFrame(step / 100.0, false, 1.0)
            assertTrue(flight.x >= 0 && flight.backWidth > 0 && flight.tailWidth > 0)
        }
        assertTrue(WindFrame(0.0, true, 1.0).y > 400)
        assertTrue(WindFrame(0.0, false, 1.0).x > 520)
    }
}
