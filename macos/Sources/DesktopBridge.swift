import AppKit
import UserNotifications
import WebKit

@MainActor
final class DesktopBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var window: NSWindow?
    private let google = GoogleDesktopAuthorization()
    private var googleTask: Task<Void, Never>?

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url,
              PlannerResources.contains(url), let body = message.body as? [String: Any],
              let command = body["command"] as? String else {
            replyHandler(nil, "Open Planner could not handle this request.")
            return
        }

        switch command {
        case "saveFile":
            guard let name = body["name"] as? String, let contents = body["contents"] as? String else {
                replyHandler(nil, "Open Planner could not prepare the export.")
                return
            }
            saveFile(name: name, contents: contents, reply: replyHandler)
        case "notificationPermission", "requestNotifications", "notify":
            Task { await handleNotification(command, body: body, reply: replyHandler) }
        case "connectGoogle":
            guard let clientID = body["clientId"] as? String, clientID.hasSuffix(".apps.googleusercontent.com") else {
                replyHandler(nil, "Enter the client ID from your Google desktop OAuth client.")
                return
            }
            guard googleTask == nil else { replyHandler(nil, "Google sign-in is already open."); return }
            googleTask = Task {
                defer { googleTask = nil }
                do {
                    let token = try await google.connect(clientID: clientID, enteredSecret: body["clientSecret"] as? String)
                    replyHandler(Task.isCancelled ? "" : token, nil)
                } catch {
                    if Task.isCancelled { replyHandler("", nil) }
                    else { replyHandler(nil, error.localizedDescription) }
                }
            }
        case "cancelGoogle":
            googleTask?.cancel()
            google.cancel()
            replyHandler(true, nil)
        case "disconnectGoogle":
            guard let token = body["token"] as? String else { replyHandler(nil, "Missing Google session."); return }
            Task {
                do { try await google.revoke(token); replyHandler(true, nil) }
                catch { replyHandler(nil, error.localizedDescription) }
            }
        default:
            replyHandler(nil, "Open Planner does not recognize this request.")
        }
    }

    private func saveFile(name: String, contents: String, reply: @escaping (Any?, String?) -> Void) {
        guard let window else { reply(nil, "Open the planner window to save your export."); return }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (name as NSString).lastPathComponent
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { reply(false, nil); return }
            do {
                try Data(contents.utf8).write(to: url, options: .atomic)
                reply(true, nil)
            } catch {
                let alert = NSAlert(error: error)
                alert.beginSheetModal(for: window)
                reply(false, nil)
            }
        }
    }

    private func handleNotification(_ command: String, body: [String: Any], reply: (Any?, String?) -> Void) async {
        let center = UNUserNotificationCenter.current()
        do {
            switch command {
            case "notificationPermission":
                let status = await center.notificationSettings().authorizationStatus
                let granted = status == .authorized || status == .provisional
                reply(granted ? "granted" : status == .notDetermined ? "default" : "denied", nil)
            case "requestNotifications":
                let status = await center.notificationSettings().authorizationStatus
                if status == .notDetermined { _ = try await center.requestAuthorization(options: [.alert, .sound]) }
                reply(true, nil)
            default:
                guard let title = body["title"] as? String, let text = body["body"] as? String else {
                    reply(nil, "Open Planner could not prepare the notification.")
                    return
                }
                let content = UNMutableNotificationContent()
                content.title = title
                content.body = text
                let request = UNNotificationRequest(identifier: body["tag"] as? String ?? UUID().uuidString,
                                                    content: content, trigger: nil)
                try await center.add(request)
                reply(true, nil)
            }
        } catch {
            reply(nil, "macOS could not deliver the notification.")
        }
    }
}
