/* Motion Agent: runs Claude Code (`claude -p`) with the user's own sign-in and streams what it does.
   Built-in tools are switched off (--tools ""), so Claude can only act through the After Effects
   tools that the panel's bridge serves. One process per user message; the conversation continues
   with --resume <session id>. Events: init, delta (text as it is written), text (the finished message),
   tool_use, tool_result, result, error, exit. */
'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { makeDir } = require('./compat.js');

const IS_WIN = process.platform === 'win32';

function exists(p) { try { return !!p && fs.statSync(p).isFile(); } catch (e) { return false; } }

/** Find the claude executable: the setting, the usual install places, then PATH. */
function findClaude(custom) {
  if (custom && exists(custom)) return custom;
  const home = os.homedir();
  const c = IS_WIN
    ? [path.join(home, '.local', 'bin', 'claude.exe'),
       path.join(process.env.APPDATA || '', 'npm', 'claude.cmd'),
       path.join(process.env.LOCALAPPDATA || '', 'Programs', 'claude', 'claude.exe')]
    : [path.join(home, '.local', 'bin', 'claude'),
       path.join(home, '.claude', 'local', 'claude'),
       '/opt/homebrew/bin/claude', '/usr/local/bin/claude',
       path.join(home, '.npm-global', 'bin', 'claude')];
  for (const p of c) if (exists(p)) return p;
  const names = IS_WIN ? ['claude.exe', 'claude.cmd'] : ['claude'];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    for (const n of names) { const p = path.join(dir, n); if (exists(p)) return p; }
  }
  return null;
}

/** Quote one argument for a Windows command line (CommandLineToArgvW rules). */
function quoteWin(a) {
  if (a === '') return '""';
  if (!/[\s"]/.test(a)) return a;
  return '"' + a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1') + '"';
}

function workDir() {
  const dir = path.join(os.tmpdir(), 'motion-agent');
  try { makeDir(path.join(dir, 'session'), 0o700); } catch (e) { /* exists */ }
  return dir;
}

function needsSignIn(text) {
  return /OAuth session expired|failed to authenticate|not logged in|please (?:run \/login|log in)|login (?:expired|reached its time limit)/i.test(text || '');
}

function cliEnv() {
  const env = Object.assign({}, process.env);
  // Don't inherit a parent Claude Code session's token or sockets.
  for (const k of Object.keys(env)) {
    if (k === 'CLAUDECODE' || /^CLAUDE_(CODE|AGENT_SDK|PID|EFFORT|PREVIEW)/.test(k)) delete env[k];
  }
  if (!IS_WIN) env.PATH = ['/opt/homebrew/bin', '/usr/local/bin', path.join(os.homedir(), '.local', 'bin'), env.PATH || ''].join(':');
  return env;
}

function launch(exe, args, opts) {
  if (!IS_WIN || !/\.(cmd|bat)$/i.test(exe)) return spawn(exe, args, opts);
  const line = [exe].concat(args).map(quoteWin).join(' ');
  return spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + line + '"'],
    Object.assign(opts, { windowsVerbatimArguments: true }));
}

// Authentication stays in the official CLI and browser. Never pipe the login
// URL, one-time codes or credentials into the chat or the panel's logs.
function authCommand(exe, action) {
  return new Promise((resolve, reject) => {
    const child = launch(exe, ['auth', action], { windowsHide: true, stdio: 'ignore', cwd: workDir(), env: cliEnv() });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve() : reject(new Error('Claude sign-in did not complete.')));
  });
}

class ClaudeEngine extends EventEmitter {
  constructor(opts) {
    super();
    this.opts = opts || {};       // { claudePath, systemPromptFile, model }
    this.child = null;
  }

  get running() { return !!this.child; }

  signIn() {
    if (this.loginPending) return this.loginPending;
    const exe = findClaude(this.opts.claudePath);
    if (!exe || this.running || this.opts.apiKey) return Promise.reject(new Error('Sign-in unavailable.'));
    this.loginPending = authCommand(exe, 'login').then(() => authCommand(exe, 'status'))
      .then((r) => { this.loginPending = null; return r; }, (e) => { this.loginPending = null; throw e; });
    return this.loginPending;
  }

  _requireSignIn() {
    if (this.authFailed) return;
    this.authFailed = true;
    if (!this.emit('auth_required', { apiKey: !!this.opts.apiKey })) {
      this.emit('error', new Error('Claude authentication failed. Check the configured API key or run claude auth login.'));
    }
  }

