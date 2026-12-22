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
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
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

private enum class Tab(val title: String, val icon: androidx.compose.ui.graphics.vector.ImageVector) {
    Home("Início", NotaIcons.Home),
    Notes("Notas", NotaIcons.Description),
    Customers("Clientes", NotaIcons.PeopleAlt),
    Profile("Perfil", NotaIcons.AccountCircle)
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
    Column(Modifier.fillMaxSize().background(paper).safeDrawingPadding().imePadding(), horizontalAlignment = Alignment.CenterHorizontally) {
        if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth(), color = action)
        Box(Modifier.weight(1f).widthIn(max = 620.dp).fillMaxWidth()) {
            val note = state.ledger.invoices.find { it.id == selected }
            when {
                state.signedOut -> Access(state, book)
                composeFor != null -> IssueScreen(state, book, composeFor.orEmpty(), ::back) { dirty = it }
                note != null -> Details(note, state, book, ::back)
                tab == Tab.Home -> Home(
                    state, month, { month = it }, book::checkPending, emit = { start("") }, open = { selected = it },
                    notes = ::showNotes, customers = { tab = Tab.Customers }, profile = { tab = Tab.Profile }
                )
                tab == Tab.Notes -> Notes(
                    state, query, filter, onQuery = { query = it }, onFilter = { filter = it },
                    open = { selected = it }, emit = { start("") }, refresh = book::refresh
                )
                tab == Tab.Customers -> Customers(state, customerQuery, { customerQuery = it }, ::start)
                tab == Tab.Profile -> Profile(state, book)
            }
        }
        if (!state.signedOut && composeFor == null && selected == null) {
            Navigation(tab) { tab = it }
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

@Composable
private fun Navigation(active: Tab, select: (Tab) -> Unit) {
    Row(
        Modifier.widthIn(max = 620.dp).fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp)
            .clip(RoundedCornerShape(28.dp)).background(tint).padding(5.dp)
    ) {
        Tab.entries.forEach { item ->
            val selected = item == active
            val color = if (selected) action else secondary
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(24.dp))
                    .background(if (selected) paper else tint)
                    .selectable(selected, role = Role.Tab, onClick = { select(item) }).padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(item.icon, null, tint = color)
                Text(item.title, color = color, style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}
