import SwiftUI
import NotaPFKit

@MainActor
final class AppModel: ObservableObject {
    let notebook = Notebook(attempts: AttemptFiles())
    @Published private(set) var state: ScreenState
    @Published var tab = 0
    @Published var filter = "Todas"
    @Published var search = ""
    @Published var composer: Composer?

    init() {
        state = notebook.state
        notebook.observe { [weak self] state in self?.state = state }
    }

    func showNotes(_ status: String) {
        search = ""
        filter = status
        tab = 1
    }

    func start(customer: String = "") {
        guard state.canStart else { return }
        notebook.finish()
        composer = Composer(customer: customer)
    }

    func finish() {
        composer = nil
    }
}

struct Composer: Identifiable {
    let id = UUID()
    let customer: String
}

extension Color {
    static let brand = Color(red: 12/255, green: 80/255, blue: 197/255)
    static let paper = Color(uiColor: .systemBackground)
    static let navy = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .white : UIColor(red: 7/255, green: 29/255, blue: 65/255, alpha: 1)
    })
    static let supporting = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(white: 0.79, alpha: 1) :
            UIColor(red: 69/255, green: 84/255, blue: 104/255, alpha: 1)
    })
    static let action = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(red: 0.58, green: 0.76, blue: 1, alpha: 1) : UIColor(.brand)
    })
}

struct InvoiceField: View {
    let label: String
    let value: String
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) :
            AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
        layout {
            Text(label).layoutPriority(1)
            if !size.isAccessibilitySize { Spacer(minLength: 0) }
            Text(value).foregroundStyle(Color.supporting)
                .multilineTextAlignment(size.isAccessibilitySize ? .leading : .trailing)
                .fixedSize(horizontal: false, vertical: true)
        }.accessibilityElement(children: .combine)
    }
}

struct IssueButton: View {
    let text: String
    var symbol = "doc.badge.plus"
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Label(text, systemImage: symbol)
                .font(.headline).foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 40)
        }
        .buttonStyle(.borderedProminent)
        .buttonBorderShape(.roundedRectangle(radius: 16))
        .tint(.brand)
    }
}

struct ErrorNotice: ViewModifier {
    var inComposer = false
    @EnvironmentObject var model: AppModel
    func body(content: Content) -> some View {
        content.alert("NotaPF", isPresented: Binding(
            get: { model.state.error != nil && (model.composer != nil) == inComposer },
            set: { if !$0 { model.notebook.dismissError() } }
        )) {
            Button("OK", role: .cancel) {}
        } message: { Text(model.state.error ?? "") }
    }
}

@main
struct NotaPFApp: App {
    @StateObject private var model = AppModel()
    var body: some Scene {
        WindowGroup {
            Group {
                if model.state.signedOut { AccessView() }
                else { tabs.id(model.state.tenant + model.state.environment) }
            }
            .onChange(of: model.state.signedOut) { _, _ in reset() }
            .onChange(of: model.state.tenant) { _, _ in reset() }
            .onChange(of: model.state.live) { _, _ in reset() }
            .onChange(of: model.state.recovered) { _, found in
                if found && model.composer == nil { model.composer = Composer(customer: "") }
            }
            .tint(.action)
            .sheet(item: $model.composer, onDismiss: { model.notebook.finish() }) { composer in
                IssueView(initialCustomer: composer.customer)
                    .modifier(ErrorNotice(inComposer: true))
            }
            .modifier(ErrorNotice())
            .environmentObject(model)
            .environment(\.locale, Locale(identifier: "pt_BR"))
        }
    }

    private func reset() {
        model.composer = nil
        model.tab = 0
        model.search = ""
        model.filter = "Todas"
    }

    private var tabs: some View {
        TabView(selection: $model.tab) {
                NavigationStack { HomeView() }
                    .tabItem { Label("Início", systemImage: "house") }.tag(0)
                NavigationStack { NotesView() }
                    .tabItem { Label("Notas", systemImage: "doc.text") }.tag(1)
                NavigationStack { ClientsView() }
                    .tabItem { Label("Clientes", systemImage: "person.2") }.tag(2)
                NavigationStack { ProfileView() }
                    .tabItem { Label("Perfil", systemImage: "person.crop.circle") }.tag(3)
            }
    }
}
