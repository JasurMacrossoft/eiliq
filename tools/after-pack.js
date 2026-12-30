// Linux: start through a tiny script. It asks for X11 (Wayland does not let a window place itself, so the robot could not walk)
// and turns Chromium's sandbox off only for the AppImage on systems that forbid it (Ubuntu 24.04+).
const fs = require('fs'), path = require('path');
module.exports = async c => {
  if (c.electronPlatformName !== 'linux') return; const bin = path.join(c.appOutDir, 'eiliq'); fs.renameSync(bin, bin + '.bin');
  fs.writeFileSync(bin, `#!/bin/sh
here="$(dirname "$(readlink -f "$0")")"
if [ -n "$APPIMAGE" ] && ! unshare --user true 2>/dev/null; then set -- --no-sandbox "$@"; fi
exec "$here/eiliq.bin" --ozone-platform=x11 "$@"
`, { mode: 0o755 });
};
