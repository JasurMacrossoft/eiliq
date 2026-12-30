// Lists the X11 windows for os/linux.js, and raises one when asked ("<id>\n" on stdin). Exits with the app.
#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
static Display *d;
static Window root;
static Atom A(const char *n) { return XInternAtom(d, n, False); }
static int quiet(Display *x, XErrorEvent *e) { (void)x; (void)e; return 0; }   // windows vanish while we look at them
static long *get(Window w, const char *name, unsigned long *n) {
    Atom t; int f; unsigned long rest; unsigned char *p = NULL; *n = 0;
    if (XGetWindowProperty(d, w, A(name), 0, 4096, False, AnyPropertyType, &t, &f, n, &rest, &p) != Success || f != 32) { if (p) XFree(p); *n = 0; return NULL; }
    return (long *)p;
}
static int has(Window w, const char *prop, const char *val) { unsigned long n; long *l = get(w, prop, &n); int r = 0; Atom v = A(val); for (unsigned long i = 0; i < n; i++) if ((Atom)l[i] == v) r = 1; if (l) XFree(l); return r; }
static long one(Window w, const char *prop, long none) { unsigned long n; long *l = get(w, prop, &n); long r = n ? l[0] : none; if (l) XFree(l); return r; }
static void raise_(Window w) {
    XEvent e; memset(&e, 0, sizeof e); e.xclient.type = ClientMessage; e.xclient.window = w; e.xclient.message_type = A("_NET_ACTIVE_WINDOW"); e.xclient.format = 32; e.xclient.data.l[0] = 2;
    XSendEvent(d, root, False, SubstructureRedirectMask | SubstructureNotifyMask, &e); XFlush(d);
}
int main(void) {
    static char out[1 << 16], last[1 << 16];
    if (!(d = XOpenDisplay(NULL))) return 2;
    root = DefaultRootWindow(d); XSetErrorHandler(quiet);
    for (;;) {
        unsigned long n; long *l = get(root, "_NET_CLIENT_LIST_STACKING", &n); if (!l) l = get(root, "_NET_CLIENT_LIST", &n);
        long desk = one(root, "_NET_CURRENT_DESKTOP", 0); size_t o = 0; out[0] = 0;
        for (long i = (long)n - 1; i >= 0; i--) {                                   // front to back
            Window w = (Window)l[i], c; XWindowAttributes a; int x, y; unsigned long k; long on = one(w, "_NET_WM_DESKTOP", desk);
            if (!XGetWindowAttributes(d, w, &a) || a.map_state != IsViewable || (on != desk && (on & 0xffffffffL) != 0xffffffffL)) continue;
            if (has(w, "_NET_WM_STATE", "_NET_WM_STATE_HIDDEN") || has(w, "_NET_WM_WINDOW_TYPE", "_NET_WM_WINDOW_TYPE_DESKTOP")) continue;
            if (!XTranslateCoordinates(d, w, root, 0, 0, &x, &y, &c)) continue;
            int W = a.width, H = a.height; long *f = get(w, "_NET_FRAME_EXTENTS", &k), *g; if (k == 4) { x -= f[0]; y -= f[2]; W += f[0] + f[1]; H += f[2] + f[3]; } if (f) XFree(f);
            g = get(w, "_GTK_FRAME_EXTENTS", &k); if (k == 4) { x += g[0]; y += g[2]; W -= g[0] + g[1]; H -= g[2] + g[3]; } if (g) XFree(g);
            XClassHint h = {0}; XGetClassHint(d, w, &h); char cls[120]; snprintf(cls, sizeof cls, "%s", h.res_class ? h.res_class : ""); for (char *p = cls; *p; p++) if (*p < 32) *p = ' ';
            if (h.res_name) XFree(h.res_name);
            if (h.res_class) XFree(h.res_class);
            if (o < sizeof out - 400) o += (size_t)snprintf(out + o, sizeof out - o, "%lu\t%d\t%d\t%d\t%d\t%d\t%d\t%ld\t%s\n", w, x, y, W, H, has(w, "_NET_WM_WINDOW_TYPE", "_NET_WM_WINDOW_TYPE_DOCK"), has(w, "_NET_WM_STATE", "_NET_WM_STATE_FULLSCREEN"), one(w, "_NET_WM_PID", 0), cls);
        }
        if (l) XFree(l);
        snprintf(out + o, sizeof out - o, ".\t%ld\n", one(root, "_NET_ACTIVE_WINDOW", 0));
        if (strcmp(out, last)) { strcpy(last, out); fputs(out, stdout); fflush(stdout); }
        struct pollfd p = { 0, POLLIN, 0 };
        if (poll(&p, 1, 200) > 0) { char b[64]; ssize_t r = read(0, b, 63); if (r <= 0) return 0; b[r] = 0; Window w = strtoul(b, NULL, 10); if (w) raise_(w); }
    }
}
