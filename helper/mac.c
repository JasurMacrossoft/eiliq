// Eiliq's eyes and hands on macOS. Talks JSON lines over stdin / stdout with the Electron app, like Program.cs does on Windows.
// Apple's frameworks are loaded at run time and declared here, so this file needs no macOS SDK and also builds with `zig cc`.
#include <dlfcn.h>
#include <errno.h>
#include <libproc.h>
#include <math.h>
#include <pthread.h>
#include <spawn.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/proc_info.h>
#include <sys/wait.h>
#include <unistd.h>

typedef const void *Ref; typedef void *Obj; typedef long Idx; typedef uint32_t Dev;
typedef struct { double x, y; } Pt; typedef struct { double w, h; } Sz; typedef struct { Pt o; Sz s; } Rect;
typedef struct { uint32_t sel, scope, el; } Addr;
typedef struct { uint32_t ch, bytes; void *data; } Buf; typedef struct { uint32_t n; Buf b[1]; } BufList;
typedef struct { double rate; uint32_t id, flags, bpp, fpp, bpf, ch, bits, res; } Format;
typedef int32_t (*IOProc)(Dev, const void *, const BufList *, const void *, BufList *, const void *, void *);
typedef void (*Heard)(Ref, void *, Ref, const void *, Ref);

#define API(X) \
    X(void, CFRelease, (Ref)) X(Ref, CFRetain, (Ref)) X(Idx, CFArrayGetCount, (Ref)) X(Ref, CFArrayGetValueAtIndex, (Ref, Idx)) X(Ref, CFDictionaryGetValue, (Ref, Ref)) \
    X(Ref, CFStringCreateWithCString, (Ref, const char *, uint32_t)) X(unsigned char, CFStringGetCString, (Ref, char *, Idx, uint32_t)) X(unsigned long, CFGetTypeID, (Ref)) X(unsigned long, CFStringGetTypeID, (void)) \
    X(unsigned long, CFNumberGetTypeID, (void)) X(unsigned char, CFNumberGetValue, (Ref, Idx, void *)) X(unsigned char, CFBooleanGetValue, (Ref)) X(unsigned long, CFBooleanGetTypeID, (void)) X(Ref, CFURLCopyFileSystemPath, (Ref, Idx)) X(unsigned long, CFURLGetTypeID, (void)) \
    X(Ref, CFNotificationCenterGetDistributedCenter, (void)) X(void, CFNotificationCenterAddObserver, (Ref, const void *, Heard, Ref, const void *, Idx)) X(void, CFRunLoopRun, (void)) \
    X(Ref, CGWindowListCopyWindowInfo, (uint32_t, uint32_t)) X(bool, CGRectMakeWithDictionaryRepresentation, (Ref, Rect *)) X(int32_t, CGGetDisplaysWithPoint, (Pt, uint32_t, uint32_t *, uint32_t *)) X(Rect, CGDisplayBounds, (uint32_t)) \
    X(double, CGEventSourceSecondsSinceLastEventType, (int32_t, uint32_t)) X(void, CGEventPost, (uint32_t, Obj)) \
    X(unsigned char, AXIsProcessTrusted, (void)) X(Ref, AXUIElementCreateApplication, (pid_t)) X(int32_t, AXUIElementCopyAttributeValue, (Ref, Ref, Ref *)) X(unsigned char, AXValueGetValue, (Ref, uint32_t, void *)) \
    X(int32_t, AudioObjectGetPropertyData, (Dev, const Addr *, uint32_t, const void *, uint32_t *, void *)) X(int32_t, AudioObjectGetPropertyDataSize, (Dev, const Addr *, uint32_t, const void *, uint32_t *)) \
    X(int32_t, AudioDeviceCreateIOProcID, (Dev, IOProc, void *, IOProc *)) X(int32_t, AudioDeviceDestroyIOProcID, (Dev, IOProc)) X(int32_t, AudioDeviceStart, (Dev, IOProc)) X(int32_t, AudioDeviceStop, (Dev, IOProc)) \
    X(int32_t, AudioHardwareCreateAggregateDevice, (Ref, Dev *)) X(int32_t, AudioHardwareDestroyAggregateDevice, (Dev)) \
    X(Ref, IOPSCopyPowerSourcesInfo, (void)) X(Ref, IOPSCopyPowerSourcesList, (Ref)) X(Ref, IOPSGetPowerSourceDescription, (Ref, Ref)) \
    X(Obj, objc_getClass, (const char *)) X(Obj, sel_registerName, (const char *)) X(void *, objc_autoreleasePoolPush, (void)) X(void, objc_autoreleasePoolPop, (void *))
