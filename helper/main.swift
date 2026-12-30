// Eiliq's eyes and hands on macOS. Talks JSON lines over stdin / stdout with the Electron app, like Program.cs does on Windows.
import AppKit
import ApplicationServices
import CoreAudio
import IOKit.ps

let owner = pid_t(CommandLine.arguments.count > 1 ? Int32(CommandLine.arguments[1]) ?? 0 : 0)
let gate = NSLock()
func send(_ o: [String: Any]) {
    guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
    gate.lock(); defer { gate.unlock() }
    FileHandle.standardOutput.write(d + Data([10]))
}
func thread(_ f: @escaping () -> Void) { let t = Thread(block: f); t.stackSize = 1 << 20; t.start() }

// ---------- windows ----------
struct Win { let id: Int, pid: pid_t, app: String, r: CGRect }
func windows() -> [Win] {                                      // front to back, in points, no permission needed
    let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    return all.compactMap { w in
        guard (w[kCGWindowLayer as String] as? Int) == 0, (w[kCGWindowAlpha as String] as? Double ?? 1) > 0.05, let id = w[kCGWindowNumber as String] as? Int, let pid = w[kCGWindowOwnerPID as String] as? pid_t, pid != owner, let b = w[kCGWindowBounds as String], let r = CGRect(dictionaryRepresentation: b as! CFDictionary), r.width >= 40, r.height >= 20 else { return nil }
        return Win(id: id, pid: pid, app: w[kCGWindowOwnerName as String] as? String ?? "", r: r)
    }
}
func watchWindows() {
    var last = ""
    while true {
        autoreleasepool {
            let l = windows(); var full = false, mid = CGPoint.zero
            if let f = l.first { var n: UInt32 = 0, d: CGDirectDisplayID = 0; CGGetDisplaysWithPoint(CGPoint(x: f.r.midX, y: f.r.midY), 1, &d, &n); if n > 0 { let b = CGDisplayBounds(d); full = f.r.minX <= b.minX && f.r.minY <= b.minY && f.r.maxX >= b.maxX && f.r.maxY >= b.maxY; mid = CGPoint(x: b.midX, y: b.midY) } }
            let idle = Int(CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!))
            let list = l.map { ["h": $0.id, "x": Int($0.r.minX), "y": Int($0.r.minY), "w": Int($0.r.width), "b": Int($0.r.maxY), "bar": false] as [String: Any] }
            let key = l.map { "\($0.id):\($0.r)" }.joined() + "\(full)\(idle < 2 ? 0 : idle / 5)"
            if key != last { last = key; send(["t": "win", "list": list, "full": full, "fx": Int(mid.x), "fy": Int(mid.y), "idle": idle, "fg": l.first?.id ?? 0]) }
        }
        usleep(200_000)
    }
}

// ---------- the Dock: where is an app, and does it wear a new badge? Needs the Accessibility permission ----------
struct Item { let title: String, path: String, badge: String, r: CGRect }
func attr(_ e: AXUIElement, _ k: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func dock() -> [Item] {
    guard AXIsProcessTrusted(), let d = NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.dock").first else { return [] }
    var out: [Item] = []
    for list in attr(AXUIElementCreateApplication(d.processIdentifier), "AXChildren") as? [AXUIElement] ?? [] {
        for e in attr(list, "AXChildren") as? [AXUIElement] ?? [] where attr(e, "AXSubrole") as? String == "AXApplicationDockItem" {
            var p = CGPoint.zero, s = CGSize.zero
            if let v = attr(e, "AXPosition") { AXValueGetValue(v as! AXValue, .cgPoint, &p) }
            if let v = attr(e, "AXSize") { AXValueGetValue(v as! AXValue, .cgSize, &s) }
            out.append(Item(title: attr(e, "AXTitle") as? String ?? "", path: (attr(e, "AXURL") as? URL)?.path ?? "", badge: attr(e, "AXStatusLabel") as? String ?? "", r: CGRect(origin: p, size: s)))
        }
    }
    return out
}
func icon(_ path: String) -> String {
    guard !path.isEmpty, let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 96, pixelsHigh: 96, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return "" }
    NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSWorkspace.shared.icon(forFile: path).draw(in: NSRect(x: 0, y: 0, width: 96, height: 96)); NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])?.base64EncodedString() ?? ""
}
func watchDock() {
    var seen: [String: String]? = nil, ok: Bool? = nil
    while true {
        autoreleasepool {
            let t = AXIsProcessTrusted(); if t != ok { ok = t; send(["t": "access", "ok": t]) }
            if t {
                let items = dock(); var now: [String: String] = [:]
                for i in items { now[i.path] = i.badge }
                if let old = seen { for i in items where !i.badge.isEmpty && i.badge != old[i.path] { if let a = Int(i.badge), let b = Int(old[i.path] ?? ""), a < b { continue }; send(["t": "notif", "app": i.title, "aumid": i.path, "logo": icon(i.path)]) } }
                if !items.isEmpty { seen = now }
            }
        }
        usleep(1_500_000)
    }
}
func norm(_ s: String) -> String { String(s.lowercased().unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) }.map(Character.init)) }
func same(_ a: String, _ b: String) -> Bool { let a = norm(a), b = norm(b); return a.count > 1 && b.count > 1 && (a.contains(b) || b.contains(a)) }
func find(_ path: String, _ name: String) -> Any? {
    let d = dock(); if let i = d.first(where: { !path.isEmpty && $0.path == path }) ?? d.first(where: { same($0.title, name) }), i.r.width > 8 { return rect(i.r, "bar") }
    return windows().first { same($0.app, name) }.map { rect($0.r, "window") }
}
func rect(_ r: CGRect, _ kind: String) -> [String: Any] { ["x": Int(r.minX), "y": Int(r.minY), "w": Int(r.width), "h": Int(r.height), "kind": kind] }
func activate(_ path: String, _ name: String) -> Bool {
    if path.hasSuffix(".app") { return NSWorkspace.shared.open(URL(fileURLWithPath: path)) }
    return NSWorkspace.shared.runningApplications.first { same($0.localizedName ?? "", name) }?.activate(options: .activateAllWindows) ?? false
}

