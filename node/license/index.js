/* Motion Agent: licensing, kept apart from the product. The panel only asks status(); the rules live here and the
   authority is a server that signs short-lived tokens with an ECDSA P-256 private key this package never contains.

   It is OFF until config/product.json names a server and its public key. While off, status().state is "off" and
   nothing is locked. See docs/LICENSING.md for the server contract.

   Token = base64url(JSON payload) + "." + base64url(signature)
   payload = { v:1, license, plan: "trial"|"subscription"|"lifetime", device, issued, refresh, expires|null }  (ms) */
'use strict';
const crypto = require('crypto');
const os = require('os');
const { verified } = require('../compat.js');
const { httpProvider } = require('./provider-http.js');

const DAY = 24 * 3600 * 1000;
const b64 = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** Verify a token against the public key and this device. Returns the payload or null. */
function readToken(token, publicKey, device) {
  const m = /^([\w-]{20,4000})\.([\w-]{80,100})$/.exec(token || '');
  if (!m) return null;
  let p;
  try {
    if (!verified(m[1], publicKey, b64(m[2]))) return null;
    p = JSON.parse(b64(m[1]).toString('utf8'));
  } catch (e) { return null; }
  if (!p || p.v !== 1 || p.device !== device || ['trial', 'subscription', 'lifetime'].indexOf(p.plan) < 0) return null;
  if (typeof p.issued !== 'number' || typeof p.refresh !== 'number' || (p.expires !== null && typeof p.expires !== 'number')) return null;
  return p;
}
/** A stable, anonymous id: a one-way hash, so the server never sees the machine or user name. */
function deviceId(salt) {
  return crypto.createHash('sha256').update([salt, os.hostname(), os.userInfo().username, os.platform(), os.arch()].join('|')).digest('hex').slice(0, 32);
}

/** opts: { config, store: {read(name), write(name, value)}, provider?, now?, device? } */
function createLicense(opts) {
  const cfg = opts.config || {};
  const on = !!(cfg.enabled && cfg.server && cfg.publicKey);
  const now = opts.now || Date.now;
  const device = opts.device || deviceId('motion-agent');
  const provider = opts.provider || (on ? httpProvider(cfg.server) : null);
  const grace = (cfg.offlineGraceDays || 14) * DAY;
  const load = () => (opts.store.read('license')[0] || {});
  const keep = (s) => opts.store.write('license', [s]);

  function status() {
    if (!on) return { state: 'off', usable: true };
    const s = load(), p = readToken(s.token, cfg.publicKey, device), t = now();
    if (!p) return { state: 'none', usable: false };
    const base = { plan: p.plan, expires: p.expires, license: String(p.license).slice(-4) };
    if (s.seen && t < s.seen - DAY) return Object.assign(base, { state: 'clock', usable: false });   // the clock was moved back
    if (p.expires !== null && t > p.expires) return Object.assign(base, { state: 'expired', usable: false });
    if (t <= p.refresh) return Object.assign(base, { state: p.plan === 'trial' ? 'trial' : 'active', usable: true });
    const left = p.refresh + grace - t;
    return Object.assign(base, left > 0 ? { state: 'grace', usable: true, graceDays: Math.ceil(left / DAY) } : { state: 'offline', usable: false });
  }
  function accept(r, key) {
    if (!readToken(r.token, cfg.publicKey, device)) throw new Error('The license server sent a reply that could not be verified.');
    keep({ token: r.token, key: key || null, seen: now() });
    return status();
  }
  const need = () => { if (!on) throw new Error('Licensing is not set up in this build.'); };
  return {
    device, status,
    activate: async (key) => { need(); key = String(key || '').trim(); if (!/^[\w-]{8,80}$/.test(key)) throw new Error('This does not look like a license key.'); return accept(await provider.activate({ key, device, name: os.platform() }), key); },
    startTrial: async () => { need(); return accept(await provider.trial({ device }), null); },
    /** Refresh when due. A failed connection is not an error: the grace period covers it. A refusal is final. */
    refresh: async () => {
      if (!on) return status();
      const s = load(), p = readToken(s.token, cfg.publicKey, device);
      if (!p) return status();
      if (now() > (s.seen || 0)) keep(Object.assign({}, s, { seen: now() }));
      if (now() <= p.refresh) return status();
      try { return accept(await provider.validate({ token: s.token, device }), s.key); }
      catch (e) { if (e.refused) keep({}); return status(); }
    },
    devices: async () => { need(); return provider.devices({ token: load().token, device }); },
    deactivate: async () => { need(); await provider.deactivate({ token: load().token, device }); keep({}); return status(); }
  };
}
module.exports = { createLicense, readToken, deviceId };
