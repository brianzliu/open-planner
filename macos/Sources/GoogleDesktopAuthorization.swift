import AppKit
import CryptoKit
import Network
import Security

private struct AuthorizationError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

@MainActor
final class GoogleDesktopAuthorization {
    private static let scopes = ["https://www.googleapis.com/auth/calendar.calendarlist.readonly",
                                 "https://www.googleapis.com/auth/calendar.events"]
    private let session = URLSession(configuration: .ephemeral)
    private var callback: GoogleCallback?
    private var connecting = false

    func connect(clientID: String, enteredSecret: String?) async throws -> String {
        try Task.checkCancellation()
        guard !connecting else { throw AuthorizationError("Google sign-in is already open.") }
        connecting = true
        defer { connecting = false; callback = nil }

        let key: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                  kSecAttrService as String: "com.brianzliu.open-planner.google-calendar",
                                  kSecAttrAccount as String: clientID]
        guard let secret = enteredSecret ?? storedSecret(key), !secret.isEmpty else {
            throw AuthorizationError("Enter the client secret from your Google desktop OAuth client.")
        }

        let verifier = try randomToken()
        let state = try randomToken()
        let challenge = base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
        let receiver = try GoogleCallback(state: state)
        callback = receiver
        let (code, redirect) = try await receiver.authorize { redirect in
            var url = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
            url.queryItems = [
                URLQueryItem(name: "client_id", value: clientID),
                URLQueryItem(name: "redirect_uri", value: redirect),
                URLQueryItem(name: "response_type", value: "code"),
                URLQueryItem(name: "scope", value: Self.scopes.joined(separator: " ")),
                URLQueryItem(name: "state", value: state),
                URLQueryItem(name: "code_challenge", value: challenge),
                URLQueryItem(name: "code_challenge_method", value: "S256"),
                URLQueryItem(name: "prompt", value: "select_account"),
            ]
            return NSWorkspace.shared.open(url.url!)
        }

        struct Token: Decodable {
            let access_token: String
            let expires_in: Int
            let scope: String
        }

        let data = try await post("token", fields: ["client_id": clientID, "client_secret": secret, "code": code,
                                                     "code_verifier": verifier, "grant_type": "authorization_code",
                                                     "redirect_uri": redirect])
        guard let token = try? JSONDecoder().decode(Token.self, from: data), token.expires_in > 0 else {
            throw AuthorizationError("Google returned an unreadable calendar session. Try connecting again.")
        }
        guard Set(Self.scopes).isSubset(of: Set(token.scope.split(separator: " ").map(String.init))) else {
            throw AuthorizationError("Grant access to the calendar list and events to connect.")
        }
        if enteredSecret != nil { saveSecret(secret, key: key) }
        return token.access_token
    }

    func cancel() { callback?.cancel() }

    func revoke(_ token: String) async throws {
        _ = try await post("revoke", fields: ["token": token])
    }

    private func post(_ endpoint: String, fields: [String: String]) async throws -> Data {
        var body = URLComponents()
        body.queryItems = fields.map { URLQueryItem(name: $0.key, value: $0.value) }
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/\(endpoint)")!)
        request.httpMethod = "POST"
        request.timeoutInterval = 30
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data(body.percentEncodedQuery!.replacingOccurrences(of: "+", with: "%2B").utf8)
        let (data, response) = try await session.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            let message = endpoint == "token"
                ? "Google could not complete sign-in. Check your desktop client ID and secret, then try again."
                : "Google could not revoke calendar access."
            throw AuthorizationError(message)
        }
        return data
    }

    private func storedSecret(_ key: [String: Any]) -> String? {
        var query = key
        query[kSecReturnData as String] = true
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func saveSecret(_ secret: String, key: [String: Any]) {
        let value = [kSecValueData as String: Data(secret.utf8)]
        let status = SecItemUpdate(key as CFDictionary, value as CFDictionary)
        if status == errSecItemNotFound {
            SecItemAdd(key.merging(value) { _, new in new } as CFDictionary, nil)
        }
    }

    private func randomToken() throws -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            throw AuthorizationError("Open Planner could not start Google sign-in. Try again.")
        }
        return base64URL(Data(bytes))
    }

    private func base64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