#define X(r, n, a) static r (*n) a;
API(X)
#undef X
static void (*objc_msgSend)(void);
static int32_t (*AudioHardwareCreateProcessTap)(Obj, Dev *), (*AudioHardwareDestroyProcessTap)(Dev);   // macOS 14.2 and later
#define MSG(r, ...) ((r (*)(Obj, Obj, ##__VA_ARGS__))objc_msgSend)
#define SEL(n) sel_registerName(n)
#define CLS(n) objc_getClass(n)

static pid_t owner; static volatile int hear;
static pthread_mutex_t gate = PTHREAD_MUTEX_INITIALIZER;
static void out(const char *s, size_t n) { while (n) { ssize_t k = write(1, s, n); if (k < 0 && errno == EINTR) continue; if (k <= 0) _exit(0); s += k; n -= (size_t)k; } }
static void send_(const char *s) { pthread_mutex_lock(&gate); out(s, strlen(s)); out("\n", 1); pthread_mutex_unlock(&gate); }
static void say(const char *f, ...) { char b[4096]; va_list a; va_start(a, f); vsnprintf(b, sizeof b, f, a); va_end(a); send_(b); }

static Ref S(const char *s) { return CFStringCreateWithCString(NULL, s, 0x08000100); }
static char *text(Ref v, char *b, size_t n) { b[0] = 0; if (v && CFGetTypeID(v) == CFStringGetTypeID() && !CFStringGetCString(v, b, (Idx)n, 0x08000100)) b[0] = 0; return b; }
static double num(Ref v, double none) { double d = none; if (v && CFGetTypeID(v) == CFNumberGetTypeID()) CFNumberGetValue(v, 13, &d); return d; }   // 13: double
static Ref at(Ref d, const char *k) { Ref s = S(k), v = CFDictionaryGetValue(d, s); CFRelease(s); return v; }
static char *esc(const char *s, char *b, size_t n) { size_t o = 0; for (; *s && o + 3 < n; s++) { if (*s == '"' || *s == '\\') b[o++] = '\\'; b[o++] = (unsigned char)*s < 32 ? ' ' : *s; } b[o] = 0; return b; }
static void norm(const char *s, char *b, size_t n) { size_t o = 0; for (; *s && o + 1 < n; s++) { unsigned char c = (unsigned char)*s; if (c >= 'A' && c <= 'Z') c += 32; if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c > 127) b[o++] = (char)c; } b[o] = 0; }
static bool same(const char *a, const char *b) { char x[256], y[256]; norm(a, x, sizeof x); norm(b, y, sizeof y); return strlen(x) > 1 && strlen(y) > 1 && (strstr(x, y) || strstr(y, x)); }
static bool run(char *const a[]) { extern char **environ; pid_t p; int st; posix_spawn_file_actions_t f; posix_spawn_file_actions_init(&f); posix_spawn_file_actions_addopen(&f, 0, "/dev/null", 0, 0); posix_spawn_file_actions_addopen(&f, 1, "/dev/null", 1, 0); int e = posix_spawn(&p, a[0], &f, NULL, a, environ); posix_spawn_file_actions_destroy(&f); return !e && waitpid(p, &st, 0) == p && WIFEXITED(st) && !WEXITSTATUS(st); }

