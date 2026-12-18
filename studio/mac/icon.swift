import AppKit
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
guard let badge = NSImage(contentsOfFile: CommandLine.arguments[2]) else {
    fatalError("Could not load the Simply Unwound badge")
}
for base in [16,32,128,256,512] {
    for scale in 1...2 {
        let n = base * scale
        let side = CGFloat(n)
        let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:rep)
        NSGraphicsContext.current?.imageInterpolation = .high
        let inset = (side * 0.05).rounded()
        let rect = NSRect(x:0,y:0,width:side,height:side).insetBy(dx:inset,dy:inset)
        badge.draw(in:rect, from:.zero, operation:.copy, fraction:1)
        NSGraphicsContext.restoreGraphicsState()
        let filename = "icon_\(base)x\(base)" + (scale==2 ? "@2x" : "") + ".png"
        try rep.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(filename))
    }
}
