/*  Motion Agent: Quick Tools. One click, no AI. Every tool works on the selection, checks it first,
    and is one undo step. ES3. */
(function () {
  var T = MA.tools, X = MA.internals, fail = X.fail, has = X.has, tg = X.tg;
  var I = KeyframeInterpolationType;
  var TR = ['ADBE Anchor Point', 'ADBE Position', 'ADBE Position_0', 'ADBE Position_1', 'ADBE Position_2', 'ADBE Scale', 'ADBE Rotate X', 'ADBE Rotate Y', 'ADBE Rotate Z', 'ADBE Opacity'];

  function comp(a) { return X.getComp(a.comp); }
  function byIndex(list) { return list.sort(function (x, y) { return x.index - y.index; }); }
  function done(c, list, extra) { var o = { comp: c.name, layers: list.length }; if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) o[k] = extra[k]; return o; }
  function visual(l) { var t = X.layerType(l); return t !== 'camera' && t !== 'light' && t !== 'audio'; }
  function visuals(c, a, min) {
    var all = X.targets(c, a, min), out = [], i;
    for (i = 0; i < all.length; i++) if (visual(all[i])) out.push(all[i]);
    if (out.length < (min || 1)) fail('Select visible layers. Cameras, lights and audio cannot be used here.');
    return out;
  }
  function animated(p) { return p.numKeys > 0 || (p.canSetExpression && p.expressionEnabled && p.expression !== ''); }
  function box(l, t) {
    var r = null;
    try { r = l.sourceRectAtTime(t, true); } catch (e) {}
    if (!r || !r.width || !r.height) return { left: 0, top: 0, width: l.width, height: l.height };
    return r;
  }

  // ------------------------------------------------------------------ geometry
  /** The layer's bounds in the comp (2D, through 2D parents). */
  function toComp(l, pt, t) {
    var x = pt[0], y = pt[1], cur = l;
    while (cur) {
      if (cur.threeDLayer) fail('"' + cur.name + '" is a 3D layer. This tool works on 2D layers.');
      var a = tg(cur, 'ADBE Anchor Point').valueAtTime(t, false), s = tg(cur, 'ADBE Scale').valueAtTime(t, false), r = tg(cur, 'ADBE Rotate Z').valueAtTime(t, false) * Math.PI / 180, p = pos(cur, t);
      var dx = (x - a[0]) * s[0] / 100, dy = (y - a[1]) * s[1] / 100;
      x = p[0] + dx * Math.cos(r) - dy * Math.sin(r); y = p[1] + dx * Math.sin(r) + dy * Math.cos(r);
      cur = cur.parent;
    }
    return [x, y];
  }
  function pos(l, t) {
    var p = tg(l, 'ADBE Position');
    if (p.dimensionsSeparated) return [tg(l, 'ADBE Position_0').valueAtTime(t, false), tg(l, 'ADBE Position_1').valueAtTime(t, false)];
    return p.valueAtTime(t, false);
  }
  function compBox(l, t) {
    var r = box(l, t), c = [[r.left, r.top], [r.left + r.width, r.top], [r.left + r.width, r.top + r.height], [r.left, r.top + r.height]], x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i < 4; i++) { var q = toComp(l, c[i], t); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    return { left: x0, top: y0, right: x1, bottom: y1, width: x1 - x0, height: y1 - y0 };
  }
  /** A comp-space offset expressed in the layer's parent space. */
  function inParent(l, dx, dy, t) {
    var chain = [], cur = l.parent, i;
    while (cur) { chain.push(cur); cur = cur.parent; }
    for (i = chain.length - 1; i >= 0; i--) {
      var r = -tg(chain[i], 'ADBE Rotate Z').valueAtTime(t, false) * Math.PI / 180, s = tg(chain[i], 'ADBE Scale').valueAtTime(t, false);
      var nx = dx * Math.cos(r) - dy * Math.sin(r), ny = dx * Math.sin(r) + dy * Math.cos(r);
      dx = s[0] ? nx / (s[0] / 100) : 0; dy = s[1] ? ny / (s[1] / 100) : 0;
    }
    return [dx, dy];
  }
  /** Shift a property, every key included, so existing animation keeps its shape. */
  function shift(p, d) {
    var i;
    function add(v) { if (!(v instanceof Array)) return v + d[0]; var o = v.slice(0); for (var k = 0; k < d.length && k < o.length; k++) o[k] += d[k]; return o; }
    if (p.numKeys > 0) for (i = 1; i <= p.numKeys; i++) p.setValueAtKey(i, add(p.keyValue(i)));
    else p.setValue(add(p.value));
  }
  function move(l, dx, dy, t) {
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return;
    var d = inParent(l, dx, dy, t), p = tg(l, 'ADBE Position');
    if (p.dimensionsSeparated) { shift(tg(l, 'ADBE Position_0'), [d[0]]); shift(tg(l, 'ADBE Position_1'), [d[1]]); } else shift(p, d);
  }

  // ------------------------------------------------------------------ layout
  /** x, y: 0, 0.5 or 1 across the layer's bounds. The layer does not move on screen. */
  T.qt_anchor = function (a) {
    var c = comp(a), list = visuals(c, a), t = c.time, i;
    for (i = 0; i < list.length; i++) {
      var l = list[i], ap = tg(l, 'ADBE Anchor Point');
      if (ap.numKeys > 0) fail('"' + l.name + '" has an animated anchor point. It was left as it is.');
      var r = box(l, t), old = ap.value, nx = r.left + r.width * a.x, ny = r.top + r.height * a.y;
      var s = tg(l, 'ADBE Scale').valueAtTime(t, false), q = tg(l, 'ADBE Rotate Z').valueAtTime(t, false) * Math.PI / 180, dx = (nx - old[0]) * s[0] / 100, dy = (ny - old[1]) * s[1] / 100;
      ap.setValue(old.length > 2 ? [nx, ny, old[2]] : [nx, ny]);
      var d = [dx * Math.cos(q) - dy * Math.sin(q), dx * Math.sin(q) + dy * Math.cos(q)], p = tg(l, 'ADBE Position');
      if (p.dimensionsSeparated) { shift(tg(l, 'ADBE Position_0'), [d[0]]); shift(tg(l, 'ADBE Position_1'), [d[1]]); } else shift(p, d);
    }
    return done(c, list);
  };
  /** edge: left | hcenter | right | top | vcenter | bottom; to: comp | selection */
  T.qt_align = function (a) {
    var c = comp(a), t = c.time, sel = a.to === 'selection', list = visuals(c, a, sel ? 2 : 1), bs = [], i, r = { left: 0, top: 0, right: c.width, bottom: c.height };
    for (i = 0; i < list.length; i++) bs.push(compBox(list[i], t));
    if (sel) { r = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }; for (i = 0; i < bs.length; i++) { r.left = Math.min(r.left, bs[i].left); r.top = Math.min(r.top, bs[i].top); r.right = Math.max(r.right, bs[i].right); r.bottom = Math.max(r.bottom, bs[i].bottom); } }
    for (i = 0; i < list.length; i++) {
      var b = bs[i], dx = 0, dy = 0;
      if (a.edge === 'left') dx = r.left - b.left;
      else if (a.edge === 'right') dx = r.right - b.right;
      else if (a.edge === 'hcenter') dx = (r.left + r.right - b.left - b.right) / 2;
      else if (a.edge === 'top') dy = r.top - b.top;
      else if (a.edge === 'bottom') dy = r.bottom - b.bottom;
      else if (a.edge === 'vcenter') dy = (r.top + r.bottom - b.top - b.bottom) / 2;
      else fail('edge must be left, hcenter, right, top, vcenter or bottom.');
      move(list[i], dx, dy, t);
    }
    return done(c, list);
  };
  /** Equal gaps between layers. axis: h | v; gap: fixed pixels, or omit to keep the outer two in place. */
  T.qt_distribute = function (a) {
    var c = comp(a), t = c.time, h = a.axis !== 'v', list = visuals(c, a, has(a, 'gap') ? 2 : 3), bs = [], i, total = 0;
    for (i = 0; i < list.length; i++) { bs.push({ l: list[i], b: compBox(list[i], t) }); total += h ? bs[i].b.width : bs[i].b.height; }
    bs.sort(function (x, y) { return h ? x.b.left - y.b.left : x.b.top - y.b.top; });
    var first = bs[0].b, end = -Infinity;
    for (i = 0; i < bs.length; i++) end = Math.max(end, h ? bs[i].b.right : bs[i].b.bottom);
    var at = h ? first.left : first.top, gap = has(a, 'gap') ? a.gap : (end - at - total) / (bs.length - 1);
    for (i = 0; i < bs.length; i++) {
      var b = bs[i].b;
      move(bs[i].l, h ? at - b.left : 0, h ? 0 : at - b.top, t);
      at += (h ? b.width : b.height) + gap;
    }
    return done(c, list, { gap: X.round(gap, 1) });
  };
  /** mode: fit | fill | stretch */
  T.qt_fit = function (a) {
    var c = comp(a), list = visuals(c, a), t = c.time, i;
    for (i = 0; i < list.length; i++) {
      var l = list[i], s = tg(l, 'ADBE Scale'), b;
      if (s.numKeys > 0) fail('"' + l.name + '" has an animated scale. It was left as it is.');
      if (l.parent) fail('"' + l.name + '" has a parent. Unparent it first.');
      b = compBox(l, t);
      var kx = c.width / b.width, ky = c.height / b.height, v = s.value;
      if (a.mode === 'fit') kx = ky = Math.min(kx, ky); else if (a.mode !== 'stretch') kx = ky = Math.max(kx, ky);
      s.setValue(v.length > 2 ? [v[0] * kx, v[1] * ky, v[2]] : [v[0] * kx, v[1] * ky]);
      b = compBox(l, t);
      move(l, (c.width - b.left - b.right) / 2, (c.height - b.top - b.bottom) / 2, t);
    }
    return done(c, list);
  };

  // ------------------------------------------------------------------ keyframes
  function walk(g, fn, depth) {
    for (var i = 1; i <= g.numProperties; i++) {
      var p; try { p = g.property(i); } catch (e) { continue; }
      if (!p) continue;
      if (p.propertyType === PropertyType.PROPERTY) { if (p.numKeys > 0) fn(p); } else if ((depth || 0) < 9) walk(p, fn, (depth || 0) + 1);
    }
  }
  function selectedKeys(list) {
    var out = [], i;
    for (i = 0; i < list.length; i++) walk(list[i], function (p) { try { if (p.selectedKeys.length) out.push({ p: p, keys: p.selectedKeys.slice(0) }); } catch (e) {} });
    return out;
  }
  function transformKeys(list) {
    var out = [], i, k, n;
    for (i = 0; i < list.length; i++) for (k = 0; k < TR.length; k++) {
      var p = null; try { p = tg(list[i], TR[k]); } catch (e) {}
      if (p && p.numKeys > 0) { var ks = []; for (n = 1; n <= p.numKeys; n++) ks.push(n); out.push({ p: p, keys: ks }); }
    }
    return out;
  }
  /** curve: [x1,y1,x2,y2] between each pair of keys, or 'linear' / 'hold'. Selected keys, or all transform keys. */
  T.qt_ease = function (a) {
    var c = comp(a), list = X.targets(c, a), sets = selectedKeys(list), picked = sets.length > 0, n = 0, i, k;
    if (!picked) sets = transformKeys(list);
    if (!sets.length) fail('No keyframes found. Select layers with keyframes, or select the keyframes themselves.');
    for (i = 0; i < sets.length; i++) {
      var p = sets[i].p, ks = sets[i].keys;
      if (p.propertyValueType === PropertyValueType.TEXT_DOCUMENT || p.propertyValueType === PropertyValueType.MARKER) continue;
      for (k = 0; k < ks.length; k++) {
        var idx = ks[k], hasNext = X.inList(ks, idx + 1), only = ks.length === 1;
        if (a.curve === 'hold') { p.setInterpolationTypeAtKey(idx, p.keyInInterpolationType(idx), I.HOLD); n++; continue; }
        if (a.curve === 'linear') { p.setInterpolationTypeAtKey(idx, I.LINEAR, I.LINEAR); n++; continue; }
        if (hasNext) { segment(p, idx, a.curve); n++; }
        else if (only) { if (idx > 1) segment(p, idx - 1, a.curve); if (idx < p.numKeys) segment(p, idx, a.curve); n++; }
      }
    }
    return done(c, list, { keys: n, selectedKeysOnly: picked });
  };
  function segment(p, k, e) {
    var noSpeed = p.propertyValueType === PropertyValueType.SHAPE, spatial = !noSpeed && p.isSpatial, cnt = noSpeed || spatial ? 1 : X.dims(p), d, A = p.keyValue(k), B = p.keyValue(k + 1), dt = p.keyTime(k + 1) - p.keyTime(k), outs = [], ins = [], s, y1 = e[1], y2 = e[3];
    if (p.propertyValueType === PropertyValueType.COLOR) { cnt = p.keyInTemporalEase(k).length; }
    if (spatial) { y1 = Math.max(0, Math.min(1, y1)); y2 = Math.max(0, Math.min(1, y2)); }
    for (d = 0; d < cnt; d++) {
      if (noSpeed || p.propertyValueType === PropertyValueType.COLOR) s = 0;
      else if (spatial) { s = 0; for (var q = 0; q < A.length; q++) s += (B[q] - A[q]) * (B[q] - A[q]); s = Math.sqrt(s); }
      else s = A instanceof Array ? B[d] - A[d] : B - A;
      outs.push(new KeyframeEase(y1 / Math.max(0.01, e[0]) * s / dt, Math.min(100, Math.max(0.1, e[0] * 100))));
      ins.push(new KeyframeEase((1 - y2) / Math.max(0.01, 1 - e[2]) * s / dt, Math.min(100, Math.max(0.1, (1 - e[2]) * 100))));
    }
    var i1 = p.keyInTemporalEase(k), o2 = p.keyOutTemporalEase(k + 1), it1 = p.keyInInterpolationType(k), ot2 = p.keyOutInterpolationType(k + 1);
    p.setTemporalEaseAtKey(k, i1, outs); p.setInterpolationTypeAtKey(k, it1, I.BEZIER);
    p.setTemporalEaseAtKey(k + 1, ins, o2); p.setInterpolationTypeAtKey(k + 1, I.BEZIER, ot2);
  }

  function readKey(p, i) {
    var o = { t: p.keyTime(i), v: p.keyValue(i), it: p.keyInInterpolationType(i), ot: p.keyOutInterpolationType(i), ie: null, oe: null };
    try { o.ie = p.keyInTemporalEase(i); o.oe = p.keyOutTemporalEase(i); } catch (e) {}
    if (p.isSpatial && p.propertyValueType !== PropertyValueType.SHAPE) { try { o.st = [p.keyInSpatialTangent(i), p.keyOutSpatialTangent(i)]; } catch (e2) {} }
    return o;
  }
  function neg(list) { var o = []; for (var i = 0; i < list.length; i++) o.push(new KeyframeEase(-list[i].speed, list[i].influence)); return o; }
  function putKeys(p, keys) {
    var ts = [], vs = [], i;
    for (i = 0; i < keys.length; i++) { ts.push(keys[i].t); vs.push(keys[i].v); }
    p.setValuesAtTimes(ts, vs);
    for (i = 0; i < keys.length; i++) {
      var k = p.nearestKeyIndex(keys[i].t), q = keys[i];
      if (q.st) { try { p.setSpatialAutoBezierAtKey(k, false); p.setSpatialContinuousAtKey(k, false); p.setSpatialTangentsAtKey(k, q.st[0], q.st[1]); } catch (e) {} }
      if (q.ie && (q.it === I.BEZIER || q.ot === I.BEZIER)) { try { p.setTemporalEaseAtKey(k, q.ie, q.oe); } catch (e2) {} }
      p.setInterpolationTypeAtKey(k, q.it, q.ot);
    }
  }
  T.qt_reverse = function (a) {
    var c = comp(a), list = X.targets(c, a), sets = selectedKeys(list), i, k, n = 0;
    if (!sets.length) sets = transformKeys(list);
    for (i = 0; i < sets.length; i++) {
      var p = sets[i].p, ks = sets[i].keys.sort(function (x, y) { return x - y; }), old = [], out = [];
      if (ks.length < 2 || p.propertyValueType === PropertyValueType.MARKER) continue;
      for (k = 0; k < ks.length; k++) old.push(readKey(p, ks[k]));
      var t0 = old[0].t, t1 = old[old.length - 1].t, spatial = p.isSpatial;
      for (k = old.length - 1; k >= 0; k--) {
        var o = old[k], hold = k > 0 && old[k - 1].ot === I.HOLD;
        out.push({ t: t0 + t1 - o.t, v: o.v, it: o.ot === I.HOLD ? I.LINEAR : o.ot, ot: hold ? I.HOLD : o.it, ie: o.oe ? (spatial ? o.oe : neg(o.oe)) : null, oe: o.ie ? (spatial ? o.ie : neg(o.ie)) : null, st: o.st ? [o.st[1], o.st[0]] : null });
      }
      for (k = ks.length - 1; k >= 0; k--) p.removeKey(ks[k]);
      putKeys(p, out);
      n += out.length;
    }
    if (!n) fail('Reversing needs at least two keyframes on a property.');
    return done(c, list, { keys: n });
  };

  // The copied animation lives here until the panel closes. It never touches the system clipboard.
  var CLIP = null;
  T.qt_copy = function (a) {
    var c = comp(a), l = X.targets(c, a)[0], out = [], first = Infinity, i, k;
    for (i = 0; i < TR.length; i++) {
      var p = null; try { p = tg(l, TR[i]); } catch (e) {}
      if (!p) continue;
      try { if (p.dimensionsSeparated && TR[i] === 'ADBE Position') continue; } catch (e2) {}
      var ex = p.canSetExpression && p.expressionEnabled ? p.expression : '';
      if (!p.numKeys && !ex) continue;
      var ks = []; for (k = 1; k <= p.numKeys; k++) { ks.push(readKey(p, k)); first = Math.min(first, p.keyTime(k)); }
      out.push({ m: TR[i], keys: ks, ex: ex });
    }
    if (!out.length) fail('"' + l.name + '" has no transform animation to copy.');
    CLIP = { name: l.name, first: first === Infinity ? 0 : first, props: out };
    return { from: l.name, properties: out.length };
  };
  T.qt_paste = function (a) {
    if (!CLIP) fail('Copy an animation first.');
    var c = comp(a), list = X.targets(c, a), i, j, k, skipped = [];
    for (i = 0; i < list.length; i++) for (j = 0; j < CLIP.props.length; j++) {
      var s = CLIP.props[j], p = null; try { p = tg(list[i], s.m); } catch (e) {}
      if (!p) continue;
      if (/Position_/.test(s.m)) { try { tg(list[i], 'ADBE Position').dimensionsSeparated = true; } catch (e3) {} }
      try { X.prepare(list[i], p, !!a.replace); } catch (e2) { fail(e2.message); }
      var keys = [];
      for (k = 0; k < s.keys.length; k++) {
        var q = s.keys[k], v = q.v, n = X.dims(p);
        if (v instanceof Array && v.length !== n) { v = v.slice(0, n); while (v.length < n) v.push(0); }
        keys.push({ t: c.time + q.t - CLIP.first, v: v, it: q.it, ot: q.ot, ie: q.ie, oe: q.oe, st: q.st && q.st[0].length === n ? q.st : null });
      }
      if (keys.length) putKeys(p, keys);
      if (s.ex) p.expression = s.ex;
    }
    return done(c, list, { from: CLIP.name, skipped: skipped.length });
  };

  // ------------------------------------------------------------------ timing
  /** order: top | bottom | center | random; frames between layers. Moves layers in time from the first one. */
  T.qt_stagger = function (a) {
    var c = comp(a), list = byIndex(X.targets(c, a, 2)), i, first = Infinity, step = (has(a, 'frames') ? a.frames : 3) * c.frameDuration, seq = [];
    for (i = 0; i < list.length; i++) { first = Math.min(first, list[i].inPoint); seq.push(i); }
    if (a.order === 'bottom') seq.reverse();
    else if (a.order === 'random') for (i = seq.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), tmp = seq[i]; seq[i] = seq[j]; seq[j] = tmp; }
    else if (a.order === 'center') { var m = (list.length - 1) / 2; seq.sort(function (x, y) { return Math.abs(x - m) - Math.abs(y - m) || x - y; }); }
    for (i = 0; i < seq.length; i++) { var l = list[seq[i]]; l.startTime += first + i * step - l.inPoint; }
    return done(c, list);
  };
  /** One after another. overlap in frames (negative leaves a gap). */
  T.qt_sequence = function (a) {
    var c = comp(a), list = byIndex(X.targets(c, a, 2)), i, at = Infinity, ov = (a.overlap || 0) * c.frameDuration;
    if (a.order === 'bottom') list.reverse();
    for (i = 0; i < list.length; i++) at = Math.min(at, list[i].inPoint);
    for (i = 0; i < list.length; i++) {
      var l = list[i], len = l.outPoint - l.inPoint;
      l.startTime += at - l.inPoint;
      at += Math.max(c.frameDuration, len - ov);
    }
    return done(c, list, { end: X.round(at + ov), pastEnd: at + ov > c.duration + 0.01 });
  };
  /** to: in (playhead becomes the in point) | out | work | comp */
  T.qt_trim = function (a) {
    var c = comp(a), list = X.targets(c, a), i, t = c.time;
    for (i = 0; i < list.length; i++) {
      var l = list[i];
      if (a.to === 'in') { if (t >= l.outPoint) fail('The playhead is after "' + l.name + '" ends.'); l.inPoint = t; }
      else if (a.to === 'out') { if (t <= l.inPoint) fail('The playhead is before "' + l.name + '" starts.'); l.outPoint = t; }
      else {
        var s = a.to === 'work' ? c.workAreaStart : 0, e = a.to === 'work' ? s + c.workAreaDuration : c.duration;
        if (l.outPoint <= s || l.inPoint >= e) fail('"' + l.name + '" is completely outside that range.');
        if (l.inPoint < s) l.inPoint = s;
        if (l.outPoint > e) l.outPoint = e;
      }
    }
    return done(c, list);
  };

  // ------------------------------------------------------------------ expressions with controls
  function target(l, name) {
    var m = { position: 'ADBE Position', scale: 'ADBE Scale', rotation: 'ADBE Rotate Z', opacity: 'ADBE Opacity' }[name];
    if (!m) fail('property must be position, scale, rotation or opacity.');
    var p = tg(l, m);
    if (name === 'position' && p.dimensionsSeparated) fail('"' + l.name + '" has separate position dimensions. Combine them first.');
    return p;
  }
  function express(l, p, make, a) {
    if (p.expressionEnabled && p.expression !== '' && !a.replace) fail('"' + l.name + '" already has an expression on ' + p.name + '.');
    p.expression = make();
    try { p.valueAtTime(l.inPoint, false); } catch (e) {}
    if (p.expressionError) fail('The expression did not work on ' + p.name + ': ' + p.expressionError);
  }
  function keyedProps(l, a) {
    var out = [], names = has(a, 'property') ? [a.property] : ['position', 'scale', 'rotation', 'opacity'], i;
    for (i = 0; i < names.length; i++) { var p; try { p = target(l, names[i]); } catch (e) { if (has(a, 'property')) throw e; continue; } if (p.numKeys > 1) out.push(p); }
    return out;
  }
  function physics(kind) {
    return function (a) {
      var c = comp(a), list = X.targets(c, a), i, k, n = 0;
      for (i = 0; i < list.length; i++) {
        var ps = keyedProps(list[i], a); if (!ps.length) continue;
        for (k = 0; k < ps.length; k++) if (ps[k].expressionEnabled && ps[k].expression !== '' && !a.replace) fail('"' + list[i].name + '" already has an expression on ' + ps[k].name + '.');
        var amt = X.slider(list[i], kind === 'bounce' ? 'MA Bounce' : 'MA Overshoot', has(a, 'amount') ? a.amount : 50), frq = X.slider(list[i], kind === 'bounce' ? 'MA Bounce Gravity' : 'MA Overshoot Speed', has(a, 'speed') ? a.speed : 50);
        var head = 'var a=effect("' + amt.name + '")(1)/100,f=effect("' + frq.name + '")(1)/100;\nvar n=0;if(numKeys>0){n=nearestKey(time).index;if(key(n).time>time)n--;}\n';
        var body = kind === 'bounce' ?
          'if(n>1&&a>0){var t=time-key(n).time,d=(0.6-0.45*f),e=Math.min(0.9,0.75*a+0.05),v=length(velocityAtTime(key(n).time-thisComp.frameDuration/2))>0?1:0,k=0;\nwhile(t>d&&k<8){t-=d;d*=Math.sqrt(e);k++;}\nk<8&&t<=d?value+(key(n-1).value-key(n).value)*(Math.pow(e,k+1)*0.5*4*(t/d)*(1-t/d))*v:value;}else value;' :
          'if(n>1&&a>0){var t=time-key(n).time,w=2+4*f;\nvar v=velocityAtTime(key(n).time-thisComp.frameDuration/10);\nvalue+v*a*0.18*Math.sin(w*t*2*Math.PI)/Math.exp(t*(9-6*a))/w*3;}else value;';
        for (k = 0; k < ps.length; k++) { express(list[i], ps[k], function () { return head + body; }, { replace: true }); n++; }
      }
      if (!n) fail('This needs at least two keyframes on position, scale, rotation or opacity.');
      return done(c, list, { properties: n });
    };
  }
  T.qt_overshoot = physics('overshoot');
  T.qt_bounce = physics('bounce');
  /** type: cycle | pingpong | offset | continue */
  T.qt_loop = function (a) {
    var c = comp(a), list = X.targets(c, a), i, k, n = 0, type = a.type || 'cycle';
    if (!X.inList(['cycle', 'pingpong', 'offset', 'continue'], type)) fail('type must be cycle, pingpong, offset or continue.');
    for (i = 0; i < list.length; i++) { var ps = keyedProps(list[i], a); for (k = 0; k < ps.length; k++) { express(list[i], ps[k], function () { return 'loopOut("' + type + '");'; }, a); n++; } }
    if (!n) fail('Looping needs at least two keyframes on a property.');
    return done(c, list, { properties: n });
  };
  T.qt_wiggle = function (a) {
    var c = comp(a), list = X.targets(c, a), i, pn = a.property || 'position';
    for (i = 0; i < list.length; i++) {
      var p = target(list[i], pn);
      if (p.expressionEnabled && p.expression !== '' && !a.replace) fail('"' + list[i].name + '" already has an expression on ' + p.name + '.');
      var f = X.slider(list[i], 'MA Wiggle Speed', has(a, 'frequency') ? a.frequency : 2), m = X.slider(list[i], 'MA Wiggle Amount', has(a, 'amount') ? a.amount : 20);
      var w = 'wiggle(effect("' + f.name + '")(1),effect("' + m.name + '")(1))';
      express(list[i], p, function () { return pn === 'scale' ? 'var w=' + w + ',d=w[0]-value[0];value.length>2?[value[0]+d,value[1]+d,value[2]]:[value[0]+d,value[1]+d];' : w + ';'; }, { replace: true });
    }
    return done(c, list);
  };

  // ------------------------------------------------------------------ structure
  T.qt_null = function (a) {
    var c = comp(a), list = byIndex(X.targets(c, a)), i, t = c.time, x = 0, y = 0, three = false, n = 0;
    for (i = 0; i < list.length; i++) if (list[i].threeDLayer || list[i] instanceof CameraLayer || list[i] instanceof LightLayer) three = true;
    if (!three) for (i = 0; i < list.length; i++) { if (!visual(list[i])) continue; var q = toComp(list[i], tg(list[i], 'ADBE Anchor Point').valueAtTime(t, false), t); x += q[0]; y += q[1]; n++; }
    var nl = c.layers.addNull(c.duration);
    X.track(nl);
    nl.name = a.name || (list.length === 1 ? list[0].name + ' CTRL' : 'CTRL');
    try { nl.source.name = nl.name; } catch (e) {}
    if (three) nl.threeDLayer = true;
    tg(nl, 'ADBE Anchor Point').setValue(three ? [50, 50, 0] : [50, 50]);
    tg(nl, 'ADBE Position').setValue(three ? [c.width / 2, c.height / 2, 0] : (n ? [x / n, y / n] : [c.width / 2, c.height / 2]));
    nl.moveBefore(list[0]);
    for (i = 0; i < list.length; i++) if (!list[i].parent) list[i].parent = nl;
    return done(c, list, { created: nl.name });
  };
  /** each: one precomp per layer, trimmed to it. Otherwise one precomp for all. */
  T.qt_precompose = function (a) {
    var c = comp(a), list = byIndex(X.targets(c, a)), i, j, made = [], ix = [], ref, names = [];
    if (!a.each) {
      for (i = 0; i < list.length; i++) ix.push(list[i].index);
      var s = Infinity, e = -Infinity; for (i = 0; i < list.length; i++) { s = Math.min(s, list[i].inPoint); e = Math.max(e, list[i].outPoint); }
      var nc = c.layers.precompose(ix, a.name || list[0].name + ' Comp', true);
      X.trackComp(nc); made.push(nc.name);
      for (j = 1; j <= c.numLayers; j++) if (c.layer(j).source === nc) { ref = c.layer(j); X.track(ref); ref.inPoint = Math.max(0, s); ref.outPoint = Math.min(c.duration, e); break; }
    } else {
      for (i = 0; i < list.length; i++) names.push(list[i].index);
      for (i = 0; i < names.length; i++) {
        var l = c.layer(names[i]), inn = l.inPoint, out = l.outPoint, n1 = c.layers.precompose([names[i]], l.name + ' Comp', true);
        X.trackComp(n1); made.push(n1.name);
        ref = c.layer(names[i]); X.track(ref); ref.inPoint = Math.max(0, inn); ref.outPoint = Math.min(c.duration, out);
      }
    }
    return done(c, list, { created: made });
  };
  /** pattern: # is a counter (## pads), * is the current name. Or find / replaceWith. */
  T.qt_rename = function (a) {
    var c = comp(a), list = byIndex(X.targets(c, a)), i, n = has(a, 'start') ? a.start : 1, names = [];
    for (i = 0; i < list.length; i++) {
      var old = list[i].name, nn;
      if (has(a, 'find') && a.find !== '') nn = old.split(a.find).join(a.replaceWith || '');
      else {
        if (!has(a, 'pattern') || a.pattern === '') fail('Type the new name.');
        var num = n + i;
        nn = String(a.pattern).replace(/#+|\*/g, function (m) { if (m === '*') return old; var s = String(num); while (s.length < m.length) s = '0' + s; return s; });
      }
      if (X.trim(nn) === '') fail('That would leave "' + old + '" without a name.');
      list[i].name = nn; names.push(nn);
    }
    return done(c, list, { names: names });
  };
  T.qt_motion_blur = function (a) {
    var c = comp(a), list = X.targets(c, a), i, on = a.on !== false;
    for (i = 0; i < list.length; i++) { try { list[i].motionBlur = on; } catch (e) {} }
    if (on) c.motionBlur = true;
    return done(c, list, { on: on });
  };
  /** Sorts loose items into folders by type. Items already inside a folder stay where the user put them. */
  T.qt_organize = function () {
    var names = { comp: 'Compositions', solid: 'Solids', image: 'Images', video: 'Video', audio: 'Audio', placeholder: 'Placeholders' }, items = X.allItems(), root = app.project.rootFolder, folders = {}, moved = 0, i, k, it, ty;
    for (i = 0; i < items.length; i++) if (items[i] instanceof FolderItem && items[i].parentFolder === root) for (k in names) if (names.hasOwnProperty(k) && items[i].name === names[k]) folders[k] = items[i];
    for (i = 0; i < items.length; i++) {
      it = items[i]; ty = X.itemType(it);
      if (ty === 'folder' || it.parentFolder !== root) continue;
      if (/\.(jpe?g|png|psd|ai|eps|tiff?|gif|webp|svg)$/i.test(it.name) && ty === 'video') ty = 'image';
      if (!names[ty]) continue;
      if (!folders[ty]) folders[ty] = app.project.items.addFolder(names[ty]);
      it.parentFolder = folders[ty]; moved++;
    }
    return { moved: moved };
  };
  /** what: comp | title | background. Starting points when nothing is selected. */
  T.qt_create = function (a) {
    if (a.what === 'comp') return T.create_comp({ name: a.name || 'Comp', width: a.width || 1920, height: a.height || 1080, duration: a.duration || 10, frameRate: a.frameRate || 30 });
    var c = comp(a);
    if (a.what === 'title') return T.add_text({ comp: c.id, text: a.text || 'Title', fontSize: Math.round(Math.min(c.width, c.height) * 0.11) });
    if (a.what === 'background') { var r = T.add_solid({ comp: c.id, name: 'Background', color: a.color || '#171719' }); c.layer(r.layer).moveToEnd(); return r; }
    fail('what must be comp, title or background.');
  };
  X.READ.qt_copy = 1;
  X.compBox = compBox;
})();
