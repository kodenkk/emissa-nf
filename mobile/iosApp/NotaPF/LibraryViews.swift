import SwiftUI
import NotaPFKit

struct NoteRow: View {
    let note: Invoice
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 10))
        layout {
            Image(systemName: "doc.text").font(.title3).foregroundStyle(Color.action)
                .frame(width: 42, height: 42).background(Color.action.opacity(0.075), in: RoundedRectangle(cornerRadius: 13))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 5) {
                Text(note.customer).font(.subheadline.bold()).foregroundStyle(Color.navy).lineLimit(2)
                Text(note.number.isEmpty ? note.date : "Nº \(note.number) · \(note.date)").font(.caption).foregroundStyle(Color.supporting)
            }
            if !size.isAccessibilitySize { Spacer(minLength: 0) }
            VStack(alignment: size.isAccessibilitySize ? .leading : .trailing, spacing: 5) {
                Text(note.amount).font(.subheadline.bold()).foregroundStyle(Color.navy).monospacedDigit()
                StatusPill(note: note)
            }.layoutPriority(1)
        }.padding(.vertical, 12).contentShape(Rectangle())
    }
}

private struct StatusPill: View {
    let note: Invoice
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let color: Color = note.authorized ? (scheme == .dark ? .green : Color(red: 0.05, green: 0.42, blue: 0.2)) :
            (note.processing ? .action : .supporting)
        Text(note.label).foregroundStyle(color).font(.caption.weight(.semibold))
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(color.opacity(0.1), in: Capsule())
    }
}

struct NotesView: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        let notes = model.state.ledger.search(query: model.search, filter: model.filter)
        List {
            Picker("Situação", selection: $model.filter) {
                ForEach(["Todas", "Autorizadas", "Pendentes"], id: \.self) { Text($0) }
            }.pickerStyle(.segmented).listRowSeparator(.hidden)
            if notes.isEmpty {
                ContentUnavailableView("Nenhuma nota encontrada", systemImage: "doc.text.magnifyingglass")
            }
            ForEach(notes, id: \.id) { note in
                NavigationLink { InvoiceView(id: note.id) } label: { NoteRow(note: note) }
            }
        }
        .listStyle(.plain)
        .navigationTitle("Notas")
        .searchable(text: $model.search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Cliente, número ou serviço")
        .refreshable { model.notebook.refresh() }
        .toolbar {
            if model.state.busy { ProgressView() }
            Button("Emitir NFS-e", systemImage: "plus") { model.start() }.disabled(!model.state.canStart)
        }
    }
}

struct InvoiceView: View {
    @EnvironmentObject var model: AppModel
    let id: String
    var body: some View {
        if let note = model.state.ledger.invoices.first(where: { $0.id == id }) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    InvoiceContent(note: note)
                }.padding(20)
            }.navigationTitle(note.title)
        } else { ContentUnavailableView("Nota indisponível", systemImage: "doc") }
    }
}

struct InvoiceContent: View {
    @EnvironmentObject var model: AppModel
    let note: Invoice

    var body: some View {
        let issuer = model.state.ledger.issuers.first { $0.id == note.issuerId }
        AmountBanner(amount: note.amount, caption: "Valor da nota")
        DetailGroup {
            HStack {
                Text("Situação")
                Spacer()
                StatusPill(note: note)
            }
            if !note.reason.isEmpty { Text(note.reason) }
            if !note.guidance.isEmpty { Text(note.guidance).foregroundStyle(Color.supporting) }
            if !note.customerDocument.isEmpty { InvoiceField(label: "CPF ou CNPJ", value: note.customerDocument) }
            Divider()
            InvoiceField(label: "Emissor", value: issuer?.name ?? note.issuerId)
            InvoiceField(label: "Tomador", value: note.customer)
            Divider()
            InvoiceField(label: "Serviço", value: note.service)
            InvoiceField(label: "Competência", value: note.date)
            InvoiceField(label: "Ambiente", value: model.state.environment)
        }
        if model.state.connected {
            if !note.authorized {
                Link("Abrir painel de notas", destination: URL(string: "https://emissa.kodenk.com.br/pt/app/invoices")!)
                    .frame(minHeight: 44)
            }
            Button("Atualizar situação", systemImage: "arrow.clockwise") { model.notebook.refresh() }
                .frame(minHeight: 44).disabled(model.state.busy)
        }
    }
}

