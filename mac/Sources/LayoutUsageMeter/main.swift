// Layout Usage Meter for Mac.
//
// A glass pill that sits under the menu bar and appears when Figma comes
// forward. The pill itself is the web Island (island/island.js) running in a
// transparent web view; this file is the shell around it: the floating
// panel, the glass behind it, the menu bar item, the ⌘⇧L hotkey, and the
// Keychain entry that holds the Figma token.
import AppKit
import WebKit
import Carbon.HIToolbox
import Security

let figmaBundleID = "com.figma.Desktop"
let pad: CGFloat = 14          // transparent margin around the Island
let toastRoom: CGFloat = 60    // extra height while a toast is showing

// MARK: Keychain

enum Keychain {
    static let service = "com.layoutusagemeter.figma-token"
    static func read() -> String {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return "" }
        return String(data: d, encoding: .utf8) ?? ""
    }
    static func write(_ value: String) {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service]
        SecItemDelete(base as CFDictionary)
        guard !value.isEmpty else { return }
        var add = base
        add[kSecValueData as String] = Data(value.utf8)
        SecItemAdd(add as CFDictionary, nil)
    }
}

// MARK: Serving the bundled web files (lum://app/…)

final class BundleScheme: NSObject, WKURLSchemeHandler {
    let root: URL
    init(root: URL) { self.root = root }
    static let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
                        "json": "application/json", "svg": "image/svg+xml", "png": "image/png"]
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.hasSuffix("/") { path += "index.html" }
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorFileDoesNotExist)); return
        }
        let mime = BundleScheme.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
        let res = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                  headerFields: ["Content-Type": mime, "Content-Length": "\(data.count)", "Access-Control-Allow-Origin": "*"])!
        task.didReceive(res); task.didReceive(data); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

// MARK: Panel

