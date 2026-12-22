/*  Motion Agent: writes motion jobs (js/shared/motion.js) into After Effects as ordinary keyframes,
    text animators and expressions the user can keep editing. ES3. */
(function () {
  var T = MA.tools, X = MA.internals, fail = X.fail, has = X.has;
  var I = KeyframeInterpolationType;

  function tg(l, m) { return l.property('ADBE Transform Group').property(m); }
  function unit(c) { return Math.min(c.width, c.height); }
  function isArr(v) { return v instanceof Array; }

  // ------------------------------------------------------------------ keys
  // CSS-style cubic beziers map exactly onto AE's influence and speed.
  function kf(speed, inf) { return new KeyframeEase(speed, Math.min(100, Math.max(0.1, inf))); }
  function dist(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += (b[i] - a[i]) * (b[i] - a[i]); return Math.sqrt(s); }
  /** keys: [{t, v, e}] in seconds and property units. */
  function writeKeys(p, keys) {
    var i, d, n = X.dims(p), noSpeed = p.propertyValueType === PropertyValueType.SHAPE, spatial = !noSpeed && p.isSpatial;
    if (keys.length === 1) { p.setValueAtTime(keys[0].t, keys[0].v); return; }
    var times = [], vals = [];
    for (i = 0; i < keys.length; i++) { times.push(keys[i].t); vals.push(keys[i].v); }
    p.setValuesAtTimes(times, vals);
    var count = noSpeed || spatial ? 1 : n;
    function delta(a, b, dim) { if (noSpeed) return 0; if (spatial) return dist(a, b); return isArr(a) ? b[dim] - a[dim] : b - a; }
    for (i = 0; i < keys.length; i++) {
      var k = p.nearestKeyIndex(keys[i].t), eIn = i > 0 ? keys[i].e : null, eOut = i < keys.length - 1 ? keys[i + 1].e : null;
      if (spatial) {
        var z = vals[i].length === 2 ? [0, 0] : [0, 0, 0];
        p.setSpatialAutoBezierAtKey(k, false); p.setSpatialContinuousAtKey(k, false); p.setSpatialTangentsAtKey(k, z, z);
      }
      var ins = [], outs = [], dt;
      for (d = 0; d < count; d++) {
        if (eIn && eIn !== 'hold') { dt = keys[i].t - keys[i - 1].t; ins.push(kf((1 - eIn[3]) / (1 - eIn[2]) * delta(vals[i - 1], vals[i], d) / dt, (1 - eIn[2]) * 100)); }
        else ins.push(kf(0, 16.667));
        if (eOut && eOut !== 'hold') { dt = keys[i + 1].t - keys[i].t; outs.push(kf(eOut[1] / eOut[0] * delta(vals[i], vals[i + 1], d) / dt, eOut[0] * 100)); }
        else outs.push(kf(0, 16.667));
      }
      if ((eIn && eIn !== 'hold') || (eOut && eOut !== 'hold')) p.setTemporalEaseAtKey(k, ins, outs);
      p.setInterpolationTypeAtKey(k, eIn && eIn !== 'hold' ? I.BEZIER : I.LINEAR, eOut === 'hold' ? I.HOLD : (eOut ? I.BEZIER : I.LINEAR));
    }
  }
  /** Make a property ready for new animation, or refuse rather than overwrite the user's work. */
  function prepare(l, p, replace) {
    var expr = p.canSetExpression && p.expressionEnabled && p.expression !== '';
    if (p.numKeys === 0 && !expr) return;
    if (!replace) { var e = new Error('"' + l.name + '" already has animation on ' + p.name + '. Turn on "Replace existing animation" to overwrite it.'); e.plain = true; throw e; }
    if (expr) p.expression = '';
    while (p.numKeys > 0) p.removeKey(p.numKeys);
  }
  function restValue(p, t) { return p.numKeys > 0 || (p.canSetExpression && p.expressionEnabled) ? p.valueAtTime(t, true) : p.value; }

  function freeName(l, base) {
    var fx = l.property('ADBE Effect Parade'), n = 1, name = base, i, taken = true;
    while (taken) {
      taken = false;
      for (i = 1; i <= fx.numProperties; i++) if (fx.property(i).name === name) taken = true;
      if (taken) name = base + ' ' + (++n);
    }
    return name;
  }
  function addFx(l, match, base) {
    var fx = l.property('ADBE Effect Parade');
    if (!fx || !fx.canAddProperty(match)) fail('"' + l.name + '" cannot take effects.');
    var name = freeName(l, base), i = fx.addProperty(match).propertyIndex;
    l.property('ADBE Effect Parade').property(i).name = name;
    return { index: i, name: name };
  }
  function fxParam(l, i, m) { return l.property('ADBE Effect Parade').property(i).property(m); }
  function slider(l, base, value) { var s = addFx(l, 'ADBE Slider Control', base); fxParam(l, s.index, 1).setValue(value); s.prop = function () { return fxParam(l, s.index, 1); }; return s; }

  function bounds(l, t) {
    try { var r = l.sourceRectAtTime(t, true); if (r.width > 0 && r.height > 0) return [r.left, r.top, r.width, r.height]; } catch (e) {}
    try { return [0, 0, l.width, l.height]; } catch (e2) { fail('"' + l.name + '" has no size.'); }
  }

  // ------------------------------------------------------------------ transform-style tracks
  function mapKeys(keys, t0, fn) { var o = []; for (var i = 0; i < keys.length; i++) o.push({ t: t0 + keys[i].t, v: fn(keys[i].v), e: keys[i].e }); return o; }
  /** px: [x, y] pixel size of one position unit. */
  function applyTracks(l, c, tracks, t0, o) {
    var done = [];
    for (var i = 0; i < tracks.length; i++) {
      var tr = tracks[i], keys = tr.keys, end = t0 + keys[keys.length - 1].t, p, rest;
      if (tr.prop === 'position') {
        p = tg(l, 'ADBE Position');
        if (p.dimensionsSeparated) {
          for (var d = 0; d < 2; d++) {
            var q = tg(l, 'ADBE Position_' + d), moves = false, m;
            for (m = 0; m < keys.length; m++) if (keys[m].v[d] !== 0) moves = true;
            if (!moves) continue;
            rest = restValue(q, end); prepare(l, q, o.replace);
            writeKeys(q, mapKeys(keys, t0, (function (dim, r) { return function (v) { return r + v[dim] * o.px[dim]; }; })(d, rest)));
          }
        } else {
          rest = restValue(p, end); prepare(l, p, o.replace);
          writeKeys(p, mapKeys(keys, t0, function (v) { var r = [rest[0] + v[0] * o.px[0], rest[1] + v[1] * o.px[1]]; if (rest.length > 2) r.push(rest[2]); return r; }));
        }
      } else if (tr.prop === 'scale') {
        p = tg(l, 'ADBE Scale'); rest = restValue(p, end); prepare(l, p, o.replace);
        writeKeys(p, mapKeys(keys, t0, function (v) { var r = [rest[0] * v[0] / 100, rest[1] * v[1] / 100]; if (rest.length > 2) r.push(l.threeDLayer ? rest[2] * v[0] / 100 : rest[2]); return r; }));
      } else if (tr.prop === 'rotation') {
        p = tg(l, 'ADBE Rotate Z'); rest = restValue(p, end); prepare(l, p, o.replace);
        writeKeys(p, mapKeys(keys, t0, function (v) { return rest + v; }));
      } else if (tr.prop === 'opacity') {
        p = tg(l, 'ADBE Opacity'); rest = restValue(p, end); prepare(l, p, o.replace);
        writeKeys(p, mapKeys(keys, t0, function (v) { return Math.max(0, Math.min(100, rest * v / 100)); }));
      } else if (tr.prop === 'blur') {
        var b = addFx(l, 'ADBE Gaussian Blur 2', 'MA Blur');
        fxParam(l, b.index, 'ADBE Gaussian Blur 2-0003').setValue(l.source ? 1 : 0);
        writeKeys(fxParam(l, b.index, 'ADBE Gaussian Blur 2-0001'), mapKeys(keys, t0, function (v) { return Math.max(0, v * unit(c) / 1080); }));
      } else if (tr.prop === 'wipe') {
        wipe(l, keys, t0, end, o.wipeFrom || 'left');
      } else {
        trim(l, tr.prop === 'trimStart' ? 'ADBE Vector Trim Start' : 'ADBE Vector Trim End', mapKeys(keys, t0, function (v) { return Math.max(0, Math.min(100, v)); }));
      }
      done.push(tr.prop);
    }
    return done;
  }
  function wipe(l, keys, t0, end, side) {
    var r = bounds(l, end), pad = Math.max(r[2], r[3]) * 0.04 + 4, x = r[0] - pad, y = r[1] - pad, w = r[2] + pad * 2, h = r[3] + pad * 2;
    var masks = l.property('ADBE Mask Parade');
    if (!masks) fail('"' + l.name + '" cannot take masks.');
    var mi = masks.addProperty('ADBE Mask Atom').propertyIndex;
    l.property('ADBE Mask Parade').property(mi).name = 'MA Wipe';
    writeKeys(l.property('ADBE Mask Parade').property(mi).property('ADBE Mask Shape'), mapKeys(keys, t0, function (v) {
      var k = Math.max(0, Math.min(1, v / 100));
      if (side === 'left') return X.rectShape([x, y, w * k, h]);
      if (side === 'right') return X.rectShape([x + w * (1 - k), y, w * k, h]);
      if (side === 'top') return X.rectShape([x, y, w, h * k]);
      return X.rectShape([x, y + h * (1 - k), w, h * k]);
    }));
  }
  function trim(l, match, keys) {
    if (!(l instanceof ShapeLayer)) fail('"' + l.name + '" is not a shape layer. This motion needs a shape with a stroke.');
    var root = l.property('ADBE Root Vectors Group'), ti = null, i;
    for (i = 1; i <= root.numProperties; i++) if (root.property(i).name === 'MA Trim') ti = i;
    if (ti === null) { ti = root.addProperty('ADBE Vector Filter - Trim').propertyIndex; l.property('ADBE Root Vectors Group').property(ti).name = 'MA Trim'; }
    var p = l.property('ADBE Root Vectors Group').property(ti).property(match);
    while (p.numKeys > 0) p.removeKey(1);
    writeKeys(p, keys);
  }

  // ------------------------------------------------------------------ text
  var SOLVE = 'function bz(x){if(x<=0)return 0;if(x>=1)return 1;var a=0,b=1,t=x;for(var i=0;i<18;i++){t=(a+b)/2;var X=3*(1-t)*(1-t)*t*E[0]+3*(1-t)*t*t*E[2]+t*t*t;if(X<x)a=t;else b=t;}return 3*(1-t)*(1-t)*t*E[1]+3*(1-t)*t*t*E[3]+t*t*t;}\n';
  function countUnits(s, by) {
    var parts, n = 0, i;
    if (by === 'all') return 1;
    if (by === 'chars') return Math.max(1, s.replace(/\s+/g, '').length);
    parts = s.split(by === 'lines' ? /[\r\n\u0003]+/ : /\s+/);
    for (i = 0; i < parts.length; i++) if (parts[i] !== '') n++;
    return Math.max(1, n);
  }
  function applyText(l, c, j, o, warn) {
    if (!(l instanceof TextLayer)) fail('"' + l.name + '" is not a text layer. This motion needs text.');
    var tp = l.property('ADBE Text Properties'), text = String(tp.property('ADBE Text Document').value.text), by = j.by, f = j.from || {};
    if (X.hasArabic(text)) {
      if (has(f, 'tracking')) fail('"' + l.name + '" has Arabic text. Letter spacing breaks Arabic joins, so this motion is for Latin text only.');
      if (by === 'chars') { by = 'words'; warn.push('"' + l.name + '": Arabic text was animated by word so its letters stay joined.'); }
    }
    var an = tp.property('ADBE Text Animators'), i, ai;
    for (i = an.numProperties; i >= 1; i--) if (/^MA /.test(an.property(i).name)) { if (!o.replace) { var er = new Error('"' + l.name + '" already has a Motion Agent text animation. Turn on "Replace existing animation" to overwrite it.'); er.plain = true; throw er; } an.property(i).remove(); }
    if (o.replace) { var fx = l.property('ADBE Effect Parade'); for (i = fx.numProperties; i >= 1; i--) if (/^MA Progress/.test(fx.property(i).name)) fx.property(i).remove(); }
    var n = countUnits(text, by), stag = j.stagger, dur = j.duration;
    if (j.hold && by !== j.by) stag = Math.max(stag * 4, 0.12);          // a word takes longer than a letter
    var total = j.hold ? Math.max(stag, stag * n) : dur + stag * Math.max(0, n - 1);
    var t0 = o.t0(l, total);
    var prog = slider(l, 'MA Progress', 0);
    writeKeys(prog.prop(), [{ t: t0, v: 0 }, { t: t0 + total, v: 100 }]);

    ai = l.property('ADBE Text Properties').property('ADBE Text Animators').addProperty('ADBE Text Animator').propertyIndex;
    function A() { return l.property('ADBE Text Properties').property('ADBE Text Animators').property(ai); }
    A().name = 'MA ' + (j.name || 'Text');
    function add(m, v) { A().property('ADBE Text Animator Properties').addProperty(m); A().property('ADBE Text Animator Properties').property(m).setValue(v); }
    var s = tg(l, 'ADBE Scale').value, sx = Math.max(1, Math.abs(s[0])) / 100, sy = Math.max(1, Math.abs(s[1])) / 100, u = unit(c), rect = bounds(l, t0);
    if (has(f, 'position')) {
      var px = f.position[0] * u / sx, py = f.position[1] * u / sy;
      if (j.mask && py > 0) py = Math.max(rect[3] * 1.15, py);
      add('ADBE Text Position 3D', [px, py, 0]);
    }
    if (has(f, 'scale')) add('ADBE Text Scale 3D', [f.scale[0], f.scale[1], 100]);
    if (has(f, 'rotation')) add('ADBE Text Rotation', f.rotation);
    if (has(f, 'opacity')) add('ADBE Text Opacity', f.opacity);
    if (has(f, 'blur')) { var bl = f.blur * u / 1080 / sx; add('ADBE Text Blur', [bl, bl]); }
    if (has(f, 'tracking')) add('ADBE Text Tracking Amount', f.tracking);
    A().property('ADBE Text Selectors').addProperty('ADBE Text Expressible Selector');
    var sel = A().property('ADBE Text Selectors').property(1);
    sel.property('ADBE Text Range Type2').setValue({ chars: 2, words: 3, lines: 4, all: 4 }[by]);
    var ex = 'var E=[' + (j.ease || [0.3, 0, 0.7, 1]).join(',') + '],d=' + dur + ',s=' + stag + ';\n' +
      'var n=' + (by === 'all' ? '1' : 'textTotal') + ',i=' + (by === 'all' ? '0' : 'textIndex-1') + ';\n';
    if (j.hold) ex += 'var t=effect("' + prog.name + '")(1)/100*Math.max(s,s*n);\n(effect("' + prog.name + '")(1)>=100||(t>0&&t>=i*s+s*0.5))?0:100;';
    else ex += SOLVE + 'var t=effect("' + prog.name + '")(1)/100*(d+s*Math.max(0,n-1));\n100*(1-bz(Math.min(1,Math.max(0,(t-i*s)/d))));';
    sel.property('ADBE Text Expressible Amount').expression = ex;
    try {
      var more = l.property('ADBE Text Properties').property('ADBE Text More Options');
      more.property('ADBE Text Anchor Point Option').setValue({ chars: 1, words: 2, lines: 3, all: 4 }[by]);
      more.property('ADBE Text Anchor Point Align').setValue([0, -40]);
    } catch (e) {}
    if (j.mask) {
      var pad = rect[3] * 0.12, mi = l.property('ADBE Mask Parade').addProperty('ADBE Mask Atom').propertyIndex;
      l.property('ADBE Mask Parade').property(mi).name = 'MA Reveal';
      l.property('ADBE Mask Parade').property(mi).property('ADBE Mask Shape').setValue(X.rectShape([rect[0] - pad, rect[1] - pad, rect[2] + pad * 2, rect[3] + pad * 2]));
    }
    return { start: t0, end: t0 + total };
  }

  // ------------------------------------------------------------------ endless expressions
  function setExpr(l, p, ex, replace) { prepare(l, p, replace); p.expression = ex; if (p.expressionError) fail(p.expressionError); }
  function applyExpr(l, c, j, o) {
    var props = [], i, p = null;
    if (j.prop === 'position') {
      p = tg(l, 'ADBE Position');
      if (p.dimensionsSeparated) { for (i = 0; i < 2; i++) if (j.amp[i]) props.push([tg(l, 'ADBE Position_' + i), 'value+' + j.amp[i] + '*h*w;', 1]); } else props.push([p, 'var v=value;v[0]+=' + j.amp[0] + '*h*w;v[1]+=' + j.amp[1] + '*h*w;v;', 1]);
    } else if (j.prop === 'scale') props.push([tg(l, 'ADBE Scale'), 'var v=value;v[0]*=1+' + j.amp[0] + '/100*w;v[1]*=1+' + j.amp[1] + '/100*w;v;']);
    else props.push([tg(l, 'ADBE Rotate Z'), 'value+' + j.amp[0] + '*w;']);
    for (i = 0; i < props.length; i++) prepare(l, props[i][0], o.replace);
    var amt = slider(l, 'MA Amount', 100), per = slider(l, 'MA Cycle', j.period);
    var head = 'var h=thisComp.height,w=Math.sin((time-inPoint)/Math.max(0.05,effect("' + per.name + '")(1))*2*Math.PI)*effect("' + amt.name + '")(1)/100;\n';
    for (i = 0; i < props.length; i++) setExpr(l, j.prop === 'position' ? (props.length > 1 || p.dimensionsSeparated ? props[i][0] : tg(l, 'ADBE Position')) : props[i][0], head + props[i][1], o.replace);
  }

  // ------------------------------------------------------------------ camera
  function applyCamera(c, layers, j, t0, warn) {
    var i, cams = 0;
    for (i = 1; i <= c.numLayers; i++) if (c.layer(i) instanceof CameraLayer && c.layer(i).enabled) cams++;
    if (cams) warn.push('This comp already had a camera. The new one is on top, so it is the one in use.');
    for (i = 0; i < layers.length; i++) { try { layers[i].threeDLayer = true; } catch (e) { fail('"' + layers[i].name + '" cannot be a 3D layer.'); } }
    var cam = c.layers.addCamera('MA Camera', [c.width / 2, c.height / 2]);
    X.track(cam);
    cam.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
    var zoom = cam.property('ADBE Camera Options Group').property('ADBE Camera Zoom').value;
    function at(k) { return [c.width / 2 + j.panX[k] * c.width, c.height / 2 + j.panY[k] * c.height, -zoom * j.distance[k]]; }
    writeKeys(tg(cam, 'ADBE Position'), [{ t: t0, v: at(0) }, { t: t0 + j.duration, v: at(1), e: j.ease }]);
    return cam;
  }

  // ------------------------------------------------------------------ scenes (new layers)
  var FONTS = {
    latin: [['Inter-Bold', 'Inter-Medium'], ['HelveticaNeue-Bold', 'HelveticaNeue'], ['SegoeUI-Bold', 'SegoeUI'], ['Arial-BoldMT', 'ArialMT']],
    arabic: [['IBMPlexSansArabic-Bold', 'IBMPlexSansArabic-Medium'], ['Tajawal-Bold', 'Tajawal-Medium'], ['SegoeUI-Bold', 'SegoeUI'], ['GeezaPro-Bold', 'GeezaPro'], ['Arial-BoldMT', 'ArialMT']]
  };
  function pickFont(s, bold) {
    var list = FONTS[X.hasArabic(s) ? 'arabic' : 'latin'], i, name, last = list[list.length - 1][bold ? 0 : 1];
    if (!app.fonts || !app.fonts.getFontsByPostScriptName) return last;
    for (i = 0; i < list.length; i++) {
      name = list[i][bold ? 0 : 1];
      try { var f = app.fonts.getFontsByPostScriptName(name); if (f && f.length && !f[0].isSubstitute) return name; } catch (e) { return last; }
    }
    return last;
  }
  function addShapeEl(c, e, w, h, u) {
    var l = c.layers.addShape(), gi = l.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').propertyIndex;
    function V() { return l.property('ADBE Root Vectors Group').property(gi).property('ADBE Vectors Group'); }
    function add(m) { return V().addProperty(m).propertyIndex; }
    var si = add(e.type === 'rect' ? 'ADBE Vector Shape - Rect' : 'ADBE Vector Shape - Ellipse');
    V().property(si).property(e.type === 'rect' ? 'ADBE Vector Rect Size' : 'ADBE Vector Ellipse Size').setValue([w, h]);
    if (e.round) V().property(si).property('ADBE Vector Rect Roundness').setValue(e.round * u);
    if (e.stroke) {
      var st = add('ADBE Vector Graphic - Stroke');
      V().property(st).property('ADBE Vector Stroke Color').setValue(X.color(e.stroke, true));
      V().property(st).property('ADBE Vector Stroke Width').setValue((e.strokeWidth || 0.01) * u);
      V().property(st).property('ADBE Vector Stroke Line Cap').setValue(2);
    }
    if (e.fill) { var fi = add('ADBE Vector Graphic - Fill'); V().property(fi).property('ADBE Vector Fill Color').setValue(X.color(e.fill, true)); }
    return { layer: l, size: function (nw) { V().property(si).property('ADBE Vector Rect Size').setValue([nw, h]); } };
  }
  function addTextEl(c, e, u) {
    var l = c.layers.addText(e.text === '' ? ' ' : e.text), p = l.property('ADBE Text Properties').property('ADBE Text Document'), d = p.value;
    d.resetCharStyle(); d.resetParagraphStyle();
    d.text = e.text === '' ? ' ' : e.text;
    d.font = pickFont(e.text, e.bold);
    d.fontSize = Math.max(1, e.size * u);
    d.applyFill = true; d.fillColor = X.color(e.fill || '#FFFFFF'); d.applyStroke = false;
    X.align(d, e.align || 'center', X.hasArabic(e.text));
    p.setValue(d);
    var r = l.sourceRectAtTime(0, false), ax = e.count ? 0 : r.left + r.width / 2;
    if (e.align === 'left') ax = r.left; else if (e.align === 'right') ax = r.left + r.width;
    // Anchor on the capital height, so rows of text line up whatever letters they contain.
    tg(l, 'ADBE Anchor Point').setValue([ax, e.count ? r.top + r.height / 2 : -d.fontSize * (X.hasArabic(e.text) ? 0.25 : 0.35)]);
    return l;
  }
  function counter(l, k, t0) {
    var s = slider(l, 'MA Number', k.to);
    writeKeys(s.prop(), [{ t: t0, v: k.from }, { t: t0 + k.duration, v: k.to, e: k.ease }]);
    l.property('ADBE Text Properties').property('ADBE Text Document').expression =
      'var v=Math.round(effect("' + s.name + '")(1));\nString(v).replace(/\\B(?=(\\d{3})+(?!\\d))/g,",")+' + X.quote(k.suffix || '') + ';';
  }
  function applyScene(c, j, t0) {
    var u = unit(c), diag = Math.sqrt(c.width * c.width + c.height * c.height), made = [], byName = {}, i, e, l, end = Math.min(c.duration, t0 + j.duration);
    var ctrl = c.layers.addNull(c.duration);
    ctrl.name = 'MA ' + (j.name || 'Scene') + ' CTRL';
    try { ctrl.source.name = ctrl.name; } catch (e0) {}
    tg(ctrl, 'ADBE Anchor Point').setValue([50, 50]);
    tg(ctrl, 'ADBE Position').setValue([c.width / 2, c.height / 2]);
    ctrl.label = 10;
    X.track(ctrl);
    for (i = 0; i < j.elements.length; i++) {
      e = j.elements[i];
      var w = e.w, h = e.h, rec = { e: e };
      if (e.type === 'text') { l = addTextEl(c, e, u); if (e.count) counter(l, e.count, t0); }
      else {
        if (e.cover) { w *= e.type === 'ellipse' ? diag : c.width; h *= e.type === 'ellipse' ? diag : c.height; } else { w *= u; h *= u; }
        var sh = addShapeEl(c, e, w, h, u); l = sh.layer; rec.size = sh.size; rec.w = w; rec.h = h;
      }
      l.name = e.name || e.type; rec.layer = l; byName[l.name] = l;
      X.track(l);
      made.push(rec);
    }
    for (i = 0; i < made.length; i++) {
      e = made[i].e; l = made[i].layer;
      if (e.type !== 'text') {
        if (e.fit) {
          var need = 0;
          for (var f = 0; f < e.fit.to.length; f++) { var q = byName[e.fit.to[f]]; if (q) need = Math.max(need, q.sourceRectAtTime(0, false).width); }
          made[i].w = need + e.fit.pad * u; made[i].size(made[i].w);
        }
        if (e.anchor) tg(l, 'ADBE Anchor Point').setValue([(e.anchor[0] - 0.5) * made[i].w, (e.anchor[1] - 0.5) * made[i].h]);
      }
      tg(l, 'ADBE Position').setValue([e.x * c.width + (e.dx || 0) * u, e.y * c.height]);
      if (has(e, 'opacity')) tg(l, 'ADBE Opacity').setValue(e.opacity);
      if (e.blur) { var b = addFx(l, 'ADBE Gaussian Blur 2', 'MA Blur'); fxParam(l, b.index, 'ADBE Gaussian Blur 2-0003').setValue(0); fxParam(l, b.index, 'ADBE Gaussian Blur 2-0001').setValue(e.blur * u / 1080); }
      l.parent = ctrl;
      if (e.tracks) applyTracks(l, c, e.tracks, t0, { px: e.cover ? [c.width, c.height] : [u, u], replace: true });
      if (e.fn) applyExpr(l, c, { prop: e.fn.prop, amp: [e.fn.amp[0] * u / c.height, e.fn.amp[1] * u / c.height], period: e.fn.period }, { replace: true });
      l.inPoint = t0; l.outPoint = end;
    }
    ctrl.inPoint = t0; ctrl.outPoint = end;
    ctrl.moveBefore(made[made.length - 1].layer);
    if (j.back) { for (i = made.length - 1; i >= 0; i--) made[i].layer.moveToEnd(); ctrl.moveToEnd(); }
    for (i = 1; i <= c.numLayers; i++) c.layer(i).selected = false;
    ctrl.selected = true;
    var names = [ctrl.name];
    for (i = 0; i < made.length; i++) names.push(made[i].layer.name);
    return names;
  }

  // ------------------------------------------------------------------ entry point
  /** { job, layers?, comp?, start: 'in' | 'playhead', gap: seconds between layers, order: 'top' | 'bottom', replace } */
  T.apply_job = function (a) {
    var c = X.getComp(a.comp), j = a.job, warn = [], out = [], i, layers = null, replace = !!a.replace;
    if (!j || !j.kind) fail('Pass "job".');
    if (j.kind === 'scene') {
      var st = has(a, 'time') ? a.time : c.time;
      if (st >= c.duration - 0.05) fail('The playhead is at the end of the composition. Move it to where the scene should start.');
      var made = applyScene(c, j, st);
      if (st + j.duration > c.duration + 0.01) warn.push('The composition ends before this scene does.');
      return { comp: c.name, created: made, start: X.round(st), end: X.round(Math.min(c.duration, st + j.duration)), warnings: warn };
    }
    layers = X.targets(c, a);
    layers.sort(function (x, y) { return a.order === 'bottom' ? y.index - x.index : x.index - y.index; });
    if (j.kind === 'camera') {
      var cs = a.start === 'playhead' ? c.time : (has(a, 'time') ? a.time : layers[0].inPoint);
      var cam = applyCamera(c, layers, j, Math.max(0, cs), warn);
      return { comp: c.name, created: [cam.name], start: X.round(cs), end: X.round(cs + j.duration), warnings: warn };
    }
    for (i = 0; i < layers.length; i++) {
      var l = layers[i], n = i, span = null, len, k;
      var t0 = (function (idx) { return function (ly, length) {
        if (j.absolute) return 0;
        if (j.at === 'out') return Math.min(ly.outPoint, c.duration) - length - idx * (a.gap || 0);
        return (has(a, 'time') ? a.time : (a.start === 'playhead' ? c.time : Math.max(ly.inPoint, 0))) + idx * (a.gap || 0);
      }; })(n);
      if (j.kind === 'text') span = applyText(l, c, j, { t0: t0, replace: replace }, warn);
      else if (j.kind === 'expr') { applyExpr(l, c, j, { replace: replace }); span = { start: l.inPoint, end: l.outPoint }; }
      else if (j.kind === 'layer') {
        len = 0;
        for (k = 0; k < j.tracks.length; k++) len = Math.max(len, j.tracks[k].keys[j.tracks[k].keys.length - 1].t);
        var s0 = t0(l, len);
        if (replace) cleanOwn(l, j);
        applyTracks(l, c, j.tracks, s0, { px: [c.height, c.height], wipeFrom: j.wipeFrom, replace: replace });
        span = { start: s0, end: s0 + len };
      } else fail('Unknown motion kind "' + j.kind + '".');
      out.push({ layer: l.index, name: l.name, start: X.round(span.start), end: X.round(span.end) });
    }
    return { comp: c.name, applied: out, warnings: warn };
  };
  // "Replace" also removes the blur and wipe an earlier motion of ours left on the layer.
  function cleanOwn(l, j) {
    var i, k, uses = {};
    for (k = 0; k < j.tracks.length; k++) uses[j.tracks[k].prop] = 1;
    var fx = l.property('ADBE Effect Parade'), ms = l.property('ADBE Mask Parade');
    if (uses.blur && fx) for (i = fx.numProperties; i >= 1; i--) if (/^MA Blur/.test(fx.property(i).name)) fx.property(i).remove();
    if (uses.wipe && ms) for (i = ms.numProperties; i >= 1; i--) if (/^MA Wipe/.test(ms.property(i).name)) ms.property(i).remove();
  }

  // ------------------------------------------------------------------ save a layer's own animation as a preset
  T.capture_motion = function (a) {
    var c = X.getComp(a.comp), l = X.targets(c, a)[0], first = Infinity, tracks = [], i, k;
    var list = [['position', 'ADBE Position'], ['scale', 'ADBE Scale'], ['rotation', 'ADBE Rotate Z'], ['opacity', 'ADBE Opacity']], ps = [];
    for (i = 0; i < list.length; i++) {
      var p = tg(l, list[i][1]);
      if (list[i][0] === 'position' && p.dimensionsSeparated) fail('This layer has separate position dimensions. Combine them first, then save the preset.');
      if (p.numKeys > 1) { ps.push([list[i][0], p]); first = Math.min(first, p.keyTime(1)); }
    }
    if (!ps.length) fail('"' + l.name + '" has no keyframes on position, scale, rotation or opacity to save.');
    for (i = 0; i < ps.length; i++) {
      var name = ps[i][0], q = ps[i][1], rest = q.keyValue(q.numKeys), keys = [], n = q.numKeys;
      if (n > 200) fail('This animation has too many keyframes to save as a preset.');
      for (k = 1; k <= n; k++) {
        var v = q.keyValue(k), o = { t: X.round(q.keyTime(k) - first, 4) };
        if (name === 'position') o.v = [X.round((v[0] - rest[0]) / c.height, 5), X.round((v[1] - rest[1]) / c.height, 5)];
        else if (name === 'scale') o.v = [X.round(rest[0] ? v[0] / rest[0] * 100 : v[0], 3), X.round(rest[1] ? v[1] / rest[1] * 100 : v[1], 3)];
        else if (name === 'opacity') o.v = X.round(rest ? v / rest * 100 : v, 3);
        else o.v = X.round(v - rest, 3);
        if (k > 1) {
          if (q.keyOutInterpolationType(k - 1) === I.HOLD) o.e = 'hold';
          else if (q.keyOutInterpolationType(k - 1) === I.BEZIER || q.keyInInterpolationType(k) === I.BEZIER) {
            var A = q.keyValue(k - 1), dt = q.keyTime(k) - q.keyTime(k - 1), dv = name === 'position' ? dist(A, v) : (isArr(v) ? (Math.abs(v[0] - A[0]) > Math.abs(v[1] - A[1]) ? v[0] - A[0] : v[1] - A[1]) : v - A);
            var dim = isArr(v) && name === 'scale' && Math.abs(v[0] - A[0]) <= Math.abs(v[1] - A[1]) ? 1 : 0;
            if (Math.abs(dv) > 1e-6) {
              var eo = q.keyOutTemporalEase(k - 1)[dim], ei = q.keyInTemporalEase(k)[dim];
              var lo = q.keyOutInterpolationType(k - 1) === I.BEZIER, li = q.keyInInterpolationType(k) === I.BEZIER;
              var x1 = lo ? Math.min(1, Math.max(0.01, eo.influence / 100)) : 0.33, x2 = li ? Math.min(0.99, Math.max(0, 1 - ei.influence / 100)) : 0.67;
              var y1 = lo ? eo.speed * dt / dv * x1 : x1, y2 = li ? 1 - ei.speed * dt / dv * (1 - x2) : x2;
              var lim = name === 'position' ? [0, 1] : [-3, 4];
              o.e = [X.round(x1, 4), X.round(Math.min(lim[1], Math.max(lim[0], y1)), 4), X.round(x2, 4), X.round(Math.min(lim[1], Math.max(lim[0], y2)), 4)];
            }
          }
        }
        keys.push(o);
      }
      tracks.push({ prop: name, keys: keys });
    }
    return { name: l.name, job: { kind: 'layer', at: 'in', tracks: tracks } };
  };
  X.READ.capture_motion = 1;
  X.writeKeys = writeKeys; X.prepare = prepare; X.slider = slider; X.tg = tg; X.bounds = bounds; X.addFx = addFx; X.fxParam = fxParam;
})();