// ---------- windows, front to back, in points; needs no permission ----------
typedef struct { int id; Rect r; char app[128]; } Win;
static int windows(Win *w, int max) {
    Ref l = CGWindowListCopyWindowInfo(17, 0); int n = 0; if (!l) return 0;               // on screen only, no desktop elements
    for (Idx i = 0, c = CFArrayGetCount(l); i < c && n < max; i++) {
        Ref d = CFArrayGetValueAtIndex(l, i), b = at(d, "kCGWindowBounds"); Rect r;
        if (num(at(d, "kCGWindowLayer"), 1) != 0 || num(at(d, "kCGWindowAlpha"), 1) < .05 || (pid_t)num(at(d, "kCGWindowOwnerPID"), 0) == owner || !b || !CGRectMakeWithDictionaryRepresentation(b, &r) || r.s.w < 40 || r.s.h < 20) continue;
        w[n].id = (int)num(at(d, "kCGWindowNumber"), 0); w[n].r = r; text(at(d, "kCGWindowOwnerName"), w[n].app, sizeof w[n].app); n++;
    }
    CFRelease(l); return n;
}
static void *watchWindows(void *_) {
    static Win w[200]; static char b[32768], last[32768];
    for (;; usleep(200000)) {
        void *pool = objc_autoreleasePoolPush(); int n = windows(w, 200), full = 0; Pt mid = { 0, 0 };
        if (n) { uint32_t d, k = 0; Rect r = w[0].r; CGGetDisplaysWithPoint((Pt){ r.o.x + r.s.w / 2, r.o.y + r.s.h / 2 }, 1, &d, &k); if (k) { Rect s = CGDisplayBounds(d); full = r.o.x <= s.o.x && r.o.y <= s.o.y && r.o.x + r.s.w >= s.o.x + s.s.w && r.o.y + r.s.h >= s.o.y + s.s.h; mid = (Pt){ s.o.x + s.s.w / 2, s.o.y + s.s.h / 2 }; } }
        int idle = (int)CGEventSourceSecondsSinceLastEventType(0, ~0u), step = idle < 2 ? 0 : idle / 5; size_t o = 0; static int lastStep = -1;
        o += (size_t)snprintf(b + o, sizeof b - o, "{\"t\":\"win\",\"full\":%s,\"fx\":%d,\"fy\":%d,\"fg\":%d,\"list\":[", full ? "true" : "false", (int)mid.x, (int)mid.y, n ? w[0].id : 0);
        for (int i = 0; i < n && o < sizeof b - 200; i++) o += (size_t)snprintf(b + o, sizeof b - o, "%s{\"h\":%d,\"x\":%d,\"y\":%d,\"w\":%d,\"b\":%d,\"bar\":false}", i ? "," : "", w[i].id, (int)w[i].r.o.x, (int)w[i].r.o.y, (int)w[i].r.s.w, (int)(w[i].r.o.y + w[i].r.s.h));
        if (strcmp(b, last) || step != lastStep) { strcpy(last, b); lastStep = step; snprintf(b + o, sizeof b - o, "],\"idle\":%d}", idle); send_(b); }
        objc_autoreleasePoolPop(pool);
    }
    return _;
}

