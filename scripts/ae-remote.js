/* Development only: talk to the panel running inside After Effects through CEP's remote debugging port
   (needs the .debug file and PlayerDebugMode).  node scripts/ae-remote.js panel "<js>" | jsx <file> | shot <out.png> */
'use strict';
const http = require('http');
const fs = require('fs');

function targets(port) {
  return new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: '/json' }, (r) => {
    let s = ''; r.on('data', (d) => { s += d; }); r.on('end', () => { try { resolve(JSON.parse(s)); } catch (e) { reject(e); } });
  }).on('error', reject));
}
async function connect(port) {
  const page = (await targets(port || 8099)).find((t) => t.type === 'page' && /index\.html/.test(t.url));
  if (!page) throw new Error('The Motion Agent panel is not open.');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no debugger connection')); });
  let n = 0; const wait = new Map();
  ws.onmessage = (m) => { const o = JSON.parse(m.data); if (wait.has(o.id)) { wait.get(o.id)(o); wait.delete(o.id); } };
  const send = (method, params) => new Promise((ok, no) => { const id = ++n; wait.set(id, (o) => o.error ? no(new Error(o.error.message)) : ok(o.result)); ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const jsx = (code) => js('new Promise(function(r){window.__adobe_cep__.evalScript(' + JSON.stringify(code) + ',r)})');
  return { send, js, jsx, close: () => ws.close() };
}
module.exports = { connect };

if (require.main === module) {
  (async () => {
    const [cmd, arg] = process.argv.slice(2);
    const c = await connect();
    if (cmd === 'panel') console.log(await c.js(arg));
    else if (cmd === 'jsx') console.log(await c.jsx(fs.readFileSync(arg, 'utf8')));
    else if (cmd === 'shot') { const r = await c.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(arg, Buffer.from(r.data, 'base64')); console.log('saved ' + arg); }
    c.close();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
