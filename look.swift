// Reads the words on a picture of the screen and where they stand: look IMAGE → JSON [[text, x, y, width, height], …] in points. Or scrolls: look scroll PIXELS STEPS
import AppKit
import Vision
let a = CommandLine.arguments
if a[1] == "scroll" {
  for _ in 0..<Int(a[3])! { CGEvent(scrollWheelEvent2Source:nil, units:.pixel, wheelCount:1, wheel1:Int32(a[2])!, wheel2:0, wheel3:0)!.post(tap:.cghidEventTap); usleep(16000) }
  exit(0)
}
let image = NSImage(contentsOfFile:a[1])!.cgImage(forProposedRect:nil, context:nil, hints:nil)!, w = Double(NSScreen.main!.frame.width), h = Double(NSScreen.main!.frame.height)
let ask = VNRecognizeTextRequest(); ask.recognitionLevel = .accurate; ask.usesLanguageCorrection = false; ask.recognitionLanguages = ["en-US"]
try! VNImageRequestHandler(cgImage:image).perform([ask])
let out = (ask.results ?? []).map { r -> [Any] in let b = r.boundingBox; return [r.topCandidates(1).first!.string, Int(b.minX * w), Int((1 - b.maxY) * h), Int(b.width * w), Int(b.height * h)] }
print(String(data:try! JSONSerialization.data(withJSONObject:out), encoding:.utf8)!)