// ---------- what the speakers play, as 16 kHz mono ----------
func prop<T>(_ id: AudioObjectID, _ sel: AudioObjectPropertySelector, _ zero: T) -> T? {
    var a = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), v = zero, n = UInt32(MemoryLayout<T>.size)
    return withUnsafeMutablePointer(to: &v) { AudioObjectGetPropertyData(id, &a, 0, nil, &n, $0) } == noErr ? v : nil
}
func processes() -> [AudioObjectID] {
    var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyProcessObjectList, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), n: UInt32 = 0, s = AudioObjectID(kAudioObjectSystemObject)
    guard AudioObjectGetPropertyDataSize(s, &a, 0, nil, &n) == noErr, n > 0 else { return [] }
    var l = [AudioObjectID](repeating: 0, count: Int(n) / 4); return AudioObjectGetPropertyData(s, &a, 0, nil, &n, &l) == noErr ? l : []
}
func mine(_ pid: pid_t) -> Bool { if pid == owner || pid == getpid() { return true }; var i = proc_bsdinfo(); return proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &i, Int32(MemoryLayout<proc_bsdinfo>.size)) > 0 && pid_t(i.pbi_ppid) == owner }
var hear = false

final class Mixer {                                            // called on the audio queue only
    let step: Double; var pos = 0.0, sum = 0.0, cnt = 0.0, buf = Data(), top: Float = 0, topN = 0, zero = true
    init(_ rate: Double) { step = rate / 16000 }
    func add(_ b: AudioBuffer) {
        guard let p = b.mData?.assumingMemoryBound(to: Float.self) else { return }
        let ch = max(1, Int(b.mNumberChannels)), n = Int(b.mDataByteSize) / 4 / ch
        for i in 0..<n {
            let v = p[i * ch]; top = max(top, abs(v)); sum += Double(v); cnt += 1; pos += 1; topN += 1
            if pos < step { continue }; pos -= step
            if hear { var s = Int16(max(-32767, min(32767, sum / cnt * 32767))).littleEndian; withUnsafeBytes(of: &s) { buf.append(contentsOf: $0) }; if buf.count >= 1600 { send(["t": "pcm", "d": buf.base64EncodedString()]); buf.removeAll(keepingCapacity: true) } } else if !buf.isEmpty { buf.removeAll() }
            sum = 0; cnt = 0
        }
        if Double(topN) >= step * 800 { if top > 0.004 || !zero { send(["t": "peak", "p": Double(top)]) }; zero = top <= 0.004; top = 0; topN = 0 }
    }
}
@available(macOS 14.2, *)
func listen() {                                                // the tap exists only while another app plays something
    let queue = DispatchQueue(label: "eiliq.tap", qos: .userInitiated); var failed = 0
    while true {
        let all = processes(), own = all.filter { prop($0, kAudioProcessPropertyPID, pid_t(0)).map(mine) ?? false }
        let busy = { processes().contains { !own.contains($0) && prop($0, kAudioProcessPropertyIsRunningOutput, UInt32(0)) == 1 && !(prop($0, kAudioProcessPropertyPID, pid_t(0)).map(mine) ?? true) } }
        guard failed < 5, busy() else { usleep(700_000); continue }
        let d = CATapDescription(monoGlobalTapButExcludeProcesses: own); d.isPrivate = true; d.muteBehavior = .unmuted; d.name = "Eiliq"
        var tap = AudioObjectID(0), agg = AudioObjectID(0), io: AudioDeviceIOProcID?
        var e = AudioHardwareCreateProcessTap(d, &tap)
        if e == noErr, let out = prop(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(0)), let fmt = prop(tap, kAudioTapPropertyFormat, AudioStreamBasicDescription()) {
            let uid = prop(out, kAudioDevicePropertyDeviceUID, "" as CFString) ?? "" as CFString
            let spec: [String: Any] = [kAudioAggregateDeviceNameKey: "Eiliq", kAudioAggregateDeviceUIDKey: UUID().uuidString, kAudioAggregateDeviceMainSubDeviceKey: uid, kAudioAggregateDeviceIsPrivateKey: true, kAudioAggregateDeviceIsStackedKey: false, kAudioAggregateDeviceTapAutoStartKey: true,
                kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: uid]], kAudioAggregateDeviceTapListKey: [[kAudioSubTapDriftCompensationKey: true, kAudioSubTapUIDKey: d.uuid.uuidString]]]
            e = AudioHardwareCreateAggregateDevice(spec as CFDictionary, &agg)
            if e == noErr {
                let mix = Mixer(fmt.mSampleRate > 0 ? fmt.mSampleRate : 48000)
                e = AudioDeviceCreateIOProcIDWithBlock(&io, agg, queue) { _, data, _, _, _ in if let b = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: data)).last { mix.add(b) } }   // the tap comes after the device's own inputs
                if e == noErr { e = AudioDeviceStart(agg, io) }
                if e == noErr { failed = 0; var idle = 0; while idle < 4 { usleep(700_000); idle = busy() ? 0 : idle + 1; if prop(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(0)) != out { break } } }
                if let io { AudioDeviceStop(agg, io); AudioDeviceDestroyIOProcID(agg, io) }
                AudioHardwareDestroyAggregateDevice(agg)
            }
        }
        if tap != 0 { AudioHardwareDestroyProcessTap(tap) }
        if e != noErr { failed += 1; send(["t": "log", "m": "audio tap: \(e)"]); sleep(3) }
    }
}

