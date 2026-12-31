import UIKit
import WebKit
import MessageUI
import UniformTypeIdentifiers
import QuickLook
import CryptoKit
import CoreLocation

@main final class App: UIResponder, UIApplicationDelegate {}

final class StudioScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = Studio()
        self.window = window
        window.makeKeyAndVisible()
        openDocument(connectionOptions.urlContexts)
    }

    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
        openDocument(contexts)
    }

    private func openDocument(_ contexts: Set<UIOpenURLContext>) {
        guard let url = contexts.first(where: { $0.url.isFileURL })?.url,
              let studio = window?.rootViewController as? Studio else { return }
        studio.receive(url)
    }
}

private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var studio: Studio?
    init(_ studio: Studio) { self.studio = studio }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) { studio?.message(message) }
}

final class Studio: UIViewController, WKNavigationDelegate, WKUIDelegate, UIDocumentPickerDelegate, MFMailComposeViewControllerDelegate, QLPreviewControllerDataSource, CLLocationManagerDelegate {
    private var web: WKWebView!
    private lazy var plan = PlanBridge(appName: "Optimal", presenter: self) { [weak self] in self?.event("plan-result", $0) }
    private let home = URL(string: "optimal://studio/index.html")!
    private var draft: URL { FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Optimal/draft.b64") }
    private var spool: FileHandle?, exportURL: URL?, action = "", mime = "", count = 0
    private var saving = false, ready = false, incoming: URL?
    private var folderID = "", pattern = "", scoped: URL?, listed: [String: URL] = [:], preview: NSURL?
    private var pickerMode = "", toolID = "", location: CLLocationManager?
    private var references: [String: String] = [:]

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.969, green: 0.953, blue: 0.910, alpha: 1)
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(StudioAssets(), forURLScheme: "optimal")
        let content = c.userContentController
        content.add(WeakHandler(self), name: "optimal")
        for (name, when) in [("Bridge", WKUserScriptInjectionTime.atDocumentStart), ("Surface", .atDocumentEnd)] {
            if let url = Bundle.main.url(forResource: name, withExtension: "js"), let script = try? String(contentsOf: url) {
                content.addUserScript(WKUserScript(source: script, injectionTime: when, forMainFrameOnly: true))
            }
        }
        if let url = Bundle.main.url(forResource: "References", withExtension: "json"), let data = try? Data(contentsOf: url) {
            references = (try? JSONDecoder().decode([String: String].self, from: data)) ?? [:]
        }
        web = WKWebView(frame: .zero, configuration: c); web.navigationDelegate = self; web.uiDelegate = self
        web.isOpaque = false; web.scrollView.backgroundColor = view.backgroundColor
        web.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(web)
        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: g.topAnchor),web.bottomAnchor.constraint(equalTo: g.bottomAnchor),
                                     web.leadingAnchor.constraint(equalTo: g.leadingAnchor),web.trailingAnchor.constraint(equalTo: g.trailingAnchor)])
        web.load(URLRequest(url: home))
    }
    func webView(_ webView: WKWebView, decidePolicyFor nav: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(nav.targetFrame?.isMainFrame == true && nav.request.url == home ? .allow : .cancel)
    }
    private func trusted(_ frame: WKFrameInfo) -> Bool {
        frame.isMainFrame && frame.securityOrigin.protocol == "optimal" && frame.securityOrigin.host == "studio" && web.url == home
    }
    fileprivate func message(_ m: WKScriptMessage) {
        guard trusted(m.frameInfo), let body = m.body as? [String: Any], let op = body["op"] as? String,
              let a = body["args"] as? [String] else { return }
        switch op {
        case "plan" where a.count == 2: plan.command(a[0], payload: a[1])
        case "reference" where a.count == 1: if let target = references[a[0]], let u = URL(string: target) { UIApplication.shared.open(u) }
        case "updates": UIApplication.shared.open(URL(string: "https://ld0.org/yhwh/ios/")!)
        case "toast" where a.count == 1: notice(a[0])
        case "ready": ready = true; deliverIncoming()
        case "capability" where a.count == 2: feature(token: a[0], request: a[1])
        case "folder" where a.count == 2:
            guard presentedViewController == nil else { event("folder-result", ["id":a[0],"type":"error","message":"Finish the current picker first."]); return }
            closeFolder(); folderID = a[0]; pattern = a[1]; pickerMode = "folder"; picker([.folder], copy: false)
        case "cancelFolder" where a.first == folderID: closeFolder()
        case "openFile" where a.count == 2 && a[0] == folderID:
            if let u = listed[a[1]], presentedViewController == nil { preview = u as NSURL; let q = QLPreviewController(); q.dataSource = self; present(q, animated: true) }
        case "tool" where a.count == 4: tool(a)
        default: break
        }
    }
    func event(_ name: String, _ detail: [String: Any]) {
        web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent(name,{detail})); return true", arguments: ["name":name,"detail":detail], in: nil, in: .page) { _ in }
    }
    private func notice(_ text: String) {
        let alert = UIAlertController(title: "Optimal", message: String(text.prefix(480)), preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default)); present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        guard prompt == "optimal-native", trusted(frame), let source = defaultText,
              let json = try? JSONSerialization.jsonObject(with: Data(source.utf8)) as? [String: Any],
              let op = json["op"] as? String, let a = json["args"] as? [String] else { completionHandler(nil); return }
        let result: Any
        do { result = try sync(op, a) } catch { result = false }
        completionHandler((try? JSONSerialization.data(withJSONObject: result, options: [.fragmentsAllowed])).flatMap { String(data: $0, encoding: .utf8) })
    }
    private func sync(_ op: String, _ a: [String]) throws -> Any {
        switch op {
        case "sample":
            guard let url = Bundle.main.url(forResource: "ice", withExtension: "tif", subdirectory: "assets") else { return false }
            return try Data(contentsOf: url).base64EncodedString()
        case "loadDraft": return (try? String(contentsOf: draft)) ?? ""
        case "saveDraft" where a.count == 1 && a[0].utf8.count <= 96 * 1024 * 1024:
            try FileManager.default.createDirectory(at: draft.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data(a[0].utf8).write(to: draft, options: [.atomic, .completeFileProtection]); return true
        case "begin" where a.count == 3:
            guard exportURL == nil, presentedViewController == nil, ["share","save"].contains(a[2]), !a[0].isEmpty,
                  a[0] != ".", a[0] != "..", !a[0].contains("/"), a[0].utf8.count < 250 else { return false }
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let u = dir.appendingPathComponent(a[0]); try Data().write(to: u)
            spool = try FileHandle(forWritingTo: u); exportURL = u; mime = a[1]; action = a[2]; count = 0; return true
        case "append" where a.count == 1:
            guard let spool = spool, a[0].count <= 196608, let bytes = Data(base64Encoded: a[0]),
                  count + bytes.count <= 96*1024*1024 else { return false }
            try spool.write(contentsOf: bytes); count += bytes.count; return true
        case "finish" where a.count == 0 || a.count == 3:
            guard let handle = spool, let u = exportURL else { return false }
            try handle.close(); spool = nil; saving = true
            DispatchQueue.main.async { self.presentFile(u, address: a.first ?? "", subject: a.count == 3 ? a[1] : "", text: a.last ?? "") }
            return true
        case "cancel": if !saving { clearExport() }; return true
        case "copy" where a.count == 1 && a[0].count <= 4096: UIPasteboard.general.string = a[0]; return true
        default: return false
        }
    }
    private func clearExport() {
        try? spool?.close(); spool = nil
        if let u = exportURL { try? FileManager.default.removeItem(at: u.deletingLastPathComponent()) }
        exportURL = nil; saving = false; count = 0
    }
    private func finish(_ status: String) {
        if let u = exportURL { event("loom-export", ["action":action,"name":u.lastPathComponent,"status":status]) }
        clearExport()
    }
    private func anchor(_ controller: UIViewController) {
        controller.popoverPresentationController?.sourceView = view
        controller.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
    }
    private func presentFile(_ url: URL, address: String, subject: String, text: String) {
        guard presentedViewController == nil else { finish("error"); return }
        if action == "save" {
            pickerMode = "export"
            let p = UIDocumentPickerViewController(forExporting: [url], asCopy: true); p.delegate = self; present(p, animated: true)
        } else if !subject.isEmpty, MFMailComposeViewController.canSendMail(), let data = try? Data(contentsOf: url) {
            let p = MFMailComposeViewController(); p.mailComposeDelegate = self
            p.setSubject(subject); p.setMessageBody(text, isHTML: false)
            if !address.isEmpty { p.setToRecipients([address]) }
            p.addAttachmentData(data, mimeType: mime, fileName: url.lastPathComponent); present(p, animated: true)
        } else {
            let items: [Any] = text.isEmpty ? [url] : [url, [address, subject, text].filter { !$0.isEmpty }.joined(separator:"\n")]
            let p = UIActivityViewController(activityItems: items, applicationActivities: nil)
            p.completionWithItemsHandler = { _, completed, _, error in self.finish(error != nil ? "error" : completed ? "shared" : "cancelled") }
            anchor(p); present(p, animated: true)
        }
    }
    func mailComposeController(_ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: Error?) {
        controller.dismiss(animated: true); finish(error != nil || result == .failed ? "error" : result == .cancelled ? "cancelled" : "shared")
    }
    func receive(_ url: URL) {
        let access = url.startAccessingSecurityScopedResource(); defer { if access { url.stopAccessingSecurityScopedResource() } }
        guard let size = try? url.resourceValues(forKeys:[.fileSizeKey]).fileSize, size <= 64*1024*1024 else { return }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let copy = dir.appendingPathComponent(url.lastPathComponent)
        do { try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true); try FileManager.default.copyItem(at: url, to: copy)
            if let old = incoming { try? FileManager.default.removeItem(at: old.deletingLastPathComponent()) }; incoming = copy; deliverIncoming()
        } catch { try? FileManager.default.removeItem(at: dir) }
    }
    private func deliverIncoming() {
        guard ready, let url = incoming else { return }; incoming = nil
        defer { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) }
        guard let data = try? Data(contentsOf: url) else { return }
        web.callAsyncJavaScript("const bytes=Uint8Array.from(atob(raw),s=>s.charCodeAt(0));window.dispatchEvent(new CustomEvent('loom-image',{detail:new File([bytes],name,{type:mime})}));", arguments:["raw":data.base64EncodedString(),"name":url.lastPathComponent,"mime":UTType(filenameExtension:url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"],in:nil,in:.page) { _ in }
    }
    private func feature(token: String, request: String) {
        guard let d = try? JSONSerialization.jsonObject(with:Data(request.utf8)) as? [String:Any], d["op"] as? String == "page",
              let id = d["featureId"] as? String, let html = d["html"] as? String, html.count <= 48000, presentedViewController == nil else {
            event("native-capability",["token":token,"ok":false,"error":["code":"unavailable","message":"This capability is unavailable on iOS."]]); return
        }
        // An installed page gets a distinct origin and a new configuration with no app bridges.
        let host = SHA256.hash(data: Data(id.utf8)).map { String(format:"%02x",$0) }.joined()
        let c = WKWebViewConfiguration(); c.setURLSchemeHandler(StudioAssets(page:html, host:host),forURLScheme:"feature")
        let v = UIViewController(), feature = WKWebView(frame:.zero,configuration:c)
        v.view = feature; v.title = d["title"] as? String ?? "Feature"
        v.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem:.done,primaryAction:UIAction { [weak self] _ in self?.dismiss(animated:true) })
        feature.load(URLRequest(url:URL(string:"feature://" + host + "/index.html")!))
        present(UINavigationController(rootViewController:v),animated:true)
        event("native-capability",["token":token,"ok":true,"value":true])
    }
    private func picker(_ types: [UTType], copy: Bool) {
        let p = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: copy); p.delegate = self; present(p, animated:true)
    }
    private func closeFolder() {
        scoped?.stopAccessingSecurityScopedResource(); scoped = nil; listed.removeAll(); folderID = ""
    }
    private func toolResult(_ value: Any? = nil, error: String? = nil) {
        var data:[String:Any] = ["token":toolID]; data["value"] = value; data["error"] = error
        event("tool-result",data); toolID = ""; location = nil
    }
    private func tool(_ a: [String]) {
        guard toolID.isEmpty, presentedViewController == nil else { event("tool-result",["token":a[0],"error":"Finish the current request first."]); return }
        toolID = a[0]
        switch a[1] {
        case "readText": pickerMode = "read"; picker([.text,.json,.data],copy:true)
        case "saveText":
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            let name = (a[3] as NSString).lastPathComponent
            let u = dir.appendingPathComponent(name.isEmpty || name == "." || name == ".." ? "Notes.txt" : name)
            do { try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true); try Data(a[2].utf8).write(to:u)
                pickerMode = "write"; toolExport = u
                let p = UIDocumentPickerViewController(forExporting:[u],asCopy:true); p.delegate = self; present(p,animated:true)
            } catch { toolResult(error:"Could not create that file.") }
        case "shareText":
            let p = UIActivityViewController(activityItems:[a[2]],applicationActivities:nil); anchor(p)
            p.completionWithItemsHandler = { _, ok, _, _ in self.toolResult(ok) }; present(p,animated:true)
        case "location":
            let manager = CLLocationManager(); location = manager; manager.delegate = self; manager.desiredAccuracy = kCLLocationAccuracyKilometer
            if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
            else if [.authorizedAlways,.authorizedWhenInUse].contains(manager.authorizationStatus) { manager.requestLocation() }
            else { toolResult(error:"Location permission is unavailable.") }
        default: toolResult(error:"This tool is unavailable on iOS.")
        }
    }
    private var toolExport: URL?
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard location === manager else { return }
        switch manager.authorizationStatus { case .authorizedAlways,.authorizedWhenInUse: manager.requestLocation()
        case .denied,.restricted: toolResult(error:"Location permission is unavailable.")
        default: break }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let place = locations.last else { toolResult(error:"Location unavailable."); return }
        toolResult(["latitude":(place.coordinate.latitude * 100).rounded()/100,"longitude":(place.coordinate.longitude * 100).rounded()/100])
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { toolResult(error:"Location unavailable.") }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        switch pickerMode { case "export": finish("cancelled")
        case "folder": event("folder-result",["id":folderID,"type":"cancelled"]); closeFolder()
        default: if let u = toolExport { try? FileManager.default.removeItem(at:u.deletingLastPathComponent()); toolExport = nil }; toolResult(error:"Canceled.") }
        pickerMode = ""
    }
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        let mode = pickerMode; pickerMode = ""
        guard let url = urls.first else { documentPickerWasCancelled(controller); return }
        switch mode { case "export": finish("saved")
        case "write": if let u = toolExport { try? FileManager.default.removeItem(at:u.deletingLastPathComponent()); toolExport = nil }; toolResult(["saved": true])
        case "read":
            guard let size = try? url.resourceValues(forKeys:[.fileSizeKey]).fileSize, size <= 240000, let s = try? String(contentsOf:url, encoding:.utf8) else { toolResult(error:"Choose a smaller UTF-8 text file."); return }
            toolResult(["name":url.lastPathComponent,"text":s])
        case "folder":
            guard url.startAccessingSecurityScopedResource() else { event("folder-result",["id":folderID,"type":"error","message":"Folder access denied."]); return }
            scoped = url; scan(url, id:folderID, glob:pattern)
        default: break }
    }
    private func scan(_ folder: URL, id: String, glob: String) {
        event("folder-result",["id":id,"type":"start"])
        DispatchQueue.global(qos:.userInitiated).async {
            let keys: [URLResourceKey] = [.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey,.contentTypeKey]
            let walk = FileManager.default.enumerator(at:folder,includingPropertiesForKeys:keys,options:[.skipsHiddenFiles,.skipsPackageDescendants])
            let matches = NSPredicate(format:"SELF LIKE[c] %@",glob)
            var skipped = 0, files:[[String:Any]] = [], paths:[String:URL] = [:]
            while let u = walk?.nextObject() as? URL {
                guard let resource = try? u.resourceValues(forKeys:Set(keys)), resource.isSymbolicLink != true else { walk?.skipDescendants(); continue }
                guard resource.isRegularFile == true else { continue }
                let path = String(u.path.dropFirst(folder.path.count)).trimmingCharacters(in:CharacterSet(charactersIn:"/"))
                guard matches.evaluate(with:u.lastPathComponent) || matches.evaluate(with:path) else { continue }
                guard files.count < 5000 else { skipped += 1; continue }
                let key = UUID().uuidString; paths[key] = u
                files.append(["key":key,"name":u.lastPathComponent,"path":path,"size":resource.fileSize ?? -1,"mime":resource.contentType?.preferredMIMEType ?? "application/octet-stream"])
            }
            DispatchQueue.main.async {
                guard self.folderID == id else { return }; self.listed = paths
                for start in stride(from:0,to:files.count,by:100) {
                    self.event("folder-result",["id":id,"type":"batch","files":Array(files[start..<min(start+100,files.count)])])
                }
                self.event("folder-result",["id":id,"type":"done","skipped":skipped])
            }
        }
    }
    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { preview == nil ? 0 : 1 }
    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { preview! }
}
