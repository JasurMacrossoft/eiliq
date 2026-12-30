// Eiliq's eyes and hands on Windows. Talks JSON lines over stdin / stdout with the Electron app.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;

namespace EiliqHelper {
static class Program {
    static readonly JavaScriptSerializer Js = new JavaScriptSerializer { MaxJsonLength = 1 << 24 };
    static readonly object Gate = new object();
    static StreamWriter Out;
    static int Owner;

    static void Send(object o) { lock (Gate) { try { Out.WriteLine(Js.Serialize(o)); Out.Flush(); } catch { Environment.Exit(0); } } }

    static void Main(string[] args) {
        Out = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
        if (args.Length > 0) int.TryParse(args[0], out Owner);
        Start(Windows); Start(Audio); Start(Notifications); Start(Loopback); Start(Media);
        var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        string line;
        while ((line = input.ReadLine()) != null) {
            Dictionary<string, object> m;
            try { m = Js.Deserialize<Dictionary<string, object>>(line); } catch { continue; }
            ThreadPool.QueueUserWorkItem(_ => { object r = null; string err = null; try { r = Handle(m); } catch (Exception e) { err = e.Message; } if (m.ContainsKey("id")) Send(new { t = "reply", id = m["id"], r, err }); });
        }
        Environment.Exit(0);                                  // the app is gone
    }
    static void Start(ThreadStart f) { new Thread(f) { IsBackground = true }.Start(); }
    static string S(Dictionary<string, object> m, string k) { object v; return m.TryGetValue(k, out v) && v != null ? v.ToString() : ""; }

    static object Handle(Dictionary<string, object> m) {
        switch (S(m, "c")) {
            case "find": return Find(S(m, "aumid"), S(m, "name"), m.ContainsKey("x") ? Convert.ToInt32(m["x"]) : 0, m.ContainsKey("y") ? Convert.ToInt32(m["y"]) : 0);
            case "activate": return Activate(S(m, "aumid"), S(m, "name"));
            case "key": { byte vk = Convert.ToByte(m["vk"]); int n = m.ContainsKey("n") ? Convert.ToInt32(m["n"]) : 1; for (int i = 0; i < n; i++) { keybd_event(vk, 0, 1, UIntPtr.Zero); keybd_event(vk, 0, 3, UIntPtr.Zero); Thread.Sleep(12); } return true; }
            case "listen": hear = Convert.ToBoolean(m["on"]); return true;
            case "lock": return LockWorkStation();
            case "shot": return Shot(Convert.ToInt32(m["x"]), Convert.ToInt32(m["y"]), S(m, "dir"));
            case "power": { SYSTEM_POWER_STATUS p; GetSystemPowerStatus(out p); return new { battery = p.BatteryFlag != 128 && p.BatteryLifePercent <= 100, pct = (int)p.BatteryLifePercent, plugged = p.ACLineStatus == 1 }; }
        }
        return null;
    }

    // ---------- windows ----------
    class Win { public IntPtr H; public RECT R; public string Title, Cls; public int Pid; public bool Top; }
    static List<Win> List() {
        var l = new List<Win>();
        EnumWindows((h, _) => {
            if (!IsWindowVisible(h) || IsIconic(h)) return true;
            int cloak; if (DwmGetWindowAttribute(h, 14, out cloak, 4) == 0 && cloak != 0) return true;
            int pid; GetWindowThreadProcessId(h, out pid); if (pid == Owner) return true;
            RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) GetWindowRect(h, out r);
            if (r.R - r.L < 40 || r.B - r.T < 20) return true;
            var t = new StringBuilder(200); GetWindowText(h, t, 200); var c = new StringBuilder(120); GetClassName(h, c, 120);
            long ex = GetWindowLongPtr(h, -20).ToInt64();
            if ((ex & 0x20) != 0 && (ex & 0x80000) != 0) return true;              // click-through overlays
            l.Add(new Win { H = h, R = r, Title = t.ToString(), Cls = c.ToString(), Pid = pid, Top = (ex & 8) != 0 });
            return true;
        }, IntPtr.Zero);
        return l;
    }
    static bool Bar(Win w) { return w.Cls == "Shell_TrayWnd" || w.Cls == "Shell_SecondaryTrayWnd" || w.Title.EndsWith(" dock", StringComparison.OrdinalIgnoreCase); }
    static void Windows() {
        string last = "";
        while (true) {
            try {
                var fg = GetForegroundWindow(); var list = List(); var outp = new List<object>();
                bool full = false; int fx = 0, fy = 0;
                foreach (var w in list) {
                    if (w.Cls == "Progman" || w.Cls == "WorkerW" || w.Cls == "Windows.UI.Core.CoreWindow" && w.H != fg) continue;
                    var mi = new MONITORINFO { cb = 40 }; GetMonitorInfo(MonitorFromWindow(w.H, 2), ref mi);
                    bool covers = w.R.L <= mi.M.L && w.R.T <= mi.M.T && w.R.R >= mi.M.R && w.R.B >= mi.M.B;
                    if (w.H == fg && covers && !Bar(w)) { full = true; fx = (mi.M.L + mi.M.R) / 2; fy = (mi.M.T + mi.M.B) / 2; }
                    bool bar = Bar(w);
                    if (!bar && (w.Title == "" || (w.Top && w.H != fg))) continue;
                    outp.Add(new { h = w.H.ToInt64(), x = w.R.L, y = w.R.T, w = w.R.R - w.R.L, b = w.R.B, bar });
                }
                var li = new LASTINPUTINFO { cb = 8 }; GetLastInputInfo(ref li); int idle = (int)(((uint)Environment.TickCount - li.t) / 1000);
                var body = Js.Serialize(outp) + full + fx + (idle < 2 ? 0 : idle / 5);
                if (body != last) { last = body; Send(new { t = "win", list = outp, full, fx, fy, idle, fg = fg.ToInt64() }); }
            } catch { }
            Thread.Sleep(200);
        }
    }

