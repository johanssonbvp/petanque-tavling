// Ritar appens ikon: stålblå platta med en röd lille och två stålklot.
// Körs av bygg.sh: swift ikon.swift <mapp>
import AppKit

let mapp = CommandLine.arguments[1]

func ritaIkon(_ px: Int) -> Data {
    let s = CGFloat(px)
    let bild = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                                samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bild)
    // Plattan (Apples ikonform har lite luft runt kanten)
    let ram = NSRect(x: s * 0.06, y: s * 0.06, width: s * 0.88, height: s * 0.88)
    NSColor(red: 0.114, green: 0.204, blue: 0.282, alpha: 1).setFill()
    NSBezierPath(roundedRect: ram, xRadius: s * 0.2, yRadius: s * 0.2).fill()
    func klot(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ ljus: NSColor, _ mork: NSColor) {
        let ruta = NSRect(x: (x - r) * s, y: (y - r) * s, width: 2 * r * s, height: 2 * r * s)
        NSGradient(starting: ljus, ending: mork)!.draw(in: NSBezierPath(ovalIn: ruta), relativeCenterPosition: NSPoint(x: -0.4, y: 0.4))
    }
    let stalLjus = NSColor(white: 0.93, alpha: 1), stalMork = NSColor(white: 0.45, alpha: 1)
    klot(0.36, 0.40, 0.21, stalLjus, stalMork)
    klot(0.66, 0.34, 0.17, stalLjus, stalMork)
    klot(0.60, 0.70, 0.075, NSColor(red: 0.95, green: 0.45, blue: 0.38, alpha: 1), NSColor(red: 0.69, green: 0.16, blue: 0.12, alpha: 1))
    NSGraphicsContext.restoreGraphicsState()
    return bild.representation(using: .png, properties: [:])!
}

// Filnamn och storlekar som iconutil kräver
let storlekar: [(String, Int)] = [
    ("icon_16x16", 16), ("icon_16x16@2x", 32), ("icon_32x32", 32), ("icon_32x32@2x", 64),
    ("icon_128x128", 128), ("icon_128x128@2x", 256), ("icon_256x256", 256), ("icon_256x256@2x", 512),
    ("icon_512x512", 512), ("icon_512x512@2x", 1024)]
for (namn, px) in storlekar {
    try! ritaIkon(px).write(to: URL(fileURLWithPath: "\(mapp)/\(namn).png"))
}