// ---------- the Dock: where is an app, and does it wear a new badge? Needs the Accessibility permission ----------
typedef struct { char title[128], path[512], badge[32]; Rect r; } Item;
static Ref attr(Ref e, const char *k) { Ref s = S(k), v = NULL; int32_t err = AXUIElementCopyAttributeValue(e, s, &v); CFRelease(s); return err ? NULL : v; }
static void attrText(Ref e, const char *k, char *b, size_t n) { Ref v = attr(e, k); text(v, b, n); if (v) CFRelease(v); }
static pid_t dockPid(void) {
    static pid_t p; char b[PROC_PIDPATHINFO_MAXSIZE]; const char *is = "/Dock.app/Contents/MacOS/Dock"; size_t k = strlen(is);
    #define DOCK(q) (proc_pidpath(q, b, sizeof b) > 0 && strlen(b) > k && !strcmp(b + strlen(b) - k, is))
    if (p && DOCK(p)) return p; static pid_t l[8192]; int n = proc_listallpids(l, sizeof l); for (int i = 0; i < n; i++) if (DOCK(l[i])) return p = l[i]; return p = 0;
}
static int dock(Item *it, int max) {
    pid_t p; if (!AXIsProcessTrusted() || !(p = dockPid())) return 0; Ref app = AXUIElementCreateApplication(p), lists = attr(app, "AXChildren"); int n = 0;
    for (Idx i = 0; lists && i < CFArrayGetCount(lists); i++) {
        Ref kids = attr(CFArrayGetValueAtIndex(lists, i), "AXChildren"); if (!kids) continue;
        for (Idx j = 0; j < CFArrayGetCount(kids) && n < max; j++) {
            Ref e = CFArrayGetValueAtIndex(kids, j), v; char role[64]; attrText(e, "AXSubrole", role, sizeof role); if (strcmp(role, "AXApplicationDockItem")) continue; Item *q = &it[n++]; memset(q, 0, sizeof *q);
            attrText(e, "AXTitle", q->title, sizeof q->title); attrText(e, "AXStatusLabel", q->badge, sizeof q->badge);
            if ((v = attr(e, "AXURL"))) { if (CFGetTypeID(v) == CFURLGetTypeID()) { Ref s = CFURLCopyFileSystemPath(v, 0); text(s, q->path, sizeof q->path); if (s) CFRelease(s); } CFRelease(v); }
            if ((v = attr(e, "AXPosition"))) { AXValueGetValue(v, 1, &q->r.o); CFRelease(v); } if ((v = attr(e, "AXSize"))) { AXValueGetValue(v, 2, &q->r.s); CFRelease(v); }
        }
        CFRelease(kids);
    }
    if (lists) CFRelease(lists); CFRelease(app); return n;
}
static char *icon(const char *path) {                          // PNG as base64, owned by the caller
    if (!*path) return NULL; Ref p = S(path); if (!p) return NULL; Obj ws = MSG(Obj)(CLS("NSWorkspace"), SEL("sharedWorkspace")), img = MSG(Obj, Ref)(ws, SEL("iconForFile:"), p); CFRelease(p); if (!img) return NULL;
    Rect r = { { 0, 0 }, { 96, 96 } }; Obj cg = MSG(Obj, Rect *, Obj, Obj)(img, SEL("CGImageForProposedRect:context:hints:"), &r, NULL, NULL); if (!cg) return NULL;
    Obj rep = MSG(Obj, Obj)(MSG(Obj)(CLS("NSBitmapImageRep"), SEL("alloc")), SEL("initWithCGImage:"), cg), png = rep ? MSG(Obj, unsigned long, Obj)(rep, SEL("representationUsingType:properties:"), 4, MSG(Obj)(CLS("NSDictionary"), SEL("dictionary"))) : NULL; char *b = NULL;
    if (png && MSG(unsigned long)(png, SEL("length")) < 300000) b = strdup(MSG(const char *)(MSG(Obj, unsigned long)(png, SEL("base64EncodedStringWithOptions:"), 0), SEL("UTF8String"))); if (rep) MSG(void)(rep, SEL("release")); return b;
}
static void *watchDock(void *_) {
    static Item a[128], old[128]; int was = -1, ok = -1;
    for (;; usleep(1500000)) {
        void *pool = objc_autoreleasePoolPush(); int t = !!AXIsProcessTrusted(); if (t != ok) { ok = t; say("{\"t\":\"access\",\"ok\":%s}", t ? "true" : "false"); }
        int n = t ? dock(a, 128) : 0;
        for (int i = 0; i < n && was >= 0; i++) {
            const char *o = ""; for (int j = 0; j < was; j++) if (!strcmp(old[j].path, a[i].path)) o = old[j].badge; if (!a[i].badge[0] || !strcmp(o, a[i].badge) || (atoi(o) > 0 && atoi(a[i].badge) > 0 && atoi(a[i].badge) < atoi(o))) continue;
            char x[300], y[1100], *g = icon(a[i].path); size_t k = (g ? strlen(g) : 0) + 1600; char *m = malloc(k); snprintf(m, k, "{\"t\":\"notif\",\"app\":\"%s\",\"aumid\":\"%s\",\"logo\":\"%s\"}", esc(a[i].title, x, sizeof x), esc(a[i].path, y, sizeof y), g ? g : ""); send_(m); free(m); free(g);
        }
        if (n) { memcpy(old, a, sizeof a); was = n; } objc_autoreleasePoolPop(pool);
    }
    return _;
}

