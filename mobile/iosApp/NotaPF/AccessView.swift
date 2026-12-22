import SwiftUI
import NotaPFKit

final class AttemptFiles: AttemptStore {
    private func path(_ slot: String) throws -> URL {
        guard slot.allSatisfy({ $0.isLetter || $0.isNumber || $0 == "-" }) else { throw CocoaError(.fileWriteInvalidFileName) }
        var directory = URL.applicationSupportDirectory.appending(path: "Envios", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var settings = URLResourceValues()
        settings.isExcludedFromBackup = true
        try directory.setResourceValues(settings)
        return directory.appending(path: slot)
    }

    func read(slot: String) -> String? {
        do { return try String(contentsOf: path(slot), encoding: .utf8) }
        catch CocoaError.fileReadNoSuchFile { return nil }
        catch { return "" }
    }

    func save(slot: String, reference: String?) -> Bool {
        do {
            let url = try path(slot)
            if let reference {
                try Data(reference.utf8).write(to: url, options: [.atomic, .completeFileProtection])
            } else { try FileManager.default.removeItem(at: url) }
            return true
        } catch { return false }
    }
}

struct AccessView: View {
    @EnvironmentObject var model: AppModel
    @State private var email = ""
    @State private var code = ""
    @State private var token = ""
    @State private var useKey = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Image(uiImage: UIImage(named: "wordmark.png") ?? UIImage())
                    .resizable().scaledToFit().frame(width: 125).padding(8)
                    .background(.white, in: RoundedRectangle(cornerRadius: 12)).accessibilityLabel("NotaPF")
                AmountBanner(amount: "Sua NFS-e", caption: "Emissão e consulta")
                if let challenge = model.state.challenge {
                    Text("Confira seu e-mail").font(.title.bold())
                    Text("Digite os seis números enviados para \(challenge.email).").foregroundStyle(Color.supporting)
                    TextField("Código de acesso", text: $code)
                        .textContentType(.oneTimeCode).keyboardType(.numberPad)
                        .padding(16).entryBorder()
                    IssueButton(text: "Entrar", symbol: "arrow.right") {
                        model.notebook.verify(code: code)
                    }.disabled(code.count != 6)
                    TimelineView(.periodic(from: .now, by: 1)) { _ in
                        let seconds = challenge.secondsToResend()
                        Button(seconds > 0 ? "Reenviar em \(seconds) s" : "Reenviar código") {
                            code = ""
                            model.notebook.requestCode(email: challenge.email)
                        }.disabled(seconds > 0).frame(minHeight: 44)
                    }
                    Button("Alterar e-mail") { code = ""; model.notebook.resetCode() }.frame(minHeight: 44)
                } else {
                    Text("Acesse sua conta").font(.title.bold())
                    if useKey {
                        SecureField("Chave da API", text: $token).textInputAutocapitalization(.never)
                            .autocorrectionDisabled().padding(16).entryBorder()
                        Text("A chave define o ambiente. Ela precisa de acesso a empresas e notas e fica apenas na memória desta sessão.")
                            .font(.subheadline).foregroundStyle(Color.supporting)
                        Link("Painel → Chaves de API", destination: URL(string: "https://emissa.kodenk.com.br/pt/app/api-keys")!)
                        IssueButton(text: "Conectar", symbol: "key") { model.notebook.connect(key: token) }
                            .disabled(token.isEmpty)
                    } else {
                        Text("Receba um código por e-mail. O acesso começa no ambiente de teste.")
                            .foregroundStyle(Color.supporting)
                        TextField("Seu e-mail", text: $email).textContentType(.emailAddress).keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never).autocorrectionDisabled().padding(16).entryBorder()
                        IssueButton(text: "Receber código", symbol: "envelope") {
                            model.notebook.requestCode(email: email)
                        }.disabled(email.isEmpty)
                    }
                    VStack(spacing: 4) {
                        Button(useKey ? "Entrar com e-mail" : "Usar chave da API") {
                            token = ""
                            useKey.toggle()
                        }.frame(minHeight: 44)
                        Button("Explorar demonstração") { model.notebook.demo() }.frame(minHeight: 44)
                    }.frame(maxWidth: .infinity)
                }
                if model.state.busy { ProgressView().frame(maxWidth: .infinity) }
            }.padding(22)
        }.scrollDismissesKeyboard(.interactively).disabled(model.state.busy).foregroundStyle(Color.navy)
    }
}
