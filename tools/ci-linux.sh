# Runs the app, then the finished packages, on a small virtual desktop. Used by .github/workflows/build.yml
set -x; mkdir -p shots; sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=1
export DISPLAY=:7 XDG_RUNTIME_DIR=/tmp/run-eiliq; mkdir -p -m 700 $XDG_RUNTIME_DIR; Xvfb :7 -screen 0 1440x900x24 +extension Composite & sleep 2
eval "$(dbus-launch --sh-syntax)"; xsetroot -solid '#31507a'; openbox & sleep 1; picom --backend xrender & dunst & pulseaudio --start --exit-idle-time=-1; sleep 1; pactl load-module module-null-sink sink_name=out; pactl set-default-sink out
npm run dist -- --linux --x64 || exit 1; ls -la release
# the checks run without Chromium's sandbox: an unpacked Electron has no profile that allows it here
EILIQ_TEST="$PWD/shots|tools/ci-check.js" timeout 150 npx electron . --ozone-platform=x11 --no-sandbox 2>&1 | grep -vE "ERROR:|WARNING:" | tee shots/log.txt
pkill xterm
sudo apt-get install -yq ./release/Eiliq-linux-amd64.deb || exit 1
(timeout 25 eiliq > shots/deb.txt 2>&1 &) ; sleep 14; import -window root shots/7-deb.png; pgrep -fa eiliq.bin | head -3 | tee -a shots/deb.txt; ls ~/.config/autostart; cat ~/.config/autostart/eiliq.desktop; sleep 14
chmod +x release/*.AppImage; (timeout 25 release/Eiliq-linux-x86_64.AppImage > shots/appimage.txt 2>&1 &) ; sleep 16; import -window root shots/8-appimage.png; pgrep -fa eiliq.bin | head -3 | tee -a shots/appimage.txt; cat ~/.config/autostart/eiliq.desktop; sleep 11
grep -q "FAIL" shots/log.txt && exit 1; grep -q "RESULT" shots/log.txt && test -s shots/deb.txt && grep -q eiliq.bin shots/deb.txt && grep -q eiliq.bin shots/appimage.txt
