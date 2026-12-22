// Drives headless Edge or Chrome over the DevTools protocol, with no dependency. Used by the UI tests and scripts/screenshots.
'use strict';
// Scripts that Chromium 61 (After Effects 2020) does not have are taken away, so that using one fails here too.
const OLD = 'delete Promise.prototype.finally;delete Promise.allSettled;delete Object.fromEntries;["flat","flatMap","at"].forEach(function(k){delete Array.prototype[k]});["matchAll","trimStart","trimEnd","replaceAll","at"].forEach(function(k){delete String.prototype[k]});["ResizeObserver","queueMicrotask","AbortController","structuredClone","globalThis"].forEach(function(k){delete window[k]});delete Element.prototype.toggleAttribute;delete Element.prototype.replaceChildren;';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const CANDIDATES = [process.env.MA_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/chromium'];
const PAGE = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const exe = CANDIDATES.find((p) => p && fs.existsSync(p));
  if (!exe) throw new Error('No Edge or Chrome found. Set MA_BROWSER to its path.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-ui-'));
  const child = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars=false', '--allow-file-access-from-files', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  await sleep(150);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const target = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const wait = new Map(), errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = wait.get(d.id); wait.delete(d.id); if (d.error) w.no(new Error(d.error.message)); else w.ok(d.result); return; }
    if (d.method === 'Runtime.exceptionThrown') errors.push((d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description) || d.params.exceptionDetails.text);
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(d.params.entry.text + ' ' + (d.params.entry.url || ''));
  };
  const send = (method, params) => new Promise((ok, no) => { wait.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.module={exports:{}};window.exports=window.module.exports;' + OLD });   // as in a CEP page
  const page = {
    errors, send, sleep,
    size: (width, height, scale) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale || 1, mobile: false }),
    async open(query, keep) {
      if (!keep) { await send('Page.navigate', { url: PAGE + '?empty=x' }); await sleep(100); await page.run('localStorage.clear()'); }
      await send('Page.navigate', { url: PAGE + '?' + (query || '') });
      await page.until('window.__ready && App.link !== "wait" && !document.getElementById("splash")');
    },
    async run(code) {
      const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
      return r.result.value;
    },
    async until(code, ms) { const end = Date.now() + (ms || 15000); while (Date.now() < end) { try { if (await page.run('!!(' + code + ')')) return; } catch (e) { /* the page is still loading */ } await sleep(40); } throw new Error('Timed out waiting for: ' + code); },
    async click(sel, text) {
      const find = () => page.run('(function(){var n=[].filter.call(document.querySelectorAll(' + JSON.stringify(sel) + '),function(x){return x.offsetParent!==null&&(' + JSON.stringify(text || '') + '===""||x.textContent.indexOf(' + JSON.stringify(text || '') + ')>=0)})[0];if(!n)return null;n.scrollIntoView({block:"center"});var r=n.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()');
      // Pictures that finish loading can move the target, so wait until it stays in place.
      let p = await find(); for (let i = 0, same = 0; i < 40 && same < 2; i++) { await sleep(25); const q = await find(); same = p && q && p[0] === q[0] && p[1] === q[1] ? same + 1 : 0; p = q; }
      if (!p) throw new Error('Nothing to click: ' + sel + ' ' + (text || ''));
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
      await sleep(30);
    },
    type: (text) => send('Input.insertText', { text }),
    async key(key, code, mod) { const vk = { Enter: 13, Escape: 27, Tab: 9, ArrowDown: 40, ArrowRight: 39 }[key] || key.charCodeAt(0); for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: code || key, modifiers: mod || 0, windowsVirtualKeyCode: vk, text: type === 'keyDown' && key === 'Enter' && !mod ? '\r' : undefined }); await sleep(30); },
    async shot(file) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); },
    async close() { try { await send('Browser.close'); } catch (e) { child.kill(); } await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch (e) { /* still closing */ } },
  };
  return page;
}
module.exports = { launch };