// ---------- what the speakers play, as 16 kHz mono ----------
static int32_t prop(Dev id, uint32_t sel, void *v, uint32_t n) { Addr a = { sel, 'glob', 0 }; return AudioObjectGetPropertyData(id, &a, 0, NULL, &n, v); }
static int processes(Dev *l, int max) { Addr a = { 'prs#', 'glob', 0 }; uint32_t n = 0; if (AudioObjectGetPropertyDataSize(1, &a, 0, NULL, &n)) return 0; if (n > (uint32_t)max * 4) n = (uint32_t)max * 4; return AudioObjectGetPropertyData(1, &a, 0, NULL, &n, l) ? 0 : (int)(n / 4); }
static bool mine(Dev p) { pid_t pid = 0; struct proc_bsdinfo i; if (prop(p, 'ppid', &pid, 4)) return true; return pid == owner || pid == getpid() || (proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &i, sizeof i) > 0 && (pid_t)i.pbi_ppid == owner); }
static bool busy(void) { Dev l[512]; int n = processes(l, 512); for (int i = 0; i < n; i++) { uint32_t on = 0; if (!prop(l[i], 'piro', &on, 4) && on && !mine(l[i])) return true; } return false; }
static Dev output(void) { Dev d = 0; return prop(1, 'dOut', &d, 4) ? 0 : d; }

static struct { double step, pos, sum; int cnt, n, seen; float top; bool zero; unsigned char pcm[1600]; } mix;
static void b64(const unsigned char *s, int n, char *o) { static const char *t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; int i = 0; for (; i + 2 < n; i += 3) { uint32_t v = (uint32_t)(s[i] << 16 | s[i + 1] << 8 | s[i + 2]); *o++ = t[v >> 18]; *o++ = t[v >> 12 & 63]; *o++ = t[v >> 6 & 63]; *o++ = t[v & 63]; } if (i < n) { uint32_t v = (uint32_t)(s[i] << 16 | (i + 1 < n ? s[i + 1] << 8 : 0)); *o++ = t[v >> 18]; *o++ = t[v >> 12 & 63]; *o++ = i + 1 < n ? t[v >> 6 & 63] : '='; *o++ = '='; } *o = 0; }
static void feed(const float *p, int frames, int ch) {
    for (int i = 0; i < frames; i++) {
        float v = p[i * ch], a = fabsf(v); if (a > mix.top) mix.top = a; mix.sum += v; mix.cnt++; mix.pos += 1; mix.seen++;
        if (mix.pos < mix.step) continue; mix.pos -= mix.step; double s = mix.sum / mix.cnt * 32767; mix.sum = 0; mix.cnt = 0;
        if (!hear) { mix.n = 0; continue; } int16_t q = (int16_t)(s > 32767 ? 32767 : s < -32767 ? -32767 : s); mix.pcm[mix.n++] = (unsigned char)(q & 255); mix.pcm[mix.n++] = (unsigned char)((q >> 8) & 255);
        if (mix.n == 1600) { char m[2200] = "{\"t\":\"pcm\",\"d\":\""; b64(mix.pcm, 1600, m + strlen(m)); strcat(m, "\"}"); send_(m); mix.n = 0; }
    }
    if (mix.seen >= mix.step * 800) { if (mix.top > .004f || !mix.zero) say("{\"t\":\"peak\",\"p\":%.4f}", mix.top); mix.zero = mix.top <= .004f; mix.top = 0; mix.seen = 0; }
}
static int32_t onSound(Dev d, const void *t, const BufList *in, const void *it, BufList *o, const void *ot, void *c) { (void)d; (void)t; (void)it; (void)o; (void)ot; (void)c; if (in && in->n) { const Buf *b = &in->b[in->n - 1]; if (b->data && b->ch) feed(b->data, (int)(b->bytes / 4 / b->ch), (int)b->ch); } return 0; }   // the tap comes after the device's own inputs

