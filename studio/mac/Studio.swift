import AppKit
import WebKit

final class Studio: NSObject, NSApplicationDelegate, WKScriptMessageHandler {
    let process = Process()
    let input = Pipe()
    let output = Pipe()
    let resources = Bundle.main.resourceURL!
    var window: NSWindow!
    var web: WKWebView!
    var address: URL?
    var quitting = false
    let smoke = CommandLine.arguments.contains("--smoke-test")

    func applicationDidFinishLaunching(_ notification: Notification) {
        let bar = NSMenu()
        let app = NSMenu()
        bar.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = app
        app.addItem(withTitle: "Connect ChatGPT…", action: #selector(connect), keyEquivalent: ",").target = self
        app.addItem(withTitle: "Open in Browser", action: #selector(browse), keyEquivalent: "b").target = self
        app.addItem(.separator())
        app.addItem(withTitle: "Quit Crochet Studio", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenu(title: "Edit")
        bar.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = edit
        for (title, key) in [("Cut","x"),("Copy","c"),("Paste","v"),("Select All","a")] {
            edit.addItem(withTitle: title, action: NSSelectorFromString((title == "Select All" ? "selectAll" : title.lowercased()) + ":"), keyEquivalent: key)
        }
        NSApp.mainMenu = bar
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "pdf")
        config.userContentController.add(self, name: "connect")
        web = WKWebView(frame: .zero, configuration: config)
        window = NSWindow(contentRect: NSRect(x:0, y:0, width:1160, height:770),
                          styleMask:[.titled,.closable,.miniaturizable,.resizable], backing:.buffered, defer:false)
        window.title = "Crochet Studio"
        window.minSize = NSSize(width:840,height:620)
        window.contentView = web
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("Studio")
        window.makeKeyAndOrderFront(nil)
        if !smoke { NSApp.activate(ignoringOtherApps:true) }

        process.executableURL = resources.appendingPathComponent("node")
        process.arguments = [resources.appendingPathComponent("studio/workspace.js").path,"--desktop"]
        process.standardInput = input
        process.standardOutput = output
        process.terminationHandler = { _ in
            DispatchQueue.main.async {
                if !self.quitting { self.fail() }
            }
        }
        do { try process.run() } catch { fail(); return }
        DispatchQueue.global().async {
            let data = self.output.fileHandleForReading.availableData
            guard let text = String(data:data, encoding:.utf8),
                  let url = URL(string:text.trimmingCharacters(in:.whitespacesAndNewlines)),
                  url.host == "127.0.0.1", url.scheme == "http" else { return }
            DispatchQueue.main.async {
                self.address = url
                self.web.load(URLRequest(url:url))
            }
        }
        if smoke { check(60) }
    }

    func check(_ retries: Int) {
        DispatchQueue.main.asyncAfter(deadline:.now()+0.25) {
            self.web.evaluateJavaScript("!!document.querySelector('footer i:not(.offline)') && !!document.querySelector('.empty, .stage canvas')") { result,_ in
                if result as? Bool == true {
                    print("WebKit connected to the local library")
                    NSApp.terminate(nil)
                } else if retries > 0 { self.check(retries-1) }
                else { self.fail() }
            }
        }
    }
    func fail() {
        if smoke { exit(1) }
        let alert = NSAlert()
        alert.messageText = "Crochet Studio couldn’t connect to the library."
        alert.informativeText = "Reopen the app to try again. Your designs are saved on this Mac."
        alert.runModal()
        NSApp.terminate(nil)
    }
    @objc func browse() {
        if let address = address { NSWorkspace.shared.open(address) }
    }
    @objc func connect() {
        let alert = NSAlert()
        let path = Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/crochet-mcp").path
        alert.messageText = "Connect ChatGPT on this Mac"
        alert.informativeText = "Keep Crochet Studio in Applications. In ChatGPT’s MCP settings, add a local server named crochet-studio. Paste the copied path into Command and leave Arguments empty. If crochet-studio is already configured, skip this step."
        alert.addButton(withTitle:"Copy Command")
        alert.addButton(withTitle:"Cancel")
        if alert.runModal() == .alertFirstButtonReturn {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(path, forType:.string)
        }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == address else { return }
        if message.name == "connect" { connect(); return }
        guard let id = message.body as? String, UUID(uuidString:id) != nil else { return }
        let base = ProcessInfo.processInfo.environment["CROCHET_STUDIO_LIBRARY"].map { URL(fileURLWithPath:$0) } ??
            FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("Crochet Studio/revisions")
        NSWorkspace.shared.open(base.appendingPathComponent(id+"/pattern.pdf"))
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        quitting = true
        input.fileHandleForWriting.closeFile()
        if process.isRunning { process.terminate(); process.waitUntilExit() }
    }
}

let app = NSApplication.shared
let delegate = Studio()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
