/* Motion Agent: starts the panel, draws the frame around the views, and keeps the link to After Effects alive.
   The code is written for Chromium 74 / Node 12 (After Effects 2021): no optional chaining, no nullish coalescing. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, A = App.agent, N, root = document.getElementById('app'), main, nav, enginePill, undoBtn, current = 'assistant';
  var VIEWS = [['assistant', 'message-square', 'chatView'], ['library', 'sparkles', 'libraryView'], ['tools', 'wrench', 'toolsView'], ['history', 'history', 'historyView'], ['settings', 'settings', 'settingsView']];
  App.link = 'wait';

  // ------------------------------------------------------------------ look
  App.theme = function () { return App.settings.theme === 'auto' ? (App.hostTheme ? App.hostTheme() : (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')) : App.settings.theme; };
  App.applyLook = function () {
    var h = document.documentElement, s = App.settings;
    h.lang = s.lang; h.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
    h.setAttribute('data-theme', App.theme()); h.setAttribute('data-size', s.size); h.setAttribute('data-density', s.density);
  };
  App.skills = function () { try { return N.media.listSkills(N.ext); } catch (e) { return []; } };
  App.findTool = function (k) { try { return N.media[k](); } catch (e) { return null; } };
  App.openFolder = function (p) { var cmd = N.os.platform() === 'win32' ? 'explorer.exe' : 'open'; window.require('child_process').spawn(cmd, [p], { detached: true, stdio: 'ignore' }).on('error', function (e) { App.fail(e, 'folder'); }); };

  // ------------------------------------------------------------------ frame
  function build() {
    App.applyLook(); App.closeMenu(); App.clear(root);
    enginePill = el('button.pill.engine-pill', { type: 'button', 'aria-haspopup': 'menu', onclick: engineMenu });
    undoBtn = App.iconBtn('undo-2', t('undoLast'), function () { A.undoSteps(1); });
    var chat = App.iconBtn('plus', t('newChat'), App.newChat);
    nav = el('nav.nav', { 'aria-label': 'Motion Agent' }, VIEWS.map(function (v) { return el('button', { type: 'button', 'data-view': v[0], onclick: function () { App.go(v[0]); } }, icon(v[1]), el('span', { text: t(v[0]) })); }));
    main = el('main.main');
    root.appendChild(el('header.top', {}, el('div.brand', {}, el('img', { src: 'assets/brand/mark' + (App.theme() === 'light' ? '-light' : '') + '.svg', alt: 'Motion Agent', width: 24 }), el('span.brand-name', { text: 'Motion Agent' })), el('span.grow'), enginePill, undoBtn, chat));
    if (App.demo) root.appendChild(el('div.demo', { role: 'note', text: t('demoBanner') }));
    root.appendChild(el('div.frame', {}, nav, main));
    paintEngine(); paintUndo(); show();
  }
  App.rebuild = build;
  function show() {
    App.clear(main).appendChild(App[VIEWS.filter(function (v) { return v[0] === current; })[0][2]]());
    Array.prototype.forEach.call(nav.children, function (b) { if (b.getAttribute('data-view') === current) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  App.go = function (v) { if (current === v && main.firstChild) return; current = v; App.closeMenu(); show(); };
  App.newChat = function () { if (A.open(null)) { current = 'assistant'; show(); } };
  App.openView = function () { return current; };

  function paintEngine() {
    if (!enginePill) return;
    var s = App.engineState[App.settings.engine], st = App.link === 'lost' ? 'error' : App.link === 'wait' ? 'wait' : A.run ? 'run' : s && s.state === 'missing' ? 'error' : s && s.state !== 'ready' ? 'warn' : 'ok';
    var text = App.link === 'lost' ? t('disconnected') : App.link === 'wait' ? t('connecting') : A.run ? t('working') : s && s.state !== 'ready' ? t({ missing: 'stMissing', signin: 'stSignin', unknown: 'stUnknown' }[s.state]) : t('connected');
    App.clear(enginePill); enginePill.appendChild(el('span.dot.' + st)); enginePill.appendChild(el('span.engine-name', { text: App.settings.engine === 'codex' ? 'Codex' : 'Claude' })); enginePill.appendChild(icon('chevron-down', 'chev'));
    enginePill.setAttribute('data-tip', text); enginePill.setAttribute('aria-label', t('engine') + ': ' + (App.settings.engine === 'codex' ? 'Codex' : 'Claude Code') + '. ' + text);
  }
  function paintUndo() { if (undoBtn) undoBtn.disabled = !!A.run || !A.undo.length; }
  App.on('run', function () { paintEngine(); paintUndo(); if (A.run) App.dropUndo(); }); App.on('undo', paintUndo); App.on('engine', paintEngine); App.on('link', paintEngine);
  App.useEngine = function (n) { if (A.run) { App.toast(t('engineBusy'), { kind: 'warn' }); return; } App.settings.engine = n; App.saveSettings(); if (!App.engineState[n]) App.checkEngine(n); App.emit('engine'); };
  function engineMenu() {
    App.menu(enginePill, [{ head: t('engine') }].concat([['claude', 'Claude Code', 'engineClaudeNote'], ['codex', 'Codex', 'engineCodexNote']].map(function (e) { return { label: e[1], note: t(e[2]), checked: App.settings.engine === e[0], disabled: !!A.run, on: function () { App.useEngine(e[0]); } }; }), ['-', { label: t('engineState'), icon: 'activity', on: function () { App.openSettings('engines'); } }]));
  }

  // ------------------------------------------------------------------ After Effects link and context
  App.connect = function () {
    App.link = 'wait'; App.emit('link');
    return App.connectHost().then(function () { App.link = 'on'; App.emit('link'); return context().then(function () { return true; }); }, function (e) { App.link = 'lost'; App.emit('link'); App.emit('context'); App.log('connect', e.message); return false; });
  };
  var asking = null, last = '', again = 0;
  function context() {
    if (asking) return asking;
    var late = setTimeout(function () { if (asking && !A.run) { App.link = 'lost'; App.emit('link'); App.emit('context'); } }, 8000);
    asking = App.host('get_context', {}).then(function (r) {
      clearTimeout(late); asking = null;
      if (r.lost) { if (App.link === 'on') { App.link = 'lost'; App.emit('link'); App.emit('context'); } return; }
      if (App.link !== 'on') { App.link = 'on'; App.emit('link'); last = ''; }
      if (!r.ok) return;
      var c = r.result, key = JSON.stringify([c.project, c.comp, c.selected, c.count, c.items]);
      if (key === last) return;
      last = key; A.ctx = c; App.emit('context');
    });
    return asking;
  }
  App.refreshContext = function () { clearTimeout(again); again = setTimeout(context, 150); };
  // Ask After Effects only while the pointer is over the panel or the panel has focus, and never during a request.
  var over = false;
  document.documentElement.addEventListener('mouseenter', function () { over = true; if (App.link !== 'wait') context(); });
  document.documentElement.addEventListener('mouseleave', function () { over = false; });
  setInterval(function () { if ((over || document.hasFocus()) && !document.hidden && !A.run && App.link !== 'wait') context(); }, 1200);
  window.addEventListener('focus', function () { if (App.link !== 'wait') App.refreshContext(); });

  // ------------------------------------------------------------------ keys, key storage, closing
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (App.closeTop()) e.preventDefault(); else if (A.run && document.hasFocus()) A.stop(); return; }
    var m = e.altKey && !e.ctrlKey && /^Digit([1-5])$/.exec(e.code); if (m) { e.preventDefault(); App.go(VIEWS[m[1] - 1][0]); }
  });
  // A file dropped outside the message box must not replace the panel.
  ['dragover', 'drop'].forEach(function (n) { window.addEventListener(n, function (e) { e.preventDefault(); }); });
  App.setKey = function (k) { N.engines.claude.opts.apiKey = k; App.engineState.claude = null; App.checkEngine('claude'); };
  function loadKey() {
    if (App.oldKey) return N.secrets.set('anthropic', App.oldKey).then(function () { var k = App.oldKey; App.oldKey = ''; App.saveSettings(); return k; }, function (e) { App.log('key', e.message); return App.oldKey; });
    return N.secrets.get('anthropic').catch(function (e) { App.log('key', e.message); return ''; });
  }
  window.addEventListener('beforeunload', function () { A.flush(); App.stopRecording(); if (A.run) A.stop(); if (N.bridge) N.bridge.stop(); });

  // ------------------------------------------------------------------ start
  N = App.node;
  A.wire('claude', N.engines.claude); A.wire('codex', N.engines.codex);
  var lastChat = localStorage.getItem('ma.chat');
  if (!lastChat || !A.open(lastChat)) A.open(null);
  build();
  var splash = document.getElementById('splash');
  function reveal() { splash.classList.add('gone'); setTimeout(function () { if (splash.parentNode) splash.parentNode.removeChild(splash); }, 250); }
  setTimeout(reveal, 600);
  N.bridge.start().then(App.connect).then(loadKey).then(function (k) { N.engines.claude.opts.apiKey = k; return App.checkEngine(App.settings.engine); }).catch(function (e) { App.fail(e, 'start'); });
  if (!App.settings.onboarded) App.onboard();
  if (N.diag.cleanTemp) setTimeout(N.diag.cleanTemp, 5000);
  if (N.license.refresh) N.license.refresh();
  window.__ready = true;
})(window.App);
