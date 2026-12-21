import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let base = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory:true)
let cs = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ rgb: UInt32, alpha: CGFloat = 1) -> CGColor {
  return CGColor(srgbRed:CGFloat((rgb>>16)&255)/255,green:CGFloat((rgb>>8)&255)/255,blue:CGFloat(rgb&255)/255,alpha:alpha)
}

for size in [16,24,32,48,128] {
  let c=CGContext(data:nil,width:size,height:size,bitsPerComponent:8,bytesPerRow:0,space:cs,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.scaleBy(x:CGFloat(size)/128,y:CGFloat(size)/128)
  let shape=CGPath(roundedRect:CGRect(x:3,y:3,width:122,height:122),cornerWidth:27,cornerHeight:27,transform:nil)
  c.saveGState()
  c.addPath(shape); c.clip()
  let backdrop=CGGradient(colorsSpace:cs,colors:[color(0x1e655b),color(0x0c3530),color(0x061f1d)] as CFArray,locations:[0,0.58,1])!
  c.drawLinearGradient(backdrop,start:CGPoint(x:15,y:134),end:CGPoint(x:114,y:0),options:[])
  if size >= 32 {
    let glow=CGGradient(colorsSpace:cs,colors:[color(0x57dcc2,alpha:0.24),color(0x57dcc2,alpha:0)] as CFArray,locations:[0,1])!
    c.drawRadialGradient(glow,startCenter:CGPoint(x:46,y:110),startRadius:0,endCenter:CGPoint(x:46,y:110),endRadius:100,options:[])
  }
  c.restoreGState()
  c.setStrokeColor(color(0xa7ffe7,alpha:0.20)); c.setLineWidth(size >= 48 ? 1.5 : 2.5)
  c.addPath(shape); c.strokePath()

  let xs: [CGFloat] = [32,48,64,80,96]
  let heights: [CGFloat] = [22,42,63,42,22]
  c.saveGState()
  let ink=CGMutablePath()
  for (x,h) in zip(xs,heights) {
    ink.addRoundedRect(in:CGRect(x:x-4.9,y:64-h/2,width:9.8,height:h),cornerWidth:4.9,cornerHeight:4.9)
  }
  c.addPath(ink); c.clip()
  let wave=CGGradient(colorsSpace:cs,colors:[color(0xe3fff6),color(0xa6f6de),color(0x49dec3)] as CFArray,locations:[0,0.51,1])!
  c.drawLinearGradient(wave,start:CGPoint(x:44,y:100),end:CGPoint(x:79,y:29),options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
  c.restoreGState()

  let dest=CGImageDestinationCreateWithURL(base.appendingPathComponent("icon-\(size).png") as CFURL,UTType.png.identifier as CFString,1,nil)!
  CGImageDestinationAddImage(dest,c.makeImage()!,nil)
  if !CGImageDestinationFinalize(dest) { fatalError("PNG failed") }
}
