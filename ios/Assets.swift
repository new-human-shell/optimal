import Foundation
import WebKit
import UniformTypeIdentifiers

final class StudioAssets: NSObject, WKURLSchemeHandler {
    private let page: Data?
    private let host: String
    init(page: String? = nil, host: String = "studio") { self.page = page.map { Data($0.utf8) }; self.host = host }
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let name = url.lastPathComponent, data: Data, mime: String
        if let page = page, url.host == host, url.path == "/index.html" {
            data = page; mime = "text/html"
        } else if page == nil, url.host == "studio", url.path == "/" + name,
                  let file = Bundle.main.url(forResource: name, withExtension: nil, subdirectory: "assets"),
                  let bytes = try? Data(contentsOf: file) {
            data = bytes
            switch file.pathExtension {
            case "js": mime = "text/javascript"
            case "css": mime = "text/css"
            case "html": mime = "text/html"
            default: mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            }
        } else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: mime.hasPrefix("text/") ? "utf-8" : nil))
        task.didReceive(data); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
