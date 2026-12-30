// npm run helper - builds the small native helper for the system you are on
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
process.chdir(path.join(__dirname, '..')); fs.mkdirSync('helper/out', { recursive: true });
const run = (c, ...a) => execFileSync(c, a, { stdio: 'inherit' }), out = 'helper/out/eiliq-helper';
if (process.platform === 'win32') run('dotnet', 'build', 'helper/helper.csproj', '-c', 'Release', '-o', 'helper/out');
else if (process.platform === 'darwin') {                      // one file for Apple silicon and Intel
  for (const a of ['arm64', 'x86_64']) run('swiftc', '-O', '-swift-version', '5', '-target', a + '-apple-macos13.0', 'helper/main.swift', '-o', `${out}-${a}`);
  run('lipo', '-create', `${out}-arm64`, `${out}-x86_64`, '-output', out); for (const a of ['arm64', 'x86_64']) fs.rmSync(`${out}-${a}`);
} else run('gcc', '-O2', '-Wall', 'helper/windows.c', '-o', out, '-lX11');
