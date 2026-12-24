package br.com.kodenk.notapf

import kotlin.math.sin

/** Coordinates in the 240 × 240 SVG viewBox. Both renderers run on their own display clock. */
class PrintFrame(private val elapsedMs: Double) {
    private fun phase(start: Int, duration: Int): Double {
        val t = ((elapsedMs - start) / duration).coerceIn(0.0, 1.0)
        return t * t * (3 - 2 * t)
    }

    // The platen feeds the paper, slowing a little between groups of printed lines.
    private val feed = phase(105, 930)
    val top = (172 - 164 * feed + 1.7 * sin(6 * kotlin.math.PI * feed)).coerceIn(8.0, 172.0)
    val check = phase(965, 365)
    val seal = phase(825, 235)
    val tilt = 5.0 - 2.0 * sin(kotlin.math.PI * feed)

    // Paper.svg has a cubic spine with linear Y. Each ink row rides that spine.
    fun rowY(index: Int) = top + 24 + index * 18.0
    fun rowX(y: Double): Double {
        val t = ((y - 8) / 164).coerceIn(0.0, 1.0)
        val u = 1 - t
        return 98*u*u*u + 3*93*u*u*t + 3*26*u*t*t + 52*t*t*t + 17
    }
    fun rowWidth(index: Int) = when (index) {
        0 -> 49.0
        2, 5 -> 65.0
        4 -> 41.0
        else -> 82.0
    }
    fun rowOpacity(y: Double) = ((171 - y) / 13).coerceIn(0.0, 1.0)
}
