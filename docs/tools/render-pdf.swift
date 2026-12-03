import Foundation
import CoreGraphics
import CoreText
import ImageIO
import UniformTypeIdentifiers

// Renders the same layout specification as searchable PDF and PNG without a browser.
func color(_ hex: String) -> CGColor {
    let n = UInt32(hex.replacingOccurrences(of: "#", with: ""), radix: 16) ?? 0
    return CGColor(red: CGFloat((n >> 16) & 255)/255, green: CGFloat((n >> 8) & 255)/255, blue: CGFloat(n & 255)/255, alpha: 1)
}
func number(_ a: [String:Any], _ key: String, _ fallback: Double = 0) -> CGFloat { CGFloat((a[key] as? NSNumber)?.doubleValue ?? fallback) }
func draw(_ page: [String:Any], _ ctx: CGContext) {
    let h=number(page,"height")
    ctx.saveGState(); ctx.translateBy(x:0,y:h); ctx.scaleBy(x:1,y:-1)
    for a in page["shapes"] as! [[String:Any]] {
        let op=a["op"] as! String
        ctx.saveGState()
        if op == "rect" {
            let rect=CGRect(x:number(a,"x"),y:number(a,"y"),width:number(a,"w"),height:number(a,"h"))
            ctx.setFillColor(color(a["fill"] as? String ?? "FFFFFF")); ctx.fill(rect)
            if let stroke=a["stroke"] as? String {ctx.setStrokeColor(color(stroke));ctx.setLineWidth(number(a,"strokeWidth",1));ctx.stroke(rect)}
        } else if op == "line" {
            let points=a["points"] as! [[Double]]
            ctx.setStrokeColor(color(a["color"] as? String ?? "8A7767"));ctx.setLineWidth(number(a,"width",2))
            if a["dashed"] as? Bool == true {ctx.setLineDash(phase:0,lengths:[6,5])}
            ctx.move(to:CGPoint(x:points[0][0],y:points[0][1]));for p in points.dropFirst(){ctx.addLine(to:CGPoint(x:p[0],y:p[1]))};ctx.strokePath()
            if a["arrow"] as? Bool == true, points.count > 1 {
                let end=points.last!, prev=points[points.count-2], angle=atan2(end[1]-prev[1],end[0]-prev[0]), size=9.0
                ctx.setFillColor(color(a["color"] as? String ?? "8A7767"));ctx.move(to:CGPoint(x:end[0],y:end[1]))
                ctx.addLine(to:CGPoint(x:end[0]-size*cos(angle-0.45),y:end[1]-size*sin(angle-0.45)))
                ctx.addLine(to:CGPoint(x:end[0]-size*cos(angle+0.45),y:end[1]-size*sin(angle+0.45)));ctx.closePath();ctx.fillPath()
            }
        } else if op == "text" {
            let fontName=a["font"] as? String ?? "ArialMT", size=number(a,"size",12)
            let attrs:[NSAttributedString.Key:Any]=[NSAttributedString.Key(kCTFontAttributeName as String):CTFontCreateWithName(fontName as CFString,size,nil),NSAttributedString.Key(kCTForegroundColorAttributeName as String):color(a["color"] as? String ?? "352721")]
            let text=NSAttributedString(string:a["text"] as! String,attributes:attrs)
            ctx.translateBy(x:number(a,"x"),y:number(a,"y")+size*0.9);ctx.scaleBy(x:1,y:-1)
            ctx.textMatrix = .identity
            CTLineDraw(CTLineCreateWithAttributedString(text),ctx)
        }
        ctx.restoreGState()
    }
    ctx.restoreGState()
}
let data=try Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]))
let jobs=try JSONSerialization.jsonObject(with:data) as! [[String:Any]]
for job in jobs {
    let file=job["file"] as! String, pages=job["pages"] as! [[String:Any]]
    let consumer=CGDataConsumer(url:URL(fileURLWithPath:file) as CFURL)!
    var media=CGRect(x:0,y:0,width:number(pages[0],"width"),height:number(pages[0],"height"))
    let pdf=CGContext(consumer:consumer,mediaBox:&media,[kCGPDFContextTitle:job["title"] as? String ?? "Bananettes v1.4"] as CFDictionary)!
    for (idx,page) in pages.enumerated() {
        var box=CGRect(x:0,y:0,width:number(page,"width"),height:number(page,"height"))
        let boxData=NSData(bytes:&box,length:MemoryLayout<CGRect>.size)
        pdf.beginPDFPage([kCGPDFContextMediaBox:boxData] as CFDictionary);draw(page,pdf);pdf.endPDFPage()
        if let pngDir=job["png_dir"] as? String {
            let scale=1.4,w=Int(number(page,"width")*scale),h=Int(number(page,"height")*scale)
            let ctx=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
            ctx.scaleBy(x:scale,y:scale);draw(page,ctx)
            let filename=page["slug"] as? String ?? String(idx+1)
            let dest=CGImageDestinationCreateWithURL(URL(fileURLWithPath:pngDir+"/"+filename+".png") as CFURL,UTType.png.identifier as CFString,1,nil)!
            CGImageDestinationAddImage(dest,ctx.makeImage()!,nil);CGImageDestinationFinalize(dest)
        }
    }
    pdf.closePDF();print("PDF \(URL(fileURLWithPath:file).lastPathComponent): \(pages.count) halaman")
}
