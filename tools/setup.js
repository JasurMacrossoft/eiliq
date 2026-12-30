// npm run setup - downloads the two offline speech models and packs them the way vosk-browser wants them
const fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os'), { execFileSync } = require('child_process');
const V = path.join(__dirname, '../vendor'), TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32/tar.exe') : 'tar';
const MODELS = { en: ['vosk-model-small-en-us-0.15', '30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498'], uz: ['vosk-model-small-uz-0.22', 'ffb77328df64f222a3fac6e368e0baff9dc1258f11b6b5ca5deaa82e5f688e6a'] };
(async () => {
  for (const [lang, [name, sha]] of Object.entries(MODELS)) {
    const out = path.join(V, lang + '.tar.gz'); if (fs.existsSync(out)) { console.log(lang, 'already there'); continue; }
    console.log('downloading', name); const r = await fetch(`https://alphacephei.com/vosk/models/${name}.zip`); if (!r.ok) throw new Error('HTTP ' + r.status);
    const zip = Buffer.from(await r.arrayBuffer()), got = crypto.createHash('sha256').update(zip).digest('hex'); if (got !== sha) throw new Error(name + ': checksum does not match, got ' + got);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eiliq-')); fs.writeFileSync(path.join(tmp, 'm.zip'), zip);
    if (process.platform === 'linux') execFileSync('unzip', ['-q', 'm.zip'], { cwd: tmp }); else execFileSync(TAR, ['-xf', 'm.zip'], { cwd: tmp }); fs.renameSync(path.join(tmp, name), path.join(tmp, 'model')); execFileSync(TAR, ['-czf', 'out.tar.gz', 'model'], { cwd: tmp, env: { ...process.env, COPYFILE_DISABLE: '1' } }); fs.copyFileSync(path.join(tmp, 'out.tar.gz'), out); fs.rmSync(tmp, { recursive: true }); console.log(lang, 'ready');
  }
})().catch(e => { console.error(e.message); process.exit(1); });
