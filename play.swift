// Plays a sound to one chosen output, whatever the main one is: swiftc play.swift -o play; ./play speech.wav BlackHole2ch_UID
import AVFoundation
let player = try AVAudioPlayer(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
player.currentDevice = CommandLine.arguments[2]
guard player.play() else { print("cannot play"); exit(1) }
while player.isPlaying { RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.1)) }