struct ClientsView: View {
    @EnvironmentObject var model: AppModel
    @State private var query = ""
    var body: some View {
        let clients = model.state.ledger.customers.filter {
            query.isEmpty || $0.name.localizedCaseInsensitiveContains(query) || $0.taxId.contains(query)
        }
        List {
            ForEach(clients, id: \.taxId) { client in
                Button { model.start(customer: client.taxId) } label: {
                    HStack(spacing: 12) {
                        Text(client.initials).font(.callout.bold()).frame(width: 46, height: 46)
                            .background(Color.action.opacity(0.08), in: Circle())
                        VStack(alignment: .leading, spacing: 4) {
                            Text(client.name).foregroundStyle(Color.navy).font(.headline)
                            if model.state.connected { Text(client.taxId).foregroundStyle(Color.supporting).font(.subheadline) }
                        }
                        Spacer()
                        Image(systemName: "doc.badge.plus")
                    }.padding(.vertical, 5)
                }.accessibilityHint("Emitir NFS-e para este cliente").disabled(!model.state.canStart)
            }
        }
        .listStyle(.plain).navigationTitle("Clientes")
        .toolbar {
            Button("Novo tomador", systemImage: "person.badge.plus") { model.start(customer: "new") }
                .disabled(!model.state.canStart)
        }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Buscar cliente")
        .overlay { if clients.isEmpty { ContentUnavailableView(query.isEmpty ? "Nenhum cliente salvo" : "Nenhum cliente encontrado", systemImage: "person.2") } }
        .refreshable { model.notebook.refresh() }
    }
}

struct ProfileView: View {
    @EnvironmentObject var model: AppModel
    @State private var choosing = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                DetailGroup {
                    ViewThatFits(in: .horizontal) {
                        Label(model.state.environment, systemImage: "person.crop.circle").fixedSize()
                        Text(model.state.environment)
                    }
                    .font(.headline).foregroundStyle(Color.action)
                    if model.state.busy { ProgressView("Atualizando…") }
                    if model.state.connected {
                        if !model.state.account.isEmpty {
                            Text(model.state.account)
                            if model.state.workspaces.count > 1 {
                                Button(model.state.workspaces.first { $0.id == model.state.tenant }?.name ?? "Trocar de conta") {
                                    choosing = true
                                }.frame(minHeight: 44)
                            }
                            Button(model.state.live ? "Usar ambiente de teste" : "Usar ambiente de produção") {
                                model.notebook.switchEnvironment(production: !model.state.live)
                            }.frame(minHeight: 44)
                        }
                        Button("Atualizar dados") { model.notebook.refresh() }
                        Button("Desconectar", role: .destructive) { model.notebook.disconnect() }.frame(minHeight: 44)
                    } else {
                        Text("Os dados de demonstração ficam disponíveis durante esta sessão.")
                            .foregroundStyle(Color.supporting)
                    }
                }
                Text("Emissores").font(.headline).foregroundStyle(Color.navy)
                DetailGroup {
                    ForEach(model.state.ledger.issuers, id: \.id) { issuer in
                        VStack(alignment: .leading, spacing: 5) {
                            Text(issuer.name).font(.body.weight(.semibold))
                            if !issuer.setupHint.isEmpty { Text("Verifique no painel · \(issuer.setupHint)") }
                            Text(issuer.taxId).font(.subheadline).foregroundStyle(Color.supporting)
                                .minimumScaleFactor(0.85).lineLimit(2)
                        }
                    }
                    if model.state.ledger.issuers.isEmpty { Text("Cadastre um emissor no painel NotaPF.") }
                }
                if !model.state.connected {
                    IssueButton(text: "Entrar na minha conta", symbol: "person") { model.notebook.disconnect() }
                } else {
                    Link("Gerenciar emissores", destination: URL(string: "https://emissa.kodenk.com.br/pt/app/companies")!)
                        .frame(minHeight: 44)
                }
            }
            .padding(20)
        }
        .sheet(isPresented: $choosing) {
            ChoiceSheet(title: "Trocar de conta", caption: "Perfil",
                        options: model.state.workspaces.map { SheetChoice(id: $0.id, title: $0.name, detail: String($0.id.prefix(8))) },
                        selection: model.state.tenant) { model.notebook.switchWorkspace(id: $0) }
        }
        .disabled(model.state.busy)
        .navigationTitle("Perfil")
    }
}
