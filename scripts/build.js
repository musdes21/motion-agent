// Builds the customer package:  node scripts/build.js
//   release/com.motionagent.panel/         the panel, without development files
//   release/MotionAgent-<v>-windows.zip    with Install.cmd / Uninstall.cmd
//   release/MotionAgent-<v>-macos.zip      with Install.command / Uninstall.command
//   release/SHA256SUMS.txt
// The same sources give the same bytes: fixed order, fixed times, line endings normalised.
// Signing: set MA_ZXPSIGN (path of Adobe's ZXPSignCmd 4.1.3+), MA_CERT (.p12) and MA_CERT_PASSWORD, optionally MA_TSA.
// Without them the package is unsigned, and says so.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'release'), pkg = require('../package.json'), product = require('../config/product.json');
const ID = product.id, stage = path.join(out, ID);
const INCLUDE = ['CSXS', 'assets', 'config', 'css', 'index.html', 'js', 'jsx', 'node', 'prompts', 'skills'];
const DOCS = ['PRIVACY.md', 'THIRD_PARTY_LICENSES.md', 'CHANGELOG.md'];
const SKIP = /(^|\/)(\.|Thumbs\.db)|^js\/demo\.js$|^assets\/brand\/app-icon-512\.png$/;
const TEXT = /\.(js|jsx|json|css|html|xml|svg|md|txt|command|sh)$/;
const walk = (dir, base) => fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).reduce((a, e) => { const rel = (base ? base + '/' : '') + e.name; return a.concat(e.isDirectory() ? walk(path.join(dir, e.name), rel) : [rel]); }, []);
const load = (file) => { const b = fs.readFileSync(file); return TEXT.test(file) ? Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n')) : /\.(ps1|cmd)$/.test(file) ? Buffer.from((/\.ps1$/.test(file) ? '\ufeff' : '') + b.toString('utf8').replace(/^\ufeff/, '').replace(/\r?\n/g, '\r\n')) : b; };
function fail(m) { console.error('Build stopped: ' + m); process.exit(1); }

// ------------------------------------------------------------------ the panel
if (product.version !== pkg.version) fail('package.json and config/product.json have different versions.');
if (!fs.readFileSync(path.join(root, 'CSXS/manifest.xml'), 'utf8').includes('ExtensionBundleVersion="' + pkg.version + '"')) fail('CSXS/manifest.xml has another version.');
fs.rmSync(out, { recursive: true, force: true });
const files = [];
for (const name of INCLUDE) { const full = path.join(root, name); if (fs.statSync(full).isDirectory()) walk(full, name).forEach((f) => files.push(f)); else files.push(name); }
DOCS.forEach((f) => { if (fs.existsSync(path.join(root, f))) files.push(f); else fail(f + ' is missing.'); });
const legal = path.join(root, 'legal'); if (fs.existsSync(legal)) walk(legal, 'legal').forEach((f) => files.push(f));
for (const f of files.filter((x) => !SKIP.test(x))) {
  let data = load(path.join(root, f));
  if (f === 'index.html') { const s = data.toString().replace(/\n\s*<!-- demo:start[\s\S]*?<!-- demo:end -->/, ''); if (/demo\.js/.test(s)) fail('the demo is still in index.html.'); data = Buffer.from(s); }
  if (/sk-ant-[\w-]{20,}|BEGIN (RSA |EC )?PRIVATE KEY|ghp_\w{30,}/.test(data.toString('latin1'))) fail('a secret is in ' + f);
  fs.mkdirSync(path.dirname(path.join(stage, f)), { recursive: true }); fs.writeFileSync(path.join(stage, f), data);
}
// Every file the page asks for must be there.
for (const m of fs.readFileSync(path.join(stage, 'index.html'), 'utf8').matchAll(/(?:src|href)="([^"#]+)"/g)) if (!fs.existsSync(path.join(stage, m[1]))) fail('index.html needs ' + m[1]);
for (const m of fs.readFileSync(path.join(stage, 'css/style.css'), 'utf8').matchAll(/url\("\.\.\/([^"]+)"\)/g)) if (!fs.existsSync(path.join(stage, m[1]))) fail('the stylesheet needs ' + m[1]);

// ------------------------------------------------------------------ signature (only with a real certificate)
let signed = false;
const E = process.env, zxp = path.join(out, `MotionAgent-${pkg.version}.zxp`);
if (E.MA_ZXPSIGN && E.MA_CERT && E.MA_CERT_PASSWORD) {
  const r = spawnSync(E.MA_ZXPSIGN, ['-sign', stage, zxp, E.MA_CERT, E.MA_CERT_PASSWORD, '-tsa', E.MA_TSA || 'http://timestamp.digicert.com'], { encoding: 'utf8' });
  if (r.status !== 0) fail('ZXPSignCmd: ' + String(r.stdout || r.stderr || r.error).replace(E.MA_CERT_PASSWORD, '***'));
  const v = spawnSync(E.MA_ZXPSIGN, ['-verify', zxp], { encoding: 'utf8' }); if (v.status !== 0) fail('the signature could not be verified.');
  fs.rmSync(stage, { recursive: true }); fs.mkdirSync(stage);
  const x = process.platform === 'win32' ? spawnSync('tar', ['-xf', zxp, '-C', stage]) : spawnSync('unzip', ['-q', zxp, '-d', stage]);
  if (x.status !== 0 || !fs.existsSync(path.join(stage, 'META-INF/signatures.xml'))) fail('the signed package could not be opened.');
  signed = true;
}

// ------------------------------------------------------------------ zip
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(entries) {
  const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1, body = [], dir = []; let at = 0;
  for (const [name, data, exec] of entries) {
    const n = Buffer.from(name), z = zlib.deflateRawSync(data, { level: 9 }), h = Buffer.alloc(30), d = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(DATE, 12); h.writeUInt32LE(crc(data), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE((3 << 8) | 20, 4); h.copy(d, 6, 4, 30); d.writeUInt32LE((((exec ? 0o100755 : 0o100644) << 16) >>> 0), 38); d.writeUInt32LE(at, 42);
    body.push(h, n, z); dir.push(d, n); at += 30 + n.length + z.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(size, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat(body.concat(dir, e));
}
const panel = walk(stage, ID).map((f) => [f, fs.readFileSync(path.join(out, f)), false]);
const readme = (os) => Buffer.from([`Motion Agent ${pkg.version} (${product.channel})`, '', '1. Extract this zip file.', os === 'windows' ? '2. Open Install.cmd.' : '2. Open Install.command. If macOS blocks it: right-click it, then choose Open.', '3. Restart After Effects, then open Window > Extensions > Motion Agent.', '',
  '1. فك ضغط هذا الملف.', os === 'windows' ? '2. افتح Install.cmd.' : '2. افتح Install.command. إذا منعه macOS: انقر عليه بالزر الأيمن ثم اختر Open.', '3. أعد تشغيل After Effects، ثم افتح Window > Extensions > Motion Agent.', '', signed ? 'This package is signed.' : 'This is a test build without a digital signature. The installer asks before it changes the Adobe setting that allows it.', ''].join(os === 'windows' ? '\r\n' : '\n'));
const sums = [];
for (const [os, dir] of [['windows', 'install/windows'], ['macos', 'install/macos']]) {
  const own = fs.readdirSync(path.join(root, dir)).filter((f) => !/build-pkg/.test(f)).sort().map((f) => [f, load(path.join(root, dir, f)), true]);
  const file = `MotionAgent-${pkg.version}-${os}${signed ? '' : '-unsigned'}.zip`, data = zip([['READ ME.txt', readme(os), false]].concat(own, panel));
  fs.writeFileSync(path.join(out, file), data); sums.push(crypto.createHash('sha256').update(data).digest('hex') + '  ' + file);
}
if (signed) sums.push(crypto.createHash('sha256').update(fs.readFileSync(zxp)).digest('hex') + '  ' + path.basename(zxp));
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
console.log(`${signed ? 'Signed' : 'UNSIGNED'} build ${pkg.version}: ${panel.length} files\n` + sums.join('\n'));