// ---------- the media player tells everyone what it plays ----------
func watchMedia() {
    for n in ["com.apple.Music.playerInfo", "com.spotify.client.PlaybackStateChanged"] {
        DistributedNotificationCenter.default().addObserver(forName: Notification.Name(n), object: nil, queue: nil) { m in
            let i = m.userInfo ?? [:], s = { (k: String) in i[k] as? String ?? "" }
            send(["t": "media", "playing": s("Player State") == "Playing", "title": s("Name"), "artist": s("Artist"), "genre": s("Genre")])
        }
    }
}

// ---------- hands ----------
func script(_ s: String) -> Bool { let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/osascript"); p.arguments = ["-e", s]; p.standardOutput = FileHandle.nullDevice; do { try p.run() } catch { return false }; p.waitUntilExit(); return p.terminationStatus == 0 }
func key(_ vk: Int, _ n: Int) -> Bool {
    switch vk {
    case 0xAF: return script("set volume output volume ((output volume of (get volume settings)) + \(n * 2))")
    case 0xAE: return script("set volume output volume ((output volume of (get volume settings)) - \(n * 2))")
    case 0xAD: return script("set volume output muted (not (output muted of (get volume settings)))")
    default: break
    }
    guard AXIsProcessTrusted(), let k = [0xB3: 16, 0xB0: 17, 0xB1: 18][vk] else { return false }
    for down in [true, false] { NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: down ? 0xA00 : 0xB00), timestamp: 0, windowNumber: 0, context: nil, subtype: 8, data1: (k << 16) | ((down ? 0xA : 0xB) << 8), data2: -1)?.cgEvent?.post(tap: .cghidEventTap) }
    return true
}
func lock() -> Bool {
    guard let h = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_LAZY), let f = dlsym(h, "SACLockScreenImmediate") else { return false }
    return unsafeBitCast(f, to: (@convention(c) () -> Int32).self)() == 0
}
func power() -> [String: Any] {
    let i = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    for s in IOPSCopyPowerSourcesList(i).takeRetainedValue() as [CFTypeRef] { if let d = IOPSGetPowerSourceDescription(i, s)?.takeUnretainedValue() as? [String: Any], d[kIOPSTypeKey] as? String == kIOPSInternalBatteryType { return ["battery": true, "pct": d[kIOPSCurrentCapacityKey] as? Int ?? 0, "plugged": d[kIOPSPowerSourceStateKey] as? String == kIOPSACPowerValue] } }
    return ["battery": false, "pct": 0, "plugged": true]
}
func handle(_ m: [String: Any]) -> Any? {
    let s = { (k: String) in m[k] as? String ?? "" }
    switch s("c") {
    case "find": return find(s("aumid"), s("name"))
    case "activate": return activate(s("aumid"), s("name"))
    case "key": return key(m["vk"] as? Int ?? 0, m["n"] as? Int ?? 1)
    case "listen": hear = m["on"] as? Bool ?? false; return true
    case "lock": return lock()
    case "power": return power()
    default: return nil
    }
}

thread(watchWindows); thread(watchDock); if #available(macOS 14.2, *) { thread { listen() } }
watchMedia()
thread {
    while let l = readLine() {
        guard let m = try? JSONSerialization.jsonObject(with: Data(l.utf8)) as? [String: Any] else { continue }
        DispatchQueue.global().async { let r = handle(m); if let id = m["id"] { send(["t": "reply", "id": id, "r": r ?? NSNull()]) } }
    }
    exit(0)                                                    // the app is gone
}
RunLoop.main.run()
