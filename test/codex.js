// Offline checks. Run: node --test test/codex.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CodexEngine, panelConfig, desktopCodex } = require('../node/engine-codex');
const { createBridge } = require('../node/bridge');
const tools = require('../node/tools');

test('only known Agent actions get per-tool routing to the local panel', async t => {
  const bridge = createBridge({ listTools: tools.forMode });
  await bridge.start();
  t.after(() => bridge.stop());
  const agent = panelConfig(bridge.url('agent'));
  const chat = panelConfig(bridge.url('chat'));
  const rules = agent.filter(s => s.includes('approval_mode'));
  assert.deepEqual(rules, tools.TOOLS.filter(t => !t.readOnly).map(t =>
    'mcp_servers.ae.tools.' + t.name + '.approval_mode="approve"'));
  assert.equal(chat.some(s => s.includes('approval_mode')), false);
  for (const config of [agent, chat]) {
    assert.ok(config.includes('sandbox_mode="read-only"'));
    assert.ok(config.includes('features.shell_tool=false'));
    assert.ok(config.includes('mcp_servers.ae.required=true'));
  }
  for (const url of ['https://example.org','http://127.0.0.1:8099', bridge.url('agent') + '/extra',
    bridge.url('agent').replace('127.0.0.1', 'example.org')]) {
    assert.throws(() => panelConfig(url), /Invalid/);
  }
});

test('desktop discovery handles versioned Windows installations without PATH', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-codex-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const bin = path.join(home, 'OpenAI', 'Codex', 'bin');
  const add = (name, date) => {
    const file = path.join(bin, name, 'codex.exe');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
    fs.utimesSync(file, date, date);
    return file;
  };
  assert.equal(desktopCodex(home), null);
  add('12345678', 1000);
  const current = add('abcdef1234567890', 2000);
  add('other', 3000);
  assert.equal(desktopCodex(home), current);
});

test('Codex reports failed MCP calls even when the turn itself completes', () => {
  const engine = new CodexEngine();
  const steps = [];
  engine.on('tool_result', e => steps.push(e));
  engine._dispatch({ type: 'item.completed', item: { type: 'mcp_tool_call', id: '1',
    status: 'failed', error: { message: 'Approval required' } } });
  assert.equal(steps[0].isError, true);
  assert.equal(steps[0].content[0].text, 'Approval required');
});
