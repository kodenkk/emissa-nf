package br.com.kodenk.notapf

import io.ktor.client.HttpClient
import io.ktor.client.engine.darwin.Darwin

internal actual fun platformClient() = HttpClient(Darwin) {
    configureApi()
    engine {
        configureSession {
            URLCache = null
            HTTPCookieStorage = null
        }
    }
}
