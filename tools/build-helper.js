// npm run helper - builds the small native helper for the system you are on
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
process.chdir(path.join(__dirname, '..')); fs.mkdirSync('helper/out', { recursive: true });
const run = (c, ...a) => execFileSync(c, a, { stdio: 'inherit' }), out = 'helper/out/eiliq-helper';
if (process.platform === 'win32') run('dotnet', 'build', 'helper/helper.csproj', '-c', 'Release', '-o', 'helper/out');
else if (process.platform === 'darwin') run('cc', '-arch', 'arm64', '-arch', 'x86_64', '-mmacosx-version-min=13.0', '-O2', '-Wno-four-char-constants', 'helper/mac.c', '-o', out);   // Apple silicon and Intel
else run('gcc', '-O2', '-Wall', 'helper/windows.c', '-o', out, '-lX11');
