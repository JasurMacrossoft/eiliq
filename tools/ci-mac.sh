# Runs the app, then the finished disk images, on the build Mac. Used by .github/workflows/build.yml
set -x; mkdir -p shots; npm run dist -- --mac || exit 1; ls -la release
limit() { perl -e 'alarm shift; exec @ARGV' "$@"; }
EILIQ_TEST="$PWD/shots|tools/ci-check.js" limit 150 npx electron . 2>&1 | tee shots/log.txt
osascript -e 'quit app "TextEdit"'
hdiutil attach -nobrowse -mountpoint /tmp/eiliq release/Eiliq-mac-arm64.dmg && cp -R /tmp/eiliq/Eiliq.app /Applications/ && hdiutil detach /tmp/eiliq
codesign --verify --deep --strict --verbose=2 /Applications/Eiliq.app 2>&1 | tee shots/sign.txt; lipo -archs /Applications/Eiliq.app/Contents/Resources/helper/eiliq-helper
open /Applications/Eiliq.app; sleep 14; screencapture -x shots/7-dmg.png; pgrep -fl Eiliq | tee shots/dmg.txt
grep -q "RESULT" shots/log.txt && grep -q "eiliq-helper" shots/dmg.txt && ! grep -vE "hears the speakers|RESULT" shots/log.txt | grep -q FAIL
