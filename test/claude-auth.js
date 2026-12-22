// Run with node --test test/claude-auth.js. No network or account required.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const cp = require('node:child_process');
const { ClaudeEngine } = require('../node/engine-claude');

const expired = 'Failed to authenticate: OAuth session expired and could not be refreshed';
test('the two CLI error events produce one sign-in request and no duplicate reply', () => {
  const engine = new ClaudeEngine();
  const events = [];
  for (const type of ['auth_required', 'text', 'result']) engine.on(type, value => events.push([type, value]));
  engine._dispatch({ type: 'assistant', error: 'authentication_failed', message: { content: [{ type: 'text', text: expired }] } });
  engine._dispatch({ type: 'result', is_error: true, result: expired });
  assert.deepEqual(events, [['auth_required', { apiKey: false }]]);
});

test('successful text discussing an error stays visible, and API key errors skip OAuth', async () => {
  const engine = new ClaudeEngine({ apiKey: 'fixture' });
  let text, auth;
  engine.on('text', value => { text = value; });
  engine.on('auth_required', value => { auth = value; });
  engine._dispatch({ type: 'assistant', message: { content: [{ type: 'text', text: expired }] } });
  assert.equal(text, expired);
  engine._dispatch({ type: 'result', is_error: true, result: expired });
  assert.deepEqual(auth, { apiKey: true });
  await assert.rejects(engine.signIn());
});

test('sign-in deduplicates clicks, validates status and allows retry after failure', async (t) => {
  const calls = [];
  let status = 1;
  t.mock.method(cp, 'spawn', (_exe, args, opts) => {
    assert.equal(opts.stdio, 'ignore');
    calls.push(args.join(' '));
    const child = new EventEmitter();
    process.nextTick(() => child.emit('close', args[1] === 'status' ? status : 0));
    return child;
  });
  const key = require.resolve('../node/engine-claude');
  const original = require.cache[key];
  t.after(() => { require.cache[key] = original; });
  delete require.cache[key];
  const { ClaudeEngine: TestEngine } = require(key);
  const engine = new TestEngine({ claudePath: process.execPath });
  const first = engine.signIn();
  assert.equal(first, engine.signIn());
  await assert.rejects(first);
  status = 0;
  await engine.signIn();
  assert.deepEqual(calls, ['auth login', 'auth status', 'auth login', 'auth status']);
  assert.equal(engine.loginPending, null);
});
