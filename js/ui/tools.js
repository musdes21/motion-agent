/* Motion Agent: Quick Tools. Each one runs jsx/quick.jsx directly, with no AI, as one undo step. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, A = App.agent, view = null, open = 'qEase';
  var V = { to: 'comp', order: 'top', frames: 3, overlap: 0, amount: 50, speed: 50, loop: 'cycle', wprop: 'position', freq: 2, wamt: 20, nul: 'Control', each: false, pre: 'Precomp', pat: '* ##', start: 1, find: '', curve: [0.65, 0, 0.35, 1], replace: true };
  var EASES = [['easyEase', [0.33, 0, 0.67, 1]], ['smooth', [0.65, 0, 0.35, 1]], ['easeOut', [0.16, 1, 0.3, 1]], ['easeIn', [0.55, 0, 0.85, 0.35]], ['snap', [0.34, 1.56, 0.64, 1]], ['eSine', [0.37, 0, 0.63, 1]], ['eQuart', [0.76, 0, 0.24, 1]], ['eExpo', [0.87, 0, 0.13, 1]], ['eCirc', [0.85, 0, 0.15, 1]], ['eQuintOut', [0.22, 1, 0.36, 1]], ['eExpoIn', [0.7, 0, 0.84, 0]], ['eBackIn', [0.36, 0, 0.66, -0.56]], ['eBackBoth', [0.68, -0.6, 0.32, 1.6]], ['linear', 'linear'], ['hold', 'hold']];
  var NAMES = { anchor: 'qAnchor', align: 'qAlign', distribute: 'qDistribute', fit: 'qFit', ease: 'qEase', stagger: 'qStagger', sequence: 'qSequence', trim: 'qTrim', reverse: 'qReverse', copy: 'qCopy', paste: 'qPaste', overshoot: 'qOvershoot', bounce: 'qBounce', loop: 'qLoop', wiggle: 'qWiggle', 'null': 'qNull', precompose: 'qPrecompose', rename: 'qRename', motion_blur: 'qBlur', organize: 'qOrganize', create: 'qCreate', cursor: 'qCursor', proximity: 'qProximity', matchcut: 'qMatchcut', camera_path: 'qCamera', grid: 'qGrid', rect: 'qRect', glass: 'qGlass', gradient: 'qGradient', texture: 'qTexture', pins: 'qPins', guides: 'qGuides' };

  App.quick = function (tool, args, btn) {
    if (A.run) { App.toast(t('busy'), { kind: 'warn' }); return Promise.resolve(); }
    var label = t(NAMES[tool]);
    return App.busy(btn, App.host('qt_' + tool, args || {}).then(function (r) {
      if (!r.ok) { App.fail(r.error, 'tool ' + tool); return; }
      A.record(r, label);
      App.toast(t('doneTool', { t: label }), r.changed ? { action: t('undo'), on: function () { A.undoSteps(1); } } : {});
      App.refreshContext();
    }));
  };
  App.beats = function (mark, btn) {
    App.toast(t('detecting'));
    return App.busy(btn, App.host('find_audio', {}).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      var a = r.result;
      if (mark) return A.beatMarkers({ path: a.path, comp: a.comp, layer: a.layer, mode: 'grid' }).then(function (b) { App.toast(t('bpmIs', { n: b.bpm, b: b.added }), { action: t('undo'), on: function () { A.undoSteps(1); } }); });
      return App.node.media.detectBeats({ path: a.path, mode: 'grid' }).then(function (b) { App.toast(t('bpmIs', { n: b.bpm, b: b.beats.length })); });
    }).catch(function (e) { App.fail(e, 'beats'); }));
  };

  App.toolsView = function () { view = el('section.view.tools'); paint(); return view; };
  function paint() {
    if (!view) return;
    var old = view.querySelector('.scroll'), top = old ? old.scrollTop : 0;
    App.clear(view);
    var S = App.studio({ go: go, repaint: paint });
    var s = el('div.scroll', {}, el('p.note.hint', { text: t('selectionHint') }),
      group('gLayout', [anchor(), align()], [distribute, fit]),
      group('gUi', null, S.ui),
      group('gMake', null, S.make),
      group('gBrand', null, S.brand),
      group('gKeys', null, [ease, reverse]),
      group('gTiming', null, [stagger, sequence, trim]),
      group('gDynamic', null, [physics('overshoot', 'activity'), physics('bounce', 'arrow-down'), loop, wiggle]),
      group('gLayers', null, [nul, precompose, rename, blur]),
      group('gAudio', null, [audio]),
      group('gProject', null, [S.review, create, organize]));
    view.appendChild(s); s.scrollTop = top;
  }
  function group(name, direct, rows) { return el('div.group', {}, el('h2', { text: t(name) }), direct && el('div.direct', {}, direct), el('div.acc', {}, rows.map(function (f) { var o = typeof f === 'function' ? f() : f; return row(o); }))); }
  /** A tool with settings opens in place; one without runs at once. */
  function row(o) {
    if (!o.body) return el('button.tool-row', { type: 'button', onclick: function () { App.quick(o.tool, o.args, this); } }, icon(o.icon), el('span', { text: t(o.name) }));
    var is = open === o.name;
    return el('div.tool' + (is ? '.open' : ''), {}, el('button.tool-row', { type: 'button', 'aria-expanded': String(is), onclick: function () { open = is ? null : o.name; paint(); var b = view.querySelectorAll('.tool-row'); Array.prototype.forEach.call(b, function (x) { if (x.textContent === t(o.name)) x.focus(); }); } }, icon(o.icon), el('span', { text: t(o.name) }), icon('chevron-down', 'chev')), is && el('div.tool-body', {}, o.body()));
  }
  function go(tool, args, label) { return App.btn(label || t('apply'), { kind: 'primary', on: function () { App.quick(tool, typeof args === 'function' ? args() : args, this); } }); }
  function choices(list, tool, make) { return el('div.choices', {}, list.map(function (c) { return el('button.choice', { type: 'button', onclick: function () { App.quick(tool, make(c[0]), this); } }, c[2] && icon(c[2]), el('span', { text: t(c[1]) })); })); }
  function text(label, key) { return App.field(t(label), el('input.input', { type: 'text', dir: 'auto', value: V[key], maxlength: 100, oninput: function () { V[key] = this.value; } })); }
  function pick(label, key, opts) { return App.field(t(label), App.select(opts.map(function (o) { return [o[0], t(o[1])]; }), V[key], function (v) { V[key] = v; })); }
  function num(label, key, min, max, step, unit) { return App.range(t(label), { min: min, max: max, step: step || 1, value: V[key], unit: unit }, function (v) { V[key] = v; }); }
  var ORDER = [['top', 'oTop'], ['bottom', 'oBottom'], ['center', 'oCenter'], ['random', 'oRandom']];

  // ------------------------------------------------------------------ layout
  function anchor() {
    var g = el('div.anchor', { dir: 'ltr', role: 'group', 'aria-label': t('qAnchor') });
    [0, 0.5, 1].forEach(function (y) { [0, 0.5, 1].forEach(function (x) {
      var n = x === 0.5 && y === 0.5 ? t('center') : [y === 0 ? t('top') : y === 1 ? t('bottom') : '', x === 0 ? t('left') : x === 1 ? t('right') : ''].filter(Boolean).join(' ');
      g.appendChild(el('button', { type: 'button', tip: t('qAnchor') + ': ' + n, onclick: function () { App.quick('anchor', { x: x, y: y }, this); } }, el('i')));
    }); });
    return el('div.pad', {}, el('span.pad-label', { text: t('qAnchor') }), g);
  }
  function align() {
    var b = [['left', 'left', 'align-start-vertical'], ['hcenter', 'hcenter', 'align-center-vertical'], ['right', 'right', 'align-end-vertical'], ['top', 'top', 'align-start-horizontal'], ['vcenter', 'vcenter', 'align-center-horizontal'], ['bottom', 'bottom', 'align-end-horizontal']];
    return el('div.pad.grow', {}, el('span.pad-label', { text: t('qAlign') }), el('div.align', { dir: 'ltr' }, b.map(function (x) { return App.iconBtn(x[2], t(x[1]), function () { App.quick('align', { edge: x[0], to: V.to }, this); }, 'square'); })),
      App.segmented([['comp', t('toComp')], ['selection', t('toSel')]], V.to, function (v) { V.to = v; }, t('qAlign')));
  }
  function distribute() { return { name: 'qDistribute', icon: 'align-horizontal-space-around', body: function () { return choices([['h', 'horizontal', 'align-horizontal-space-around'], ['v', 'vertical', 'align-vertical-space-around']], 'distribute', function (a) { return { axis: a }; }); } }; }
  function fit() { return { name: 'qFit', icon: 'maximize', body: function () { return choices([['fit', 'fit', 'minimize'], ['fill', 'fill', 'maximize'], ['stretch', 'stretch', 'move-horizontal']], 'fit', function (m) { return { mode: m }; }); } }; }

  // ------------------------------------------------------------------ keyframes
  function curveIcon(c) {
    var d = c === 'linear' ? 'M3 21L21 3' : c === 'hold' ? 'M3 21H21V3' : 'M3 21C' + [3 + 18 * c[0], 21 - 18 * c[1], 3 + 18 * c[2], 21 - 18 * c[3], 21, 3].map(function (v) { return Math.round(v * 10) / 10; }).join(' ');
    var s = icon('x'); s.innerHTML = '<path d="' + d + '"/>'; s.setAttribute('class', 'icon curve-icon'); return s;
  }
  function ease() {
    return { name: 'qEase', icon: 'activity', body: function () {
      return [el('div.choices.eases', {}, EASES.map(function (e) { return el('button.choice', { type: 'button', onclick: function () { App.quick('ease', { curve: e[1] }, this); if (Array.isArray(e[1])) { V.curve = e[1].slice(); } } }, curveIcon(e[1]), el('span', { text: t(e[0]) })); })), el('span.pad-label', { text: t('custom') }), curve(), el('p.note', { text: t('curveHint') }), go('ease', function () { return { curve: V.curve }; })];
    } };
  }
  /** Drag the two handles of a cubic-bezier. */
  function curve() {
    var S = 200, P = 40, box = el('div.curve', { dir: 'ltr' }), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + (S + P * 2) + ' ' + (S + P * 2)); box.appendChild(svg);
    function mk(n, a) { var e = document.createElementNS(ns, n); for (var k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; }
    mk('rect', { x: P, y: P, width: S, height: S, 'class': 'cv-box' });
    var l1 = mk('line', { 'class': 'cv-arm' }), l2 = mk('line', { 'class': 'cv-arm' }), path = mk('path', { 'class': 'cv-line' });
    var h = [0, 1].map(function (i) { return mk('circle', { r: 9, 'class': 'cv-dot', tabindex: 0, role: 'slider', 'aria-label': t(i ? 'handle2' : 'handle1') }); }), num = el('span.curve-num', { dir: 'ltr' });
    box.appendChild(num);
    var X = function (v) { return P + v * S; }, Y = function (v) { return P + S - v * S; };
    function draw() {
      var c = V.curve;
      path.setAttribute('d', 'M' + X(0) + ' ' + Y(0) + 'C' + [X(c[0]), Y(c[1]), X(c[2]), Y(c[3]), X(1), Y(1)].join(' '));
      [[l1, 0, 0, c[0], c[1]], [l2, 1, 1, c[2], c[3]]].forEach(function (a) { a[0].setAttribute('x1', X(a[1])); a[0].setAttribute('y1', Y(a[2])); a[0].setAttribute('x2', X(a[3])); a[0].setAttribute('y2', Y(a[4])); });
      h.forEach(function (n, i) { n.setAttribute('cx', X(c[i * 2])); n.setAttribute('cy', Y(c[i * 2 + 1])); n.setAttribute('aria-valuetext', c[i * 2] + ', ' + c[i * 2 + 1]); });
      num.textContent = c.join(', ');
    }
    function set(i, x, y) { V.curve = V.curve.slice(); V.curve[i * 2] = Math.round(Math.max(i ? 0 : 0.01, Math.min(i ? 0.99 : 1, x)) * 100) / 100; V.curve[i * 2 + 1] = Math.round(Math.max(-0.19, Math.min(1.19, y)) * 100) / 100; draw(); }
    h.forEach(function (n, i) {
      n.addEventListener('pointerdown', function (e) { n.setPointerCapture(e.pointerId); n.dragging = true; });
      n.addEventListener('pointermove', function (e) { if (!n.dragging) return; var r = svg.getBoundingClientRect(), k = (S + P * 2) / r.width; set(i, ((e.clientX - r.left) * k - P) / S, 1 - ((e.clientY - r.top) * k - P) / S); });
      n.addEventListener('pointerup', function () { n.dragging = false; }); n.addEventListener('pointercancel', function () { n.dragging = false; });
      n.addEventListener('keydown', function (e) { var d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key]; if (d) { e.preventDefault(); set(i, V.curve[i * 2] + d[0], V.curve[i * 2 + 1] + d[1]); } });
    });
    draw(); return box;
  }
  function reverse() { return { name: 'qReverse', icon: 'arrow-left-right', body: function () { return [choices([['reverse', 'qReverse', 'arrow-left-right'], ['copy', 'qCopy', 'clipboard-copy'], ['paste', 'qPaste', 'clipboard-paste']].slice(0, 1), 'reverse', function () { return {}; }), el('div.choices', {}, [['copy', 'qCopy', 'clipboard-copy'], ['paste', 'qPaste', 'clipboard-paste']].map(function (c) { return el('button.choice', { type: 'button', onclick: function () { App.quick(c[0], c[0] === 'paste' ? { replace: V.replace } : {}, this); } }, icon(c[2]), el('span', { text: t(c[1]) })); })), App.toggle(t('replaceAnim'), V.replace, function (v) { V.replace = v; })]; } }; }

  // ------------------------------------------------------------------ timing
  function stagger() { return { name: 'qStagger', icon: 'layers', body: function () { return [num('frames', 'frames', 1, 60), pick('order', 'order', ORDER), go('stagger', function () { return { frames: V.frames, order: V.order }; })]; } }; }
  function sequence() { return { name: 'qSequence', icon: 'film', body: function () { return [num('overlap', 'overlap', 0, 60), pick('order', 'order', ORDER.slice(0, 2)), go('sequence', function () { return { overlap: V.overlap, order: V.order === 'bottom' ? 'bottom' : 'top' }; })]; } }; }
  function trim() { return { name: 'qTrim', icon: 'scissors', body: function () { return choices([['in', 'tIn'], ['out', 'tOut'], ['work', 'tWork'], ['comp', 'tComp2']], 'trim', function (v) { return { to: v }; }); } }; }

  // ------------------------------------------------------------------ expressions
  function physics(kind, ic) { return function () { return { name: NAMES[kind], icon: ic, body: function () { return [num('amount', 'amount', 1, 100, 1, '%'), num('speed', 'speed', 1, 100, 1, '%'), App.toggle(t('replace'), V.replace, function (v) { V.replace = v; }), go(kind, function () { return { amount: V.amount, speed: V.speed, replace: V.replace }; })]; } }; }; }
  function loop() { return { name: 'qLoop', icon: 'repeat', body: function () { return choices([['cycle', 'lCycle'], ['pingpong', 'lPing'], ['offset', 'lOffset'], ['continue', 'lContinue']], 'loop', function (v) { return { type: v }; }); } }; }
  function wiggle() { return { name: 'qWiggle', icon: 'waves', body: function () { return [pick('property', 'wprop', [['position', 'pPosition'], ['scale', 'pScale'], ['rotation', 'pRotation'], ['opacity', 'pOpacity']]), num('frequency', 'freq', 0.1, 20, 0.1), num('amount', 'wamt', 1, 300), go('wiggle', function () { return { property: V.wprop, frequency: V.freq, amount: V.wamt }; })]; } }; }

  // ------------------------------------------------------------------ layers and project
  function nul() { return { name: 'qNull', icon: 'link', body: function () { return [text('name', 'nul'), go('null', function () { return { name: V.nul || 'Control' }; })]; } }; }
  function precompose() { return { name: 'qPrecompose', icon: 'box', body: function () { return [text('name', 'pre'), App.toggle(t('eachLayer'), V.each, function (v) { V.each = v; }), go('precompose', function () { return { name: V.pre || 'Precomp', each: V.each }; })]; } }; }
  function rename() { return { name: 'qRename', icon: 'tag', body: function () { return [text('pattern', 'pat'), App.range(t('startNo'), { min: 0, max: 999, value: V.start }, function (v) { V.start = v; }), go('rename', function () { return { pattern: V.pat, start: V.start }; })]; } }; }
  function blur() { return { name: 'qBlur', icon: 'wind', body: function () { return choices([[true, 'bOn'], [false, 'bOff']], 'motion_blur', function (v) { return { on: v }; }); } }; }
  function audio() { return { name: 'detectBpm', icon: 'music', body: function () { return el('div.choices', {}, el('button.choice', { type: 'button', onclick: function () { App.beats(false, this); } }, icon('activity'), el('span', { text: t('detectBpm') })), el('button.choice', { type: 'button', onclick: function () { App.beats(true, this); } }, icon('bookmark'), el('span', { text: t('beatMarkers') }))); } }; }
  function create() { return { name: 'qCreate', icon: 'plus', body: function () { return choices([['comp', 'crComp', 'film'], ['title', 'crTitle', 'type'], ['background', 'crBg', 'image']], 'create', function (v) { return { what: v }; }); } }; }
  function organize() { return { name: 'qOrganize', icon: 'folder-tree', body: function () { return [el('p.note', { text: t('organizeD') }), go('organize', {})]; } }; }
})(window.App);
