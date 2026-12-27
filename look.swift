// Reads the words on a picture of the screen and where they stand: look IMAGE → JSON [[text, x, y, width, height], …] in points. Or scrolls: look scroll PIXELS STEPS
import AppKit
import Vision
let a = CommandLine.arguments
// look size: shows the sizes this screen can have and takes the best one, like the screen of a MacBook
if a[1] == "size" {
  let id = CGMainDisplayID(), modes = CGDisplayCopyAllDisplayModes(id, [kCGDisplayShowDuplicateLowResolutionModes:true] as CFDictionary) as! [CGDisplayMode]
  print(modes.map { "\($0.width)x\($0.height)/\($0.pixelWidth)" }.joined(separator:" "))
  for (w, h, p) in [(1440, 900, 2880), (1440, 900, 1440), (1920, 1080, 1920), (1280, 800, 1280)] {
    if let m = modes.first(where:{ $0.width == w && $0.height == h && $0.pixelWidth == p }) {
      var c:CGDisplayConfigRef?; CGBeginDisplayConfiguration(&c); CGConfigureDisplayWithDisplayMode(c, id, m, nil); print("took", w, h, p, CGCompleteDisplayConfiguration(c, .forSession).rawValue); sleep(3); break
    }
  }
  exit(0)
}
if a[1] == "scroll" {
  for _ in 0..<Int(a[3])! { CGEvent(scrollWheelEvent2Source:nil, units:.pixel, wheelCount:1, wheel1:Int32(a[2])!, wheel2:0, wheel3:0)!.post(tap:.cghidEventTap); usleep(16000) }
  exit(0)
}
// look IMAGE X Y WIDTH HEIGHT reads only this part of the screen, which is much faster on an old Mac.
let all = NSImage(contentsOfFile:a[1])!.cgImage(forProposedRect:nil, context:nil, hints:nil)!, k = Double(all.width) / Double(NSScreen.main!.frame.width)
let part = a.count > 5 ? CGRect(x:Double(a[2])!, y:Double(a[3])!, width:Double(a[4])!, height:Double(a[5])!) : CGRect(x:0, y:0, width:Double(all.width) / k, height:Double(all.height) / k)
let image = all.cropping(to:CGRect(x:part.minX * k, y:part.minY * k, width:part.width * k, height:part.height * k))!, w = Double(part.width), h = Double(part.height)
let ask = VNRecognizeTextRequest(); ask.recognitionLevel = .accurate; ask.usesLanguageCorrection = false; ask.recognitionLanguages = ["en-US"]
try! VNImageRequestHandler(cgImage:image).perform([ask])
let out = (ask.results ?? []).map { r -> [Any] in let b = r.boundingBox; return [r.topCandidates(1).first!.string, Int(b.minX * w + part.minX), Int((1 - b.maxY) * h + part.minY), Int(b.width * w), Int(b.height * h)] }
print(String(data:try! JSONSerialization.data(withJSONObject:out), encoding:.utf8)!)