final class IslandPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
}
final class Flipped: NSView { override var isFlipped: Bool { true } }

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var panel: IslandPanel!
    var web: WKWebView!
    var glass: NSVisualEffectView!
    var status: NSStatusItem!
    var island = CGSize(width: 226, height: 38)
    var toastOn = false
    var hideWork: DispatchWorkItem?
    var shrinkWork: DispatchWorkItem?
    var pinned: Bool {
        get { UserDefaults.standard.object(forKey: "pinned") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "pinned") }
    }
    var hotKey: EventHotKeyRef?

    func applicationDidFinishLaunching(_ note: Notification) {
        NSApp.setActivationPolicy(.accessory)
        buildMenus()
        buildPanel()
        registerHotKey()
        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(appActivated(_:)),
                                                          name: NSWorkspace.didActivateApplicationNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(place), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        show(animated: true)
    }

    // MARK: build

    func buildPanel() {
        panel = IslandPanel(contentRect: frameFor(island, toast: false), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.level = .statusBar
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        panel.hidesOnDeactivate = false
        panel.isMovable = false
        panel.alphaValue = 0

        let root = Flipped(frame: NSRect(origin: .zero, size: panel.frame.size))
        root.autoresizingMask = [.width, .height]
        root.wantsLayer = true

        glass = NSVisualEffectView(frame: NSRect(x: pad, y: 0, width: island.width, height: island.height))
        glass.material = .hudWindow
        glass.blendingMode = .behindWindow
        glass.state = .active
        glass.wantsLayer = true
        glass.layer?.cornerRadius = 19
        glass.layer?.cornerCurve = .continuous
        glass.layer?.masksToBounds = true
        glass.shadow = nil
        root.addSubview(glass)

        let webRoot = Bundle.main.resourceURL!.appendingPathComponent("web")
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(BundleScheme(root: webRoot), forURLScheme: "lum")
        cfg.userContentController.add(self, name: "lum")
        let token = Keychain.read()
        if let json = try? JSONSerialization.data(withJSONObject: [token]), let arr = String(data: json, encoding: .utf8) {
            cfg.userContentController.addUserScript(WKUserScript(source: "window.__lumToken = \(arr)[0];", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web = WKWebView(frame: root.bounds, configuration: cfg)
        web.autoresizingMask = [.width, .height]
        web.setValue(false, forKey: "drawsBackground")
        web.navigationDelegate = self
        root.addSubview(web)
        panel.contentView = root
        // Debug switches: --demo loads the sample library, --eval "<js>" runs a line after load.
        let args = CommandLine.arguments
        web.load(URLRequest(url: URL(string: "lum://app/island/index.html?host=mac" + (args.contains("--demo") ? "&demo&fresh" : ""))!))
        if let i = args.firstIndex(of: "--eval"), i + 1 < args.count {
            let source = args[i + 1]
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in self?.js(source) }
        }
    }

    func buildMenus() {
        // An Edit menu so ⌘V, ⌘C and ⌘A work in the Island's text fields.
        let main = NSMenu()
        let editItem = NSMenuItem()
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        main.addItem(editItem)
        NSApp.mainMenu = main

        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status.button?.image = ringIcon()
        status.button?.toolTip = "Layout Usage Meter"
        let menu = NSMenu()
        menu.addItem(withTitle: "Open the Island", action: #selector(toggleIsland), keyEquivalent: "L").keyEquivalentModifierMask = [.command, .shift]
        menu.addItem(withTitle: "Watch a File…", action: #selector(watchFile), keyEquivalent: "")
        menu.addItem(withTitle: "Recount Now", action: #selector(refresh), keyEquivalent: "r")
        menu.addItem(.separator())
        let pin = menu.addItem(withTitle: "Show in Every App", action: #selector(togglePinned(_:)), keyEquivalent: "")
        pin.state = pinned ? .on : .off
        let hint = menu.addItem(withTitle: "Off: only while Figma is in front", action: nil, keyEquivalent: "")
        hint.isEnabled = false
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit Layout Usage Meter", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        for item in menu.items where item.action != #selector(NSApplication.terminate(_:)) { item.target = self }
        status.menu = menu
    }

    func ringIcon() -> NSImage {
        let img = NSImage(size: NSSize(width: 18, height: 18), flipped: false) { rect in
            let c = NSPoint(x: rect.midX, y: rect.midY)
            let track = NSBezierPath()
            track.appendArc(withCenter: c, radius: 6, startAngle: 0, endAngle: 360)
            track.lineWidth = 3
            NSColor.black.withAlphaComponent(0.3).setStroke()
            track.stroke()
            let arc = NSBezierPath()
            arc.appendArc(withCenter: c, radius: 6, startAngle: 90, endAngle: 90 - 250, clockwise: true)
            arc.lineWidth = 3
            arc.lineCapStyle = .round
            NSColor.black.setStroke()
            arc.stroke()
            return true
        }
        img.isTemplate = true
        return img
    }

    // MARK: layout

    func frameFor(_ size: CGSize, toast: Bool) -> NSRect {
        let screen = NSScreen.main ?? NSScreen.screens[0]
        let w = max(size.width, toast ? 380 : 0) + pad * 2
        let h = size.height + pad + (toast ? toastRoom : 0)
        let top = screen.visibleFrame.maxY - 6
        return NSRect(x: (screen.frame.midX - w / 2).rounded(), y: (top - h).rounded(), width: w.rounded(), height: h.rounded())
    }

    @objc func place() { apply(size: island, toast: toastOn, state: nil, animated: false) }

    // The web Island animates its own shape over 0.5 s. The window grows first
    // and shrinks last, and the glass behind follows on the same curve.
    func apply(size: CGSize, toast: Bool, state: String?, animated: Bool) {
        let old = frameFor(island, toast: toastOn), new = frameFor(size, toast: toast)
        let growing = new.width >= old.width && new.height >= old.height
        island = size; toastOn = toast
        shrinkWork?.cancel()
        let union = NSRect(x: min(old.minX, new.minX), y: min(old.minY, new.minY), width: max(old.width, new.width), height: max(old.maxY, new.maxY) - min(old.minY, new.minY))
        panel.setFrame(animated ? union : new, display: true)
        let radius: CGFloat = size.height <= 44 ? size.height / 2 : (state == "peek" ? 28 : 30)
        let target = NSRect(x: ((animated ? union.width : new.width) - size.width) / 2, y: 0, width: size.width, height: size.height)
        if animated {
            NSAnimationContext.runAnimationGroup { ctx in
                ctx.duration = 0.5
                ctx.timingFunction = CAMediaTimingFunction(controlPoints: 0.32, 0.72, 0, 1)
                ctx.allowsImplicitAnimation = true
                glass.animator().frame = target
                glass.layer?.cornerRadius = radius
            }
            if !growing || union != new {
                let work = DispatchWorkItem { [weak self] in
                    guard let self else { return }
                    self.panel.setFrame(new, display: true)
                    self.glass.frame = NSRect(x: (new.width - size.width) / 2, y: 0, width: size.width, height: size.height)
                }
                shrinkWork = work
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.52, execute: work)
            }
        } else {
            glass.frame = target
            glass.layer?.cornerRadius = radius
        }
    }

    // MARK: show / hide

    func show(animated: Bool) {
        hideWork?.cancel()
        place()
        panel.orderFrontRegardless()
        NSAnimationContext.runAnimationGroup { ctx in
            ctx.duration = animated ? 0.35 : 0
            panel.animator().alphaValue = 1
        }
    }
    func hide(after delay: TimeInterval) {
        hideWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            NSAnimationContext.runAnimationGroup({ ctx in ctx.duration = 0.3; self.panel.animator().alphaValue = 0 },
                                                 completionHandler: { if self.panel.alphaValue == 0 { self.panel.orderOut(nil) } })
        }
        hideWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    @objc func appActivated(_ note: Notification) {
        guard let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication else { return }
        if app.bundleIdentifier == figmaBundleID {
            show(animated: true)
            js("window.lum && window.lum.refresh()")
        } else if app.processIdentifier != ProcessInfo.processInfo.processIdentifier, !pinned {
            hide(after: 1.5)   // you switched away: leave after a moment, keep every bit of state
        }
    }

    // MARK: actions

    func js(_ source: String) { web.evaluateJavaScript(source, completionHandler: nil) }

    @objc func toggleIsland() { show(animated: true); panel.makeKey(); js("window.lum && window.lum.toggle()") }
    @objc func watchFile() { show(animated: true); panel.makeKey(); js("window.lum && window.lum.go('setup')") }
    @objc func refresh() { js("window.lum && window.lum.refresh()") }
    @objc func togglePinned(_ item: NSMenuItem) {
        pinned.toggle()
        item.state = pinned ? .on : .off
        if pinned { show(animated: true) }
        else if NSWorkspace.shared.frontmostApplication?.bundleIdentifier != figmaBundleID { hide(after: 0.2) }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "size":
            let w = (body["w"] as? NSNumber)?.doubleValue ?? 226, h = (body["h"] as? NSNumber)?.doubleValue ?? 38
            let size = CGSize(width: w, height: h), toast = body["toast"] as? Bool ?? false
            if ProcessInfo.processInfo.environment["LUM_DEBUG"] != nil { FileHandle.standardError.write("size \(size) toast \(toast) state \(body["state"] ?? "") panel \(panel.frame) glass \(glass.frame)\n".data(using: .utf8)!) }
            if size != island || toast != toastOn { apply(size: size, toast: toast, state: body["state"] as? String, animated: panel.alphaValue > 0) }
        case "reveal":
            // Move Figma's camera: open the frame's link in the Figma app.
            guard let s = body["url"] as? String, let url = URL(string: s), url.host?.hasSuffix("figma.com") == true else { return }
            if let figma = NSWorkspace.shared.urlForApplication(withBundleIdentifier: figmaBundleID) {
                let cfg = NSWorkspace.OpenConfiguration()
                cfg.activates = false
                NSWorkspace.shared.open([url], withApplicationAt: figma, configuration: cfg, completionHandler: nil)
            } else { NSWorkspace.shared.open(url) }
        case "log":
            FileHandle.standardError.write(((body["msg"] as? String ?? "") + "\n").data(using: .utf8)!)
        case "token":
            if let v = body["value"] as? String { Keychain.write(v) }
        default: break
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Anything that is not the bundled Island opens in the browser.
        if let url = action.request.url, url.scheme != "lum", action.navigationType == .linkActivated { NSWorkspace.shared.open(url); decisionHandler(.cancel); return }
        decisionHandler(.allow)
    }

    // MARK: ⌘⇧L everywhere

    func registerHotKey() {
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, user in
            let me = Unmanaged<AppDelegate>.fromOpaque(user!).takeUnretainedValue()
            DispatchQueue.main.async { me.toggleIsland() }
            return noErr
        }, 1, &spec, Unmanaged.passUnretained(self).toOpaque(), nil)
        let id = EventHotKeyID(signature: OSType(0x4C554D31), id: 1) // 'LUM1'
        RegisterEventHotKey(UInt32(kVK_ANSI_L), UInt32(cmdKey | shiftKey), id, GetApplicationEventTarget(), 0, &hotKey)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
