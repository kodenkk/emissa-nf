import SwiftUI
import NotaPFKit

struct IssueView: View {
    @EnvironmentObject var model: AppModel
    let initialCustomer: String
    @State private var issuer = ""
    @State private var customer = ""
    @State private var service = ""
    @State private var amount = ""
    @State private var newName = ""
    @State private var newDocument = ""
    @State private var competence = ""
    @State private var serviceCode = ""
    @State private var confirm = false
    @State private var discard = false
    @State private var attempted = false
    @State private var picking: Party?
    private enum Party: String, Identifiable {
        case issuer = "Emissor", customer = "Tomador"
        var id: String { rawValue }
    }
    private enum Field { case service, amount, name, document, date, code }
    @FocusState private var focus: Field?
    private var state: ScreenState { model.state }

    private var confirmationMessage: String {
        let total = state.review?.amount ?? ""
        let issuerName = state.review?.issuer.name ?? ""
        return "\(total) · \(issuerName)\n\(state.issueHint)"
    }

    private var dirty: Bool {
        state.receipt == nil && (!service.isEmpty || !amount.isEmpty || !newName.isEmpty || !newDocument.isEmpty ||
            !serviceCode.isEmpty || !competence.isEmpty || customer != initialCustomer)
    }

    var body: some View {
        let receipt = state.receipt
        let reviewing = state.review != nil
        ScrollViewReader { scroll in
            ScrollView {
                VStack(alignment: .leading, spacing: NotaSpace.section) {
                    SheetHeading(title: receipt?.title ?? (reviewing ? "Revisar NFS-e" : "Nova NFS-e"),
                                 caption: state.environment, editing: reviewing) {
                        if reviewing { model.notebook.edit() } else if dirty { discard = true } else { model.finish() }
                    }
                    if let receipt {
                        if state.recovered { Text("Envio anterior localizado. Nenhuma nova nota foi enviada.").foregroundStyle(Color.action) }
                        InvoiceContent(note: receipt, result: true)
                    } else if let draft = state.review {
                        review(draft)
                    } else {
                        participants
                        if customer == "new" {
                            VStack(alignment: .leading, spacing: NotaSpace.field) {
                                Text("Nome do tomador").font(NotaType.label).foregroundStyle(Color.navy)
                                TextField("Nome completo ou razão social", text: $newName)
                                    .accessibilityLabel("Nome do tomador").focused($focus, equals: .name)
                                    .padding(14).entryBorder(active: focus == .name)
                            }
                            VStack(alignment: .leading, spacing: NotaSpace.field) {
                                Text("CPF ou CNPJ").font(NotaType.label).foregroundStyle(Color.navy)
                                TextField("Somente números", text: $newDocument).keyboardType(.numberPad)
                                    .accessibilityLabel("CPF ou CNPJ").focused($focus, equals: .document)
                                    .padding(14).entryBorder(active: focus == .document)
                            }
                            Text("O cliente será salvo quando a nota for aceita.").font(NotaType.hint).foregroundStyle(Color.supporting)
                        }
                        fields
                    }
                }
                .padding(.horizontal, NotaSpace.page).padding(.top, 28).padding(.bottom, 18)
            }
            .id(receipt != nil ? 2 : reviewing ? 1 : 0)
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: focus) { _, field in
                if field == .amount { scroll.scrollTo(Field.amount, anchor: .center) }
            }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardDidShowNotification)) { _ in
                if focus == .amount { scroll.scrollTo(Field.amount, anchor: .center) }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: NotaSpace.field) {
                if state.busy {
                    ProgressView("Aguarde…").frame(maxWidth: .infinity, minHeight: NotaSpace.primary)
                } else if receipt != nil {
                    IssueButton(text: "Concluir", symbol: "checkmark") { model.finish() }
                } else if reviewing {
                    IssueButton(text: state.issueLabel) {
                        if state.live { confirm = true } else { model.notebook.issue(confirmProduction: false) }
                    }
                } else if focus != nil {
                    HStack {
                        if focus == .service {
                            Button("Próximo") { focus = .amount }.frame(minHeight: 44)
                        }
                        Spacer()
                        Button("OK") { focus = nil }.bold().frame(minWidth: 44, minHeight: 44)
                    }.padding(.horizontal, 3)
                } else {
                    IssueButton(text: "Revisar nota", symbol: "arrow.right") { submit() }
                }
            }
            .padding(.horizontal, NotaSpace.page).padding(.vertical, focus == nil ? 10 : 0)
            .background(Color.paper)
        }
        .disabled(state.busy)
        .interactiveDismissDisabled(state.busy || dirty)
        .confirmationDialog("Descartar rascunho?", isPresented: $discard, titleVisibility: .visible) {
            Button("Descartar", role: .destructive) { model.finish() }
            Button("Continuar editando", role: .cancel) {}
        }
        .alert("Emitir em produção?", isPresented: $confirm) {
            Button("Cancelar", role: .cancel) {}
            Button("Confirmar emissão") { model.notebook.issue(confirmProduction: true) }
        } message: {
            Text(confirmationMessage)
        }
        .onAppear {
            issuer = state.ledger.issuers.first?.id ?? ""
            customer = initialCustomer
        }
        .sheet(item: $picking) { party in
            ChoiceSheet(title: party.rawValue, caption: "Nova NFS-e",
                        options: options(party), selection: party == .issuer ? issuer : customer) { id in
                if party == .issuer { issuer = id } else { customer = id }
            }
        }
        .notaSheet()
    }

    private func options(_ party: Party) -> [SheetChoice] {
        if party == .issuer {
            return state.ledger.issuers.map { SheetChoice(id: $0.id, title: $0.name, detail: $0.taxId) }
        }
        return [SheetChoice(id: "", title: "Sem tomador"), SheetChoice(id: "new", title: "Novo tomador")] + state.ledger.customers.map {
            SheetChoice(id: $0.taxId, title: $0.name, detail: state.connected ? $0.taxId : "")
        }
    }

    private var participants: some View {
        VStack(spacing: 0) {
            partyButton(.issuer, selected: issuer, icon: "building.2")
            Divider().padding(.leading, 64)
            partyButton(.customer, selected: customer, icon: "person")
        }.entryBorder()
    }

    private func partyButton(_ party: Party, selected: String, icon: String) -> some View {
        let option = options(party).first { $0.id == selected }
        return Button {
            focus = nil
            picking = party
        } label: {
            HStack(spacing: NotaSpace.row) {
                Image(systemName: icon).frame(width: 38, height: 38)
                    .background(Color.wash, in: RoundedRectangle(cornerRadius: 12))
                VStack(alignment: .leading, spacing: 3) {
                    Text(party.rawValue).font(.caption.weight(.medium)).foregroundStyle(Color.supporting)
                    Text(option?.title ?? "Sem cadastro").font(NotaType.emphasis).foregroundStyle(Color.navy)
                    if state.connected, let value = option?.detail, !value.isEmpty {
                        Text(value).font(NotaType.caption).foregroundStyle(Color.supporting)
                    }
                }
                Spacer()
                Image(systemName: "chevron.down").font(.caption.bold())
            }
            .foregroundStyle(Color.action).padding(14).contentShape(Rectangle())
        }.buttonStyle(.plain).multilineTextAlignment(.leading)
            .disabled(party == .issuer && state.ledger.issuers.isEmpty)
    }

    @ViewBuilder private var fields: some View {
        let errors = attempted ? ServiceInput(service: service, amount: amount) : nil
        VStack(alignment: .leading, spacing: NotaSpace.field) {
            Text("Descrição do serviço").font(NotaType.label).foregroundStyle(Color.navy)
            TextField("Ex. Consultoria de design", text: $service, axis: .vertical)
                .accessibilityLabel("Descrição do serviço")
                .lineLimit(3...8).focused($focus, equals: .service)
                .foregroundStyle(Color.navy).padding(15)
                .entryBorder(active: focus == .service, invalid: errors?.serviceError != nil)
            if let message = errors?.serviceError { errorText(message) }
        }
        VStack(alignment: .leading, spacing: NotaSpace.field) {
            Text("Valor do serviço").font(NotaType.label).foregroundStyle(Color.navy)
            HStack {
                Text("R$").foregroundStyle(Color.action)
                TextField("0", text: $amount).keyboardType(.decimalPad)
                    .focused($focus, equals: .amount).accessibilityLabel("Valor do serviço em reais")
                    .foregroundStyle(Color.navy).monospacedDigit()
            }
            .font(NotaType.heading).monospacedDigit().padding(.horizontal, 15).padding(.vertical, 13)
            .entryBorder(active: focus == .amount, invalid: errors?.amountError != nil)
            if let message = errors?.amountError { errorText(message) }
        }
        .id(Field.amount)
        DisclosureGroup {
            VStack(alignment: .leading, spacing: 10) {
                Text("Competência · AAAA-MM-DD").font(NotaType.label)
                TextField(state.competenceToday, text: $competence).focused($focus, equals: .date)
                    .accessibilityLabel("Competência").padding(14).entryBorder(active: focus == .date)
                Text("Código de serviço · opcional").font(NotaType.label)
                TextField("Padrão do emissor", text: $serviceCode).keyboardType(.numberPad)
                    .focused($focus, equals: .code).accessibilityLabel("Código de serviço")
                    .padding(14).entryBorder(active: focus == .code)
            }.padding(.top, 12)
        } label: {
            Label("Competência e código do serviço", systemImage: "calendar")
                .font(NotaType.action).foregroundStyle(Color.action)
                .frame(minHeight: 44)
        }
        .font(NotaType.detail).foregroundStyle(Color.navy)
        Text("Por padrão, a competência é hoje e o código segue o cadastro do emissor.").font(NotaType.hint).foregroundStyle(Color.supporting)
    }

    private func errorText(_ message: String) -> some View {
        Label(message, systemImage: "exclamationmark.circle").font(NotaType.hint).foregroundStyle(Color.issue)
    }

    private func submit() {
        attempted = true
        let input = ServiceInput(service: service, amount: amount)
        if let message = input.serviceError ?? input.amountError {
            UIAccessibility.post(notification: .announcement, argument: message)
        }
        if input.serviceError != nil { focus = .service }
        else if input.amountError != nil { focus = .amount }
        else {
            focus = nil
            model.notebook.review(issuerId: issuer, customerId: customer, service: service, amount: amount,
                                  newName: newName, newDocument: newDocument, competence: competence, serviceCode: serviceCode)
        }
    }

    @ViewBuilder private func review(_ draft: Draft) -> some View {
        AmountBanner(amount: draft.amount, caption: "Valor do serviço")
        DetailGroup {
            InvoiceField(label: "Emissor", value: draft.issuer.name)
            if state.connected { InvoiceField(label: "Documento", value: draft.issuer.taxId) }
            Divider()
            InvoiceField(label: "Tomador", value: draft.customer?.name ?? "Sem tomador")
            if state.connected, let customer = draft.customer {
                InvoiceField(label: "CPF ou CNPJ", value: customer.taxId)
            }
            Divider()
            InvoiceField(label: "Serviço", value: draft.service)
            InvoiceField(label: "Competência", value: draft.date)
            if !draft.serviceCode.isEmpty { InvoiceField(label: "Código", value: draft.serviceCode) }
        }
        if !state.warnings.isEmpty {
            Label(state.warnings, systemImage: "exclamationmark.triangle").foregroundStyle(Color.navy)
        }
        Label(state.issueHint, systemImage: "info.circle")
            .font(NotaType.detail).foregroundStyle(Color.supporting)
    }
}
