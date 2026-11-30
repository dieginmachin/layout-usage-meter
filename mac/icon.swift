// Draws the app icon: a glass squircle with the fresh-credits ring.
import AppKit
let out = CommandLine.arguments[1]
let sizes = [16, 32, 64, 128, 256, 512, 1024]
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
for s in sizes {
    let S = CGFloat(s)
    let img = NSImage(size: NSSize(width: S, height: S), flipped: false) { _ in
        let inset = S * 0.1
        let r = NSRect(x: inset, y: inset, width: S - inset * 2, height: S - inset * 2)
        let shape = NSBezierPath(roundedRect: r, xRadius: r.width * 0.225, yRadius: r.width * 0.225)
        NSGraphicsContext.current?.saveGraphicsState()
        let sh = NSShadow(); sh.shadowBlurRadius = S * 0.025; sh.shadowOffset = NSSize(width: 0, height: -S * 0.012); sh.shadowColor = NSColor.black.withAlphaComponent(0.3); sh.set()
        NSGradient(colors: [NSColor(calibratedRed: 0.99, green: 0.99, blue: 1, alpha: 1), NSColor(calibratedRed: 0.88, green: 0.89, blue: 0.92, alpha: 1)])!.draw(in: shape, angle: -90)
        NSGraphicsContext.current?.restoreGraphicsState()
        NSColor.black.withAlphaComponent(0.08).setStroke(); shape.lineWidth = max(1, S * 0.004); shape.stroke()
        let c = NSPoint(x: r.midX, y: r.midY), rad = r.width * 0.27, lw = r.width * 0.11
        let track = NSBezierPath(); track.appendArc(withCenter: c, radius: rad, startAngle: 0, endAngle: 360); track.lineWidth = lw
        NSColor.black.withAlphaComponent(0.08).setStroke(); track.stroke()
        func arc(_ from: CGFloat, _ to: CGFloat, _ col: NSColor) {
            let p = NSBezierPath(); p.appendArc(withCenter: c, radius: rad, startAngle: from, endAngle: to, clockwise: true)
            p.lineWidth = lw; p.lineCapStyle = .round; col.setStroke(); p.stroke()
        }
        arc(90, 90 - 120, NSColor(calibratedRed: 0.04, green: 0.52, blue: 1, alpha: 1))
        arc(90 - 138, 90 - 200, NSColor(calibratedRed: 0.37, green: 0.36, blue: 0.9, alpha: 1))
        arc(90 - 218, 90 - 250, NSColor(calibratedRed: 1, green: 0.62, blue: 0.04, alpha: 1))
        return true
    }
    for (scale, suffix) in [(1, ""), (2, "@2x")] where s * scale <= 1024 && (s < 1024 || scale == 1) {
        let px = s * scale
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        rep.size = NSSize(width: S, height: S)
        NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        img.draw(in: NSRect(x: 0, y: 0, width: S, height: S)); NSGraphicsContext.restoreGraphicsState()
        if s == 1024 { try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/../icon-1024.png")); continue }
        try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/icon_\(s)x\(s)\(suffix).png"))
    }
}
