/* Motion Agent: a tiny MCP server (Streamable HTTP, JSON responses only) that lives inside the panel.
   Claude Code connects to it as an "http" MCP server and calls the After Effects tools through it.
   It listens on 127.0.0.1 only, on a random port, behind a random token in the URL, and refuses requests
   that a web page could make (wrong Host, or any Origin).
   Plain Node (no dependencies) so it also runs on the old Node inside After Effects 2021. */
'use strict';

const http = require('http');
const crypto = require('crypto');

const SERVER_INFO = { name: 'motion-agent', version: require('../config/product.json').version };

function sameToken(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * @param {object} opts
 * @param {(mode: string) => object[]} opts.listTools          tools offered in a mode ('agent' | 'plan' | 'chat')
 * @param {(name: string, args: object, mode: string) => Promise<{content: object[], isError?: boolean}>} opts.callTool
 * @param {(msg: string) => void} [opts.log]
 */
function createBridge(opts) {
  const token = crypto.randomBytes(16).toString('hex');
  const log = opts.log || function () {};
  let server = null;
  let port = 0;

  function rpcResult(id, result) { return { jsonrpc: '2.0', id: id, result: result }; }
  function rpcError(id, code, message) { return { jsonrpc: '2.0', id: id === undefined ? null : id, error: { code: code, message: message } }; }

  async function handle(msg, mode) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return msg && msg.id !== undefined ? rpcError(msg.id, -32600, 'Invalid request') : null;
    }
    const isNotification = msg.id === undefined || msg.id === null;
    const params = msg.params || {};
    switch (msg.method) {
      case 'initialize':
        return rpcResult(msg.id, {
          protocolVersion: params.protocolVersion || '2025-06-18',
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: 'Tools that act on the After Effects project open in the user\'s app.'
        });
      case 'ping':
        return rpcResult(msg.id, {});
      case 'tools/list':
        return rpcResult(msg.id, { tools: opts.listTools(mode) });
      case 'tools/call': {
        const name = params.name;
        const args = params.arguments || {};
        let result;
        try {
          result = await opts.callTool(name, args, mode);
        } catch (e) {
          result = { content: [{ type: 'text', text: 'Tool failed: ' + (e && e.message ? e.message : String(e)) }], isError: true };
        }
        return rpcResult(msg.id, result);
      }
      default:
        if (isNotification) return null;               // notifications/initialized, notifications/cancelled, ...
        return rpcError(msg.id, -32601, 'Method not found: ' + msg.method);
    }
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > 50 * 1024 * 1024) { reject(new Error('Body too large')); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  function send(res, status, body) {
    const data = body === undefined ? '' : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
    res.end(data);
  }

  async function onRequest(req, res) {
    if (req.headers.origin !== undefined || req.headers.host !== '127.0.0.1:' + port) { res.writeHead(403); res.end(); return; }
    const m = /^\/mcp\/([a-f0-9]+)\/(agent|plan|chat)\/?$/.exec(req.url.split('?')[0]);
    if (!m || !sameToken(m[1], token)) { res.writeHead(404); res.end(); return; }
    const mode = m[2];
    if (req.method === 'GET') { res.writeHead(405, { Allow: 'POST, DELETE' }); res.end(); return; }   // no server-sent stream
    if (req.method === 'DELETE') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405, { Allow: 'POST, DELETE' }); res.end(); return; }

    let msg;
    try {
      msg = JSON.parse(await readBody(req));
    } catch (e) {
      send(res, 400, rpcError(null, -32700, 'Parse error'));
      return;
    }
    const batch = Array.isArray(msg);
    const list = batch ? msg : [msg];
    const out = [];
    for (const item of list) {
      const r = await handle(item, mode);
      if (r) out.push(r);
    }
    if (!out.length) { res.writeHead(202); res.end(); return; }
    send(res, 200, batch ? out : out[0]);
  }

  function start() {
    return new Promise((resolve, reject) => {
      server = http.createServer((req, res) => {
        onRequest(req, res).catch((e) => {
          log('bridge error: ' + e.message);
          try { send(res, 500, rpcError(null, -32603, e.message)); } catch (e2) { /* socket gone */ }
        });
      });
      // A tool can wait a long time for the user's approval: never time the request out.
      server.timeout = 0;
      server.keepAliveTimeout = 120000;
      if ('requestTimeout' in server) server.requestTimeout = 0;
      if ('headersTimeout' in server) server.headersTimeout = 130000;
      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        port = server.address().port;
        log('bridge listening on 127.0.0.1:' + port);
        resolve(port);
      });
    });
  }

  function url(mode) { return 'http://127.0.0.1:' + port + '/mcp/' + token + '/' + (mode === 'agent' || mode === 'plan' ? mode : 'chat'); }

  function stop() { if (server) { server.close(); server = null; } }

  return { start, stop, url };
}

module.exports = { createBridge };
