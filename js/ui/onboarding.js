/* Motion Agent: first run. Language, engine, checks with a clear fix for each, sign-in, and an optional example. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, root = null, step = 0, checks = null;
  App.onboard = function () { step = 0; checks = null; if (!root) { root = el('div.onboard', { role: 'dialog', 'aria-modal': 'true' }); document.body.appendChild(root); } paint(); };
  function end() { App.settings.onboarded = true; App.saveSettings(); if (root) { root.parentNode.removeChild(root); root = null; } App.rebuild(); }
  function paint() {
    App.clear(root);
    var body = el('div.ob-body', {}, el('img', { src: 'assets/brand/mark' + (App.theme() === 'light' ? '-light' : '') + '.svg', alt: 'Motion Agent', width: 48 }));
    var foot = el('div.ob-foot', {}, el('small', { text: t('obStep', { n: step + 1, t: 4 }) }), el('span.grow'));
    [lang, engine, check, finish][step](body, foot);
    root.appendChild(body); root.appendChild(foot);
    var f = foot.querySelector('.btn.primary') || body.querySelector('button'); if (f) f.focus();
  }
  function next() { step++; paint(); }
  function back() { return App.btn(t('back'), { on: function () { step--; paint(); } }); }
  function choice(on, title, note, act) { return el('button.ob-choice', { type: 'button', role: 'radio', 'aria-checked': String(on), onclick: act }, el('span.radio'), el('span', {}, el('strong', { text: title }), note && el('small', { text: note }))); }
  function lang(b, f) {
    b.appendChild(el('h1', { text: t('obLang') }));
    [['ar', 'العربية'], ['en', 'English']].forEach(function (l) { b.appendChild(choice(App.settings.lang === l[0], l[1], '', function () { App.settings.lang = l[0]; App.saveSettings(); App.applyLook(); paint(); })); });
    f.appendChild(App.btn(t('next'), { kind: 'primary', on: next }));
  }
  function engine(b, f) {
    b.appendChild(el('h1', { text: t('obEngine') })); b.appendChild(el('p', { text: t('obEngineD') }));
    [['claude', 'Claude Code', 'engineClaudeNote'], ['codex', 'Codex', 'engineCodexNote']].forEach(function (e) { b.appendChild(choice(App.settings.engine === e[0], e[1], t(e[2]), function () { App.settings.engine = e[0]; App.saveSettings(); paint(); })); });
    f.appendChild(back()); f.appendChild(App.btn(t('next'), { kind: 'primary', on: function () { checks = null; next(); } }));
  }
  function check(b, f) {
    var n = App.settings.engine, name = n === 'codex' ? 'Codex' : 'Claude Code', again = App.btn(t('checkAgain'), { icon: 'refresh-cw', on: function () { checks = null; paint(); } });
    b.appendChild(el('h1', { text: t('obCheck') }));
    var list = b.appendChild(el('ul.checks'));
    function row(state, title, fix, action) { list.appendChild(el('li', {}, icon(state === 'wait' ? 'loader-circle' : state === 'ok' ? 'circle-check' : state === 'info' ? 'info' : 'triangle-alert', state === 'wait' ? 'spin' : state === 'ok' ? 'ok' : state === 'info' ? '' : 'warn'), el('div', {}, el('span', { text: title }), fix && el('small', { text: fix }), action))); }
    f.appendChild(back());
    if (!checks) {
      row('wait', t('obAe')); row('wait', name);
      var mine = {}; checks = null;
      Promise.all([App.connect(), App.checkEngine(n)]).then(function (r) { if (!root || step !== 2) return; checks = mine; mine.ae = r[0]; mine.engine = r[1]; paint(); });
      return;
    }
    row(checks.ae ? 'ok' : 'bad', t('obAe'), checks.ae ? '' : t('hostFail'));
    var e = checks.engine;
    row(e.state === 'ready' ? 'ok' : 'bad', name, e.state === 'missing' ? t(n === 'codex' ? 'obMissCodex' : 'obMissClaude') : e.state === 'ready' ? '' : t(e.state === 'signin' ? 'stSignin' : 'stUnknown'), e.state === 'missing' ? App.btn(t('install'), { icon: 'external-link', on: function () { App.openUrl(App.INSTALL[n]); } }) : e.state !== 'ready' ? App.btn(t('signIn'), { on: function () { App.signIn(n, this).then(function (ok) { if (ok) { checks = null; paint(); } }); } }) : null);
    [['ffmpeg', 'obFfmpeg'], ['whisper', 'obWhisper']].forEach(function (x) { var ok = App.findTool(x[0]); row(ok ? 'ok' : 'info', t(x[1]), ok ? '' : t('obOptional')); });
    var good = checks.ae && e.state === 'ready';
    if (good) { b.appendChild(el('p', { text: t('obAll') })); f.appendChild(App.btn(t('next'), { kind: 'primary', on: next })); } else { f.appendChild(App.btn(t('skip'), { on: next })); again.className = 'btn primary'; f.appendChild(again); }
  }
  function finish(b, f) {
    b.appendChild(el('h1', { text: t('obFinish') })); b.appendChild(el('p', { text: t('obDemoD') }));
    b.appendChild(App.btn(t('obDemo'), { icon: 'sparkles', on: function () { var btn = this; App.busy(btn, App.example().then(function () { btn.disabled = true; App.toast(t('obDemoDone')); end(); }, function (e) { App.fail(e, 'example'); })); } }));
    f.appendChild(back()); f.appendChild(App.btn(t('obStart'), { kind: 'primary', on: end }));
  }
  /** A small, local, undoable example made with the same tools the panel offers. */
  App.example = function () {
    var A = App.agent, L = window.MotionLibrary, ar = App.settings.lang === 'ar', by = function (id) { return L.filter(function (m) { return m.id === id; })[0]; };
    function host(n, a) { return App.host(n, a).then(function (r) { if (!r.ok) throw new Error(r.error); A.record(r, A.stepLabel(n, a)); return r.result; }); }
    return host('create_comp', { name: 'Motion Agent Example', width: 1920, height: 1080, duration: 6, frameRate: 30, bgColor: '#171719' })
      .then(function () { return A.applyMotion(by('soft-orbs'), { length: 6 }, { time: 0 }); })
      .then(function () { return host('add_text', { text: ar ? 'أهلًا بك' : 'Hello there', fontSize: 190, color: '#FFFFFF', name: 'Title' }); })
      .then(function () { return A.applyMotion(by('words-rise'), {}, { layers: ['Title'], time: 0.4 }); })
      .then(function () { return A.applyMotion(by('lower-line'), { title: 'Motion Agent', sub: ar ? 'حرّك أفكارك' : 'Ideas in motion' }, { time: 1 }); });
  };
})(window.App);