static Obj number(long v) { return MSG(Obj, long)(CLS("NSNumber"), SEL("numberWithInteger:"), v); }
static Obj list(void) { return MSG(Obj)(CLS("NSMutableArray"), SEL("array")); }
static Obj dict(void) { return MSG(Obj)(CLS("NSMutableDictionary"), SEL("dictionary")); }
static void put(Obj d, const char *k, Obj v) { Ref s = S(k); if (v) MSG(void, Obj, Ref)(d, SEL("setObject:forKey:"), v, s); CFRelease(s); }
static void add(Obj a, Obj v) { MSG(void, Obj)(a, SEL("addObject:"), v); }
static int32_t listen_(void) {                                 // the tap exists only while another app plays something
    Dev l[512], tap = 0, agg = 0, dev = output(); IOProc io = NULL; int n = processes(l, 512); Obj own = list(); for (int i = 0; i < n; i++) if (mine(l[i])) add(own, number(l[i]));
    Obj c = CLS("CATapDescription"); if (!c || !dev) return -1; Obj d = MSG(Obj, Obj)(MSG(Obj)(c, SEL("alloc")), SEL("initMonoGlobalTapButExcludeProcesses:"), own); if (!d) return -2; MSG(void, signed char)(d, SEL("setPrivate:"), 1);
    int32_t e = AudioHardwareCreateProcessTap(d, &tap); Format f = { 0 }; Ref uid = NULL;
    if (!e) e = prop(tap, 'tfmt', &f, sizeof f); if (!e) e = prop(dev, 'uid ', &uid, sizeof uid);
    if (!e) {
        Obj spec = dict(), subs = list(), taps = list(), sub = dict(), t = dict(), id = MSG(Obj)(MSG(Obj)(CLS("NSUUID"), SEL("UUID")), SEL("UUIDString")); Ref name = S("Eiliq");
        put(sub, "uid", (Obj)uid); add(subs, sub); put(t, "uid", MSG(Obj)(MSG(Obj)(d, SEL("UUID")), SEL("UUIDString"))); put(t, "drift", number(1)); add(taps, t);
        put(spec, "name", (Obj)name); put(spec, "uid", id); put(spec, "master", (Obj)uid); put(spec, "private", number(1)); put(spec, "stacked", number(0)); put(spec, "tapautostart", number(1)); put(spec, "subdevices", subs); put(spec, "taps", taps); CFRelease(name);
        e = AudioHardwareCreateAggregateDevice(spec, &agg);
    }
    if (!e) {
        memset(&mix, 0, sizeof mix); mix.zero = true; mix.step = (f.rate > 0 ? f.rate : 48000) / 16000; e = AudioDeviceCreateIOProcID(agg, onSound, NULL, &io); if (!e) e = AudioDeviceStart(agg, io);
        for (int idle = 0; !e && idle < 4 && output() == dev;) { usleep(700000); idle = busy() ? 0 : idle + 1; }
        if (io) { AudioDeviceStop(agg, io); AudioDeviceDestroyIOProcID(agg, io); }
    }
    if (agg) AudioHardwareDestroyAggregateDevice(agg); if (tap) AudioHardwareDestroyProcessTap(tap); if (uid) CFRelease(uid); MSG(void)(d, SEL("release")); return e;
}
static void *watchSound(void *_) { for (int bad = 0; bad < 5; usleep(700000)) { if (!busy()) continue; void *pool = objc_autoreleasePoolPush(); int32_t e = listen_(); objc_autoreleasePoolPop(pool); if (e) { bad++; say("{\"t\":\"log\",\"m\":\"audio tap: %d\"}", e); sleep(3); } else bad = 0; } return _; }

// ---------- Music and Spotify tell everyone what they play ----------
static void onMedia(Ref c, void *o, Ref n, const void *obj, Ref i) {
    (void)c; (void)o; (void)n; (void)obj; if (!i) return; char s[32], b[3][400], e[3][800]; const char *k[3] = { "Name", "Artist", "Genre" }; text(at(i, "Player State"), s, sizeof s); for (int j = 0; j < 3; j++) esc(text(at(i, k[j]), b[j], sizeof b[j]), e[j], sizeof e[j]);
    say("{\"t\":\"media\",\"playing\":%s,\"title\":\"%s\",\"artist\":\"%s\",\"genre\":\"%s\"}", strcmp(s, "Playing") ? "false" : "true", e[0], e[1], e[2]);
}

