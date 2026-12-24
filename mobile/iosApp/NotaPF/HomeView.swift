import SwiftUI
import NotaPFKit

struct HomeView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dynamicTypeSize) private var size
    @State private var month = ""

    var body: some View {
        let state = model.state
        let ledger = state.ledger
        let summaries = ledger.summaries()
        let summary = summaries.first { $0.month == month } ?? summaries[0]
        ScrollView {
            VStack(alignment: .leading, spacing: NotaSpace.group) {
                let header = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout())
                header {
                    Image(uiImage: UIImage(named: "wordmark.png") ?? UIImage()).resizable().scaledToFit().frame(width: 118, height: 26)
                        .padding(8).background(.white, in: RoundedRectangle(cornerRadius: 10))
                        .padding(.leading, -8).accessibilityLabel("NotaPF")
                    if !size.isAccessibilitySize { Spacer() }
                    if state.busy { ProgressView() }
                    Button { model.tab = 3 } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "person.crop.circle")
                            Text(state.environment)
                        }
                        .font(.subheadline.weight(.medium)).padding(.vertical, 9).padding(.horizontal, 12)
                        .background(Color.wash, in: Capsule())
                        .frame(minHeight: 44).contentShape(Rectangle())
                    }
                }
                SummaryCard(selected: summary, choices: summaries, month: $month)
                if let issuer = state.pendingIssuer {
                    Button("Conferir envio pendente de \(issuer.name)") { model.notebook.checkPending() }
                        .frame(minHeight: 44).disabled(state.busy)
                }
                if ledger.issuers.isEmpty {
                    Link("Cadastrar emissor no painel", destination: URL(string: "https://emissa.kodenk.com.br/pt/app/companies")!)
                        .frame(minHeight: 44)
                } else if state.canIssue {
                    IssueButton(text: "Emitir NFS-e") { model.start() }.disabled(!state.canStart)
                } else { Text("Acesso de consulta").foregroundStyle(Color.supporting) }
                let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout()) : AnyLayout(HStackLayout(spacing: NotaSpace.row))
                layout {
                    shortcut("Clientes", "person.2", ledger.customers.count) { model.tab = 2 }
                    shortcut("Pendentes", "clock", ledger.invoices.filter(\.processing).count) { model.showNotes("Pendentes") }
                }
                let section = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline))
                section {
                    Text(month.isEmpty || month == summaries.first?.month ? "Notas recentes" : "Recentes · todos os meses").font(NotaType.section).foregroundStyle(Color.navy)
                    if !size.isAccessibilitySize { Spacer() }
                    Button { model.showNotes("Todas") } label: {
                        Text("Ver todas").font(NotaType.action)
                            .frame(minHeight: 44).contentShape(Rectangle())
                    }
                }
                .padding(.bottom, -12)
                if ledger.invoices.isEmpty {
                    NotaEmpty(title: "Nenhuma nota emitida", symbol: "doc.text")
                } else {
                    VStack(spacing: 0) {
                        ForEach(ledger.invoices.prefix(5), id: \.id) { note in
                            NavigationLink { InvoiceView(id: note.id) } label: { NoteRow(note: note) }
                                .buttonStyle(.plain)
                            Divider().padding(.leading, size.isAccessibilitySize ? 0 : 52)
                        }
                    }
                }
            }
            .padding(.horizontal, NotaSpace.page).padding(.vertical, 10)
        }
        .refreshable { model.notebook.refresh() }
        .navigationBarTitleDisplayMode(.inline)
    }

    private func shortcut(_ label: String, _ symbol: String, _ count: Int, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: NotaSpace.field) {
                HStack {
                    Image(systemName: symbol).foregroundStyle(Color.action).font(.title3)
                    Spacer()
                    Image(systemName: "chevron.right").font(.caption.weight(.bold)).foregroundStyle(.secondary)
                }
                HStack(alignment: .firstTextBaseline) {
                    Text(label).font(NotaType.action)
                    Spacer()
                    Text("\(count)").font(NotaType.emphasis)
                }.foregroundStyle(Color.navy)
            }
            .padding(16).background(Color.wash, in: RoundedRectangle(cornerRadius: 18))
        }.buttonStyle(.plain)
    }
}

private struct SummaryCard: View {
    let selected: Summary
    let choices: [Summary]
    @Binding var month: String
    @State private var choosing = false
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button { choosing = true } label: {
                HStack(spacing: 6) {
                    Text(selected.month)
                    Image(systemName: "chevron.down").font(.caption.bold())
                }.font(NotaType.action)
                    .frame(minHeight: 44).contentShape(Rectangle())
            }
            .padding(.vertical, -8)
            .sheet(isPresented: $choosing) {
                ChoiceSheet(title: "Mês de referência", caption: "Total emitido",
                            options: choices.map {
                                SheetChoice(id: $0.month, title: $0.month, detail: "\($0.amount) · \($0.countLabel)")
                            }, selection: selected.month) { month = $0 }
            }
            VStack(alignment: .leading, spacing: 3) {
                Text("Total emitido").font(NotaType.detail).foregroundStyle(.white.opacity(0.9))
                Text(selected.amount).font(NotaType.amount).minimumScaleFactor(0.6)
                    .lineLimit(size.isAccessibilitySize ? nil : 1)
            }
            Label(selected.countLabel, systemImage: "checkmark.circle.fill")
                .font(.footnote.bold()).padding(.vertical, 7).padding(.horizontal, 10)
                .background(.white.opacity(0.18), in: Capsule())
        }
        .padding(NotaSpace.page).padding(.trailing, size.isAccessibilitySize ? 0 : 83)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(.white)
        .background(alignment: .trailing) {
            if !size.isAccessibilitySize {
                Image(uiImage: UIImage(named: "receipt.png") ?? UIImage()).resizable().scaledToFit().frame(width: 153)
                    .rotationEffect(.degrees(-11)).offset(x: 31, y: 3).accessibilityHidden(true)
            }
        }
        .background(LinearGradient(colors: [Color.brand, Color(red: 0.04, green: 0.24, blue: 0.63), Color.brand],
                                   startPoint: .topTrailing, endPoint: .bottomLeading))
        .clipShape(RoundedRectangle(cornerRadius: 24))
    }
}
