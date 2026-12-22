// Builds the package and runs the real installers against temporary folders and a temporary registry key.
'use strict';
const test = require('node:test'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), ID = 'com.motionagent.panel', version = require('../package.json').version;
const build = () => { const r = spawnSync(process.execPath, ['scripts/build.js'], { cwd: root, encoding: 'utf8' }); assert.strictEqual(r.status, 0, r.stdout + r.stderr); return fs.readFileSync(path.join(root, 'release/SHA256SUMS.txt'), 'utf8'); };
const list = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a.concat(e.isDirectory() ? list(path.join(d, e.name)).map((x) => e.name + '/' + x) : [e.name]), []);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-inst-')); test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
const unzip = (which) => { const d = path.join(temp, which + ' نسخة'); fs.mkdirSync(d, { recursive: true }); const z = path.join(root, 'release', `MotionAgent-${version}-${which}-unsigned.zip`); const r = process.platform === 'win32' ? spawnSync('powershell', ['-NoProfile', '-Command', 'Expand-Archive -LiteralPath $env:Z -DestinationPath $env:D -Force'], { env: Object.assign({}, process.env, { Z: z, D: d }) }) : spawnSync('unzip', ['-qo', z, '-d', d]); assert.strictEqual(r.status, 0, String(r.stderr)); return d; };

test('the build is clean and gives the same bytes twice', () => {
  const a = build(), b = build(); assert.strictEqual(a, b); const files = list(path.join(root, 'release', ID));
  assert.deepStrictEqual(files.filter((f) => /(^|\/)\.|demo\.js|^test|^scripts|^install|node_modules|\.map$|\.log$/.test(f)), []); for (const f of ['CSXS/manifest.xml', 'index.html', 'jsx/host.jsx', 'PRIVACY.md', 'THIRD_PARTY_LICENSES.md']) assert.ok(files.includes(f), f);
});
test('Windows: install, upgrade, refuse a foreign folder, uninstall', { skip: process.platform !== 'win32' }, () => {
  const src = unzip('windows'), target = path.join(temp, 'ext'), data = path.join(temp, 'data'), reg = 'HKCU:\\Software\\MotionAgentTest-' + process.pid, dest = path.join(target, ID);
  const ps = (f, ...a) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(src, f), '-Quiet', '-Target', target, '-DataRoot', data, '-RegistryRoot', reg].concat(a), { encoding: 'utf8' });
  const q = (c) => spawnSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).stdout.trim();
  try {
    q(`New-Item -Path '${reg}\\Adobe\\CSXS.11' -Force | Out-Null; Set-ItemProperty -Path '${reg}\\Adobe\\CSXS.11' -Name PlayerDebugMode -Value '1'`);
    let r = ps('install.ps1'); assert.strictEqual(r.status, 1, 'unsigned needs agreement'); assert.ok(!fs.existsSync(dest));
    r = ps('install.ps1', '-AllowUnsigned'); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.deepStrictEqual(list(dest).sort(), list(path.join(src, ID)).sort());
    assert.strictEqual(q(`(Get-ItemProperty '${reg}\\Adobe\\CSXS.12').PlayerDebugMode`), '1'); assert.strictEqual(q(`(Get-ItemProperty '${reg}\\Adobe\\CSXS.9').PlayerDebugMode`), '1'); assert.strictEqual(q(`(Get-ItemProperty '${reg}\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\MotionAgent').DisplayVersion`), version);
    fs.writeFileSync(path.join(dest, 'old-file.txt'), 'x'); r = ps('install.ps1', '-AllowUnsigned'); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.ok(!fs.existsSync(path.join(dest, 'old-file.txt'))); assert.deepStrictEqual(fs.readdirSync(target), [ID], 'no backup is left');
    fs.mkdirSync(path.join(data, 'conversations'), { recursive: true }); fs.writeFileSync(path.join(data, 'conversations', 'a.json'), '{}'); fs.writeFileSync(path.join(data, 'mine.txt'), 'keep');
    r = ps('uninstall.ps1'); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.ok(!fs.existsSync(dest)); assert.ok(fs.existsSync(path.join(data, 'conversations', 'a.json')), 'chats stay');
    assert.strictEqual(q(`(Get-ItemProperty '${reg}\\Adobe\\CSXS.12').PlayerDebugMode`), ''); assert.strictEqual(q(`(Get-ItemProperty '${reg}\\Adobe\\CSXS.11').PlayerDebugMode`), '1', 'a setting that was on before stays on');
    r = ps('uninstall.ps1', '-RemoveData'); assert.ok(!fs.existsSync(path.join(data, 'conversations'))); assert.ok(fs.existsSync(path.join(data, 'mine.txt')), 'other files stay');
    fs.mkdirSync(dest, { recursive: true }); fs.writeFileSync(path.join(dest, 'mine.txt'), 'x'); r = ps('install.ps1', '-AllowUnsigned'); assert.strictEqual(r.status, 1); assert.strictEqual(fs.readFileSync(path.join(dest, 'mine.txt'), 'utf8'), 'x');
  } finally { q(`Remove-Item -Path '${reg}' -Recurse -Force -ErrorAction SilentlyContinue`); }
});
const bash = process.platform === 'win32' ? ['C:/Program Files/Git/bin/bash.exe'].find(fs.existsSync) : '/bin/bash';
test('macOS scripts: install, upgrade, uninstall (with a stand-in for `defaults`)', { skip: !bash && 'no bash' }, () => {
  const src = unzip('macos'), home = path.join(temp, 'home'), bin = path.join(temp, 'bin'), px = (p) => p.replace(/\\/g, '/'); fs.mkdirSync(home); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'defaults'), '#!/bin/bash\nF="$HOME/prefs-$2"\ncase "$1" in read) cat "$F" 2>/dev/null;; write) echo "$4" > "$F";; delete) rm "$F";; esac\n', { mode: 0o755 }); for (const n of ['xattr', 'security']) fs.writeFileSync(path.join(bin, n), '#!/bin/bash\nexit 1\n', { mode: 0o755 });
  fs.writeFileSync(path.join(home, 'prefs-com.adobe.CSXS.11'), '1\n');
  const run = (f, a) => spawnSync(bash, ['-c', 'B="$(cd "$1" && pwd)"; export HOME="$(cd "$2" && pwd)" PATH="$B:$PATH"; shift 2; bash "$@"', '_', px(bin), px(home), px(path.join(src, f)), a], { encoding: 'utf8' });
  const dest = path.join(home, 'Library/Application Support/Adobe/CEP/extensions', ID);
  let r = run('Install.command', '--yes'); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.deepStrictEqual(list(dest).sort(), list(path.join(src, ID)).sort());
  fs.writeFileSync(path.join(dest, 'old.txt'), 'x'); r = run('Install.command', '--yes'); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.ok(!fs.existsSync(path.join(dest, 'old.txt'))); assert.deepStrictEqual(fs.readdirSync(path.dirname(dest)), [ID]);
  r = run('Uninstall.command', '--keep-data'); assert.strictEqual(r.status, 0, r.stdout + r.stderr); assert.ok(!fs.existsSync(dest)); assert.ok(!fs.existsSync(path.join(home, 'prefs-com.adobe.CSXS.12'))); assert.ok(fs.existsSync(path.join(home, 'prefs-com.adobe.CSXS.11')));
});