// ---------- hands ----------
static bool script(const char *s) { return run((char *const[]){ "/usr/bin/osascript", "-e", (char *)s, NULL }); }
static bool key(int vk, int n) {
    char b[200]; if (vk == 0xAF || vk == 0xAE) { snprintf(b, sizeof b, "set volume output volume ((output volume of (get volume settings)) %c %d)", vk == 0xAF ? '+' : '-', n * 2); return script(b); }
    if (vk == 0xAD) return script("set volume output muted (not (output muted of (get volume settings)))");
    long k = vk == 0xB3 ? 16 : vk == 0xB0 ? 17 : vk == 0xB1 ? 18 : 0; if (!k || !AXIsProcessTrusted()) return false;
    for (int up = 0; up < 2; up++) { Obj e = MSG(Obj, unsigned long, Pt, unsigned long, double, long, Obj, short, long, long)(CLS("NSEvent"), SEL("otherEventWithType:location:modifierFlags:timestamp:windowNumber:context:subtype:data1:data2:"), 14, (Pt){ 0, 0 }, up ? 0xB00 : 0xA00, 0, 0, NULL, 8, k << 16 | (up ? 0xB : 0xA) << 8, -1), g = e ? MSG(Obj)(e, SEL("CGEvent")) : NULL; if (g) CGEventPost(0, g); }
    return true;
}
static bool lock(void) { void *h = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_LAZY); int (*f)(void) = h ? (int (*)(void))dlsym(h, "SACLockScreenImmediate") : NULL; return f && f() == 0; }
static void reply(int id, const char *r) { say("{\"t\":\"reply\",\"id\":%d,\"r\":%s}", id, r); }
static void rect(Rect r, const char *kind, char *b, size_t n) { snprintf(b, n, "{\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"kind\":\"%s\"}", (int)r.o.x, (int)r.o.y, (int)r.s.w, (int)r.s.h, kind); }
static void handle(Ref m) {
    char c[32], path[512], name[256], r[256] = "null"; text(at(m, "c"), c, sizeof c); text(at(m, "aumid"), path, sizeof path); text(at(m, "name"), name, sizeof name); int id = (int)num(at(m, "id"), 0); bool ok = false; size_t pl = strlen(path);
    if (!strcmp(c, "listen")) { Ref v = at(m, "on"); hear = v && CFGetTypeID(v) == CFBooleanGetTypeID() && CFBooleanGetValue(v); }
    else if (!strcmp(c, "find")) {
        Item *a = calloc(128, sizeof *a); Win *w = calloc(200, sizeof *w); int n = dock(a, 128), hit = -1; for (int i = 0; i < n; i++) if (pl && !strcmp(a[i].path, path)) { hit = i; break; } for (int i = 0; hit < 0 && i < n; i++) if (same(a[i].title, name)) hit = i;
        if (hit >= 0 && a[hit].r.s.w > 8) rect(a[hit].r, "bar", r, sizeof r); else { n = windows(w, 200); for (int i = 0; i < n; i++) if (same(w[i].app, name)) { rect(w[i].r, "window", r, sizeof r); break; } } free(a); free(w);
    }
    else if (!strcmp(c, "activate")) {
        if (pl > 4 && path[0] == '/' && !strcmp(path + pl - 4, ".app")) ok = run((char *const[]){ "/usr/bin/open", path, NULL });
        else { Win *w = calloc(200, sizeof *w); int n = windows(w, 200); for (int i = 0; i < n; i++) if (same(w[i].app, name)) { ok = run((char *const[]){ "/usr/bin/open", "-a", w[i].app, NULL }); break; } free(w); }
        strcpy(r, ok ? "true" : "false");
    }
    else if (!strcmp(c, "key")) strcpy(r, key((int)num(at(m, "vk"), 0), (int)num(at(m, "n"), 1)) ? "true" : "false");
    else if (!strcmp(c, "lock")) strcpy(r, lock() ? "true" : "false");
    else if (!strcmp(c, "power")) {
        strcpy(r, "{\"battery\":false,\"pct\":0,\"plugged\":true}"); Ref i = IOPSCopyPowerSourcesInfo(), l = i ? IOPSCopyPowerSourcesList(i) : NULL; char s[64];
        for (Idx k = 0; l && k < CFArrayGetCount(l); k++) { Ref d = IOPSGetPowerSourceDescription(i, CFArrayGetValueAtIndex(l, k)); if (d && !strcmp(text(at(d, "Type"), s, sizeof s), "InternalBattery")) snprintf(r, sizeof r, "{\"battery\":true,\"pct\":%d,\"plugged\":%s}", (int)num(at(d, "Current Capacity"), 0), strcmp(text(at(d, "Power Source State"), s, sizeof s), "AC Power") ? "false" : "true"); }
        if (l) CFRelease(l); if (i) CFRelease(i);
    }
    if (id) reply(id, r);
}
static void *commands(void *_) {
    char *l = NULL; size_t cap = 0; ssize_t n;
    while ((n = getline(&l, &cap, stdin)) > 0) {
        void *pool = objc_autoreleasePoolPush(); Obj d = MSG(Obj, const void *, unsigned long)(CLS("NSData"), SEL("dataWithBytes:length:"), l, (unsigned long)n), m = MSG(Obj, Obj, unsigned long, Obj *)(CLS("NSJSONSerialization"), SEL("JSONObjectWithData:options:error:"), d, 0, NULL);
        if (m && MSG(signed char, Obj)(m, SEL("isKindOfClass:"), CLS("NSDictionary"))) handle(m); objc_autoreleasePoolPop(pool);
    }
    _exit(0);                                                  // the app is gone
    return _;
}
static void thread(void *(*f)(void *)) { pthread_t t; pthread_attr_t a; pthread_attr_init(&a); pthread_attr_setstacksize(&a, 1 << 20); pthread_create(&t, &a, f, NULL); }

