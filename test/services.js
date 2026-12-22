// Offline checks of the panel's local services. Run: node --test test/services.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createBridge } = require('../node/bridge');
const { ClaudeEngine } = require('../node/engine-claude');
const tools = require('../node/tools');
const { createStore } = require('../node/store');
const { createSecrets } = require('../node/secrets');
const { redact, createLog } = require('../node/diagnostics');
const { createLicense } = require('../node/license');
const updater = require('../node/updater');
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-test-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

function post(url, body, headers) {
  return new Promise((ok, no) => {
    const r = http.request(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers) }, (res) => { let s = ''; res.on('data', (d) => { s += d; }); res.on('end', () => ok({ status: res.statusCode, body: s ? JSON.parse(s) : null })); });
    r.on('error', no); r.end(JSON.stringify(body));
  });
}
test('the bridge refuses web pages, other hosts and wrong tokens', async (t) => {
  const b = createBridge({ listTools: tools.forMode, callTool: async (n, a, mode) => ({ content: [{ type: 'text', text: n + ':' + mode }] }) });
  await b.start(); t.after(() => b.stop());
  const msg = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'x' } };
  assert.equal((await post(b.url('plan'), msg)).body.result.content[0].text, 'x:plan');
  assert.equal((await post(b.url('agent'), msg, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(b.url('agent'), msg, { Origin: 'null' })).status, 403);
  assert.equal((await post(b.url('agent'), msg, { Host: 'evil.example' })).status, 403);
  assert.equal((await post(b.url('agent').replace(/mcp\/./, 'mcp/z'), msg)).status, 404);
  assert.equal((await post(b.url('agent').replace(/\/mcp\/[0-9a-f]+/, '/mcp/' + '0'.repeat(32)), msg)).status, 404);
  assert.match(b.url('anything'), /\/chat$/);
});
test('chat and plan modes never offer a tool that changes the project', () => {
  for (const mode of ['chat', 'plan', 'unknown']) for (const x of tools.forMode(mode)) assert.equal(tools.BY_NAME[x.name].readOnly, true, x.name);
  const has = (m, n) => tools.forMode(m).some((x) => x.name === n);
  assert.ok(has('plan', 'propose_plan') && !has('agent', 'propose_plan') && !has('chat', 'propose_plan'));
  assert.ok(has('agent', 'report_progress') && !has('chat', 'report_progress'));
});
test('Claude text streams, and the finished message still arrives once', () => {
  const e = new ClaudeEngine(), got = [];
  e.on('delta', (d) => got.push('d:' + d)); e.on('text', (d) => got.push('t:' + d));
  const delta = (text) => e._dispatch({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
  delta('Hel'); delta('lo');
  e._dispatch({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{' } } });
  e._dispatch({ type: 'assistant', message: { content: [{ type: 'text', text: 'Hello' }] } });
  assert.deepEqual(got, ['d:Hel', 'd:lo', 't:Hello']);
});
test('conversations are saved, searched, pinned and deleted', (t) => {
  const s = createStore(tmp(t));
  const mk = (title, text, updated) => { const c = { id: s.newId(), title, engine: 'claude', created: 1, updated, items: [{ type: 'user', text }] }; s.save(c); return c.id; };
  const a = mk('Intro', 'اصنع عنوانًا عربيًا', 1), b = mk('Logo', 'reveal', 2);
  assert.deepEqual(s.list().map((c) => c.id), [b, a]);
  s.patch(a, { pinned: true, title: 'مقدمة' });
  assert.equal(s.list()[0].id, a);
  assert.deepEqual(s.search('عربي').map((c) => c.id), [a]);
  fs.writeFileSync(path.join(s.root, 'conversations', 'index.json'), '{broken');
  assert.equal(s.list().length, 2, 'a damaged index is rebuilt');
  s.remove(a);
  assert.equal(s.get(a), null);
  assert.throws(() => s.get('../../x'), /Bad/);
});
test('the API key is encrypted by Windows and never stored as text', { skip: process.platform !== 'win32' }, async (t) => {
  const d = tmp(t), s = createSecrets(d), key = 'sk-ant-test-' + crypto.randomBytes(8).toString('hex');
  await s.set('anthropic', key);
  assert.equal(fs.readFileSync(path.join(d, 'secrets.json'), 'utf8').includes(key), false);
  assert.equal(await s.get('anthropic'), key);
  await s.remove('anthropic');
  assert.equal(await s.get('anthropic'), '');
  await assert.rejects(s.set('anthropic', 'two words'));
});
test('logs hide keys, tokens, mail addresses and the home folder', (t) => {
  const line = 'http://127.0.0.1:1/mcp/' + 'a'.repeat(32) + '/agent sk-ant-api03-abcdefgh me@site.com ' + path.join(os.homedir(), 'x') + ' "apiKey":"zzz"';
  const r = redact(line);
  for (const bad of ['aaaaaaaa', 'abcdefgh', 'me@site.com', os.homedir(), 'zzz']) assert.equal(r.includes(bad), false, bad);
  const log = createLog(tmp(t)); log.add('test', line + '\nsecond');
  assert.equal(log.tail().split('\n').length, 1);
  log.clear(); assert.equal(log.tail(), '');
});

const DAY = 86400000;
function licenseKit(t, over) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const url = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sign = (p, key) => { const body = url(Buffer.from(JSON.stringify(p))); return body + '.' + url(crypto.sign('sha256', Buffer.from(body), key || privateKey)); };
  const kit = { clock: 1000 * DAY, online: true, revoked: false, seats: [], sign };
  const token = (device, plan, days) => sign({ v: 1, license: 'LIC-1234', plan, device, issued: kit.clock, refresh: kit.clock + 7 * DAY, expires: days ? kit.clock + days * DAY : null });
  const net = (fn) => async (b) => { if (!kit.online) throw new Error('offline'); return fn(b); };
  const refuse = (m) => { const e = new Error(m); e.refused = true; throw e; };
  kit.provider = {
    activate: net((b) => { if (b.key !== 'GOOD-KEY-1') refuse('unknown key'); if (kit.seats.indexOf(b.device) < 0) { if (kit.seats.length >= 2) refuse('no seats'); kit.seats.push(b.device); } return { token: token(b.device, kit.plan || 'lifetime', kit.days) }; }),
    trial: net((b) => ({ token: token(b.device, 'trial', 14) })),
    validate: net((b) => { if (kit.revoked) refuse('revoked'); return { token: token(b.device, kit.plan || 'lifetime', kit.days) }; }),
    deactivate: net((b) => { kit.seats = kit.seats.filter((d) => d !== b.device); return {}; }),
    devices: net(() => ({ devices: kit.seats }))
  };
  const store = createStore(tmp(t));
  kit.make = (device) => createLicense({ config: Object.assign({ enabled: true, server: 'https://x', publicKey: publicKey.export({ type: 'spki', format: 'pem' }), offlineGraceDays: 14 }, over), store: device === 'dev1' ? store : createStore(tmp(t)), provider: kit.provider, now: () => kit.clock, device });
  kit.store = store;
  return kit;
}
test('licensing is off and locks nothing until a server is configured', async () => {
  const l = createLicense({ config: require('../config/product.json').licensing, store: { read: () => [], write() {} } });
  assert.deepEqual(l.status(), { state: 'off', usable: true });
  await assert.rejects(l.activate('GOOD-KEY-1'), /not set up/);
});
test('license: activation, seats, deactivation, refresh, offline grace, revocation', async (t) => {
  const k = licenseKit(t), a = k.make('dev1');
  assert.equal(a.status().state, 'none');
  await assert.rejects(a.activate('BAD-KEY-99'), /unknown/);
  assert.equal((await a.activate('GOOD-KEY-1')).state, 'active');
  await k.make('dev2').activate('GOOD-KEY-1');
  await assert.rejects(k.make('dev3').activate('GOOD-KEY-1'), /seats/);
  k.online = false; k.clock += 10 * DAY;
  let s = await a.refresh(); assert.equal(s.state, 'grace'); assert.equal(s.usable, true); assert.equal(s.graceDays, 11);
  k.clock += 12 * DAY; assert.equal((await a.refresh()).usable, false);
  k.online = true; assert.equal((await a.refresh()).state, 'active');
  k.revoked = true; k.clock += 8 * DAY; assert.equal((await a.refresh()).state, 'none');
  k.revoked = false; await a.activate('GOOD-KEY-1'); await a.deactivate();
  assert.equal(a.status().state, 'none'); assert.equal(k.seats.indexOf('dev1'), -1);
});
test('license: trial and subscription end, copied or forged tokens and a rewound clock fail', async (t) => {
  const k = licenseKit(t), a = k.make('dev1');
  assert.equal((await a.startTrial()).state, 'trial');
  const tok = k.store.read('license')[0].token;
  k.clock -= 5 * DAY; assert.equal(a.status().state, 'clock'); k.clock += 5 * DAY;
  k.clock += 15 * DAY; assert.equal(a.status().state, 'expired');
  const b = createLicense({ config: { enabled: true, server: 'https://x', publicKey: crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ type: 'spki', format: 'pem' }) }, store: k.store, provider: k.provider, now: () => k.clock - 15 * DAY, device: 'dev1' });
  assert.equal(b.status().state, 'none', 'signed by another key');
  k.store.write('license', [{ token: tok.replace(/^./, (c) => (c === 'e' ? 'f' : 'e')) }]); assert.equal(a.status().state, 'none', 'edited');
});
test('updates: only a signed, newer version is offered', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const pack = (p) => { const payload = JSON.stringify(p); return JSON.stringify({ payload, signature: crypto.sign('sha256', Buffer.from(payload), privateKey).toString('base64') }); };
  const cfg = { manifest: 'https://x/m.json', publicKey: pem }, rel = { version: '1.1.0', url: 'https://x/f.zxp', sha256: 'a'.repeat(64) };
  assert.equal((await updater.check(cfg, '1.0.0', async () => pack(rel))).state, 'available');
  assert.equal((await updater.check(cfg, '1.1.0', async () => pack(rel))).state, 'current');
  await assert.rejects(updater.check(cfg, '1.0.0', async () => pack(rel).replace('1.1.0', '9.9.9')), /verified/);
  assert.equal((await updater.check({}, '1.0.0')).state, 'off');
  assert.ok(updater.compare('1.0.0-beta.10', '1.0.0-beta.2') > 0 && updater.compare('1.0.0', '1.0.0-beta.2') > 0);
});
