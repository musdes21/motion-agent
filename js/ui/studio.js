/* Motion Agent: the Studio groups inside Quick Tools (jsx/studio.jsx). They work without the assistant. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t;
  var V = App.studioValues = { cursor: 'arrow', csize: 60, move: 0.8, hold: 0.6, click: true, react: 'grow', radius: 300, strength: 100, cut: 'left', cutDur: 1, cutBlur: 0, angle: 215, shotMove: 1.2, shotHold: 1.2, wide: true, layout: 'grid', cols: 3, open: true, rectW: 700, rectH: 300, rectR: 36, rectC: '#7C6CF2', refraction: 40, frost: 12, c1: '#7C6CF2', c2: '#38D6C7', gangle: 0, gspeed: 0, pins: 'box', pinC: '#4C8DFF', guides: 'edges', guideC: '#FF5CA8', draw: true, pattern: 'grid', psize: 60, popacity: 12, drift: 0 };
  var scenes = { a: null, b: null };

  App.studio = function (h) {
    // h: {go, text} from Quick Tools
    function num(label, key, min, max, step, unit) { return App.range(t(label), { min: min, max: max, step: step || 1, value: V[key], unit: unit }, function (v) { V[key] = v; }); }
    function pick(label, key, opts, after) { return App.field(t(label), App.select(opts.map(function (o) { return [o, t('o_' + o)]; }), V[key], function (v) { V[key] = v; if (after) h.repaint(); })); }
    function flag(label, key) { return App.toggle(t(label), V[key], function (v) { V[key] = v; }); }
    function color(label, key) { return App.field(t(label), el('div.color', {}, el('input', { type: 'color', value: V[key], oninput: function () { V[key] = this.value; this.nextSibling.textContent = this.value.toUpperCase(); } }), el('span', { text: V[key].toUpperCase(), dir: 'ltr' }))); }
    function note(k) { return el('p.note', { text: t(k) }); }
    function row(name, ic, body) { return { name: name, icon: ic, body: body }; }

    function sceneSet(k, label) {
      var list = scenes[k];
      return el('div.scene-set', {}, el('div.scene-names', {}, el('span.pad-label', { text: t(label) }), el('p.note', { text: list ? list.names.join(App.settings.lang === 'ar' ? '، ' : ', ') : t('sceneNone'), dir: 'auto' })),
        App.btn(t('sceneTake'), { on: function () {
          var b = this;
          App.busy(b, App.host('selected_names', {}).then(function (r) { if (!r.ok) { App.fail(r.error, 'scene'); return; } scenes[k] = r.result; h.repaint(); }));
        } }));
    }
    function cut(btn) {
      if (!scenes.a || !scenes.b) { App.toast(t('sceneBoth'), { kind: 'warn' }); return; }
      if (scenes.a.comp !== scenes.b.comp) { App.toast(t('sceneComp'), { kind: 'warn' }); return; }
      App.quick('matchcut', { comp: scenes.a.comp, layers: scenes.a.names, incoming: scenes.b.names, type: V.cut, duration: V.cutDur, blur: V.cutBlur, angle: V.angle }, btn);
    }
    return {
      ui: [
        row('qCursor', 'crosshair', function () { return [note('cursorD'), pick('styleL', 'cursor', ['arrow', 'hand', 'beam', 'cross', 'dot', 'ring']), num('sizeL', 'csize', 10, 400, 1, 'px'), num('moveL', 'move', 0.1, 4, 0.1, 's'), num('holdL', 'hold', 0.1, 5, 0.1, 's'), flag('clickL', 'click'), h.go('cursor', function () { return { style: V.cursor, size: V.csize, move: V.move, hold: V.hold, click: V.click }; }, t('create'))]; }),
        row('qProximity', 'circle-dot', function () { return [note('proximityD'), pick('effectL', 'react', ['grow', 'shrink', 'lift', 'push', 'pull', 'tilt', 'fade', 'reveal', 'focus']), num('radiusL', 'radius', 20, 2000, 1, 'px'), num('amount', 'strength', 0, 200, 1, '%'), el('div.btns', {}, h.go('proximity', function () { return { preset: V.react, radius: V.radius, strength: V.strength }; }), App.btn(t('removeL'), { on: function () { App.quick('proximity', { remove: true }, this); } }))]; }),
        row('qMatchcut', 'columns-2', function () { return [note('matchcutD'), sceneSet('a', 'sceneA'), sceneSet('b', 'sceneB'), pick('typeL', 'cut', ['left', 'right', 'up', 'down', 'zoomIn', 'zoomOut', 'path'], true), V.cut === 'path' ? num('angleL', 'angle', 0, 360, 1, '°') : null, num('durationL', 'cutDur', 0.2, 4, 0.1, 's'), num('blurL', 'cutBlur', 0, 100), App.btn(t('apply'), { kind: 'primary', on: function () { cut(this); } })]; }),
        row('qCamera', 'camera', function () { return [note('cameraD'), num('moveL', 'shotMove', 0.2, 5, 0.1, 's'), num('holdL', 'shotHold', 0, 6, 0.1, 's'), flag('wideL', 'wide'), h.go('camera_path', function () { return { move: V.shotMove, hold: V.shotHold, wide: V.wide }; }, t('create'))]; }),
        row('qGrid', 'shapes', function () { return [note('gridD'), pick('layoutL', 'layout', ['grid', 'ring', 'sphere'], true), V.layout === 'grid' ? num('columnsL', 'cols', 1, 20) : null, flag('openL', 'open'), h.go('grid', function () { return { layout: V.layout, columns: V.cols, animate: V.open }; })]; })
      ],
      make: [
        row('qRect', 'square', function () { return [num('widthL', 'rectW', 10, 4000, 1, 'px'), num('heightL', 'rectH', 10, 4000, 1, 'px'), num('cornersL', 'rectR', 0, 500, 1, 'px'), color('colorL', 'rectC'), h.go('rect', function () { return { width: V.rectW, height: V.rectH, radius: V.rectR, color: V.rectC }; }, t('create'))]; }),
        row('qGlass', 'layers', function () { return [note('glassD'), num('widthL', 'rectW', 10, 4000, 1, 'px'), num('heightL', 'rectH', 10, 4000, 1, 'px'), num('cornersL', 'rectR', 0, 500, 1, 'px'), num('refractionL', 'refraction', 0, 100, 1, '%'), num('frostL', 'frost', 0, 100), h.go('glass', function () { return { width: V.rectW, height: V.rectH, radius: V.rectR, refraction: V.refraction, frost: V.frost }; }, t('create'))]; }),
        row('qGradient', 'sliders-horizontal', function () { return [color('color1L', 'c1'), color('color2L', 'c2'), num('angleL', 'gangle', 0, 360, 1, '°'), num('speed', 'gspeed', 0, 2, 0.05), h.go('gradient', function () { return { colors: [V.c1, V.c2], angle: V.gangle, speed: V.gspeed }; })]; }),
        row('qTexture', 'box', function () { return [pick('styleL', 'pattern', ['grid', 'dots', 'lines', 'diagonal', 'cross', 'checker']), num('sizeL', 'psize', 8, 400, 1, 'px'), num('pOpacity', 'popacity', 1, 100, 1, '%'), num('driftL', 'drift', 0, 300, 1, 'px/s'), h.go('texture', function () { return { pattern: V.pattern, size: V.psize, opacity: V.popacity, speed: V.drift }; }, t('create'))]; })
      ],
      brand: [
        row('qPins', 'square-dashed', function () { return [note('pinsD'), pick('styleL', 'pins', ['box', 'points']), color('colorL', 'pinC'), flag('drawL', 'draw'), h.go('pins', function () { return { style: V.pins, color: V.pinC, animate: V.draw }; })]; }),
        row('qGuides', 'move', function () { return [pick('styleL', 'guides', ['edges', 'margin', 'circles']), color('colorL', 'guideC'), flag('drawL', 'draw'), h.go('guides', function () { return { kind: V.guides, color: V.guideC, animate: V.draw }; }, t('create'))]; })
      ],
      review: row('qReview', 'list-checks', function () { return [note('reviewD'), App.btn(t('reviewGo'), { kind: 'primary', on: function () { App.review(this); } })]; })
    };
  };

  /** Runs the scene review and lists what it found. A click on a line selects the layer. */
  App.review = function (btn) {
    return App.busy(btn, App.host('review_scene', {}).then(function (r) {
      if (!r.ok) { App.fail(r.error, 'review'); return; }
      var x = r.result, rank = { error: 0, warn: 1, tip: 2 }, list = x.issues.slice().sort(function (a, b) { return rank[a.level] - rank[b.level]; });
      if (!list.length) { App.toast(t('reviewOk')); return; }
      App.dialog({ title: t('reviewTitle', { n: x.total }), wide: true, node: el('ul.review', {}, list.map(function (i) {
        var text = t('rv_' + i.code, { t: App.time(i.time || 0), s: i.seconds, w: i.words, k: i.keys });
        return el('li', {}, App.icon(i.level === 'tip' ? 'lightbulb' : i.level === 'warn' ? 'triangle-alert' : 'circle-alert', 'lv-' + i.level), el('div', {}, i.layer ? el('button.link', { type: 'button', text: i.layer, dir: 'auto', onclick: function () { App.host('focus_layer', { layer: i.index }).then(function (f) { if (!f.ok) App.fail(f.error, 'review'); App.refreshContext(); }); } }) : null, el('p', { text: text })));
      })) });
    }));
  };
})(window.App);
