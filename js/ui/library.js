/* Motion Agent: the motion library. Previews and the applied animation come from the same job (js/shared/motion.js). */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, A = App.agent, L = window.MotionLibrary, C = window.MotionCore;
  var state = { q: '', cat: 'all', open: null, params: null, preset: null, opt: { start: 'in', gap: 0, replace: true } }, view = null, seen = null;
  var store = function () { return App.node.store; };
  var still = function () { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  /** Presets become motions too, so cards and the detail page treat them the same. */
  function presets() {
    return store().read('presets').map(function (p) {
      var base = p.base ? L.filter(function (m) { return m.id === p.base; })[0] : null;
      if (p.base && !base) return null;
      return base ? Object.assign({}, base, { key: p.key, name: p.name, preset: p, start: p.params }) : { key: p.key, id: p.key, cat: [], needs: 'any', sample: 'mark', name: p.name, desc: ['Captured animation', 'حركة ملتقطة'], params: [], job: p.job, preset: p };
    }).filter(Boolean);
  }
  var label = function (m) { return typeof m.name === 'string' ? m.name : App.pick(m.name); };
  var keyOf = function (m) { return m.key || m.id; };
  function lengthText(m) { try { var j = C.resolve(m, m.start, App.settings.lang); return Math.round(C.lengthOf(j, 'Motion Design') * 10) / 10 + t('sec'); } catch (e) { return ''; } }

  /** Why a motion cannot be applied right now, or null. */
  function blocked(m) {
    var c = A.ctx, T = (c && c.types) || {};
    if (!c || !c.comp) return 'needComp';
    if (m.needs === 'none') return null;
    if (!c.count) return { text: 'needText', shape: 'needShape' }[m.needs] || 'needAny';
    if (m.needs === 'text' && !T.text) return 'needText';
    if (m.needs === 'shape' && !T.shape) return 'needShape';
    if (m.latin && c.selected.every(function (l) { return l.type !== 'text' || l.arabic; })) return 'needLatin';
    return null;
  }

  App.libraryView = function () { view = el('section.view.library'); paint(); return view; };
  function paint() { if (!view) return; App.clear(view); if (seen) { seen.disconnect(); seen = null; } if (state.open) detail(); else browse(); }
  App.openMotion = function (id) { var m = L.concat(presets()).filter(function (x) { return keyOf(x) === id; })[0]; if (!m) return; show(m); App.go('library'); };
  function show(m) { state.open = m; state.params = C.cleanParams(m, m.start, App.settings.lang); state.opt = { start: 'in', gap: 0, replace: true }; paint(); }

  // ------------------------------------------------------------------ browse
  function catName(c) { return { all: 'allCats', favorites: 'favorites', recents: 'recents', presets: 'myPresets' }[c] || 'c_' + c; }
  function found() {
    var fav = store().read('favorites'), rec = store().read('recents'), mine = presets(), list, q = state.q.trim().toLowerCase();
    if (state.cat === 'presets') list = mine;
    else if (state.cat === 'favorites') list = L.concat(mine).filter(function (m) { return fav.indexOf(keyOf(m)) >= 0; });
    else if (state.cat === 'recents') list = rec.map(function (k) { return L.concat(mine).filter(function (m) { return keyOf(m) === k; })[0]; }).filter(Boolean);
    else list = L.filter(function (m) { return state.cat === 'all' || m.cat.indexOf(state.cat) >= 0; }).concat(state.cat === 'all' && q ? mine : []);
    if (!q) return list;
    return list.filter(function (m) { return [typeof m.name === 'string' ? m.name : m.name.en + ' ' + m.name.ar, Array.isArray(m.desc) ? '' : m.desc.en + ' ' + m.desc.ar, m.cat.map(function (c) { return App.STRINGS['c_' + c].join(' '); }).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0; });
  }
  function browse() {
    var grid = el('div.grid'), catBtn = el('button.pill.cat', { type: 'button', 'aria-haspopup': 'menu', onclick: function () {
      App.menu(catBtn, [['all', 'layers'], ['favorites', 'star'], ['recents', 'clock'], ['presets', 'bookmark']].map(function (c) { return item(c[0], c[1]); }).concat(['-'], C.CATEGORIES.map(function (c) { return item(c); })));
    } }, el('span', { text: t(catName(state.cat)) }), icon('chevron-down', 'chev'));
    function item(c, ic) { return { label: t(catName(c)), icon: ic, checked: state.cat === c, on: function () { state.cat = c; paint(); } }; }
    var search = el('input.input', { type: 'search', value: state.q, placeholder: t('searchMotions'), 'aria-label': t('searchMotions'), dir: 'auto', oninput: function () { state.q = this.value; fill(); } });
    view.appendChild(el('div.bar', {}, el('div.search', {}, icon('search'), search), catBtn));
    if (state.cat === 'presets') view.appendChild(el('div.bar.wrap', {}, App.btn(t('capture'), { icon: 'crosshair', on: capture }), App.btn(t('importP'), { icon: 'download', on: importFile }), presets().length ? App.btn(t('exportAll'), { icon: 'upload', on: function () { exportFile(presets().map(function (p) { return p.preset; }), 'motion-agent-presets'); } }) : null));
    view.appendChild(el('div.scroll', {}, grid));
    // Draw a card's picture only when it comes near the screen.
    seen = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; seen.unobserve(e.target); App.preview.poster(e.target, e.target.motion); }); }, { root: grid.parentNode, rootMargin: '200px' });
    function fill() {
      var list = found(), fav = store().read('favorites');
      App.clear(grid);
      if (!list.length) { grid.appendChild(el('p.empty', { text: t(state.q ? 'noMotions' : state.cat === 'favorites' ? 'noFavs' : state.cat === 'presets' ? 'noPresets' : 'noMotions') })); return; }
      list.forEach(function (m) {
        var o = { motion: m, params: m.start, lang: App.settings.lang }, cv = el('canvas', { width: 320, height: 180, 'aria-hidden': true });
        cv.motion = o;
        var on = function () { if (!still()) App.preview.play(cv, o); }, off = function () { App.preview.stop(cv); App.preview.poster(cv, o); };
        var card = el('div.motion', { onmouseenter: on, onmouseleave: off },
          el('button.motion-open', { type: 'button', onclick: function () { show(m); }, onfocus: function () { if (document.body.classList.contains('kbd')) on(); }, onblur: off }, cv, el('span.motion-name', { text: label(m), dir: 'auto' }), el('span.motion-meta', {}, el('small', { text: m.needs === 'text' ? t('tText') : m.needs === 'shape' ? t('tShape') : m.needs === 'none' ? t('qCreate') : t('kLayer') }), el('small', { text: lengthText(m) }))),
          star(m, fav));
        grid.appendChild(card); seen.observe(cv);
      });
    }
    fill();
  }
  function star(m, fav) {
    var k = keyOf(m), on = (fav || store().read('favorites')).indexOf(k) >= 0;
    var b = App.iconBtn('star', t(on ? 'favDel' : 'favAdd'), function () {
      var f = store().read('favorites'), i = f.indexOf(k); if (i >= 0) f.splice(i, 1); else f.unshift(k);
      store().write('favorites', f);
      if (state.cat === 'favorites' && !state.open) { paint(); return; }
      b.parentNode.replaceChild(star(m), b);
    }, 'fav' + (on ? '.on' : ''));
    b.setAttribute('aria-pressed', String(on));
    return b;
  }

  // ------------------------------------------------------------------ one motion
  function detail() {
    var m = state.open, o = { motion: m, params: state.params, lang: App.settings.lang }, cv = el('canvas', { width: 640, height: 360, 'aria-hidden': true });
    var applyBtn = App.btn(t('apply'), { kind: 'primary', icon: 'check', on: function () { apply(m, this); } }), why = el('p.note.why');
    function redraw() { o.job = null; try { if (still()) App.preview.poster(cv, o); else App.preview.play(cv, o); } catch (e) { App.log('preview', e.message); } }
    function control(p) {
      var name = App.pick(p.name), set = function (v) { state.params[p.id] = v; redraw(); };
      if (p.type === 'number') return App.range(name, { min: p.min, max: p.max, step: p.step, value: state.params[p.id], unit: p.unit === 's' ? t('sec') : p.unit }, set);
      if (p.type === 'color') return App.field(name, el('div.color', {}, el('input', { type: 'color', value: state.params[p.id], oninput: function () { set(this.value); this.nextSibling.textContent = this.value.toUpperCase(); } }), el('span', { text: state.params[p.id].toUpperCase(), dir: 'ltr' })));
      if (p.type === 'select') return App.field(name, App.select(p.options.map(function (x) { return [x.id, App.pick(x.name)]; }), state.params[p.id], set));
      return App.field(name, el('input.input', { type: 'text', dir: 'auto', value: state.params[p.id], maxlength: 300, oninput: function () { set(this.value); } }));
    }
    var job = C.resolve(m, state.params, App.settings.lang), layered = job.kind === 'layer' || job.kind === 'text';
    view.appendChild(el('div.bar', {}, App.iconBtn('chevron-left', t('back'), function () { state.open = null; paint(); }, 'flip'), el('h2.bar-title', { text: label(m), dir: 'auto' }), star(m), App.iconBtn('ellipsis', t('more'), function () {
      App.menu(this, [{ label: t('savePreset'), icon: 'bookmark', disabled: !!m.job, on: function () { savePreset({ base: m.id, params: Object.assign({}, state.params) }, label(m)); } }, { label: t('exportP'), icon: 'upload', disabled: !m.preset, on: function () { exportFile([m.preset], label(m)); } },
        m.preset && { label: t('rename'), icon: 'pencil', on: function () { App.dialog({ title: t('rename'), input: m.preset.name, ok: t('save') }).then(function (n) { if (!n) return; var all = store().read('presets'); all.forEach(function (p) { if (p.key === m.key) p.name = n; }); store().write('presets', all); m.name = n; m.preset.name = n; paint(); }); } },
        m.preset && { label: t('remove'), icon: 'trash-2', danger: true, on: function () { App.dialog({ title: t('delPresetQ', { n: label(m) }), ok: t('remove'), danger: true }).then(function (y) { if (!y) return; store().write('presets', store().read('presets').filter(function (p) { return p.key !== m.key; })); state.open = null; paint(); }); } }]);
    })));
    var body = el('div.scroll.detail', {}, el('button.stage', { type: 'button', 'aria-label': t('playPreview'), onclick: function () { App.preview.play(cv, o); } }, cv),
      el('p.desc', { text: Array.isArray(m.desc) ? App.pick(m.desc) : App.pick(m.desc), dir: 'auto' }), el('div.tags', {}, m.cat.map(function (c) { return el('span.tag', { text: t('c_' + c) }); })));
    if ((m.params || []).length) body.appendChild(el('div.controls', {}, m.params.map(control), el('button.link', { type: 'button', text: t('reset'), onclick: function () { state.params = C.cleanParams(m, m.start, App.settings.lang); paint(); } })));
    if (layered || job.kind === 'expr') body.appendChild(el('div.controls', {},
      layered && job.at !== 'out' && App.field(t('startAt'), App.segmented([['in', t('atIn')], ['playhead', t('atPlayhead')]], state.opt.start, function (v) { state.opt.start = v; }, t('startAt'))),
      layered && App.range(t('gapLayers'), { min: 0, max: 1, step: 0.01, value: state.opt.gap, unit: t('sec') }, function (v) { state.opt.gap = v; }),
      App.toggle(t('replaceAnim'), state.opt.replace, function (v) { state.opt.replace = v; })));
    view.appendChild(body);
    view.appendChild(el('div.foot', {}, why, applyBtn));
    detail.ready = function () { var b = blocked(m); why.textContent = b ? t(b) : (m.needs === 'none' ? A.ctx.comp.name : t('nSelected', { n: A.ctx.count })); applyBtn.disabled = !!b || !!A.run; applyBtn.querySelector('span').textContent = t(m.needs === 'none' ? 'applyScene' : 'apply'); };
    detail.ready(); redraw();
  }
  function ready() { if (view && state.open && detail.ready && document.body.contains(view)) detail.ready(); }
  App.on('context', ready); App.on('run', ready);
  function apply(m, btn) {
    var o = m.needs === 'none' ? {} : { start: state.opt.start, gap: state.opt.gap, replace: state.opt.replace, order: 'top' };
    if (m.audio) App.toast(t('detecting'));
    App.busy(btn, A.applyMotion(m, state.params, o).then(function (r) {
      var rec = store().read('recents').filter(function (k) { return k !== keyOf(m); }); rec.unshift(keyOf(m)); store().write('recents', rec.slice(0, 16));
      App.toast(t('applied', { n: label(m) }) + (r.warnings && r.warnings.length ? '. ' + r.warnings.map(App.say).join(' ') : ''), { kind: r.warnings && r.warnings.length ? 'warn' : '', action: t('undo'), on: function () { A.undoSteps(1); } });
      App.refreshContext();
    }).catch(function (e) { App.fail(e, 'apply ' + m.id); })).then(ready);
  }

  // ------------------------------------------------------------------ presets
  function savePreset(p, name) {
    return App.dialog({ title: t('savePreset'), input: name, ok: t('save') }).then(function (n) {
      if (!n) return;
      p.name = n; p.key = 'p-' + Date.now().toString(36);
      store().write('presets', [p].concat(store().read('presets')));
      App.toast(t('presetSaved')); state.open = null; state.q = ''; state.cat = 'presets'; paint();
    });
  }
  function capture() { App.host('capture_motion', {}).then(function (r) { if (!r.ok) { App.fail(r.error, 'capture'); return; } savePreset({ job: r.result.job }, r.result.name); }); }
  function importFile() {
    var f = el('input', { type: 'file', accept: '.json,application/json', onchange: function () {
      var r = new FileReader();
      r.onload = function () { try { var list = C.importPresets(r.result, L); list.forEach(function (p, i) { p.key = 'p-' + Date.now().toString(36) + i; }); store().write('presets', list.concat(store().read('presets')).slice(0, 500)); App.toast(t('imported', { n: list.length })); paint(); } catch (e) { App.fail(e, 'import'); } };
      if (f.files[0]) { if (f.files[0].size > 2e6) App.toast('2 MB max', { kind: 'warn' }); else r.readAsText(f.files[0]); }
    } });
    f.click();
  }
  function exportFile(list, name) {
    var text = C.exportPreset(list), file = String(name).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60) + '.json';
    if (App.cep) {
      var r = window.cep.fs.showSaveDialogEx(t('exportP'), '', ['json'], file);
      if (r.err || !r.data) return;
      var p = decodeURIComponent(String(r.data)).replace(/^file:\/\/\/([A-Za-z]:)/, '$1').replace(/^file:\/\//, '');
      try { App.node.fs.writeFileSync(p, text); App.toast(t('exported', { p: p.split(/[\\/]/).pop() })); } catch (e) { App.fail(e, 'export'); }
      return;
    }
    var u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = el('a', { href: u, download: file }); a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
  }
})(window.App);
