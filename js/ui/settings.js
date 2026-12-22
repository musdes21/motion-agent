/* Motion Agent: settings, engine checks, sign-in, license and updates. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, view = null, open = { general: true };
  var STATE = { ready: ['stReady', 'ok'], signin: ['stSignin', 'warn'], missing: ['stMissing', 'error'], unknown: ['stUnknown', 'warn'] };
  App.engineState = {};
  App.INSTALL = { claude: 'https://claude.com/claude-code', codex: 'https://openai.com/codex/' };

  App.checkEngine = function (name) {
    var N = App.node, s = App.settings;
    App.engineState[name] = null; App.emit('engine');
    return (name === 'codex' ? N.diag.checkCodex({ path: s.codexPath }) : N.diag.checkClaude({ path: s.claudePath, apiKey: N.engines.claude.opts.apiKey })).then(function (r) { App.engineState[name] = r; App.emit('engine'); return r; });
  };
  App.signIn = function (name, btn) {
    if (name === 'codex') return App.dialog({ title: t('signIn') + ': Codex', body: t('codexSignIn'), ok: t('checkAgain') }).then(function (go) { return go ? App.busy(btn, App.checkEngine('codex')).then(function (r) { if (r.state !== 'ready') App.toast(t('signInFailed'), { kind: 'warn' }); return r.state === 'ready'; }) : false; });
    App.toast(t('signingIn'));
    return App.busy(btn, App.node.engines.claude.signIn().then(function () { App.toast(t('signedIn')); return App.checkEngine('claude').then(function () { return true; }); }, function (e) { App.log('sign-in', e.message); App.toast(t('signInFailed'), { kind: 'error' }); return false; }));
  };
  App.stateTag = function (r) { return r ? el('span.tag.' + STATE[r.state][1], { text: t(STATE[r.state][0]) }) : el('span.tag', { text: t('stChecking') }); };

  App.openSettings = function (id) { open[id] = true; App.go('settings'); };
  App.settingsView = function () { view = el('section.view.settings'); paint(); return view; };
  App.on('engine', function () { if (view && document.body.contains(view)) { var n = view.querySelector('.engine-rows'); if (n) n.parentNode.replaceChild(engineRows(), n); } });
  function set(k, after) { return function (v) { App.settings[k] = v; App.saveSettings(); if (after) after(v); }; }
  function paint() {
    var old = view.querySelector('.scroll'), top = old ? old.scrollTop : 0;
    App.clear(view);
    var s = el('div.scroll', {}, section('general', 'settings', general), section('engines', 'cpu', engines), section('permissions', 'shield', permissions), section('voiceS', 'mic', voice), section('media', 'film', media), App.settings.advanced ? section('advanced', 'sliders-horizontal', advanced) : null, section('about', 'info', about),
      App.toggle(t('showAdvanced'), App.settings.advanced, set('advanced', paint)));
    view.appendChild(s); s.scrollTop = top;
  }
  function section(id, ic, body) {
    var d = el('details.section', { ontoggle: function () { open[id] = d.open; if (d.open && !d.filled) { d.filled = true; d.appendChild(el('div.section-body', {}, body())); } } }, el('summary', {}, icon(ic), el('span', { text: t(id) }), icon('chevron-down', 'chev')));
    if (open[id]) { d.filled = true; d.appendChild(el('div.section-body', {}, body())); d.open = true; }
    return d;
  }
  function general() {
    var s = App.settings;
    return [App.field(t('language'), App.segmented([['ar', 'العربية'], ['en', 'English']], s.lang, set('lang', App.rebuild), t('language'))),
      App.field(t('appearance'), App.select([['dark', t('apDark')], ['light', t('apLight')], ['auto', t('apAuto')]], s.theme, set('theme', App.applyLook))),
      App.field(t('fontSize'), App.segmented([['s', t('szS')], ['m', t('szM')], ['l', t('szL')]], s.size, set('size', App.applyLook), t('fontSize'))),
      App.field(t('density'), App.segmented([['compact', t('dnC')], ['comfortable', t('dnR')]], s.density, set('density', App.applyLook), t('density'))),
      App.field(t('sendWith'), App.segmented([['enter', 'Enter'], ['ctrl', /Mac/.test(navigator.platform) ? 'Cmd+Enter' : 'Ctrl+Enter']], s.sendWith, set('sendWith'), t('sendWith'))),
      el('div.field', {}, el('span.label', { text: t('shortcuts') }), el('dl.keys', {}, [['Shift+Enter', 'scNewLine'], ['@', 'scMention'], ['Esc', 'scStop'], ['Alt+1 … 5', 'scNav']].map(function (k) { return [el('dt', {}, el('kbd', { text: k[0], dir: 'ltr' })), el('dd', { text: t(k[1]) })]; })))];
  }
  function engineRows() {
    return el('div.engine-rows', {}, ['claude', 'codex'].map(function (n) {
      var r = App.engineState[n], cur = App.settings.engine === n;
      return el('div.engine' + (cur ? '.on' : ''), {}, el('button.engine-pick', { type: 'button', role: 'radio', 'aria-checked': String(cur), onclick: function () { App.useEngine(n); } }, el('span.radio'), el('span.engine-main', {}, el('strong', { text: n === 'codex' ? 'Codex' : 'Claude Code' }), el('small', { text: t(n === 'codex' ? 'engineCodexNote' : 'engineClaudeNote') }))),
        el('div.engine-foot', {}, App.stateTag(r), r && r.version && el('small', { text: r.version, dir: 'ltr' }), el('span.grow'), r && r.state === 'signin' && App.btn(t('signIn'), { on: function () { App.signIn(n, this); } }), r && r.state === 'missing' && App.btn(t('install'), { icon: 'external-link', on: function () { App.openUrl(App.INSTALL[n]); } })));
    }));
  }
  function engines() {
    var s = App.settings, key = el('input.input', { type: 'password', autocomplete: 'off', spellcheck: 'false', dir: 'ltr', placeholder: App.node.engines.claude.opts.apiKey ? '••••••••' : '' });
    if (!App.engineState.claude) App.checkEngine('claude');
    if (!App.engineState.codex) App.checkEngine('codex');
    return [engineRows(), App.btn(t('checkNow'), { icon: 'refresh-cw', on: function () { App.busy(this, Promise.all([App.checkEngine('claude'), App.checkEngine('codex')])); } }), el('p.note', { text: t('checkNote') }),
      App.field(t('model') + ' · Claude Code', App.select([['', t('modelDefault')], ['fable', 'Fable'], ['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']], s.model, set('model'))),
      App.field(t('codexModel'), el('input.input', { type: 'text', dir: 'ltr', value: s.codexModel, placeholder: t('modelDefault'), onchange: function () { set('codexModel')(/^[\w.:-]{0,60}$/.test(this.value.trim()) ? this.value.trim() : ''); this.value = App.settings.codexModel; } })),
      App.field(t('apiKey'), el('div.join', {}, key, App.btn(t('save'), { on: function () { var v = key.value.trim(); if (!v) return; App.busy(this, App.node.secrets.set('anthropic', v).then(function () { App.setKey(v); App.toast(t('keySaved')); paint(); }).catch(function (e) { App.fail(e, 'key'); })); } }), App.node.engines.claude.opts.apiKey && App.iconBtn('trash-2', t('remove'), function () { App.node.secrets.remove('anthropic').then(function () { App.setKey(''); paint(); }); })), t('apiKeyNote'))];
  }
  function permissions() {
    var s = App.settings;
    return [App.toggle(t('permRead'), true, function () {}, { disabled: true, note: t('permReadNote') }), App.field(t('permModify'), App.segmented([['auto', t('pmAuto')], ['ask', t('pmAsk')], ['never', t('pmNever')]], s.permModify, set('permModify'), t('permModify'))),
      App.toggle(t('permDelete'), s.confirmDelete, set('confirmDelete')), App.toggle(t('permSave'), s.confirmSave, set('confirmSave')), App.toggle(t('permScript'), true, function () {}, { disabled: true, note: t('always') })];
  }
  function voice() {
    var s = App.settings, mics = el('div'), msg = el('p.note', { text: t('voiceNote') }), meter = el('div.meter', {}, el('i'));
    function fill(list) { App.clear(mics); mics.appendChild(App.field(t('mic'), App.select([['', t('micDefault')]].concat(list), s.mic, set('mic')))); }
    fill([]);
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) navigator.mediaDevices.enumerateDevices().then(function (d) { fill(d.filter(function (x) { return x.kind === 'audioinput' && x.deviceId && x.deviceId !== 'default' && x.deviceId !== 'communications'; }).map(function (x, i) { return [x.deviceId, x.label || t('mic') + ' ' + (i + 1)]; })); }, function () {});
    return [mics, App.field(t('voiceLang'), App.select([['auto', t('auto')], ['ar', 'العربية'], ['en', 'English']], s.voiceLang, set('voiceLang'))), meter,
      App.btn(t('testRec'), { icon: 'mic', on: function () { msg.textContent = t('testing'); App.busy(this, App.record({ level: function (p) { meter.firstChild.style.transform = 'scaleX(' + Math.min(1, p * 1.5) + ')'; } }).then(function (r) { setTimeout(r.stop, 3000); return r.ended; }).then(function (x) { meter.firstChild.style.transform = 'scaleX(0)'; msg.textContent = t(x.peak > 0.03 ? 'micOk' : 'micSilent'); }).catch(function (e) { msg.textContent = e.message; })); } }), msg, tool('whisper.cpp', 'whisper')];
  }
  function tool(name, key) { var f = App.findTool(key); return el('div.found', {}, icon(f ? 'circle-check' : 'info', f ? 'ok' : ''), el('span', { text: name }), el('span.tag' + (f ? '.ok' : ''), { text: t(f ? 'found' : 'notFound') })); }
  function media() { return [App.toggle(t('captureS'), App.settings.captureFrames, set('captureFrames'), { note: t('captureNote') }), el('p.note', { text: t('mediaNote') }), tool('ffmpeg', 'ffmpeg')]; }
  function advanced() {
    var s = App.settings, N = App.node, p = function (label, k) { return App.field(t(label), el('input.input', { type: 'text', dir: 'ltr', spellcheck: 'false', value: s[k], placeholder: t('auto'), onchange: function () { set(k, App.applyPaths)(this.value.trim()); } })); };
    return [p('claudePath', 'claudePath'), p('codexPath', 'codexPath'), p('ffmpegPath', 'ffmpegPath'), p('whisperPath', 'whisperPath'), p('whisperModel', 'whisperModel'),
      el('div.btns', {}, App.btn(t('reloadTools'), { icon: 'refresh-cw', on: function () { App.busy(this, App.connect().then(function (ok) { if (ok) App.toast(t('reloaded')); })); } }), App.btn(t('diagnostics'), { icon: 'copy', on: function () { App.busy(this, App.diagnostics().then(App.copy)); } }), App.btn(t('errorLog'), { icon: 'file', on: function () { var x = N.log.tail(60); App.dialog({ title: t('errorLog'), wide: true, node: el('pre.logbox', { dir: 'ltr', text: x || t('logEmpty') }), ok: x ? t('clear') : null }).then(function (y) { if (y) N.log.clear(); }); } }), App.cep && App.btn(t('dataFolder'), { icon: 'folder', on: function () { App.openFolder(N.store.root); } }), App.btn(t('runSetup'), { icon: 'list-checks', on: App.onboard }), App.btn(t('restore'), { icon: 'rotate-ccw', on: function () { App.dialog({ title: t('restore'), body: t('restoreQ'), ok: t('restore'), danger: true }).then(function (y) { if (y) { App.resetSettings(); App.applyPaths(); App.rebuild(); } }); } }))];
  }
  App.diagnostics = function () {
    var N = App.node, s = App.settings;
    return Promise.all([App.checkEngine('claude'), App.checkEngine('codex'), App.host('get_project_info', {})]).then(function (r) {
      return N.diag.redact(['Motion Agent ' + N.product.version, 'After Effects ' + (r[2].ok ? r[2].result.aeVersion : 'no answer'), navigator.userAgent, r[0], r[1], 'ffmpeg ' + !!App.findTool('ffmpeg') + ', whisper ' + !!App.findTool('whisper'), 'engine ' + s.engine + ', mode ' + s.mode + ', scope ' + s.scope + ', lang ' + s.lang, 'license ' + N.license.status().state, '--- log', N.log.tail(40)].map(function (x) { return typeof x === 'string' ? x : JSON.stringify(x); }).join('\n'));
    });
  };
  function about() {
    var N = App.node, P = N.product, l = N.license.status(), lic = { off: 'licOff', none: 'licNone', trial: 'licTrial', active: 'licActive', grace: 'licGrace', expired: 'licEnded', offline: 'licOffline', clock: 'licClock' }[l.state], up = el('p.note', { text: N.product.updates.manifest ? '' : t('upOff') });
    var key = el('input.input', { type: 'text', dir: 'ltr', spellcheck: 'false' }), act = function (p) { return p.then(paint, function (e) { App.fail(e, 'license'); }); };
    return [el('div.about', {}, el('img', { src: 'assets/brand/app-icon.svg', alt: '', width: 40 }), el('div', {}, el('strong', { text: 'Motion Agent' }), el('small', {}, t('version') + ' ', App.iso(P.version + (P.channel === 'stable' ? '' : ' ' + P.channel))))),
      el('div.field', {}, el('span.label', { text: t('license') }), el('p.plain', { text: t(lic, { d: l.expires ? App.when(l.expires) : '', n: l.graceDays }) })),
      l.state !== 'off' && !l.usable && App.field(t('licKey'), el('div.join', {}, key, App.btn(t('activate'), { kind: 'primary', on: function () { App.busy(this, act(N.license.activate(key.value))); } }))), l.state === 'none' && App.btn(t('startTrial'), { on: function () { App.busy(this, act(N.license.startTrial())); } }), l.state !== 'off' && l.usable && App.btn(t('deactivate'), { on: function () { App.busy(this, act(N.license.deactivate())); } }),
      el('div.btns', {}, N.product.updates.manifest && App.btn(t('checkUpdates'), { icon: 'refresh-cw', on: function () { App.busy(this, N.updater.check(P.updates, P.version).then(function (r) { up.textContent = r.state === 'available' ? t('upNew', { v: r.version }) : t('upCurrent'); if (r.state === 'available') App.toast(t('upNew', { v: r.version }), { action: t('download'), on: function () { App.openUrl(r.url); } }); }).catch(function (e) { App.fail(e, 'update'); })); } }), App.btn(t('support'), { icon: 'external-link', on: function () { App.openUrl(P.links.support); } }), App.btn(t('docs'), { icon: 'external-link', on: function () { App.openUrl(P.links.docs); } })), up, el('p.note', { text: t('notAffiliated') })];
  }
})(window.App);
