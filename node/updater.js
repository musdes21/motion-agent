/* Motion Agent: tells the user about a newer version. It only checks when asked (or when the user turned the
   automatic check on), trusts only a manifest signed with our key, and never downloads or runs anything itself.
   Manifest: { payload: "<json string>", signature: "<base64 Ed25519>" }, payload = { version, url, sha256, notes, minAE } */
'use strict';
const https = require('https');
const crypto = require('crypto');

function compare(a, b) {
  const p = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-([\w.]+))?$/.exec(v); if (!m) throw new Error('Bad version: ' + v); return m; };
  const x = p(a), y = p(b);
  for (let i = 1; i <= 3; i++) if (+x[i] !== +y[i]) return +x[i] > +y[i] ? 1 : -1;
  if (x[4] === y[4]) return 0;
  if (!x[4]) return 1;
  if (!y[4]) return -1;
  return x[4].localeCompare(y[4], 'en', { numeric: true });
}
function get(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 15000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error('The update server answered ' + res.statusCode + '.')); return; }
      let s = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { s += d; if (s.length > 200000) req.destroy(new Error('Reply too large')); });
      res.on('end', () => resolve(s));
    });
    req.on('timeout', () => req.destroy(new Error('The update server did not answer.')));
    req.on('error', reject);
  });
}
function readManifest(text, publicKey) {
  const m = JSON.parse(text);
  if (!crypto.verify(null, Buffer.from(String(m.payload)), publicKey, Buffer.from(String(m.signature), 'base64'))) throw new Error('The update information could not be verified.');
  const p = JSON.parse(m.payload);
  if (!/^https:\/\//.test(p.url || '') || !/^[a-f0-9]{64}$/.test(p.sha256 || '')) throw new Error('The update information is incomplete.');
  return p;
}
async function check(cfg, current, fetchText) {
  if (!cfg || !cfg.manifest || !cfg.publicKey) return { state: 'off' };
  if (!/^https:\/\//.test(cfg.manifest)) throw new Error('The update address must use HTTPS.');
  const p = readManifest(await (fetchText || get)(cfg.manifest), cfg.publicKey);
  return compare(p.version, current) > 0 ? { state: 'available', version: p.version, url: p.url, sha256: p.sha256, notes: p.notes || '' } : { state: 'current' };
}
module.exports = { check, compare, readManifest };