@MainActor
private final class GoogleCallback {
    private let listener: NWListener
    private let state: String
    private var continuation: CheckedContinuation<(String, String), Error>?
    private var connections: [NWConnection] = []

    init(state: String) throws {
        self.state = state
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        listener = try NWListener(using: parameters)
    }

    func authorize(open: @escaping (String) -> Bool) async throws -> (String, String) {
        try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            listener.stateUpdateHandler = { [weak self] status in
                MainActor.assumeIsolated {
                    guard let self else { return }
                    switch status {
                    case .ready:
                        guard let port = self.listener.port else {
                            self.complete(.failure(AuthorizationError("Open Planner could not start Google sign-in.")))
                            return
                        }
                        if !open("http://127.0.0.1:\(port.rawValue)/oauth2callback") {
                            self.complete(.failure(AuthorizationError("The default browser could not open.")))
                        }
                    case .failed:
                        self.complete(.failure(AuthorizationError("Open Planner could not receive the Google sign-in response.")))
                    default: break
                    }
                }
            }
            listener.newConnectionHandler = { [weak self] connection in
                MainActor.assumeIsolated {
                    guard let self, self.connections.count < 8 else { connection.cancel(); return }
                    self.connections.append(connection)
                    connection.start(queue: .main)
                    self.read(connection, Data())
                    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in self?.close(connection) }
                }
            }
            listener.start(queue: .main)
            DispatchQueue.main.asyncAfter(deadline: .now() + 180) { [weak self] in
                self?.complete(.failure(AuthorizationError("Google sign-in timed out. Try connecting again.")))
            }
        }
    }

    func cancel() { complete(.failure(CancellationError())) }

    private func read(_ connection: NWConnection, _ buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 4096) { [weak self] data, _, finished, error in
            MainActor.assumeIsolated {
                guard let self else { return }
                let request = buffer + (data ?? Data())
                guard request.count <= 8192, error == nil else { self.close(connection); return }
                if request.range(of: Data("\r\n\r\n".utf8)) != nil {
                    self.respond(to: request, on: connection)
                } else if finished {
                    self.close(connection)
                } else {
                    self.read(connection, request)
                }
            }
        }
    }

    private func respond(to bytes: Data, on connection: NWConnection) {
        guard let port = listener.port else { close(connection); return }
        let lines = String(decoding: bytes, as: UTF8.self).components(separatedBy: "\r\n")
        let request = lines[0].split(separator: " ")
        let host = "127.0.0.1:\(port.rawValue)"
        var result: Result<(String, String), Error>?
        if continuation != nil, request.count == 3, request[0] == "GET", request[1].hasPrefix("/oauth2callback?"),
           lines.contains(where: { $0.lowercased() == "host: \(host)" }),
           let params = URLComponents(string: "http://\(host)\(request[1])")?.queryItems,
           params.first(where: { $0.name == "state" })?.value == state {
            if let code = params.first(where: { $0.name == "code" })?.value, !code.isEmpty {
                result = .success((code, "http://\(host)/oauth2callback"))
            } else {
                result = .failure(AuthorizationError("Google Calendar authorization did not complete."))
            }
        }

        let status = result == nil ? "400 Bad Request" : "200 OK"
        let body = result == nil ? "Invalid Open Planner sign-in callback." : "Return to Open Planner to finish connecting. You can close this tab."
        let response = "HTTP/1.1 \(status)\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: \(body.utf8.count)\r\nConnection: close\r\n\r\n\(body)"
        connection.send(content: Data(response.utf8), completion: .contentProcessed { [weak self] _ in
            MainActor.assumeIsolated { self?.close(connection) }
        })
        if let result {
            connections.removeAll { $0 === connection }
            complete(result)
        }
    }

    private func close(_ connection: NWConnection) {
        connections.removeAll { $0 === connection }
        connection.cancel()
    }

    private func complete(_ result: Result<(String, String), Error>) {
        guard let continuation else { return }
        self.continuation = nil
        listener.cancel()
        for connection in connections { connection.cancel() }
        connections.removeAll()
        continuation.resume(with: result)
    }
}
