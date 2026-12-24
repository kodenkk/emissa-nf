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

// Semantic SwiftUI styles keep Dynamic Type. Android mirrors these roles in NotaStyle.kt.
enum NotaType {
    static let amount = Font.largeTitle.bold().monospacedDigit()
    static let heading = Font.title.bold()
    static let section = Font.title2.bold()
    static let emphasis = Font.headline
    static let action = Font.subheadline.weight(.semibold)
    static let detail = Font.subheadline
    static let label = Font.subheadline.bold()
    static let rowAmount = label.monospacedDigit()
    static let hint = Font.footnote
    static let caption = Font.caption
    static let eyebrow = Font.caption2.bold()
}

enum NotaSpace {
    static let page: CGFloat = 20
    static let section: CGFloat = 20
    static let card: CGFloat = 18
    static let group: CGFloat = 16
    static let row: CGFloat = 12
    static let field: CGFloat = 8
    static let primary: CGFloat = 54
}

extension Color {
    static let brand = Color(red: 12/255, green: 80/255, blue: 197/255)
    static let paper = adaptive(light: 0xFFFFFF, dark: 0x09162B)
    static let navy = adaptive(light: 0x071D41, dark: 0xF1F6FF)
    static let supporting = adaptive(light: 0x455468, dark: 0xB8C8DF)
    static let action = adaptive(light: 0x0C50C5, dark: 0xAACBFF)
    static let wash = adaptive(light: 0xEEF4FD, dark: 0x152845)

    private static func adaptive(light: Int, dark: Int) -> Color {
        Color(uiColor: UIColor { traits in
            let rgb = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
                           blue: CGFloat(rgb & 255) / 255, alpha: 1)
        })
    }
}

private struct NotaPrimaryStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(NotaType.emphasis).multilineTextAlignment(.center)
            .foregroundStyle(enabled ? Color.white : Color.supporting)
            .padding(.horizontal, 16).padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: NotaSpace.primary)
            .background(enabled ? Color.brand : Color.wash, in: RoundedRectangle(cornerRadius: 17))
            .contentShape(Rectangle())
            .opacity(configuration.isPressed ? 0.8 : 1)
    }
}

struct InvoiceField: View {
    let label: String
    let value: String
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) :
            AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: NotaSpace.row))
        layout {
            Text(label).foregroundStyle(Color.supporting).layoutPriority(1)
            if !size.isAccessibilitySize { Spacer(minLength: 0) }
            Text(value).fontWeight(.semibold).foregroundStyle(Color.navy)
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
        }
        .buttonStyle(NotaPrimaryStyle())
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
    init() {
        // Preserve the native navigation, search and selection interactions.
        let titles: [NSAttributedString.Key: Any] = [.foregroundColor: UIColor(Color.navy)]
        UINavigationBar.appearance().largeTitleTextAttributes = titles
        UINavigationBar.appearance().titleTextAttributes = titles
        let search = UISearchTextField.appearance(whenContainedInInstancesOf: [UISearchBar.self])
        search.backgroundColor = UIColor(Color.wash)
        search.textColor = UIColor(Color.navy)
        let magnifier = UIImage(systemName: "magnifyingglass")?.withTintColor(UIColor(Color.action), renderingMode: .alwaysOriginal)
        UISearchBar.appearance().setImage(magnifier, for: .search, state: .normal)
        let filter = UISegmentedControl.appearance()
        filter.backgroundColor = UIColor(Color.wash)
        filter.selectedSegmentTintColor = UIColor(Color.brand)
        filter.setTitleTextAttributes([.foregroundColor: UIColor.white], for: .selected)
        filter.setTitleTextAttributes([.foregroundColor: UIColor(Color.navy)], for: .normal)
    }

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
            .sheet(item: $model.composer, onDismiss: { model.notebook.finish() }) { composer in
                IssueView(initialCustomer: composer.customer)
                    .modifier(ErrorNotice(inComposer: true))
            }
            .modifier(ErrorNotice())
            .tint(.action)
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
                NavigationStack { HomeView().background(Color.paper) }
                    .tabItem { Label("Início", systemImage: "house") }.tag(0)
                NavigationStack { NotesView() }
                    .tabItem { Label("Notas", systemImage: "doc.text") }.tag(1)
                NavigationStack { ClientsView() }
                    .tabItem { Label("Clientes", systemImage: "person.2") }.tag(2)
                NavigationStack { ProfileView().background(Color.paper) }
                    .tabItem { Label("Perfil", systemImage: "person.crop.circle") }.tag(3)
            }
    }
}