    // ---------- where is the app that called? ----------
    static string Norm(string s) { return new string((s ?? "").ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray()); }
    static bool Same(string a, string b) { a = Norm(a); b = Norm(b); return a.Length > 1 && b.Length > 1 && (a.Contains(b) || b.Contains(a)); }
    static object Find(string aumid, string name, int nx, int ny) {
        var best = System.Windows.Rect.Empty; double far = 1e18;     // several bars may show it: take the nearest
        foreach (var w in List().Where(Bar)) {
            try {
                var root = AutomationElement.FromHandle(w.H); AutomationElement hit = null;
                foreach (AutomationElement e in root.FindAll(TreeScope.Descendants, Condition.TrueCondition)) {
                    var c = e.Current; if (c.BoundingRectangle.IsEmpty || c.BoundingRectangle.Width < 12 || c.BoundingRectangle.Width > 400) continue;
                    var id = c.AutomationId ?? "";
                    if (aumid != "" && id.IndexOf(aumid, StringComparison.OrdinalIgnoreCase) >= 0) { hit = e; break; }
                    if (hit == null && c.Name != "" && Same(c.Name.Split(new[] { " - " }, StringSplitOptions.None)[0], name)) hit = e;
                }
                if (hit != null) { var r = hit.Current.BoundingRectangle; double d = Math.Abs(r.X - nx) + Math.Abs(r.Y - ny); if (d < far) { far = d; best = r; } }
            } catch { }
        }
        if (!best.IsEmpty) return new { x = (int)best.X, y = (int)best.Y, w = (int)best.Width, h = (int)best.Height, kind = "bar" };
        var win = WindowOf(aumid, name);
        if (win != null) return new { x = win.R.L, y = win.R.T, w = win.R.R - win.R.L, h = win.R.B - win.R.T, kind = "window" };
        return null;
    }
    static Win WindowOf(string aumid, string name) {
        foreach (var w in List()) {
            if (w.Title == "" || Bar(w)) continue; string p = ""; try { p = Process.GetProcessById(w.Pid).ProcessName; } catch { }
            if (Same(p, name) || (aumid != "" && Norm(p).Length > 2 && Norm(aumid).Contains(Norm(p)))) return w;
        }
        return null;
    }
    static object Activate(string aumid, string name) {
        IntPtr h = IntPtr.Zero; var w = WindowOf(aumid, name);
        if (w != null) h = w.H;
        else foreach (var p in Process.GetProcesses()) { if (p.MainWindowHandle != IntPtr.Zero && Same(p.ProcessName, name)) { h = p.MainWindowHandle; break; } }
        if (h != IntPtr.Zero) { if (IsIconic(h)) ShowWindow(h, 9); keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero); return SetForegroundWindow(h); }
        if (aumid == "" || aumid.IndexOfAny(new[] { '"', ' ' }) >= 0) return false;
        Process.Start("explorer.exe", "shell:AppsFolder\\" + aumid); return true;
    }

    // ---------- notifications ----------
    static void Notifications() {
        UserNotificationListener lis; UserNotificationListenerAccessStatus st;
        try { lis = UserNotificationListener.Current; st = lis.RequestAccessAsync().AsTask().Result; } catch (Exception e) { Send(new { t = "access", ok = false, why = (e.InnerException ?? e).Message }); return; }
        Send(new { t = "access", ok = st == UserNotificationListenerAccessStatus.Allowed, why = st.ToString() });
        HashSet<uint> seen = null; int wait = 1200;
        while (true) {
            try {
                if (lis.GetAccessStatus() != UserNotificationListenerAccessStatus.Allowed) { Thread.Sleep(15000); continue; }
                var all = lis.GetNotificationsAsync(NotificationKinds.Toast).AsTask().Result;
                if (seen == null) seen = new HashSet<uint>(all.Select(n => n.Id));
                else {
                    foreach (var n in all) if (seen.Add(n.Id)) {
                        string app = "", aumid = "", logo = "";
                        try { app = n.AppInfo.DisplayInfo.DisplayName; } catch { }
                        try { aumid = n.AppInfo.AppUserModelId; } catch { }
                        try { var s = n.AppInfo.DisplayInfo.GetLogo(new global::Windows.Foundation.Size(96, 96)).OpenReadAsync().AsTask().Result; using (var ms = new MemoryStream()) { s.AsStreamForRead().CopyTo(ms); if (ms.Length < 400000) logo = Convert.ToBase64String(ms.ToArray()); } } catch { }
                        Send(new { t = "notif", app, aumid, logo });          // the text of the message is never read
                    }
                    if (seen.Count > 2000) seen = new HashSet<uint>(all.Select(n => n.Id));
                }
                wait = 1200;
            } catch { wait = Math.Min(wait * 2, 20000); }
            Thread.Sleep(wait);
        }
    }

    // ---------- is music playing? ----------
    static void Audio() {
        IAudioMeterInformation meter = null; DateTime born = DateTime.MinValue; bool quiet = true;
        while (true) {
            try {
                if (meter == null || (DateTime.UtcNow - born).TotalSeconds > 10) {   // follow the default device
                    var en = (IMMDeviceEnumerator)new MMDeviceEnumerator(); IMMDevice d; en.GetDefaultAudioEndpoint(0, 1, out d);
                    object o; var iid = typeof(IAudioMeterInformation).GUID; d.Activate(ref iid, 23, IntPtr.Zero, out o); meter = (IAudioMeterInformation)o; born = DateTime.UtcNow;
                }
                float p; meter.GetPeakValue(out p);
                if (p > .004f || !quiet) Send(new { t = "peak", p = Math.Round(p, 3) });
                quiet = p <= .004f; Thread.Sleep(quiet ? 250 : 50);
            } catch { meter = null; Thread.Sleep(3000); }
        }
    }
    // ---------- what the speakers play, as 16 kHz mono; only while the app asks for it ----------
    static volatile bool hear;
    static void Loopback() {
        while (true) {
            if (!hear) { Thread.Sleep(150); continue; }
            IAudioClient c = null;
            try {
                var en = (IMMDeviceEnumerator)new MMDeviceEnumerator(); IMMDevice d; en.GetDefaultAudioEndpoint(0, 1, out d);
                object o; var iid = typeof(IAudioClient).GUID; Check(d.Activate(ref iid, 23, IntPtr.Zero, out o)); c = (IAudioClient)o;
                IntPtr f; Check(c.GetMixFormat(out f)); int tag = (ushort)Marshal.ReadInt16(f, 0), ch = Marshal.ReadInt16(f, 2), rate = Marshal.ReadInt32(f, 4), bits = Marshal.ReadInt16(f, 14);
                bool flt = tag == 3 || (tag == 0xFFFE && Marshal.ReadInt16(f, 24) == 3);
                Check(c.Initialize(0, 0x20000, 2000000, 0, f, IntPtr.Zero)); Marshal.FreeCoTaskMem(f);
                iid = typeof(IAudioCaptureClient).GUID; Check(c.GetService(ref iid, out o)); var cap = (IAudioCaptureClient)o; Check(c.Start());
                double pos = 0, sum = 0; int cnt = 0; double step = rate / 16000.0; var buf = new byte[1600]; int n = 0; var born = DateTime.UtcNow; float[] fl = new float[0]; short[] sh = new short[0];
                while (hear && (DateTime.UtcNow - born).TotalSeconds < 60) {          // reopen every minute: follows a changed output device
                    int size; Check(cap.GetNextPacketSize(out size)); if (size == 0) { Thread.Sleep(15); continue; }
                    IntPtr p; int frames, flags; long a, b; Check(cap.GetBuffer(out p, out frames, out flags, out a, out b)); int k = frames * ch;
                    if (flt) { if (fl.Length < k) fl = new float[k]; Marshal.Copy(p, fl, 0, k); } else if (bits == 16) { if (sh.Length < k) sh = new short[k]; Marshal.Copy(p, sh, 0, k); } else { cap.ReleaseBuffer(frames); throw new Exception("format"); }
                    for (int i = 0; i < frames; i++) {
                        double v = 0; if ((flags & 2) == 0) { for (int q = 0; q < Math.Min(ch, 2); q++) v += flt ? fl[i * ch + q] : sh[i * ch + q] / 32768.0; v /= Math.Min(ch, 2); }
                        sum += v; cnt++; pos += 1; if (pos < step) continue; pos -= step;
                        short s = (short)Math.Max(-32767, Math.Min(32767, sum / cnt * 32767)); sum = 0; cnt = 0; buf[n++] = (byte)s; buf[n++] = (byte)(s >> 8);
                        if (n == buf.Length) { Send(new { t = "pcm", d = Convert.ToBase64String(buf) }); n = 0; }
                    }
                    cap.ReleaseBuffer(frames);
                }
                c.Stop();
            } catch { Thread.Sleep(2500); }
            if (c != null) Marshal.ReleaseComObject(c);
        }
    }
    static void Check(int hr) { if (hr < 0) Marshal.ThrowExceptionForHR(hr); }

    // ---------- the media player: is it playing, and what ----------
    static void Media() {
        string last = null; global::Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager mgr = null;
        while (true) {
            try {
                if (mgr == null) mgr = global::Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask().Result;
                bool playing = false; string title = "", artist = "", genre = "";
                foreach (var s in mgr.GetSessions()) {
                    if (s.GetPlaybackInfo().PlaybackStatus != global::Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing) continue;
                    playing = true; try { var m = s.TryGetMediaPropertiesAsync().AsTask().Result; title = m.Title; artist = m.Artist; genre = string.Join(" ", m.Genres); } catch { } break;
                }
                var key = playing + title + artist + genre; if (key != last) { last = key; Send(new { t = "media", playing, title, artist, genre }); }
            } catch { mgr = null; Thread.Sleep(5000); }
            Thread.Sleep(1200);
        }
    }
    static object Shot(int x, int y, string dir) {
        var mi = new MONITORINFO { cb = 40 }; GetMonitorInfo(MonitorFromPoint(new POINT { X = x, Y = y }, 2), ref mi); Directory.CreateDirectory(dir);
        var f = Path.Combine(dir, "Eiliq " + DateTime.Now.ToString("yyyy-MM-dd HH-mm-ss") + ".png");
        using (var b = new Bitmap(mi.M.R - mi.M.L, mi.M.B - mi.M.T)) { using (var g = Graphics.FromImage(b)) g.CopyFromScreen(mi.M.L, mi.M.T, 0, 0, b.Size); b.Save(f, ImageFormat.Png); }
        return f;
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMMDeviceEnumerator { [PreserveSig] int EnumAudioEndpoints(int a, int b, out IntPtr c); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMMDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioMeterInformation { [PreserveSig] int GetPeakValue(out float p); }

    [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioClient {
        [PreserveSig] int Initialize(int mode, int flags, long dur, long per, IntPtr fmt, IntPtr sess); [PreserveSig] int GetBufferSize(out int n); [PreserveSig] int GetStreamLatency(out long l); [PreserveSig] int GetCurrentPadding(out int n);
        [PreserveSig] int IsFormatSupported(int m, IntPtr f, IntPtr c); [PreserveSig] int GetMixFormat(out IntPtr f); [PreserveSig] int GetDevicePeriod(out long a, out long b); [PreserveSig] int Start(); [PreserveSig] int Stop(); [PreserveSig] int Reset(); [PreserveSig] int SetEventHandle(IntPtr h);
        [PreserveSig] int GetService(ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
    [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioCaptureClient { [PreserveSig] int GetBuffer(out IntPtr p, out int frames, out int flags, out long a, out long b); [PreserveSig] int ReleaseBuffer(int n); [PreserveSig] int GetNextPacketSize(out int n); }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cb; public RECT M, W; public int F; }
    [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public int cb; public uint t; }
    [StructLayout(LayoutKind.Sequential)] struct SYSTEM_POWER_STATUS { public byte ACLineStatus, BatteryFlag, BatteryLifePercent, F; public int A, B; }
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32")] static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")] static extern bool ShowWindow(IntPtr h, int n);
    [DllImport("user32")] static extern IntPtr MonitorFromWindow(IntPtr h, int f);
    [DllImport("user32")] static extern IntPtr MonitorFromPoint(POINT p, int f);
    [DllImport("user32")] static extern bool GetMonitorInfo(IntPtr h, ref MONITORINFO m);
    [DllImport("user32")] static extern bool GetLastInputInfo(ref LASTINPUTINFO l);
    [DllImport("user32")] static extern void keybd_event(byte vk, byte sc, int f, UIntPtr x);
    [DllImport("user32")] static extern bool LockWorkStation();
    [DllImport("kernel32")] static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS s);
    [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
    [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT v, int s);
}
}
