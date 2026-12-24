import SwiftUI
import NotaPFKit

struct NoteRow: View {
    let note: Invoice
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 10))
        layout {
            Image(systemName: "doc.text").font(.title3).foregroundStyle(Color.action)
                .frame(width: 42, height: 42).background(Color.wash, in: RoundedRectangle(cornerRadius: 13))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 5) {
                Text(note.customer).font(NotaType.label).foregroundStyle(Color.navy).lineLimit(size.isAccessibilitySize ? nil : 2)
                Text(note.number.isEmpty ? note.date : "Nº \(note.number) · \(note.date)").font(NotaType.caption).foregroundStyle(Color.supporting)
            }
            if !size.isAccessibilitySize { Spacer(minLength: 0) }
            VStack(alignment: size.isAccessibilitySize ? .leading : .trailing, spacing: 5) {
                Text(note.amount).font(NotaType.rowAmount).foregroundStyle(Color.navy)
                StatusPill(note: note)
            }.layoutPriority(1)
        }.padding(.vertical, NotaSpace.row).contentShape(Rectangle())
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

private struct LibraryAction: View {
    let title: String
    let symbol: String
    let action: () -> Void

    var body: some View {
        let button = Button(title, systemImage: symbol, action: action).tint(.brand)
        if #available(iOS 26, *) {
            button.buttonStyle(.glassProminent)
        } else {
            button.buttonStyle(.borderedProminent).buttonBorderShape(.circle)
        }
    }
}

struct NotesView: View {
    @Environment(\.dynamicTypeSize) private var size
    @EnvironmentObject var model: AppModel
    var body: some View {
        let notes = model.state.ledger.search(query: model.search, filter: model.filter)
        List {
            Group {
                let picker = Picker("Situação", selection: $model.filter) {
                    ForEach(["Todas", "Autorizadas", "Pendentes"], id: \.self) { Text($0) }
                }
                if size >= .xxLarge {
                    picker.pickerStyle(.menu).buttonStyle(.bordered).controlSize(.large)
                        .foregroundStyle(Color.action).tint(.action)
                } else {
                    picker.pickerStyle(.segmented)
                }
                if notes.isEmpty {
                    NotaEmpty(title: "Nenhuma nota encontrada", symbol: "doc.text",
                              reset: model.search.isEmpty && model.filter == "Todas" ? nil : { model.showNotes("Todas") })
                }
            }
            .listRowSeparator(.hidden).listRowBackground(Color.paper)
            ForEach(notes, id: \.id) { note in
                NavigationLink { InvoiceView(id: note.id) } label: { NoteRow(note: note) }
            }
            .listRowInsets(EdgeInsets(top: 0, leading: NotaSpace.page, bottom: 0, trailing: NotaSpace.page))
            .listRowBackground(Color.paper).listRowSeparatorTint(.edge)
        }
        .scrollContentBackground(.hidden).background(Color.paper)
        .listStyle(.plain)
        .navigationTitle("Notas")
        .searchable(text: $model.search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Cliente, número ou serviço")
        .refreshable { model.notebook.refresh() }
        .toolbar {
            if model.state.busy { ProgressView() }
            LibraryAction(title: "Emitir NFS-e", symbol: "plus") { model.start() }.disabled(!model.state.canStart)
        }
    }
}

struct InvoiceView: View {
    @EnvironmentObject var model: AppModel
    let id: String
    var body: some View {
        if let note = model.state.ledger.invoices.first(where: { $0.id == id }) {
            ScrollView {
                VStack(alignment: .leading, spacing: NotaSpace.section) {
                    InvoiceContent(note: note)
                }.padding(NotaSpace.page)
            }.background(Color.paper).navigationTitle(note.title).navigationBarTitleDisplayMode(.inline)
        } else { NotaEmpty(title: "Nota indisponível", symbol: "doc") }
    }
}

struct InvoiceContent: View {
    @EnvironmentObject var model: AppModel
    let note: Invoice
    var result = false

    var body: some View {
        let issuer = model.state.ledger.issuers.first { $0.id == note.issuerId }
        AmountBanner(authorized: result && note.authorized && !model.state.recovered,
                     amount: note.amount, caption: "Valor da nota")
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
            if clients.isEmpty {
                NotaEmpty(title: query.isEmpty ? "Nenhum cliente salvo" : "Nenhum cliente encontrado",
                          symbol: "person.2", reset: query.isEmpty ? nil : { query = "" })
                    .listRowSeparator(.hidden).listRowBackground(Color.paper)
            }
            ForEach(clients, id: \.taxId) { client in
                Button { model.start(customer: client.taxId) } label: {
                    HStack(spacing: NotaSpace.row) {
                        Text(client.initials).font(.callout.bold()).minimumScaleFactor(0.6).lineLimit(1).frame(width: 46, height: 46)
                            .background(Color.wash, in: Circle())
                        VStack(alignment: .leading, spacing: 4) {
                            Text(client.name).foregroundStyle(Color.navy).font(NotaType.emphasis)
                            if model.state.connected { Text(client.taxId).foregroundStyle(Color.supporting).font(NotaType.detail) }
                        }
                        Spacer()
                        Image(systemName: "doc.badge.plus")
                    }.padding(.vertical, NotaSpace.row)
                }.accessibilityHint("Emitir NFS-e para este cliente").disabled(!model.state.canStart)
            }
            .listRowInsets(EdgeInsets(top: 0, leading: NotaSpace.page, bottom: 0, trailing: NotaSpace.page))
            .listRowBackground(Color.paper).listRowSeparatorTint(.edge)
        }
        .scrollContentBackground(.hidden).background(Color.paper)
        .listStyle(.plain).navigationTitle("Clientes")
        .toolbar {
            LibraryAction(title: "Novo tomador", symbol: "person.badge.plus") { model.start(customer: "new") }
                .disabled(!model.state.canStart)
        }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Buscar cliente")
        .refreshable { model.notebook.refresh() }
    }
}

struct ProfileView: View {
    @EnvironmentObject var model: AppModel
    @State private var choosing = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: NotaSpace.section) {
                DetailGroup {
                    Label(model.state.environment, systemImage: "person.crop.circle.fill")
                        .font(NotaType.emphasis).foregroundStyle(Color.action)
                        .padding(.horizontal, 12).padding(.vertical, 9)
                        .background(Color.wash, in: RoundedRectangle(cornerRadius: 16))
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
                        Button("Atualizar dados", systemImage: "arrow.clockwise") { model.notebook.refresh() }.frame(minHeight: 44)
                        Button("Desconectar", role: .destructive) { model.notebook.disconnect() }.frame(minHeight: 44)
                    } else {
                        Text("Os dados de demonstração ficam disponíveis durante esta sessão.")
                            .foregroundStyle(Color.supporting)
                    }
                }
                Text("Emissores").font(NotaType.emphasis).foregroundStyle(Color.navy)
                DetailGroup(index: 2) {
                    ForEach(model.state.ledger.issuers, id: \.id) { issuer in
                        VStack(alignment: .leading, spacing: 5) {
                            Text(issuer.name).font(NotaType.emphasis)
                            if !issuer.setupHint.isEmpty { Text("Verifique no painel · \(issuer.setupHint)") }
                            Text(issuer.taxId).font(NotaType.detail).foregroundStyle(Color.supporting)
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
            .padding(NotaSpace.page)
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
