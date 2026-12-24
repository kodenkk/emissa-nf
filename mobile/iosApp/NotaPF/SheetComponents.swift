import SwiftUI

extension Color {
    static let edge = Color.action.opacity(0.16)
    static let issue = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(red: 1, green: 0.61, blue: 0.58, alpha: 1) :
            UIColor(red: 0.72, green: 0.12, blue: 0.16, alpha: 1)
    })
}

extension View {
    func notaSheet() -> some View {
        self.presentationCornerRadius(32)
            .presentationBackground(Color.paper)
            .presentationDragIndicator(.visible)
            .tint(.action)
    }

    func entryBorder(active: Bool = false, invalid: Bool = false) -> some View {
        let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)
        return self.background(Color.paper, in: shape)
            .overlay(shape.strokeBorder(invalid ? Color.issue : active ? Color.action : Color.edge,
                                        lineWidth: active || invalid ? 1.7 : 1))
    }
}

struct SheetHeading: View {
    let title: String
    let caption: String
    var editing = false
    let action: () -> Void

    var body: some View {
        HStack(alignment: .center, spacing: NotaSpace.row) {
            VStack(alignment: .leading, spacing: 5) {
                Text(caption.uppercased()).tracking(1.3).font(NotaType.eyebrow).foregroundStyle(Color.action)
                Text(title).font(NotaType.heading).foregroundStyle(Color.navy).accessibilityAddTraits(.isHeader)
            }
            Spacer(minLength: 0)
            Button(action: action) {
                if editing {
                    Label("Editar", systemImage: "pencil").font(NotaType.label)
                        .padding(.horizontal, 14).frame(minHeight: 44)
                        .background(Color.wash, in: Capsule())
                } else {
                    Image(systemName: "xmark").font(NotaType.emphasis)
                        .frame(width: 44, height: 44).background(Color.wash, in: Circle())
                        .accessibilityLabel("Fechar")
                }
            }.buttonStyle(.plain).foregroundStyle(Color.action)
        }
    }
}

struct SheetChoice: Identifiable {
    let id: String
    let title: String
    var detail: String = ""
}

struct ChoiceSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var size
    @State private var search = ""
    let title: String
    let caption: String
    let options: [SheetChoice]
    let selection: String
    let select: (String) -> Void

    var body: some View {
        let matches = options.filter {
            search.isEmpty || $0.title.localizedCaseInsensitiveContains(search) || $0.detail.localizedCaseInsensitiveContains(search)
        }
        VStack(alignment: .leading, spacing: NotaSpace.group) {
            SheetHeading(title: title, caption: caption) { dismiss() }
            if options.count > 6 {
                HStack {
                    Image(systemName: "magnifyingglass").foregroundStyle(Color.action)
                    TextField("Buscar", text: $search).autocorrectionDisabled()
                }.padding(14).background(Color.wash, in: RoundedRectangle(cornerRadius: 16))
            }
            ScrollView {
                LazyVStack(spacing: 4) {
                    if matches.isEmpty {
                        NotaEmpty(title: "Nenhum resultado", symbol: "magnifyingglass", reset: { search = "" })
                    }
                    ForEach(matches) { option in
                        let active = option.id == selection
                        Button {
                            select(option.id)
                            dismiss()
                        } label: {
                            HStack(spacing: NotaSpace.row) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(option.title).font(NotaType.emphasis)
                                        .foregroundStyle(active ? Color.action : Color.navy)
                                    if !option.detail.isEmpty {
                                        Text(option.detail).font(NotaType.detail).foregroundStyle(Color.supporting)
                                    }
                                }
                                Spacer()
                                Image(systemName: active ? "checkmark.circle.fill" : "circle")
                                    .font(.title3).foregroundStyle(active ? Color.action : Color.supporting.opacity(0.55))
                                    .accessibilityHidden(true)
                            }
                            .padding(.horizontal, 16).padding(.vertical, 13).frame(minHeight: 56)
                            .background(active ? Color.wash : .clear, in: RoundedRectangle(cornerRadius: 16))
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).multilineTextAlignment(.leading)
                        .accessibilityAddTraits(active ? .isSelected : [])
                    }
                }
            }.scrollDismissesKeyboard(.interactively)
        }
        .padding(.horizontal, NotaSpace.page).padding(.top, 28)
        .presentationDetents(size.isAccessibilitySize || options.count > 6 ? [.large] :
            [.height(CGFloat(112 + options.count * (options.contains { !$0.detail.isEmpty } ? 76 : 60))), .large])
        .notaSheet()
    }
}

struct AmountBanner: View {
    let amount: String
    let caption: String
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(caption).font(.subheadline.weight(.medium))
            Text(amount).font(NotaType.amount)
                .lineLimit(size.isAccessibilitySize ? nil : 1).minimumScaleFactor(0.58)
        }
        .padding(NotaSpace.page).padding(.trailing, size.isAccessibilitySize ? 0 : 77)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(.white)
        .background(alignment: .trailing) {
            if !size.isAccessibilitySize {
                Image(uiImage: UIImage(named: "receipt.png") ?? UIImage()).resizable().scaledToFit().frame(width: 106)
                    .rotationEffect(.degrees(-13)).offset(x: 8, y: 3).accessibilityHidden(true)
            }
        }
        .background(LinearGradient(colors: [.brand, Color(red: 0.035, green: 0.225, blue: 0.61), .brand],
                                   startPoint: .topTrailing, endPoint: .bottomLeading))
        .clipShape(RoundedRectangle(cornerRadius: 22))
    }
}

struct DetailGroup<Content: View>: View {
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: NotaSpace.group, content: content)
            .font(NotaType.detail)
            .foregroundStyle(Color.navy)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(NotaSpace.card).entryBorder()
    }
}

struct NotaEmpty: View {
    let title: String
    let symbol: String
    var reset: (() -> Void)? = nil

    var body: some View {
        VStack(spacing: NotaSpace.row) {
            Image(systemName: symbol).font(.title2).foregroundStyle(Color.action)
                .frame(width: 56, height: 56).background(Color.wash, in: Circle()).accessibilityHidden(true)
            Text(title).font(NotaType.emphasis).foregroundStyle(Color.navy)
            if let reset {
                Button("Limpar filtros", action: reset)
                    .font(NotaType.label).buttonStyle(.bordered).buttonBorderShape(.capsule)
                    .controlSize(.large).tint(.action)
            }
        }
        .multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.vertical, 18)
    }
}

struct EntryField<Content: View>: View {
    let label: String
    let icon: String
    @ViewBuilder let content: () -> Content
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: NotaSpace.field) {
            Text(label).font(NotaType.label).foregroundStyle(Color.navy).accessibilityHidden(true)
            HStack(spacing: NotaSpace.row) {
                Image(systemName: icon).foregroundStyle(Color.action).accessibilityHidden(true)
                content().focused($focused).accessibilityLabel(label).foregroundStyle(Color.navy)
            }
            .padding(16).entryBorder(active: focused)
        }
    }
}
