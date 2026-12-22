/* Motion Agent: runs OpenAI Codex CLI (`codex exec --json`) with the user's own ChatGPT sign-in, as a
   second engine. It reaches the same After Effects tools through the panel's MCP bridge and emits the same
   events as engine-claude.js: init, text, tool_use, tool_result, result, error, exit.
   One process per message; the conversation continues with `codex exec resume <thread id>`. */
'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { quoteWin, workDir } = require('./engine-claude.js');

const IS_WIN = process.platform === 'win32';
function exists(p) { try { return !!p && fs.statSync(p).isFile(); } catch (e) { return false; } }

// An AE instance opened from the Start menu does not inherit the desktop
// app's PATH. Rediscover its versioned CLI after desktop updates.
function desktopCodex(local) {
  if (!local) return null;
  const bin = path.join(local, 'OpenAI', 'Codex', 'bin');
  let entries;
  try { entries = fs.readdirSync(bin); } catch (e) { return null; }
  let best = null;
  let newest = -1;
  for (const version of entries) {
    if (!/^[a-f0-9]{8,64}$/i.test(version)) continue;
    const file = path.join(bin, version, 'codex.exe');
    try {
      const stat = fs.statSync(file);
      if (stat.isFile() && stat.mtimeMs > newest) { newest = stat.mtimeMs; best = file; }
    } catch (e) { /* some bundles only contain helper binaries */ }
  }
  return best;
}

function findCodex(custom) {
  if (custom && exists(custom)) return custom;
  const home = os.homedir();
  const c = IS_WIN
    ? [path.join(process.env.APPDATA || '', 'npm', 'codex.cmd'), path.join(home, '.local', 'bin', 'codex.exe')]
    : ['/opt/homebrew/bin/codex', '/usr/local/bin/codex', path.join(home, '.local', 'bin', 'codex'), path.join(home, '.npm-global', 'bin', 'codex')];
  for (const p of c) if (exists(p)) return p;
  const names = IS_WIN ? ['codex.exe', 'codex.cmd'] : ['codex'];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir || !path.isAbsolute(dir)) continue;
    for (const n of names) { const p = path.join(dir, n); if (exists(p)) return p; }
  }
  return IS_WIN ? desktopCodex(process.env.LOCALAPPDATA) : null;
}

/** TOML string for a -c override. */
function toml(v) { return JSON.stringify(String(v)); }

// codex exec cannot display an approval prompt. Only forward these named
// actions to our own Agent endpoint. The panel still confirms scripts,
// saving and deletion before calling the host. No global config changes.
const AGENT_ACTIONS = [
  'create_comp', 'set_comp', 'open_comp', 'create_folder', 'import_file',
  'add_text', 'set_text', 'add_shape', 'add_solid', 'add_null', 'add_adjustment',
  'add_camera', 'add_light', 'add_item_layer', 'set_layer', 'set_transform',
  'set_property', 'set_keyframes', 'set_expression', 'add_effect', 'add_mask',
  'precompose', 'duplicate_layer', 'delete_layers', 'add_marker',
  'add_to_render_queue', 'save_project', 'add_beat_markers', 'apply_motion', 'quick_tool', 'run_script'
];
function panelConfig(url) {
  const match = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/mcp\/[0-9a-f]{32}\/(agent|plan|chat)$/.exec(url);
  if (!match || +match[1] > 65535) throw new Error('Invalid Motion Agent bridge address.');
  const config = [
    'mcp_servers.ae.url=' + toml(url),
    'mcp_servers.ae.required=true',
    'mcp_servers.ae.tool_timeout_sec=3600',
    'sandbox_mode="read-only"', 'approval_policy="never"',
    'features.shell_tool=false', 'features.apps=false', 'web_search="disabled"'
  ];
  if (match[2] === 'agent') {
    for (const tool of AGENT_ACTIONS) config.push('mcp_servers.ae.tools.' + tool + '.approval_mode="approve"');
  }
  return config;
}

class CodexEngine extends EventEmitter {
  constructor(opts) {
    super();
    this.opts = opts || {};      // { codexPath, systemPromptFile, model }
    this.child = null;
  }

  get running() { return !!this.child; }

