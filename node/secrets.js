/* Motion Agent: keeps the optional Anthropic API key in the system's own protection: Windows DPAPI (only this
   Windows account can read it) or the macOS Keychain. The key travels over stdin, never on a command line. */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const { readJson, writeJson, defaultDir } = require('./store.js');

const SERVICE = 'com.motionagent.panel';
function pipe(exe, args, input) {
  return new Promise((resolve, reject) => {
    const c = spawn(exe, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const out = [];
    c.stdout.on('data', (d) => out.push(d));
    c.on('error', reject);
    c.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out).toString('utf8').trim()) : reject(new Error('The system could not protect the key.'))));
    c.stdin.on('error', () => {});
    c.stdin.end(input, 'utf8');
  });
}
function powershell(script, input) {
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return pipe(exe, ['-NoProfile', '-NonInteractive', '-Command', script], input);
}
const PS_HEAD = "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$i=[Console]::In.ReadToEnd().Trim();";
const quote = (s) => '"' + String(s).replace(/(["\\])/g, '\\$1') + '"';

function createSecrets(dir, platform) {
  const file = path.join(dir || defaultDir(), 'secrets.json');
  const os = platform || process.platform;
  const check = (name) => { if (!/^[a-z-]{2,30}$/.test(name)) throw new Error('Bad secret name.'); };
  async function set(name, value) {
    check(name);
    if (!/^[\x21-\x7e]{1,500}$/.test(value)) throw new Error('This does not look like an API key.');
    if (os === 'win32') {
      const enc = await powershell(PS_HEAD + "[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($i),$null,'CurrentUser')))", value);
      const all = readJson(file, {}); all[name] = enc; writeJson(file, all);
    } else if (os === 'darwin') {
      await pipe('/usr/bin/security', ['-i'], 'add-generic-password -U -a ' + quote(name) + ' -s ' + quote(SERVICE) + ' -w ' + quote(value) + '\n');
    } else throw new Error('Secure storage is not available on this system.');
  }
  async function get(name) {
    check(name);
    if (os === 'win32') {
      const enc = readJson(file, {})[name];
      if (!enc) return '';
      return powershell(PS_HEAD + "[Console]::Out.Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($i),$null,'CurrentUser')))", enc);
    }
    if (os === 'darwin') { try { return await pipe('/usr/bin/security', ['find-generic-password', '-a', name, '-s', SERVICE, '-w'], ''); } catch (e) { return ''; } }
    return '';
  }
  async function remove(name) {
    check(name);
    if (os === 'win32') { const all = readJson(file, {}); if (all[name]) { delete all[name]; writeJson(file, all); } }
    else if (os === 'darwin') { try { await pipe('/usr/bin/security', ['delete-generic-password', '-a', name, '-s', SERVICE], ''); } catch (e) { /* not stored */ } }
  }
  return { set, get, remove };
}
module.exports = { createSecrets };
