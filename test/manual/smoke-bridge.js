/* Smoke test without After Effects: the bridge answers with a fake host, and Claude Code drives it.
   Run: MA_ALLOW_PAID=1 node test/manual/smoke-bridge.js [model]   (uses your Claude sign-in; a short haiku run by default) */
'use strict';
if (process.env.MA_ALLOW_PAID !== '1') {
  console.log('Skipped: this sends a real request on your Claude account. Set MA_ALLOW_PAID=1 to run it.');
  process.exit(0);
}
const path = require('path');
const { createBridge } = require('../../node/bridge');
const { ClaudeEngine } = require('../../node/engine-claude');
const tools = require('../../node/tools');

const calls = [];
const bridge = createBridge({
  listTools: (mode) => tools.forMode(mode),
  callTool: async (name, args, mode) => {
    calls.push({ name, args, mode });
    const fake = {
      get_project_info: { aeVersion: '24.0', projectFile: null, comps: [], activeComp: null },
      create_comp: { id: 7, name: args.name, width: args.width || 1920, height: args.height || 1080, duration: args.duration || 10, frameRate: args.frameRate || 30 },
      add_text: { comp: args.comp, layer: 1, name: args.name || 'Text', type: 'text' }
    }[name] || { ok: true };
    return { content: [{ type: 'text', text: JSON.stringify(fake) }] };
  },
  log: (m) => console.log('[bridge]', m)
});

(async () => {
  await bridge.start();
  const engine = new ClaudeEngine({ systemPromptFile: path.join(__dirname, '..', '..', 'prompts', 'system.md') });
  const mode = process.argv[3] || 'agent';
  engine.on('init', (e) => console.log('[init]', JSON.stringify({ session: e.sessionId, model: e.model, mcp: e.mcpServers, tools: e.tools })));
  engine.on('text', (t) => console.log('[text]', t));
  engine.on('tool_use', (t) => console.log('[tool_use]', t.name, JSON.stringify(t.input)));
  engine.on('tool_result', (t) => console.log('[tool_result]', t.isError ? 'ERROR' : 'ok', JSON.stringify(t.content).slice(0, 160)));
  engine.on('result', (r) => console.log('[result]', JSON.stringify(r)));
  engine.on('error', (e) => console.log('[error]', e.message));
  engine.on('exit', (e) => {
    console.log('[exit]', JSON.stringify(e), 'bridge calls:', calls.map((c) => c.name + '@' + c.mode).join(', '));
    bridge.stop();
  });
  engine.start({
    prompt: '<ae_context>\nMode: ' + mode + '\nProject: unsaved, no comps.\n</ae_context>\n\nCreate a 1280x720 comp named "Smoke Test", 5 seconds, then add a text layer "Hello" in it. Be brief.',
    mcpUrl: bridge.url(mode),
    model: process.argv[2] || 'haiku'
  });
})();
