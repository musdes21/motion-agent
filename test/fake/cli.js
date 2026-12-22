// A stand-in for the Claude Code and Codex command lines, so the real panel can be tested inside After Effects without
// signing in and without spending anything. It speaks each CLI's real output format and calls the panel's MCP bridge.
// The user message carries the script:  CALLS:[["add_text",{"text":"Hi"}], ...]   SAY:"..."   WAIT:ms   FAIL:auth
'use strict';
const fs = require('fs'), http = require('http');
const [kind, ...args] = process.argv.slice(2);
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (args[0] === '--version') { console.log(kind === 'claude' ? '9.9.9 (Fake Claude Code)' : 'codex-cli 9.9.9'); process.exit(0); }
if (args[0] === 'auth' || args[0] === 'login') { console.log(kind === 'claude' ? '{"loggedIn":true}' : 'Logged in (fake)'); process.exit(0); }

function rpc(url, method, params, id) {
  return new Promise((ok, no) => {
    const u = new URL(url), body = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    const r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'content-length': Buffer.byteLength(body) } }, (res) => { let s = ''; res.on('data', (d) => { s += d; }); res.on('end', () => { try { const m = JSON.parse(s.replace(/^[\s\S]*?data: /, (x) => (s[0] === '{' ? x : ''))); if (m.error) no(new Error(m.error.message)); else ok(m.result); } catch (e) { no(new Error('bridge: ' + res.statusCode + ' ' + s.slice(0, 200))); } }); });
    r.on('error', no); r.end(body);
  });
}
function find(text, key) {
  const at = text.lastIndexOf(key); if (at < 0) return undefined;
  const s = text.slice(at + key.length); for (let i = 1; i <= s.length; i++) { if (!/[\]"\d]/.test(s[i - 1])) continue; try { const v = JSON.parse(s.slice(0, i)); if (typeof v !== 'number' || !/\d/.test(s[i] || '')) return v; } catch (e) { /* longer */ } }
  return undefined;
}
(async () => {
  let text = ''; for await (const d of process.stdin) text += d;
  if (text[0] === '{') text = JSON.parse(text).message.content[0].text;
  // For screenshots the script comes from a file, so the message can be an ordinary sentence.
  const file = require('path').join(require('os').tmpdir(), 'ma-fake-next.txt');
  if (fs.existsSync(file)) { text += '\n' + fs.readFileSync(file, 'utf8'); fs.unlinkSync(file); }
  let url;
  if (kind === 'claude') url = JSON.parse(fs.readFileSync(args[args.indexOf('--mcp-config') + 1], 'utf8')).mcpServers.ae.url;
  else url = /http:\/\/127\.0\.0\.1:\d+\/mcp\/[^"'\s]+/.exec(args.join(' '))[0];
  if (/FAIL:auth/.test(text)) { if (kind === 'claude') out({ type: 'assistant', error: 'authentication_failed', message: { content: [] } }); else process.stderr.write('Not logged in\n'); process.exitCode = 1; return; }
  await rpc(url, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'fake', version: '1' } }, 1);
  const tools = (await rpc(url, 'tools/list', {}, 2)).tools.map((t) => t.name);
  const calls = find(text, 'CALLS:') || [], say = find(text, 'SAY:') || 'Done. Tools: ' + tools.length, wait = find(text, 'WAIT:') || 0;
  if (kind === 'claude') out({ type: 'system', subtype: 'init', session_id: 'fake-session', model: 'fake', tools, mcp_servers: [{ name: 'ae', status: 'connected' }] }); else out({ type: 'thread.started', thread_id: 'fake-thread' });
  if (wait) await sleep(wait);
  let n = 0;
  for (const [name, input] of calls) {
    const id = 'call_' + (++n);
    if (kind === 'claude') out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'mcp__ae__' + name, input }] } }); else out({ type: 'item.started', item: { id, type: 'mcp_tool_call', tool: name, server: 'ae', arguments: input } });
    let r; try { r = await rpc(url, 'tools/call', { name, arguments: input }, 10 + n); } catch (e) { r = { content: [{ type: 'text', text: e.message }], isError: true }; }
    if (kind === 'claude') out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: r.content, is_error: !!r.isError }] } }); else out({ type: 'item.completed', item: { id, type: 'mcp_tool_call', status: r.isError ? 'failed' : 'completed', result: r } });
  }
  if (kind === 'claude') { for (const part of say.match(/[\s\S]{1,9}/g)) { out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: part } } }); await sleep(12); } out({ type: 'assistant', message: { content: [{ type: 'text', text: say }] } }); out({ type: 'result', subtype: 'success', result: say, session_id: 'fake-session', num_turns: n, duration_ms: 1 }); } else { out({ type: 'item.completed', item: { id: 'm', type: 'agent_message', text: say } }); out({ type: 'turn.completed' }); }
})().catch((e) => { process.stderr.write(e.stack + '\n'); process.exitCode = 1; });
