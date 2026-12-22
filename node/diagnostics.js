/* Motion Agent: finds what the panel needs, reports its state, and keeps a small local error log.
   Everything written or shown here goes through redact(). Nothing is sent anywhere. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { makeDir } = require('./compat.js');
const { findClaude, launch, cliEnv, workDir } = require('./engine-claude.js');
const { findCodex } = require('./engine-codex.js');

function redact(text) {
  const home = os.homedir();
  return String(text)
    .replace(/\/mcp\/[0-9a-f]{16,}/gi, '/mcp/[hidden]')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, '[key]')
    .replace(/\b(Bearer|token|api[_-]?key|password|secret)(["']?\s*[:=]\s*["']?|\s+)[^\s"',}]+/gi, '$1$2[hidden]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .split(home).join('~').split(home.replace(/\\/g, '\\\\')).join('~').split(home.replace(/\\/g, '/')).join('~');
}

/** Run a CLI briefly; resolves with its output and never throws. */
function ask(exe, args, ms) {
  return new Promise((resolve) => {
    let out = '', done = false, child;
    const end = (code) => { if (done) return; done = true; clearTimeout(timer); resolve({ code, out: out.trim() }); };
    const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* gone */ } end(-1); }, ms || 15000);
    try { child = launch(exe, args, { windowsHide: true, cwd: workDir(), env: cliEnv() }); } catch (e) { end(-1); return; }
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', () => end(-1));
    child.on('close', end);
    child.stdin.on('error', () => {}); child.stdin.end();
  });
}
const version = (s) => (/(\d+\.\d+[\w.\-]*)/.exec(s) || [null, null])[1];

/** state: ready | signin | missing | unknown */
async function checkClaude(opts) {
  const exe = findClaude(opts.path);
  if (!exe) return { engine: 'claude', state: 'missing' };
  const [v, a] = await Promise.all([ask(exe, ['--version']), opts.apiKey ? { code: 0, out: '{"loggedIn":true}' } : ask(exe, ['auth', 'status'])]);
  let state = 'unknown';
  try { state = JSON.parse(a.out).loggedIn ? 'ready' : 'signin'; } catch (e) { state = a.code === 0 ? 'ready' : /not logged in|log ?in/i.test(a.out) ? 'signin' : 'unknown'; }
  return { engine: 'claude', state, path: exe, version: version(v.out), apiKey: !!opts.apiKey };
}
async function checkCodex(opts) {
  const exe = findCodex(opts.path);
  if (!exe) return { engine: 'codex', state: 'missing' };
  const [v, a] = await Promise.all([ask(exe, ['--version']), ask(exe, ['login', 'status'])]);
  const state = /not logged in/i.test(a.out) ? 'signin' : a.code === 0 ? 'ready' : 'unknown';
  return { engine: 'codex', state, path: exe, version: version(v.out) };
}

function createLog(dir) {
  const file = path.join(dir, 'errors.log');
  return {
    file,
    add(where, message) {
      try {
        makeDir(dir);
        try { if (fs.statSync(file).size > 256 * 1024) fs.renameSync(file, file + '.old'); } catch (e) { /* first entry */ }
        fs.appendFileSync(file, new Date().toISOString() + ' [' + where + '] ' + redact(message).replace(/\s*\n\s*/g, ' | ').slice(0, 1000) + '\n', { mode: 0o600 });
      } catch (e) { /* logging must never break the panel */ }
    },
    tail(n) { try { return fs.readFileSync(file, 'utf8').trim().split('\n').slice(-(n || 50)).join('\n'); } catch (e) { return ''; } },
    clear() { [file, file + '.old'].forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* none */ } }); }
  };
}

/** Remove what earlier sessions left in our own temp folder. */
function cleanTemp(maxAgeMs) {
  const root = path.join(os.tmpdir(), 'motion-agent');
  const limit = Date.now() - (maxAgeMs === undefined ? 3 * 24 * 3600 * 1000 : maxAgeMs);
  let n = 0;
  for (const [dir, re] of [[root, /^(frame_.*\.png|mcp.*\.json|voice-.*\.(webm|wav))$/], [path.join(root, 'attachments'), /./]]) {
    let files = [];
    try { files = fs.readdirSync(dir); } catch (e) { continue; }
    for (const f of files) {
      const p = path.join(dir, f);
      try { const s = fs.statSync(p); if (s.isFile() && re.test(f) && s.mtimeMs <= limit) { fs.unlinkSync(p); n++; } } catch (e) { /* in use */ }
    }
  }
  return n;
}
module.exports = { redact, checkClaude, checkCodex, createLog, cleanTemp, ask };
