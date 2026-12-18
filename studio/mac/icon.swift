import AppKit
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
for base in [16,32,128,256,512] {
    for scale in 1...2 {
        let n = base * scale
        let side = CGFloat(n)
        let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:rep)
        let rect = NSRect(x:side*0.085,y:side*0.085,width:side*0.83,height:side*0.83)
        let shape = NSBezierPath(roundedRect:rect,xRadius:side*0.19,yRadius:side*0.19)
        NSGradient(starting:NSColor(srgbRed:0.54,green:0.28,blue:0.4,alpha:1),
                   ending:NSColor(srgbRed:0.28,green:0.1,blue:0.22,alpha:1))!.draw(in:shape,angle:-90)
        let yarn = NSAttributedString(string:"🧶",attributes:[.font:NSFont.systemFont(ofSize:side*0.56)])
        yarn.draw(at:NSPoint(x:(side-yarn.size().width)/2,y:(side-yarn.size().height)/2))
        NSGraphicsContext.restoreGraphicsState()
        let filename = "icon_\(base)x\(base)" + (scale==2 ? "@2x" : "") + ".png"
        try rep.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(filename))
    }
}