  /**
   * @param {object} run
   * @param {string} run.prompt      the full user message (with the project context)
   * @param {string} run.mcpUrl      the bridge URL for this mode
   * @param {string} [run.sessionId] continue this conversation
   * @param {string} [run.model]
   */
  start(run) {
    if (this.child) throw new Error('Already running');
    this.authFailed = false;
    const exe = findClaude(this.opts.claudePath);
    if (!exe) {
      throw new Error(IS_WIN
        ? 'Claude Code was not found. Install it (claude.ai/code), sign in once by running "claude" in a terminal, or set its path in Settings.'
        : 'Claude Code was not found. Install it (claude.ai/code), sign in once by running "claude" in Terminal, or set its path in Settings.');
    }
    const dir = workDir();
    // Holds the bridge token: readable by this user only, and removed when the run ends.
    const cfgFile = path.join(dir, 'mcp-' + process.pid + '-' + Date.now() + '.json');
    fs.writeFileSync(cfgFile, JSON.stringify({ mcpServers: { ae: { type: 'http', url: run.mcpUrl } } }), { mode: 0o600 });

    const args = [
      '-p',
      '--output-format', 'stream-json',
      '--verbose',
      '--mcp-config', cfgFile,
      '--strict-mcp-config',
      '--tools', '',
      '--allowedTools', 'mcp__ae',
      '--setting-sources', 'project'
    ];
    if (!this.noPartial) args.push('--include-partial-messages');
    const images = (run.images || []).filter((im) => im && im.data);
    if (images.length) args.push('--input-format', 'stream-json');     // the message then carries images
    if (this.opts.systemPromptFile) args.push('--system-prompt-file', this.opts.systemPromptFile);
    if (run.sessionId) args.push('--resume', run.sessionId);
    const model = run.model || this.opts.model;
    if (model) args.push('--model', model);

    const env = cliEnv();
    // API-key mode (Settings): Claude Code then bills the key instead of the user's Claude plan.
    if (this.opts.apiKey) env.ANTHROPIC_API_KEY = this.opts.apiKey;
    if (!env.MCP_TOOL_TIMEOUT) env.MCP_TOOL_TIMEOUT = '3600000';     // approvals can take a while
    if (!env.MCP_TIMEOUT) env.MCP_TIMEOUT = '30000';

    const cwd = path.join(dir, 'session');
    const child = launch(exe, args, { cwd, env, windowsHide: true });
    this.child = child;
    this.stopped = false;
    let buf = '';
    let stderr = '';
    let gotResult = false;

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
        if (ev.type === 'result') gotResult = true;
        this._dispatch(ev);
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-8000); });
    child.on('error', (e) => { this.emit('error', new Error('Could not start Claude Code: ' + e.message)); });
    child.on('close', (code) => {
      this.child = null;
      try { fs.unlinkSync(cfgFile); } catch (e) { /* already gone */ }
      if (!gotResult && !this.stopped && !this.noPartial && /unknown option.*include-partial-messages/i.test(stderr)) {
        this.noPartial = true;            // an older Claude Code: same request without live text
        try { this.start(run); return; } catch (e) { this.emit('error', e); }
      }
      if (!gotResult && !this.stopped && !this.authFailed) {
        if (needsSignIn(stderr)) this._requireSignIn();
        else this.emit('error', new Error(explain(stderr, code)));
      }
      this.emit('exit', { code, stopped: this.stopped });
    });

    child.stdin.on('error', () => {});
    if (images.length) {
      const content = [{ type: 'text', text: run.prompt }];
      for (const im of images) content.push({ type: 'image', source: { type: 'base64', media_type: im.mediaType || 'image/png', data: im.data } });
      child.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n', 'utf8');
    } else {
      child.stdin.end(run.prompt, 'utf8');
    }
  }

  _dispatch(ev) {
    if (ev.error === 'authentication_failed' ||
        (ev.type === 'result' && ev.is_error && needsSignIn(ev.result))) {
      this._requireSignIn();
      return;
    }
    if (this.authFailed) return;
    if (ev.type === 'stream_event') {
      const d = ev.event && ev.event.type === 'content_block_delta' && ev.event.delta;
      if (d && d.type === 'text_delta' && d.text && !ev.parent_tool_use_id) this.emit('delta', d.text);
      return;
    }
    if (ev.type === 'system' && ev.subtype === 'init') {
      this.emit('init', { sessionId: ev.session_id, model: ev.model, mcpServers: ev.mcp_servers || [], tools: ev.tools || [] });
      return;
    }
    if (ev.type === 'assistant' && ev.message && Array.isArray(ev.message.content)) {
      for (const b of ev.message.content) {
        if (b.type === 'text' && b.text && b.text.trim()) this.emit('text', b.text);
        else if (b.type === 'tool_use') this.emit('tool_use', { id: b.id, name: b.name, input: b.input || {} });
      }
      return;
    }
    if (ev.type === 'user' && ev.message && Array.isArray(ev.message.content)) {
      for (const b of ev.message.content) {
        if (b.type === 'tool_result') this.emit('tool_result', { id: b.tool_use_id, content: b.content, isError: !!b.is_error });
      }
      return;
    }
    if (ev.type === 'result') {
      this.emit('result', {
        ok: !ev.is_error && ev.subtype === 'success',
        subtype: ev.subtype,
        text: ev.result,
        sessionId: ev.session_id,
        turns: ev.num_turns,
        durationMs: ev.duration_ms,
        costUsd: ev.total_cost_usd
      });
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

function explain(stderr, code) {
  const s = (stderr || '').trim();
  if (/log ?in|logged in|auth|credential|401|unauthori[sz]ed|\/login/i.test(s)) {
    return 'Claude Code is not signed in. Open a terminal, run "claude", type /login and sign in with your Claude account, then try again.';
  }
  if (/session.*not found|No conversation found/i.test(s)) return 'The previous conversation could not be resumed. Start a new chat (+).';
  return 'Claude Code stopped (exit ' + code + ').' + (s ? '\n' + s.split('\n').slice(-6).join('\n') : '');
}

module.exports = { ClaudeEngine, findClaude, quoteWin, workDir, launch, cliEnv };