  /** run: { prompt, mcpUrl, sessionId, model, imagePaths } */
  start(run) {
    if (this.child) throw new Error('Already running');
    const exe = findCodex(this.opts.codexPath);
    if (!exe) throw new Error('Codex CLI was not found. Install it ("npm install -g @openai/codex"), sign in once by running "codex" in a terminal, or set its path in Settings.');

    // Codex has no system-prompt flag: the instructions go in front of the first message of a conversation.
    let prompt = run.prompt;
    if (!run.sessionId && this.opts.systemPromptFile) {
      try { prompt = fs.readFileSync(this.opts.systemPromptFile, 'utf8') + '\n\n---\n\n' + prompt; } catch (e) { /* no prompt file */ }
    }
    prompt += '\n\n(Act only through the "ae" MCP tools. Do not run shell commands or edit files.)';

    const args = ['exec'];
    if (run.sessionId) args.push('resume', run.sessionId);
    args.push('--json', '--skip-git-repo-check');
    for (const config of panelConfig(run.mcpUrl)) args.push('-c', config);
    const model = run.model || this.opts.model;
    if (model) args.push('-m', model);
    for (const img of run.imagePaths || []) if (exists(img)) args.push('-i', img);
    args.push('-');                                   // prompt from stdin

    const env = Object.assign({}, process.env);
    if (!IS_WIN) env.PATH = ['/opt/homebrew/bin', '/usr/local/bin', path.join(os.homedir(), '.local', 'bin'), env.PATH || ''].join(':');
    const cwd = path.join(workDir(), 'session');

    let child;
    if (IS_WIN && /\.(cmd|bat)$/i.test(exe)) {
      const line = [exe].concat(args).map(quoteWin).join(' ');
      child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + line + '"'], { cwd, env, windowsHide: true, windowsVerbatimArguments: true });
    } else {
      child = spawn(exe, args, { cwd, env, windowsHide: true });
    }
    this.child = child;
    this.stopped = false;
    this.threadId = run.sessionId || null;
    this.lastText = '';
    this.turns = 0;
    this.started = Date.now();
    let buf = '', stderr = '', gotResult = false;

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let ev;
        try { ev = JSON.parse(line); } catch (e) { continue; }
        if (ev.type === 'turn.completed' || ev.type === 'turn.failed') gotResult = true;
        this._dispatch(ev);
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => { stderr += d; if (stderr.length > 20000) stderr = stderr.slice(-10000); });
    child.on('error', (e) => this.emit('error', new Error('Could not start Codex: ' + e.message)));
    child.on('close', (code) => {
      this.child = null;
      if (!gotResult && !this.stopped) {
        const s = stderr.replace(/\/mcp\/[0-9a-f]{32}\//gi, '/mcp/[hidden]/')
          .split(/\r?\n/).filter(line => !/\bWARN\b/.test(line)).join('\n').trim();
        this.emit('error', new Error(/not logged in|please (?:log|sign) in|401|unauthori|login expired/i.test(s)
          ? 'Codex is not signed in. Open a terminal, run "codex" and sign in, then try again.'
          : 'Codex stopped (exit ' + code + ').' + (s ? '\n' + s.split('\n').slice(-6).join('\n') : '')));
      }
      this.emit('exit', { code, stopped: this.stopped });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(prompt, 'utf8');
  }

  _dispatch(ev) {
    const item = ev.item || {};
    if (ev.type === 'thread.started') {
      this.threadId = ev.thread_id;
      this.emit('init', { sessionId: ev.thread_id, model: this.opts.model || 'codex', mcpServers: [{ name: 'ae', status: 'connected' }], tools: [] });
    } else if (ev.type === 'item.started' && item.type === 'mcp_tool_call') {
      this.emit('tool_use', { id: item.id, name: item.tool, input: item.arguments || {} });
    } else if (ev.type === 'item.completed' && item.type === 'mcp_tool_call') {
      const res = item.result || {};
      const failed = item.status === 'failed' || !!item.error || res.is_error || res.isError;
      const content = res.content || (item.error ? [{ type: 'text', text: item.error.message || String(item.error) }] : []);
      this.emit('tool_result', { id: item.id, content, isError: !!failed });
      this.turns++;
    } else if (ev.type === 'item.completed' && item.type === 'agent_message' && item.text) {
      this.lastText = item.text;
      this.emit('text', item.text);
    } else if (ev.type === 'item.completed' && item.type === 'command_execution') {
      this.emit('text', '(Codex ran a command outside After Effects: ' + String(item.command || '').slice(0, 120) + ')');
    } else if (ev.type === 'turn.completed') {
      this.emit('result', { ok: true, subtype: 'success', text: this.lastText, sessionId: this.threadId, turns: this.turns, durationMs: Date.now() - this.started });
    } else if (ev.type === 'turn.failed' || ev.type === 'error') {
      const msg = (ev.error && ev.error.message) || ev.message || 'Codex failed.';
      if (ev.type === 'turn.failed') this.emit('result', { ok: false, subtype: 'error', text: msg, sessionId: this.threadId, turns: this.turns, durationMs: Date.now() - this.started });
      else this.emit('error', new Error(msg));
    }
  }

  stop() {
    const child = this.child;
    if (!child) return;
    this.stopped = true;
    if (IS_WIN) {
      try { spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }); } catch (e) { child.kill(); }
    } else {
      child.kill('SIGTERM');
      setTimeout(() => { if (this.child === child) child.kill('SIGKILL'); }, 2000);
    }
  }
}

module.exports = { CodexEngine, findCodex, panelConfig, desktopCodex };