int main(int argc, char **argv) {
    if (argc > 1) owner = atoi(argv[1]);
    const char *fw[] = { "CoreFoundation", "Foundation", "CoreGraphics", "ApplicationServices", "AppKit", "CoreAudio", "IOKit" }; char p[200]; dlopen("/usr/lib/libobjc.A.dylib", RTLD_NOW | RTLD_GLOBAL);
    for (size_t i = 0; i < sizeof fw / sizeof *fw; i++) { snprintf(p, sizeof p, "/System/Library/Frameworks/%s.framework/%s", fw[i], fw[i]); if (!dlopen(p, RTLD_NOW | RTLD_GLOBAL)) say("{\"t\":\"log\",\"m\":\"cannot load %s\"}", fw[i]); }
    #define X(r, n, a) if (!(*(void **)&n = dlsym(RTLD_DEFAULT, #n))) { say("{\"t\":\"log\",\"m\":\"missing %s\"}", #n); return 3; }
    API(X)
    if (!(*(void **)&objc_msgSend = dlsym(RTLD_DEFAULT, "objc_msgSend"))) return 3;
    *(void **)&AudioHardwareCreateProcessTap = dlsym(RTLD_DEFAULT, "AudioHardwareCreateProcessTap"); *(void **)&AudioHardwareDestroyProcessTap = dlsym(RTLD_DEFAULT, "AudioHardwareDestroyProcessTap");
    const char *say_[] = { "com.apple.Music.playerInfo", "com.spotify.client.PlaybackStateChanged" }; for (int i = 0; i < 2; i++) CFNotificationCenterAddObserver(CFNotificationCenterGetDistributedCenter(), &owner, onMedia, S(say_[i]), NULL, 4);   // 4: deliver immediately
    thread(watchWindows); thread(watchDock); thread(commands); if (AudioHardwareCreateProcessTap && AudioHardwareDestroyProcessTap) thread(watchSound);
    for (;;) { CFRunLoopRun(); sleep(1); }
}
