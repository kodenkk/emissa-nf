package br.com.kodenk.notapf

import android.os.Bundle
import android.app.Application
import android.content.Context
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import com.kyant.backdrop.backdrops.layerBackdrop
import com.kyant.backdrop.backdrops.rememberLayerBackdrop
import com.kyant.backdrop.isRenderEffectSupported
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewmodel.compose.viewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { NotaPFTheme { NotaPF() } }
    }
}

private class AttemptFiles(context: Context) : AttemptStore {
    private val file = context.getSharedPreferences("pending-invoices", Context.MODE_PRIVATE)
    override fun read(slot: String) = file.getString(slot, null)
    // Persist the reference before handing the request to the network.
    override fun save(slot: String, reference: String?) = file.edit().putString(slot, reference).commit()
}

class MobileModel(application: Application) : AndroidViewModel(application) {
    val notebook = Notebook(AttemptFiles(application))
    var state by mutableStateOf(notebook.state)
        private set

    init { notebook.observe { state = it } }
    override fun onCleared() { notebook.close() }
}

@Composable
private fun NotaPF(model: MobileModel = viewModel()) {
    val state = model.state
    key(state.signedOut, state.environment, state.tenant) { AppContent(state, model.notebook) }
}

@Composable
private fun AppContent(state: ScreenState, book: Notebook) {
    var month by rememberSaveable { mutableStateOf("") }
    var customerQuery by rememberSaveable { mutableStateOf("") }
    var tab by rememberSaveable { mutableStateOf(Tab.Home) }
    var filter by rememberSaveable { mutableStateOf("Todas") }
    var query by rememberSaveable { mutableStateOf("") }
    var selected by rememberSaveable { mutableStateOf<String?>(null) }
    var discard by remember { mutableStateOf(false) }
    var dirty by remember { mutableStateOf(false) }
    var composeFor by rememberSaveable { mutableStateOf<String?>(null) }

    fun start(id: String) {
        if (!state.canStart) return
        dirty = false
        book.finish()
        composeFor = id
    }
    fun showNotes(status: String) {
        query = ""
        filter = status
        tab = Tab.Notes
    }
    fun back() {
        when {
            composeFor != null && state.busy -> return
            composeFor != null && state.review != null -> book.edit()
            composeFor != null && state.receipt == null && dirty -> discard = true
            composeFor != null -> {
                book.finish()
                composeFor = null
            }
            selected != null -> selected = null
            else -> tab = Tab.Home
        }
    }

    LaunchedEffect(state.recovered) {
        if (state.recovered && composeFor == null) composeFor = ""
    }
    if (discard) {
        AlertDialog(
            onDismissRequest = { discard = false }, containerColor = paper,
            title = { Text("Descartar rascunho?", color = ink) },
            confirmButton = { TextButton(onClick = {
                discard = false
                dirty = false
                book.finish()
                composeFor = null
            }) { Text("Descartar", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { discard = false }) { Text("Continuar editando") } }
        )
    }
    BackHandler(composeFor != null || selected != null || tab != Tab.Home) { back() }
    val pages = rememberSaveableStateHolder()
    val backdrop = rememberLayerBackdrop()
    val density = LocalDensity.current
    val note = state.ledger.invoices.find { it.id == selected }
    val showTabs = !state.signedOut && composeFor == null && WindowInsets.ime.getBottom(density) == 0
    var barHeight by remember { mutableStateOf(86.dp) }
    val bottom = if (showTabs) barHeight + 14.dp else 12.dp
    Column(Modifier.fillMaxSize().background(paper).safeDrawingPadding().imePadding(), horizontalAlignment = Alignment.CenterHorizontally) {
        if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth(), color = action)
        Box(Modifier.weight(1f).widthIn(max = 620.dp).fillMaxWidth()) {
            val layer = if (showTabs && isRenderEffectSupported()) Modifier.layerBackdrop(backdrop) else Modifier
            Box(Modifier.fillMaxSize().then(layer).background(paper)) {
                when {
                    state.signedOut -> Access(state, book)
                    composeFor != null -> IssueScreen(state, book, composeFor.orEmpty(), ::back) { dirty = it }
                    note != null -> Details(note, state, book, ::back, bottom)
                    else -> pages.SaveableStateProvider(tab.name) {
                        when (tab) {
                            Tab.Home -> Home(
                                state, month, { month = it }, book::checkPending, emit = { start("") }, open = { selected = it },
                                notes = ::showNotes, customers = { tab = Tab.Customers }, profile = { tab = Tab.Profile }, bottom = bottom
                            )
                            Tab.Notes -> Notes(
                                state, query, filter, onQuery = { query = it }, onFilter = { filter = it },
                                open = { selected = it }, emit = { start("") }, refresh = book::refresh, bottom = bottom
                            )
                            Tab.Customers -> Customers(state, customerQuery, { customerQuery = it }, ::start, bottom)
                            Tab.Profile -> Profile(state, book, bottom)
                        }
                    }
                }
            }
            if (showTabs) {
                Spacer(
                    Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(42.dp)
                        .background(Brush.verticalGradient(0f to paper.copy(alpha = 0f), .8f to paper))
                )
                GlassNavigation(tab, backdrop, Modifier.align(Alignment.BottomCenter).onSizeChanged {
                    barHeight = with(density) { it.height.toDp() }
                }) {
                    selected = null
                    tab = it
                }
            }
        }
    }
    state.error?.let { message ->
        AlertDialog(
            onDismissRequest = book::dismissError,
            containerColor = paper,
            title = { Text("NotaPF", color = ink) },
            text = { Text(message, color = ink) },
            confirmButton = { TextButton(onClick = book::dismissError) { Text("OK", color = action) } }
        )
    }
}
