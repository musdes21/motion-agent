/* Motion Agent: where the panel runs. Inside After Effects it loads the Node services and talks to the host
   script; in a normal browser js/demo.js provides stand-ins (that file is not part of the installed package). */
(function (App) {
  'use strict';
  var DEFAULTS = {
    lang: 'ar', theme: 'dark', size: 'm', density: 'comfortable', sendWith: 'enter',
    engine: 'claude', model: '', codexModel: '', claudePath: '', codexPath: '',
    ffmpegPath: '', whisperPath: '', whisperModel: '', voiceLang: 'auto', mic: '',
    captureFrames: true, permModify: 'auto', confirmDelete: true, confirmSave: true, advanced: false, onboarded: false,
    mode: 'agent', scope: 'project'
  };
  App.cep = typeof window.__adobe_cep__ !== 'undefined' && typeof window.require === 'function';

  function load() {
    var s = {}, out = {}, k;
    try { s = JSON.parse(localStorage.getItem('ma.settings') || '{}') || {}; } catch (e) { s = {}; }
    for (k in DEFAULTS) out[k] = typeof s[k] === typeof DEFAULTS[k] ? s[k] : DEFAULTS[k];
    if (['agent', 'plan', 'chat'].indexOf(out.mode) < 0) out.mode = 'agent';
    if (['selection', 'comp', 'project'].indexOf(out.scope) < 0) out.scope = 'project';
    if (out.engine !== 'codex') out.engine = 'claude';
    if (out.lang !== 'en') out.lang = 'ar';
    App.oldKey = typeof s.apiKey === 'string' ? s.apiKey : '';       // 0.1 kept the key here as plain text
    if (s.engine && s.onboarded === undefined) out.onboarded = true;  // an existing user
    return out;
  }
  App.settings = load();
  App.saveSettings = function () {
    var s = {}, k;
    for (k in DEFAULTS) s[k] = App.settings[k];
    if (App.oldKey) s.apiKey = App.oldKey;                            // until it is safely moved
    localStorage.setItem('ma.settings', JSON.stringify(s));
  };
  App.resetSettings = function () { var keep = { lang: App.settings.lang, onboarded: true }; for (var k in DEFAULTS) App.settings[k] = keep[k] !== undefined ? keep[k] : DEFAULTS[k]; App.saveSettings(); };

  // ------------------------------------------------------------------ events between modules
  var subs = {};
  App.on = function (name, fn) { (subs[name] = subs[name] || []).push(fn); };
  App.emit = function (name, v) { (subs[name] || []).forEach(function (f) { try { f(v); } catch (e) { console.error(e); if (App.log) App.log('event ' + name, e.stack || e.message); } }); };

  App.log = function (where, message) { if (App.node && App.node.log) App.node.log.add(where, message); };
  App.openUrl = function (url) {
    if (!/^https:\/\//.test(url)) return;
    if (App.cep) window.cep.util.openURLInDefaultBrowser(url); else window.open(url, '_blank', 'noopener');
  };

  if (!App.cep) {
    window.addEventListener('error', function (e) { App.log('page', e.message); });
    return;
  }

  // ------------------------------------------------------------------ Node services
  var req = window.require, path = req('path');
  var ext = decodeURIComponent(window.__adobe_cep__.getSystemPath('extension')).replace(/^file:\/\/\/([A-Za-z]:)/, '$1').replace(/^file:\/\//, '');
  var load_ = function (name) { return req(path.join(ext, 'node', name)); };
  var N = App.node = { ext: ext, path: path, fs: req('fs'), os: req('os'), Buffer: req('buffer').Buffer, makeDir: req(path.join(ext, 'node', 'compat.js')).makeDir };
  N.product = JSON.parse(N.fs.readFileSync(path.join(ext, 'config', 'product.json'), 'utf8'));
  N.tools = load_('tools.js');
  N.media = load_('media.js');
  N.store = load_('store.js').createStore();
  N.secrets = load_('secrets.js').createSecrets();
  N.diag = load_('diagnostics.js');
  N.log = N.diag.createLog(N.store.root);
  N.updater = load_('updater.js');
  N.license = load_('license/index.js').createLicense({ config: N.product.licensing, store: N.store });
  window.addEventListener('error', function (e) { App.log('page', e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
  window.addEventListener('unhandledrejection', function (e) { App.log('promise', (e.reason && (e.reason.stack || e.reason.message)) || String(e.reason)); });

  App.applyPaths = function () {
    var s = App.settings, p = N.media.paths;
    p.ffmpeg = s.ffmpegPath;
    p.ffprobe = s.ffmpegPath ? s.ffmpegPath.replace(/ffmpeg(\.exe)?$/i, function (m, x) { return 'ffprobe' + (x || ''); }) : '';
    p.whisper = s.whisperPath; p.whisperModel = s.whisperModel;
    if (N.engines) { N.engines.claude.opts.claudePath = s.claudePath; N.engines.codex.opts.codexPath = s.codexPath; }
  };
  App.applyPaths();

  N.bridge = load_('bridge.js').createBridge({ listTools: N.tools.forMode, callTool: function (n, a, m) { return App.agent.callTool(n, a, m); }, log: function (m) { console.log('[bridge] ' + m); } });
  var promptFile = path.join(ext, 'prompts', 'system.md');
  N.engines = {
    claude: new (load_('engine-claude.js').ClaudeEngine)({ systemPromptFile: promptFile, claudePath: App.settings.claudePath }),
    codex: new (load_('engine-codex.js').CodexEngine)({ systemPromptFile: promptFile, codexPath: App.settings.codexPath })
  };

  // ------------------------------------------------------------------ After Effects
  function evalScript(code) { return new Promise(function (r) { window.__adobe_cep__.evalScript(code, r); }); }
  // A string literal ExtendScript reads back exactly: printable ASCII only.
  function lit(s) {
    return '"' + String(s).replace(/[\\"]/g, '\\$&').replace(/[\u0000-\u001f\u007f-\uffff]/g, function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); }) + '"';
  }
  App.connectHost = function () {
    var files = ['host.jsx', 'context.jsx', 'motion.jsx', 'quick.jsx', 'studio.jsx'].map(function (f) { return '$.evalFile(' + lit(path.join(ext, 'jsx', f).replace(/\\/g, '/')) + ');'; }).join('');
    return evalScript('try{' + files + 'MA.version}catch(e){"ERR "+e.toString()+" line "+e.line}').then(function (r) {
      if (!/^\d+\.\d+\.\d+$/.test(r)) { App.log('host', r || 'no answer'); throw new Error(App.t('hostFail')); }
      return r;
    });
  };
  /** Runs one host tool. runId ties it to the current request, so its scope is enforced in After Effects itself. */
  App.host = function (name, args, runId) {
    // U+2028/9 are legal in JSON but break ExtendScript's parser, so they are escaped inside the JSON too.
    var json = JSON.stringify(args || {}).replace(/[\u2028\u2029]/g, function (c) { return '\\u' + c.charCodeAt(0).toString(16); });
    return evalScript('MA.call(' + lit(name) + ',' + lit(json) + (runId ? ',' + lit(runId) : '') + ')').then(function (r) {
      try { return JSON.parse(r); } catch (e) { App.log('host ' + name, r); return { ok: false, error: App.t('disconnected'), lost: true }; }
    });
  };
  App.hostTheme = function () {
    try { var c = JSON.parse(window.__adobe_cep__.getHostEnvironment()).appSkinInfo.panelBackgroundColor.color; return c.red + c.green + c.blue > 400 ? 'light' : 'dark'; } catch (e) { return 'dark'; }
  };
})(window.App);
