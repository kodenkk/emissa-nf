package br.com.kodenk.notapf

import kotlin.math.PI
import kotlin.math.sin

/** Poses in the original 520 × 520 drawing. The receipt rises on sign-in and
 * sweeps in from the right on Home. A month change only lifts the folds. */
class WindFrame(progress: Double, lifted: Boolean, ripple: Double) {
    private val t = progress.coerceIn(0.0, 1.0)
    private val gust = ripple.coerceIn(0.0, 1.0)

    // Cubic Hermite segments meet with zero velocity at the limits of each arc.
    private fun ease(start: Double, end: Double): Double {
        val u = ((t - start) / (end - start)).coerceIn(0.0, 1.0)
        return u * u * (3 - 2 * u)
    }

    private val travel = 1 - ease(0.02, 0.70)
    private val depth = 1 - ease(0.03, 0.59)
    private val drift = ease(0.14, 0.46) - ease(0.46, 0.77)
    private val returnArc = ease(0.48, 0.73) - ease(0.73, 1.0)
    private val breeze = sin(PI * gust).let { it * it }
    private val sway = breeze * sin(2 * PI * gust)
    private val flutter = (1 - ease(0.18, 1.0)) * sin(4.5 * PI * t) + sway

    val x = (if (lifted) 268 else 532) * travel * travel + 16 * returnArc + 26 * breeze
    val y = if (lifted) 421 * travel * travel - 52 * drift + 12 * returnArc
            else -172 * travel + 76 * drift - 14 * returnArc - 28 * breeze
    val rotation = -10.0 + (if (lifted) 44 else -55) * depth +
        (if (lifted) -14 else 13) * drift + 5 * returnArc - 13 * sway
    val scaleX = 1.0 - 0.39 * depth - 0.12 * drift + 0.034 * flutter - 0.07 * breeze
    val scaleY = 1.0 - 0.24 * depth + 0.032 * drift - 0.012 * returnArc
    val backAngle = 10 * flutter - 11 * depth
    val backWidth = 1 - 0.29 * depth + 0.08 * flutter
    // The free end trails the pull of the front sheet, then relaxes into the curl.
    private val lag = (1 - ease(0.30, 1.0)) * sin(4.5 * PI * (t - 0.11)) +
        breeze * sin(2 * PI * (gust - 0.14))
    val tailAngle = -6 * lag
    val tailWidth = 1 + 0.15 * lag
}
