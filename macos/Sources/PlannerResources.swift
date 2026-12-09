import UniformTypeIdentifiers
import WebKit

final class PlannerResources: NSObject, WKURLSchemeHandler {
    static let scheme = "open-planner"
    static let entry = URL(string: "open-planner://app/index.html")!

    static func contains(_ url: URL) -> Bool {
        url.scheme == scheme && url.host == entry.host && url.port == nil
    }

    private let root = Bundle.main.resourceURL!.appendingPathComponent("Planner", isDirectory: true)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard task.request.httpMethod == "GET", let url = task.request.url, Self.contains(url) else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }

        let file = root.appendingPathComponent(url.path).standardizedFileURL.resolvingSymlinksInPath()
        guard file.path.hasPrefix(root.resolvingSymlinksInPath().path + "/"),
              let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }

        let mime: String
        switch file.pathExtension {
        case "js": mime = "text/javascript"
        case "css": mime = "text/css"
        case "woff2": mime = "font/woff2"
        case "woff": mime = "font/woff"
        default: mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        }
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: [
            "Content-Type": mime,
            "Access-Control-Allow-Origin": "*",
            "Content-Security-Policy": "script-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'",
        ])!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
