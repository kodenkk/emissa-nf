package br.com.kodenk.notapf

import io.ktor.client.HttpClient
import io.ktor.client.engine.okhttp.OkHttp

internal actual fun platformClient() = HttpClient(OkHttp) { configureApi() }
