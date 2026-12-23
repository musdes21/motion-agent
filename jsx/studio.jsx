/*  Motion Agent: Studio tools. Cursors, proximity, match cuts, glass, live rectangles, gradients, camera paths, grids,
    design overlays and the scene review. Everything is built from ordinary layers, keyframes, sliders and expressions,
    so the project opens without this panel. ES3. */
(function () {
  var T = MA.tools, X = MA.internals, fail = X.fail, has = X.has, tg = X.tg;
  var MOVE = [0.65, 0, 0.2, 1], OUT = [0.16, 1, 0.3, 1], EVEN = [0.33, 0.33, 0.67, 0.67];

  function comp(a) { return X.getComp(a.comp); }
  function unit(c) { return Math.min(c.width, c.height); }
  function num(a, k, d, lo, hi) { var v = has(a, k) && isFinite(a[k]) ? Number(a[k]) : d; return Math.max(lo, Math.min(hi, v)); }
  function out(c, l, extra) { var o = { comp: c.name, created: l ? l.name : null }; if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) o[k] = extra[k]; return o; }
  function unique(c, base) { var n = 1, name = base; while (c.layers.byName(name)) name = base + ' ' + (++n); return name; }
  function vec(p, v) { var n = p.value.length, o = v.slice(0, n); while (o.length < n) o.push(p.matchName === 'ADBE Scale' ? 100 : 0); return o; }
  function setV(p, v) { p.setValue(vec(p, v)); }
  function keys(p, list) { var o = [], i; for (i = 0; i < list.length; i++) o.push({ t: list[i].t, v: list[i].v instanceof Array ? vec(p, list[i].v) : list[i].v, e: list[i].e }); X.writeKeys(p, o); }
  function lit(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ') + '"'; }
  function setExpr(l, p, ex) {
    p.expression = ex;
    try { p.valueAtTime(l.inPoint, false); } catch (e) {}
    if (p.expressionError) fail('The expression did not work on ' + p.name + ': ' + p.expressionError);
  }
  function visible(c, a, min) {
    var all = X.targets(c, a, min), o = [], i, t;
    for (i = 0; i < all.length; i++) { t = X.layerType(all[i]); if (t !== 'camera' && t !== 'light' && t !== 'audio') o.push(all[i]); }
    if (o.length < (min || 1)) fail('Select visible layers. Cameras, lights and audio cannot be used here.');
    return o;
  }
  function fxByName(l, name) { var fx = l.property('ADBE Effect Parade'), i; if (fx) for (i = 1; i <= fx.numProperties; i++) if (fx.property(i).name === name) return fx.property(i); return null; }
  function setting(l, name, v) { var f = fxByName(l, name); if (f) { if (v !== null) f.property(1).setValue(v); return; } X.slider(l, name, v === null ? 0 : v); }

  // ------------------------------------------------------------------ shape layers
  /** A shape layer at x, y. Adding a property invalidates older references, so every access walks down again. */
  function shapeLayer(c, name, x, y) {
    var l = c.layers.addShape(); X.track(l); l.name = unique(c, name);
    setV(tg(l, 'ADBE Anchor Point'), [0, 0]); setV(tg(l, 'ADBE Position'), [x, y]);
    return l;
  }
  /** o: {paths: [Shape], rect: [w, h], ellipse: [w, h], at: [x, y], round, merge, trim, fill, stroke, width, opacity, repeat: [{n, x, y}]} */
  function group(l, name, o) {
    var gi = l.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').propertyIndex, i, k, ids = {};
    function G() { return l.property('ADBE Root Vectors Group').property(gi); }
    function V() { return G().property('ADBE Vectors Group'); }
    function add(m) { return V().addProperty(m).propertyIndex; }
    function P(j, m) { return V().property(j).property(m); }
    G().name = name;
    for (i = 0; o.paths && i < o.paths.length; i++) { k = add('ADBE Vector Shape - Group'); P(k, 'ADBE Vector Shape').setValue(o.paths[i]); }
    for (i = 0; o.rects && i < o.rects.length; i++) { k = add('ADBE Vector Shape - Rect'); P(k, 'ADBE Vector Rect Size').setValue([o.rects[i][2], o.rects[i][3]]); P(k, 'ADBE Vector Rect Position').setValue([o.rects[i][0] + o.rects[i][2] / 2, o.rects[i][1] + o.rects[i][3] / 2]); P(k, 'ADBE Vector Rect Roundness').setValue(o.rects[i][4] || 0); }
    if (o.rect) { ids.rect = k = add('ADBE Vector Shape - Rect'); P(k, 'ADBE Vector Rect Size').setValue(o.rect); if (o.at) P(k, 'ADBE Vector Rect Position').setValue(o.at); if (o.round) P(k, 'ADBE Vector Rect Roundness').setValue(o.round); }
    if (o.ellipse) { k = add('ADBE Vector Shape - Ellipse'); P(k, 'ADBE Vector Ellipse Size').setValue(o.ellipse); if (o.at) P(k, 'ADBE Vector Ellipse Position').setValue(o.at); }
    if (o.merge) { k = add('ADBE Vector Filter - Merge'); P(k, 'ADBE Vector Merge Type').setValue(2); }
    if (o.trim) ids.trim = add('ADBE Vector Filter - Trim');
    if (o.stroke) { k = add('ADBE Vector Graphic - Stroke'); P(k, 'ADBE Vector Stroke Color').setValue(X.color(o.stroke, true)); P(k, 'ADBE Vector Stroke Width').setValue(o.width || 2); P(k, 'ADBE Vector Stroke Line Join').setValue(2); P(k, 'ADBE Vector Stroke Line Cap').setValue(o.cap || 1); if (has(o, 'strokeOpacity')) P(k, 'ADBE Vector Stroke Opacity').setValue(o.strokeOpacity); }
    if (o.fill) { ids.fill = k = add('ADBE Vector Graphic - Fill'); P(k, 'ADBE Vector Fill Color').setValue(X.color(o.fill, true)); if (has(o, 'fillOpacity')) P(k, 'ADBE Vector Fill Opacity').setValue(o.fillOpacity); }
    for (i = 0; o.repeat && i < o.repeat.length; i++) { k = add('ADBE Vector Filter - Repeater'); P(k, 'ADBE Vector Repeater Copies').setValue(o.repeat[i].n); P(k, 'ADBE Vector Repeater Transform').property('ADBE Vector Repeater Position').setValue([o.repeat[i].x, o.repeat[i].y]); }
    return { prop: function (which, m) { return P(ids[which], m); } };
  }
  function line(x1, y1, x2, y2) { return X.makeShape({ vertices: [[x1, y1], [x2, y2]], closed: false }); }
  function poly(v, open) { return X.makeShape({ vertices: v, closed: !open }); }

  // ------------------------------------------------------------------ live rectangle and glass
  function liveRect(l, g, src) {
    var e = src ? 'var s=thisComp.layer(' + lit(src) + ');' : '', f = src ? 's.effect' : 'effect';
    setExpr(l, g.prop('rect', 'ADBE Vector Rect Size'), e + '[Math.max(0,' + f + '("MA Width")(1)),Math.max(0,' + f + '("MA Height")(1))];');
    setExpr(l, g.prop('rect', 'ADBE Vector Rect Roundness'), e + f + '("MA Corners")(1);');
  }
  function size(l, c, a, w, h) {
    X.slider(l, 'MA Width', num(a, 'width', w, 1, 30000)); X.slider(l, 'MA Height', num(a, 'height', h, 1, 30000)); X.slider(l, 'MA Corners', num(a, 'radius', unit(c) * 0.035, 0, 5000));
  }
  /** {width, height, radius, color, position, name}: width, height and corners stay sliders. */
  T.qt_rect = function (a) {
    var c = comp(a), p = a.position || [c.width / 2, c.height / 2], l = shapeLayer(c, a.name || 'Rectangle', p[0], p[1]);
    size(l, c, a, c.width * 0.4, c.height * 0.25);
    liveRect(l, group(l, 'Rectangle', { rect: [100, 100], fill: a.color || '#7C6CF2' }));
    return out(c, l, { sliders: ['MA Width', 'MA Height', 'MA Corners'] });
  };
  /** {width, height, radius, refraction, frost, tint, tintOpacity, position, name}: bends and blurs what lies below. */
  T.qt_glass = function (a) {
    var c = comp(a), p = a.position || [c.width / 2, c.height / 2], l = shapeLayer(c, a.name || 'Glass', p[0], p[1]), u = unit(c);
    size(l, c, a, c.width * 0.45, c.height * 0.3);
    X.slider(l, 'MA Refraction', num(a, 'refraction', 40, 0, 100)); X.slider(l, 'MA Frost', num(a, 'frost', 12, 0, 200)); X.slider(l, 'MA Tint', num(a, 'tintOpacity', 10, 0, 100));
    liveRect(l, group(l, 'Pane', { rect: [100, 100], fill: '#FFFFFF' }));
    l.adjustmentLayer = true;
    var b = X.addFx(l, 'ADBE Bulge', 'MA Lens').index;
    // After Effects reads effect points and sizes on shape and text layers in composition space, not layer space.
    setExpr(l, X.fxParam(l, b, 1), 'effect("MA Width")(1)*0.62*length(toComp([1,0]),toComp([0,0]));');
    setExpr(l, X.fxParam(l, b, 2), 'effect("MA Height")(1)*0.62*length(toComp([0,1]),toComp([0,0]));');
    setExpr(l, X.fxParam(l, b, 3), 'var p=toComp([0,0]);[p[0],p[1]];');
    setExpr(l, X.fxParam(l, b, 4), 'effect("MA Refraction")(1)/100;');
    var g = X.addFx(l, 'ADBE Gaussian Blur 2', 'MA Frost Blur').index;
    setExpr(l, X.fxParam(l, g, 1), 'Math.max(0,effect("MA Frost")(1));');
    X.fxParam(l, g, 'ADBE Gaussian Blur 2-0003').setValue(1);
    // The bright rim and the tint are a second layer that follows the pane.
    var r = shapeLayer(c, l.name + ' Rim', 0, 0);
    r.moveBefore(l); r.parent = l;
    setV(tg(r, 'ADBE Position'), [0, 0]); setV(tg(r, 'ADBE Scale'), [100, 100]);
    liveRect(r, group(r, 'Rim', { rect: [100, 100], stroke: '#FFFFFF', width: Math.max(1, u / 540), strokeOpacity: 55 }), l.name);
    var tint = group(r, 'Tint', { rect: [100, 100], fill: a.tint || '#FFFFFF' });
    liveRect(r, tint, l.name);
    setExpr(r, tint.prop('fill', 'ADBE Vector Fill Opacity'), 'thisComp.layer(' + lit(l.name) + ').effect("MA Tint")(1);');
    return out(c, l, { rim: r.name, sliders: ['MA Width', 'MA Height', 'MA Corners', 'MA Refraction', 'MA Frost', 'MA Tint'], note: 'Only layers below the glass are bent. Animate the glass layer; the rim follows.' });
  };

  // ------------------------------------------------------------------ gradient
  /** {colors: [a, b], angle, speed: cycles per second, 0 = still} on text or shape layers. */
  T.qt_gradient = function (a) {
    var c = comp(a), list = visible(c, a), cs = a.colors instanceof Array && a.colors.length > 1 ? a.colors : ['#7C6CF2', '#38D6C7'], i;
    for (i = 0; i < list.length; i++) {
      var l = list[i], old = fxByName(l, 'MA Gradient');
      if (!(l instanceof TextLayer) && !(l instanceof ShapeLayer)) fail('"' + l.name + '" is not a text or shape layer. The gradient works on those.');
      if (old) old.remove();
      setting(l, 'MA Gradient Angle', num(a, 'angle', 0, -360, 360)); setting(l, 'MA Gradient Speed', num(a, 'speed', 0, 0, 5));
      var g = X.addFx(l, 'ADBE Ramp', 'MA Gradient').index, head = 'var r=sourceRectAtTime(time,false),a=degreesToRadians(effect("MA Gradient Angle")(1)),v=effect("MA Gradient Speed")(1);\nvar x=Math.cos(a),y=Math.sin(a),h=(Math.abs(x)*r.width+Math.abs(y)*r.height)/2,m=v>0?Math.sin(time*v*2*Math.PI)*0.6*h:0;\nvar cx=r.left+r.width/2,cy=r.top+r.height/2;\n';
      X.fxParam(l, g, 2).setValue(X.color(cs[0], true)); X.fxParam(l, g, 4).setValue(X.color(cs[1], true));
      setExpr(l, X.fxParam(l, g, 1), head + 'var p=toComp([cx+x*(m-h),cy+y*(m-h)]);[p[0],p[1]];');
      setExpr(l, X.fxParam(l, g, 3), head + 'var p=toComp([cx+x*(m+h),cy+y*(m+h)]);[p[0],p[1]];');
    }
    return out(c, null, { layers: list.length });
  };

  // ------------------------------------------------------------------ cursor
  // Each pointer is drawn here on a 24-unit grid with its hot spot at 0, 0.
  function pointer(l, style, s, col, edge) {
    var k = s / 24, w = Math.max(1, 1.5 * k), i, v;
    function sc(p) { v = []; for (i = 0; i < p.length; i++) v.push([p[i][0] * k, p[i][1] * k]); return poly(v); }
    if (style === 'arrow') group(l, 'Arrow', { paths: [sc([[0, 0], [0, 18.5], [4.6, 14.6], [7.7, 21.6], [10.9, 20.2], [7.9, 13.4], [13.6, 13]])], stroke: edge, width: w, fill: col });
    else if (style === 'hand') {
      var r = [[-2, 0, 4, 15, 2], [2, 7, 4, 9, 2], [6, 8, 4, 9, 2], [10, 9.5, 4, 9, 2], [-2, 11, 16, 11, 5], [-6.5, 11.5, 7, 4.2, 2.1]], q = [];
      for (i = 0; i < r.length; i++) q.push([r[i][0] * k, r[i][1] * k, r[i][2] * k, r[i][3] * k, r[i][4] * k]);
      group(l, 'Hand', { rects: q, merge: true, stroke: edge, width: w, fill: col });
    } else if (style === 'beam') { group(l, 'Beam', { paths: [line(0, -10 * k, 0, 10 * k), line(-3.5 * k, -11 * k, 3.5 * k, -11 * k), line(-3.5 * k, 11 * k, 3.5 * k, 11 * k)], stroke: col, width: w * 1.3, cap: 2 }); group(l, 'Edge', { paths: [line(0, -10 * k, 0, 10 * k), line(-3.5 * k, -11 * k, 3.5 * k, -11 * k), line(-3.5 * k, 11 * k, 3.5 * k, 11 * k)], stroke: edge, width: w * 3, cap: 2 }); }
    else if (style === 'cross') { group(l, 'Cross', { paths: [line(-11 * k, 0, 11 * k, 0), line(0, -11 * k, 0, 11 * k)], stroke: col, width: w * 1.3, cap: 2 }); group(l, 'Edge', { paths: [line(-11 * k, 0, 11 * k, 0), line(0, -11 * k, 0, 11 * k)], stroke: edge, width: w * 3, cap: 2 }); }
    else if (style === 'dot') group(l, 'Dot', { ellipse: [s * 0.7, s * 0.7], fill: col, stroke: edge, width: w });
    else if (style === 'ring') group(l, 'Ring', { ellipse: [s, s], stroke: col, width: w * 1.6 });
    else fail('style must be arrow, hand, beam, cross, dot or ring.');
  }
  /** {style, size, color, time, move, hold, click} The cursor visits the layers in order and clicks each one. */
  T.qt_cursor = function (a) {
    var c = comp(a), u = unit(c), list = (a.layers instanceof Array ? a.layers.length : c.selectedLayers.length) ? visible(c, a) : [], t = has(a, 'time') ? a.time : c.time, mv = num(a, 'move', 0.8, 0.1, 10), hold = num(a, 'hold', 0.6, 0.1, 20), i, ks = [], sk = [], clicks = [], col = a.color || '#111114', b, x, y;
    var stops = [];
    if (a.points instanceof Array) stops = a.points;
    else for (i = 0; i < list.length; i++) { b = X.compBox(list[i], Math.min(list[i].outPoint - c.frameDuration, Math.max(list[i].inPoint, t + mv + i * (mv + hold)))); stops.push([(b.left + b.right) / 2, (b.top + b.bottom) / 2]); }
    var need = stops.length * (mv + hold);
    if (stops.length && t + need > c.duration) { t = Math.max(0, c.duration - need); if (need > c.duration) { var f = c.duration / need; mv *= f; hold *= f; } }
    var l = shapeLayer(c, 'MA Cursor', c.width / 2, c.height / 2);
    pointer(l, a.style || 'arrow', num(a, 'size', u * 0.06, 4, 2000), col, a.outline || '#FFFFFF');
    l.motionBlur = false;
    if (stops.length) {
      x = Math.min(c.width * 0.96, stops[0][0] + u * 0.35); y = Math.min(c.height * 0.96, stops[0][1] + u * 0.4);
      ks.push({ t: t, v: [x, y] });
      for (i = 0; i < stops.length; i++) {
        var arrive = t + mv + i * (mv + hold);
        ks.push({ t: arrive, v: stops[i], e: MOVE });
        if (i < stops.length - 1) ks.push({ t: arrive + hold, v: stops[i], e: EVEN });
        if (a.click !== false) { var q = arrive + Math.min(0.12, hold * 0.2), d = Math.min(0.09, hold * 0.2); clicks.push(q + d); sk.push({ t: q, v: [100, 100], e: sk.length ? EVEN : null }, { t: q + d, v: [82, 82], e: OUT }, { t: q + d * 3, v: [100, 100], e: OUT }); }
      }
      keys(tg(l, 'ADBE Position'), ks);
      if (sk.length) keys(tg(l, 'ADBE Scale'), sk);
      for (i = 0; i < clicks.length; i++) {
        var at = Math.min(clicks[i], c.duration - c.frameDuration * 2), end = Math.min(c.duration, at + 0.5), r = shapeLayer(c, 'MA Click', stops[i][0], stops[i][1]);
        group(r, 'Ripple', { ellipse: [u * 0.13, u * 0.13], stroke: a.clickColor || '#7C6CF2', width: Math.max(2, u / 270) });
        r.moveAfter(l); r.inPoint = at; r.outPoint = end;
        keys(tg(r, 'ADBE Scale'), [{ t: at, v: [10, 10] }, { t: end, v: [100, 100], e: OUT }]);
        keys(tg(r, 'ADBE Opacity'), [{ t: at, v: 90 }, { t: end, v: 0, e: EVEN }]);
      }
    }
    return out(c, l, { stops: stops.length, clicks: clicks.length, start: X.round(t), end: X.round(t + need) });
  };

  // ------------------------------------------------------------------ proximity
  var REACT = { grow: ['scale'], shrink: ['scale'], lift: ['scale', 'position'], push: ['position'], pull: ['position'], tilt: ['rotation'], fade: ['opacity'], reveal: ['opacity'], focus: ['blur'] };
  var REACT_P = { scale: 'ADBE Scale', position: 'ADBE Position', rotation: 'ADBE Rotate Z', opacity: 'ADBE Opacity' };
  /** {preset, effector, radius, inner, strength, replace} or {remove: true}. Layers react as the effector passes. */
  T.qt_proximity = function (a) {
    var c = comp(a), list = visible(c, a), i, j, k, kind = a.preset || 'grow', props = REACT[kind], e = null, n = 0;
    if (a.remove) {
      for (i = 0; i < list.length; i++) for (k in REACT_P) if (REACT_P.hasOwnProperty(k)) { var q = tg(list[i], REACT_P[k]); try { if (/MA proximity/.test(q.expression)) { q.expression = ''; n++; } } catch (er) {} }
      for (i = 0; i < list.length; i++) { var bf = fxByName(list[i], 'MA Near Blur'); if (bf) { bf.remove(); n++; } }
      return out(c, null, { removed: n });
    }
    if (!props) fail('preset must be grow, shrink, lift, push, pull, tilt, fade, reveal or focus.');
    if (has(a, 'effector')) e = X.getLayer(c, a.effector);
    else for (i = 1; i <= c.numLayers && !e; i++) if (/^MA (Cursor|Effector)/.test(c.layer(i).name)) e = c.layer(i);
    var rest = []; for (i = 0; i < list.length; i++) if (!e || list[i].index !== e.index) rest.push(list[i]);
    if (!rest.length) fail('Select the layers that should react, not only the effector.');
    if (!e) {
      var b = X.compBox(rest[0], c.time);
      e = c.layers.addNull(c.duration); X.track(e); e.name = unique(c, 'MA Effector');
      setV(tg(e, 'ADBE Anchor Point'), [50, 50]); setV(tg(e, 'ADBE Position'), [(b.left + b.right) / 2, (b.top + b.bottom) / 2]);
    }
    var had = fxByName(e, 'MA Radius');
    if (!had || has(a, 'radius')) setting(e, 'MA Radius', num(a, 'radius', unit(c) * 0.3, 1, 20000));
    if (!had || has(a, 'inner')) setting(e, 'MA Inner Radius', num(a, 'inner', 0, 0, 20000));
    if (!had || has(a, 'strength')) setting(e, 'MA Strength', num(a, 'strength', 100, 0, 200));
    for (i = 0; i < rest.length; i++) for (j = 0; j < props.length; j++) {
      var l = rest[i], self = props[j] === 'position', p;
      if (l.threeDLayer) fail('"' + l.name + '" is a 3D layer. This tool works on 2D layers.');
      var head = '// MA proximity\nvar E=thisComp.layer(' + lit(e.name) + '),p=' + (self ? 'value' : 'transform.position') + ',q=hasParent?parent.toComp(p):p,o=E.toComp(E.transform.anchorPoint);\n' +
        'var R=E.effect("MA Radius")(1),N=Math.min(E.effect("MA Inner Radius")(1),R-1),x=q[0]-o[0],y=q[1]-o[1],d=Math.sqrt(x*x+y*y);\nvar k=ease(d,N,R,1,0)*E.effect("MA Strength")(1)/100;\n';
      if (props[j] === 'blur') {
        if (fxByName(l, 'MA Near Blur')) fxByName(l, 'MA Near Blur').remove();
        var g = X.addFx(l, 'ADBE Gaussian Blur 2', 'MA Near Blur').index;
        X.fxParam(l, g, 'ADBE Gaussian Blur 2-0003').setValue(0);   // repeated edges would hide the blur on a plain shape
        setExpr(l, X.fxParam(l, g, 1), head + 'Math.max(0,(1-k)*' + X.round(unit(c) * 0.02, 1) + ');');
        continue;
      }
      p = tg(l, REACT_P[props[j]]);
      if (self && p.dimensionsSeparated) fail('"' + l.name + '" has separate position dimensions. Combine them first.');
      if (p.expressionEnabled && p.expression !== '' && !/MA proximity/.test(p.expression) && !a.replace) fail('"' + l.name + '" already has an expression on ' + p.name + '.');
      setExpr(l, p, head + { grow: 'value*(1+0.35*k);', shrink: 'value*(1-0.35*k);', tilt: 'value+14*k*(x<0?-1:1);', fade: 'value*Math.max(0,1-0.85*k);', reveal: 'value+(100-value)*Math.min(1,k);',
        push: 'var m=k*R*0.22/Math.max(1,d);value+(value.length>2?[x*m,y*m,0]:[x*m,y*m]);', pull: 'var m=-Math.min(0.9,k*0.45);value+(value.length>2?[x*m,y*m,0]:[x*m,y*m]);',
        lift: self ? 'value+(value.length>2?[0,-k*R*0.09,0]:[0,-k*R*0.09]);' : 'value*(1+0.12*k);' }[kind]);
    }
    return out(c, null, { effector: e.name, layers: rest.length, sliders: ['MA Radius', 'MA Inner Radius', 'MA Strength'] });
  };

  // ------------------------------------------------------------------ match cut
  /** Names of the selected layers, for the panel's two scene lists. */
  T.selected_names = function (a) {
    var c = comp(a), list = X.targets(c, a), o = [], i, j, n;
    for (i = 0; i < list.length; i++) { n = 0; for (j = 1; j <= c.numLayers; j++) if (c.layer(j).name === list[i].name) n++; if (n > 1) fail('Two layers are named "' + list[i].name + '". Give each its own name first.'); o.push(list[i].name); }
    return { comp: c.name, names: o };
  };
  /** {layers: outgoing, incoming, type: left|right|up|down|zoomIn|zoomOut|path, angle, duration, zoom, blur, time: the cut} */
  T.qt_matchcut = function (a) {
    var c = comp(a), A = visible(c, a), B = visible(c, { layers: a.incoming instanceof Array ? a.incoming : [] }), type = a.type || 'left', d = num(a, 'duration', 1, 0.1, 10), cut = has(a, 'time') ? a.time : c.time, z = num(a, 'zoom', 3, 1.1, 20), i, top = null;
    for (i = 0; i < B.length; i++) for (var j = 0; j < A.length; j++) if (A[j].index === B[i].index) fail('"' + B[i].name + '" is in both scenes. A layer can be in one of them only.');
    if (cut - d / 2 < 0 || cut + d / 2 > c.duration) fail('The transition does not fit here. Move the playhead further from the start or the end, or make it shorter.');
    var t0 = cut - d / 2, t1 = cut + d / 2, all = A.concat(B), ang = { left: 180, right: 0, up: 270, down: 90, path: num(a, 'angle', 215, -360, 360) }[type], zoom = type === 'zoomIn' || type === 'zoomOut';
    if (ang === undefined && !zoom) fail('type must be left, right, up, down, zoomIn, zoomOut or path.');
    for (i = 0; i < all.length; i++) { if (all[i].parent) fail('"' + all[i].name + '" has a parent. Unparent it first.'); if (all[i].threeDLayer) fail('"' + all[i].name + '" is a 3D layer. This tool works on 2D layers.'); if (!top || all[i].index < top.index) top = all[i]; }
    for (i = 0; i < A.length; i++) if (A[i].inPoint >= (zoom ? cut : t1)) fail('"' + A[i].name + '" starts after the transition. The first scene must be visible before it.');
    for (i = 0; i < B.length; i++) if (B[i].outPoint <= (zoom ? cut : t0)) fail('"' + B[i].name + '" ends before the transition. The second scene must be visible after it.');
    function ctrl(name, list) {
      var n = c.layers.addNull(c.duration); X.track(n); n.name = unique(c, name);
      setV(tg(n, 'ADBE Anchor Point'), [50, 50]); setV(tg(n, 'ADBE Position'), [c.width / 2, c.height / 2]);
      for (var q = 0; q < list.length; q++) { list[q].parent = n; list[q].motionBlur = true; }
      return n;
    }
    var na = ctrl('MA Scene Out', A), nb = ctrl('MA Scene In', B), mid = [c.width / 2, c.height / 2];
    if (zoom) {
      var up = type === 'zoomIn', go = [0.6, 0, 0.8, 0.4], land = [0.2, 0.6, 0.4, 1];
      keys(tg(na, 'ADBE Scale'), [{ t: t0, v: [100, 100] }, { t: cut, v: up ? [100 * z, 100 * z] : [100 / z, 100 / z], e: go }]);
      keys(tg(nb, 'ADBE Scale'), [{ t: cut, v: up ? [100 / z, 100 / z] : [100 * z, 100 * z] }, { t: t1, v: [100, 100], e: land }]);
      for (i = 0; i < A.length; i++) if (A[i].outPoint > cut) A[i].outPoint = cut;
      for (i = 0; i < B.length; i++) if (B[i].inPoint < cut) B[i].inPoint = cut;
    } else {
      // Both scenes travel one whole frame together, so nothing jumps at the cut.
      var r = ang * Math.PI / 180, x = Math.cos(r), y = Math.sin(r), D = Math.min(Math.abs(x) > 0.001 ? c.width / Math.abs(x) : Infinity, Math.abs(y) > 0.001 ? c.height / Math.abs(y) : Infinity), e = [0.8, 0, 0.2, 1];
      keys(tg(na, 'ADBE Position'), [{ t: t0, v: mid }, { t: t1, v: [mid[0] + x * D, mid[1] + y * D], e: e }]);
      keys(tg(nb, 'ADBE Position'), [{ t: t0, v: [mid[0] - x * D, mid[1] - y * D] }, { t: t1, v: mid, e: e }]);
      for (i = 0; i < A.length; i++) if (A[i].outPoint > t1) A[i].outPoint = t1;
      for (i = 0; i < B.length; i++) if (B[i].inPoint < t0) B[i].inPoint = t0;
    }
    c.motionBlur = true;
    var bl = num(a, 'blur', 0, 0, 300);
    if (bl > 0) {
      var ad = shapeLayer(c, 'MA Cut Blur', c.width / 2, c.height / 2), h = Math.min(d / 2, 0.2);
      group(ad, 'Frame', { rect: [c.width, c.height], fill: '#FFFFFF' });
      ad.adjustmentLayer = true; ad.moveBefore(top); ad.inPoint = cut - h; ad.outPoint = cut + h;
      var g = X.addFx(ad, 'ADBE Gaussian Blur 2', 'MA Blur').index; X.fxParam(ad, g, 'ADBE Gaussian Blur 2-0003').setValue(1);
      X.writeKeys(X.fxParam(ad, g, 1), [{ t: cut - h, v: 0 }, { t: cut, v: bl, e: [0.6, 0, 0.7, 0.7] }, { t: cut + h, v: 0, e: [0.3, 0.3, 0.4, 1] }]);
    }
    return out(c, null, { controls: [na.name, nb.name], start: X.round(t0), cut: X.round(cut), end: X.round(t1) });
  };

  // ------------------------------------------------------------------ camera path
  /** {layers in order, or shots: [{layer | point, zoom}], move, hold, wide, time}: a new comp with one continuous camera over this one. */
  T.qt_camera_path = function (a) {
    var c = comp(a), shots = [], i, s, b, mv = num(a, 'move', 1.2, 0.2, 10), hold = num(a, 'hold', 1.2, 0, 30), t = num(a, 'time', 0, 0, c.duration), full = { p: [c.width / 2, c.height / 2], z: 1 };
    if (!(a.shots instanceof Array)) { var ls = visible(c, a); a.shots = []; for (i = 0; i < ls.length; i++) a.shots.push({ layer: ls[i].index }); }
    var when = t + mv;
    for (i = 0; i < a.shots.length; i++) {
      s = a.shots[i];
      if (has(s, 'layer')) {
        var l = X.getLayer(c, s.layer); b = X.compBox(l, Math.min(l.outPoint - c.frameDuration, Math.max(l.inPoint, when)));
        shots.push({ p: [(b.left + b.right) / 2, (b.top + b.bottom) / 2], z: num(s, 'zoom', Math.max(1.15, Math.min(4, 0.62 * Math.min(c.width / Math.max(1, b.width), c.height / Math.max(1, b.height)))), 0.1, 20) });
      } else if (s.point instanceof Array) shots.push({ p: s.point, z: num(s, 'zoom', 2, 0.1, 20) });
      else fail('Each shot needs a layer or a point.');
      when += mv + hold;
    }
    if (!shots.length) fail('Select the layers the camera should visit.');
    if (a.wide !== false) { shots.unshift(full); shots.push(full); }
    var len = (shots.length - 1) * mv + shots.length * hold, room = c.duration - t;
    if (len > room) { mv *= room / len; hold *= room / len; }
    var n = app.project.items.addComp(c.name + ' Camera', c.width, c.height, c.pixelAspect, c.duration, c.frameRate); X.trackComp(n);
    try { n.parentFolder = c.parentFolder; } catch (e) {}
    n.bgColor = c.bgColor; n.motionBlur = true;
    var L = n.layers.add(c); X.track(L); L.name = c.name; L.motionBlur = true;
    try { L.collapseTransformation = true; } catch (e2) {}
    setV(tg(L, 'ADBE Position'), full.p);
    var ks = [], zs = [], at = t;
    for (i = 0; i < shots.length; i++) {
      // A slow push while holding keeps the picture alive.
      var z0 = shots[i].z * 100, z1 = hold > 0 ? z0 * 1.015 : z0;
      ks.push({ t: at, v: shots[i].p, e: i ? MOVE : null }); zs.push({ t: at, v: [z0, z0], e: i ? MOVE : null });
      if (hold > 0) { at += hold; ks.push({ t: at, v: shots[i].p, e: EVEN }); zs.push({ t: at, v: [z1, z1], e: EVEN }); }
      at += mv;
    }
    keys(tg(L, 'ADBE Anchor Point'), ks); keys(tg(L, 'ADBE Scale'), zs);
    try { n.openInViewer(); } catch (e3) {}
    return { comp: n.name, scene: c.name, shots: shots.length, move: X.round(mv), hold: X.round(hold), end: X.round(at - mv), note: 'The scene itself was not changed.' };
  };

  // ------------------------------------------------------------------ grid, ring and sphere
  /** {layout: grid|ring|sphere, columns, spacingX, spacingY, radius, animate, replace}: one null with sliders places all layers. */
  T.qt_grid = function (a) {
    var c = comp(a), list = visible(c, a, 2), i, w = 0, h = 0, n = list.length, lay = { grid: 0, ring: 1, sphere: 2 }[a.layout || 'grid'];
    if (lay === undefined) fail('layout must be grid, ring or sphere.');
    for (i = 0; i < n; i++) {
      if (list[i].parent) fail('"' + list[i].name + '" has a parent. Unparent it first.');
      if (tg(list[i], 'ADBE Position').dimensionsSeparated) fail('"' + list[i].name + '" has separate position dimensions. Combine them first.');
      if (!list[i].threeDLayer) { var b = X.compBox(list[i], Math.max(list[i].inPoint, Math.min(c.time, list[i].outPoint - c.frameDuration))); w = Math.max(w, b.width); h = Math.max(h, b.height); }
      X.prepare(list[i], tg(list[i], 'ADBE Position'), !!a.replace);
    }
    w = w || unit(c) * 0.2; h = h || w;
    var N = c.layers.addNull(c.duration), deep = lay === 2; X.track(N); N.name = unique(c, 'MA Grid');
    if (deep) N.threeDLayer = true;
    setV(tg(N, 'ADBE Anchor Point'), [0, 0, 0]); setV(tg(N, 'ADBE Position'), [c.width / 2, c.height / 2, 0]);
    X.slider(N, 'MA Layout', lay); X.slider(N, 'MA Columns', num(a, 'columns', Math.ceil(Math.sqrt(n)), 1, 100));
    X.slider(N, 'MA Spacing X', num(a, 'spacingX', w * 1.15, 0, 20000)); X.slider(N, 'MA Spacing Y', num(a, 'spacingY', h * 1.15, 0, 20000));
    X.slider(N, 'MA Radius', num(a, 'radius', unit(c) * 0.34, 0, 20000)); X.slider(N, 'MA Turn', 0);
    var open = X.slider(N, 'MA Open', 100);
    if (a.animate) X.writeKeys(open.prop(), [{ t: c.time, v: 0 }, { t: Math.min(c.duration, c.time + 1.2), v: 100, e: OUT }]);
    for (i = 0; i < n; i++) {
      if (deep) list[i].threeDLayer = true;
      list[i].parent = N;
      setExpr(list[i], tg(list[i], 'ADBE Position'), 'var C=thisComp.layer(' + lit(N.name) + '),i=' + i + ',n=' + n + ';\n' +
        'var L=C.effect("MA Layout")(1),m=Math.max(1,C.effect("MA Columns")(1)),sx=C.effect("MA Spacing X")(1),sy=C.effect("MA Spacing Y")(1),R=C.effect("MA Radius")(1),u=degreesToRadians(C.effect("MA Turn")(1)),o=C.effect("MA Open")(1)/100;\n' +
        'function cell(k){var w=Math.min(k,n),r=Math.floor(i/k),q=Math.ceil(n/k),e=r==q-1?n-r*k:w;return [(i%k-(e-1)/2)*sx,(r-(q-1)/2)*sy,0];}\n' +
        'function mix(p,q,t){return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];}\n' +
        'var a=Math.floor(m),G=mix(cell(a),cell(a+1),m-a),t=i/n*2*Math.PI+u,A=[Math.sin(t)*R,-Math.cos(t)*R,0];\n' +
        'var y=1-2*(i+0.5)/n,r=Math.sqrt(1-y*y),h=i*2.399963+u,S=[r*Math.sin(h)*R,-y*R,-r*Math.cos(h)*R];\n' +
        'var P=L<=1?mix(G,A,Math.max(0,L)):mix(A,S,Math.min(1,L-1));\nvalue.length>2?[P[0]*o,P[1]*o,P[2]*o]:[P[0]*o,P[1]*o];');
    }
    return out(c, N, { layers: n, sliders: ['MA Layout (0 grid, 1 ring, 2 sphere)', 'MA Columns', 'MA Spacing X', 'MA Spacing Y', 'MA Radius', 'MA Turn', 'MA Open'] });
  };

  // ------------------------------------------------------------------ design overlays
  function follow(c, l, name) {
    var o = shapeLayer(c, name, 0, 0);
    o.moveBefore(l); if (l.threeDLayer) o.threeDLayer = true;
    o.parent = l;
    setV(tg(o, 'ADBE Anchor Point'), [0, 0, 0]); setV(tg(o, 'ADBE Position'), [0, 0, 0]); setV(tg(o, 'ADBE Scale'), [100, 100, 100]); tg(o, 'ADBE Rotate Z').setValue(0);
    o.inPoint = l.inPoint; o.outPoint = l.outPoint;
    return o;
  }
  /** Every path inside a shape layer, in layer space. */
  function pathsOf(l) {
    var found = [];
    function apply(m, p, tan) { return tan ? [m[0] * p[0] + m[2] * p[1], m[1] * p[0] + m[3] * p[1]] : [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; }
    function walk(g, m) {
      for (var i = 1; i <= g.numProperties; i++) {
        var p = g.property(i);
        if (!p.enabled) continue;
        if (p.matchName === 'ADBE Vector Group') {
          var t = p.property('ADBE Vector Transform Group'), an = t.property('ADBE Vector Anchor').value, po = t.property('ADBE Vector Position').value, s = t.property('ADBE Vector Scale').value, r = t.property('ADBE Vector Rotation').value * Math.PI / 180;
          var a = Math.cos(r) * s[0] / 100, b = Math.sin(r) * s[0] / 100, c = -Math.sin(r) * s[1] / 100, d = Math.cos(r) * s[1] / 100, e = po[0] - a * an[0] - c * an[1], f = po[1] - b * an[0] - d * an[1];
          walk(p.property('ADBE Vectors Group'), [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]);
        } else if (p.matchName === 'ADBE Vector Shape - Group') {
          var v = p.property('ADBE Vector Shape').value, k;
          for (k = 0; k < v.vertices.length; k++) found.push({ v: apply(m, v.vertices[k]), i: apply(m, v.inTangents[k], true), o: apply(m, v.outTangents[k], true) });
        }
      }
    }
    walk(l.property('ADBE Root Vectors Group'), [1, 0, 0, 1, 0, 0]);
    return found;
  }
  function fadeIn(l) { var t = l.inPoint; X.writeKeys(tg(l, 'ADBE Opacity'), [{ t: t, v: 0 }, { t: Math.min(l.outPoint, t + 0.4), v: 100, e: OUT }]); }
  /** {style: box | points, color, size, animate}: a selection box around any layer, or pins and handles on a shape's paths. */
  T.qt_pins = function (a) {
    var c = comp(a), list = visible(c, a), i, k, made = [], col = a.color || '#4C8DFF', style = a.style || 'box', count = 0;
    if (style !== 'box' && style !== 'points') fail('style must be box or points.');
    for (i = 0; i < list.length; i++) {
      var l = list[i], f = Math.max(0.05, Math.abs(tg(l, 'ADBE Scale').valueAtTime(c.time, false)[0]) / 100), s = num(a, 'size', unit(c) * 0.011, 2, 400) / f, w = Math.max(1, s * 0.16), o;
      if (style === 'box') {
        o = follow(c, l, l.name + ' Box');
        var src = 'var L=thisLayer.parent,r;try{r=L.sourceRectAtTime(time,false);}catch(e){r={left:0,top:0,width:L.width,height:L.height};}\n';
        for (k = 0; k < 4; k++) { var g = group(o, 'Corner ' + (k + 1), { rect: [s, s], fill: '#FFFFFF', stroke: col, width: w }); setExpr(o, g.prop('rect', 'ADBE Vector Rect Position'), src + '[r.left+r.width*' + (k % 2) + ',r.top+r.height*' + (k > 1 ? 1 : 0) + '];'); }
        var q = group(o, 'Frame', { rect: [100, 100], stroke: col, width: w });
        setExpr(o, q.prop('rect', 'ADBE Vector Rect Size'), src + '[r.width,r.height];'); setExpr(o, q.prop('rect', 'ADBE Vector Rect Position'), src + '[r.left+r.width/2,r.top+r.height/2];');
      } else {
        if (!(l instanceof ShapeLayer)) fail('"' + l.name + '" is not a shape layer. Points need a shape layer with paths.');
        var ps = pathsOf(l), pins = [], arms = [], dots = [];
        if (!ps.length) fail('"' + l.name + '" has no editable paths. Convert its rectangles and ellipses to Bezier paths first.');
        if (ps.length > 200) fail('"' + l.name + '" has too many points for this (' + ps.length + '). Simplify the paths first.');
        for (k = 0; k < ps.length; k++) {
          var v = ps[k].v, hs = [ps[k].i, ps[k].o], z;
          pins.push([v[0] - s / 2, v[1] - s / 2, s, s, 0]);
          for (z = 0; z < 2; z++) if (Math.abs(hs[z][0]) + Math.abs(hs[z][1]) > 0.01) { arms.push(line(v[0], v[1], v[0] + hs[z][0], v[1] + hs[z][1])); dots.push([v[0] + hs[z][0] - s * 0.35, v[1] + hs[z][1] - s * 0.35, s * 0.7, s * 0.7, s]); }
        }
        o = follow(c, l, l.name + ' Points');
        group(o, 'Pins', { rects: pins, fill: '#FFFFFF', stroke: col, width: w });
        if (dots.length) { group(o, 'Handles', { rects: dots, fill: col }); group(o, 'Arms', { paths: arms, stroke: col, width: w * 0.7 }); }
        count += ps.length;
      }
      if (a.animate) fadeIn(o);
      made.push(o.name);
    }
    return out(c, null, { overlays: made, points: count });
  };
  /** {kind: edges | margin | circles, color, margin, animate}: construction lines around the layers, as one shape layer. */
  T.qt_guides = function (a) {
    var c = comp(a), list = visible(c, a), i, kind = a.kind || 'edges', col = a.color || '#FF5CA8', L = Infinity, Tp = Infinity, R = -Infinity, B = -Infinity, ps = [], u = unit(c);
    if (!X.inList(['edges', 'margin', 'circles'], kind)) fail('kind must be edges, margin or circles.');
    for (i = 0; i < list.length; i++) { var b = X.compBox(list[i], c.time); L = Math.min(L, b.left); Tp = Math.min(Tp, b.top); R = Math.max(R, b.right); B = Math.max(B, b.bottom); }
    var w = R - L, h = B - Tp, cx = (L + R) / 2, cy = (Tp + B) / 2, o = shapeLayer(c, 'MA Guides', 0, 0), g;
    if (kind === 'edges') { var xs = [L, cx, R], ys = [Tp, cy, B]; for (i = 0; i < 3; i++) { ps.push(line(xs[i], 0, xs[i], c.height)); ps.push(line(0, ys[i], c.width, ys[i])); } }
    else if (kind === 'margin') { var m = num(a, 'margin', Math.min(w, h) * 0.25, 0, 10000); ps = [poly([[L, Tp], [R, Tp], [R, B], [L, B]]), poly([[L - m, Tp - m], [R + m, Tp - m], [R + m, B + m], [L - m, B + m]]), line(L - m, Tp - m, L, Tp), line(R + m, Tp - m, R, Tp), line(R + m, B + m, R, B), line(L - m, B + m, L, B)]; }
    else { var rs = [Math.min(w, h) / 2, Math.max(w, h) / 2, Math.sqrt(w * w + h * h) / 2], K = 0.5523; for (i = 0; i < 3; i++) { var q = rs[i], t = q * K; ps.push(X.makeShape({ vertices: [[cx, cy - q], [cx + q, cy], [cx, cy + q], [cx - q, cy]], inTangents: [[-t, 0], [0, -t], [t, 0], [0, t]], outTangents: [[t, 0], [0, t], [-t, 0], [0, -t]], closed: true })); } }
    g = group(o, 'Lines', { paths: ps, trim: !!a.animate, stroke: col, width: Math.max(1, u / 480), strokeOpacity: 90 });
    if (a.animate) X.writeKeys(g.prop('trim', 'ADBE Vector Trim End'), [{ t: c.time, v: 0 }, { t: Math.min(c.duration, c.time + 1), v: 100, e: MOVE }]);
    return out(c, o, { lines: ps.length });
  };
  /** {pattern: grid|dots|lines|diagonal|cross|checker, size, color, opacity, speed: px per second}: a full-frame pattern near the bottom of the stack. */
  T.qt_texture = function (a) {
    var c = comp(a), s = num(a, 'size', unit(c) * 0.06, 4, 5000), p = a.pattern || 'grid', col = a.color || '#FFFFFF', w = Math.max(1, unit(c) / 720), step = p === 'checker' ? s * 2 : s, diag = p === 'diagonal', W = diag ? Math.sqrt(c.width * c.width + c.height * c.height) : c.width, H = diag ? W : c.height;
    if (!X.inList(['grid', 'dots', 'lines', 'diagonal', 'cross', 'checker'], p)) fail('pattern must be grid, dots, lines, diagonal, cross or checker.');
    var nx = Math.ceil(W / step) + 3, ny = Math.ceil(H / step) + 3, x0 = -(nx - 1) * step / 2, y0 = -(ny - 1) * step / 2, rx = { n: nx, x: step, y: 0 }, ry = { n: ny, x: 0, y: step };
    if ((p === 'dots' || p === 'cross' || p === 'checker') && nx * ny > 6000) fail('This pattern is too fine for the frame. Choose a larger size.');
    var l = shapeLayer(c, 'MA Texture', c.width / 2, c.height / 2);
    if (p === 'grid') { group(l, 'Columns', { paths: [line(x0, y0, x0, -y0)], stroke: col, width: w, repeat: [rx] }); group(l, 'Rows', { paths: [line(x0, y0, -x0, y0)], stroke: col, width: w, repeat: [ry] }); }
    else if (p === 'lines' || diag) group(l, 'Lines', { paths: [line(x0, y0, -x0, y0)], stroke: col, width: w, repeat: [ry] });
    else if (p === 'dots') group(l, 'Dots', { ellipse: [w * 3, w * 3], at: [x0, y0], fill: col, repeat: [rx, ry] });
    else if (p === 'cross') group(l, 'Crosses', { paths: [line(x0 - s * 0.12, y0, x0 + s * 0.12, y0), line(x0, y0 - s * 0.12, x0, y0 + s * 0.12)], stroke: col, width: w, repeat: [rx, ry] });
    else group(l, 'Squares', { rects: [[x0 - s, y0 - s, s, s, 0], [x0, y0, s, s, 0]], fill: col, repeat: [rx, ry] });
    if (diag) tg(l, 'ADBE Rotate Z').setValue(45);
    tg(l, 'ADBE Opacity').setValue(num(a, 'opacity', 12, 0, 100));
    X.slider(l, 'MA Drift', num(a, 'speed', 0, -2000, 2000));
    setExpr(l, tg(l, 'ADBE Position'), 'var d=(time*effect("MA Drift")(1))%' + X.round(diag ? step * Math.SQRT2 : step, 3) + ';value.length>2?[value[0],value[1]+d,value[2]]:[value[0],value[1]+d];');
    // Lowest place that is still visible: above a full-frame background, otherwise at the very bottom.
    if (c.numLayers > 1) {
      var low = c.layer(c.numLayers), full = false;
      try { var lb = X.compBox(low, c.time); full = !(low instanceof TextLayer) && lb.left <= 1 && lb.top <= 1 && lb.right >= c.width - 1 && lb.bottom >= c.height - 1; } catch (e) {}
      if (full) l.moveBefore(low); else l.moveToEnd();
    }
    return out(c, l, { pattern: p, sliders: ['MA Drift'] });
  };

  // ------------------------------------------------------------------ scene review (reads only)
  var CHECK = ['ADBE Position', 'ADBE Position_0', 'ADBE Position_1', 'ADBE Scale', 'ADBE Rotate Z', 'ADBE Opacity'];
  function span(a, b) { if (!(a instanceof Array)) return Math.abs(b - a); var s = 0; for (var i = 0; i < a.length; i++) s += (b[i] - a[i]) * (b[i] - a[i]); return Math.sqrt(s); }
  /** Looks for common mistakes: naming, framing, unreadable or missing content, abrupt or baked motion, dead time. */
  T.review_scene = function (a) {
    var c = comp(a), u = unit(c), issues = [], seen = {}, busy = [], live = false, i, j, k, fd = c.frameDuration, total = 0;
    function add(level, code, l, extra) { total++; if (issues.length >= 40) return; var o = { level: level, code: code }; if (l) { o.layer = l.name; o.index = l.index; } if (extra) for (var q in extra) if (extra.hasOwnProperty(q)) o[q] = extra[q]; issues.push(o); }
    for (i = 1; i <= c.numLayers; i++) {
      var l = c.layer(i), ty = X.layerType(l), text = l instanceof TextLayer, moves = false;
      if (seen['n ' + l.name]) add('tip', 'sameName', l); seen['n ' + l.name] = 1;
      if (!l.enabled || l.guideLayer) continue;
      try { if (l.source && l.source.footageMissing) add('error', 'missing', l); } catch (e) {}
      if (l.inPoint >= c.duration || l.outPoint <= 0) { add('warn', 'outside', l); continue; }
      busy.push([l.inPoint, l.inPoint], [Math.min(c.duration, l.outPoint), Math.min(c.duration, l.outPoint)]);
      for (j = 0; j < CHECK.length; j++) {
        var p = null; try { p = tg(l, CHECK[j]); } catch (e2) {}
        if (!p) continue;
        try { if (p.expressionEnabled && p.expression !== '') { live = true; moves = true; if (p.expressionError) add('error', 'expression', l, { property: p.name }); } } catch (e3) {}
        if (p.numKeys < 2) continue;
        moves = true;
        var first = p.keyTime(1), last = p.keyTime(p.numKeys);
        if (p.numKeys >= 12 && (last - first) / (p.numKeys - 1) <= fd * 2.01) { add('warn', 'baked', l, { property: p.name, keys: p.numKeys }); busy.push([first, last]); continue; }
        var said = {};
        for (k = 1; k < p.numKeys; k++) {
          var t0 = p.keyTime(k), t1 = p.keyTime(k + 1), d = span(p.keyValue(k), p.keyValue(k + 1));
          if (d < 0.01) continue;
          busy.push([t0, t1]);
          if (/Position/.test(CHECK[j]) && p.keyOutInterpolationType(k) !== KeyframeInterpolationType.HOLD) {
            if (d > u * 0.4 && t1 - t0 < 0.2 && !said.a) { said.a = 1; add('warn', 'abrupt', l, { time: X.round(t0) }); }
            else if (d > u * 0.1 && t1 - t0 < 3 && !said.b && p.keyOutInterpolationType(k) === KeyframeInterpolationType.LINEAR && p.keyInInterpolationType(k + 1) === KeyframeInterpolationType.LINEAR) { said.b = 1; add('warn', 'linear', l, { time: X.round(t0) }); }
          }
        }
      }
      if (ty === 'camera' || ty === 'light' || ty === 'audio' || ty === 'null' || l.nullLayer || l.adjustmentLayer) continue;
      if (text) {
        var s = String(l.property('ADBE Text Properties').property('ADBE Text Document').value.text);
        if (X.trim(s) === '') { add('warn', 'emptyText', l); continue; }
        if (l.motionBlur && !moves && !l.parent && l.property('ADBE Text Properties').property('ADBE Text Animators').numProperties === 0) add('tip', 'textBlur', l);
        var words = s.split(/\s+/).length, shown = Math.min(c.duration, l.outPoint) - Math.max(0, l.inPoint);
        if (words > 2 && shown < words / 3 && shown < c.duration - fd) add('warn', 'tooFast', l, { seconds: X.round(shown, 1), words: words });
      }
      try {
        var mid = (Math.max(0, l.inPoint) + Math.min(c.duration, l.outPoint)) / 2, b = X.compBox(l, mid);
        if (b.right <= 0 || b.bottom <= 0 || b.left >= c.width || b.top >= c.height) add('warn', 'offFrame', l, { time: X.round(mid) });
        else if (text && (b.left < -1 || b.top < -1 || b.right > c.width + 1 || b.bottom > c.height + 1)) add('warn', 'cutText', l, { time: X.round(mid) });
      } catch (e4) { /* 3D layers are judged by eye in a rendered frame */ }
      try { if (l.source instanceof FootageItem && l.source.file && !/\.(ai|eps|svg|pdf)$/i.test(l.source.name) && Math.abs(tg(l, 'ADBE Scale').valueAtTime(c.time, false)[0]) > 125) add('tip', 'upscaled', l); } catch (e5) {}
    }
    if (c.numLayers === 0) add('warn', 'empty', null);
    if (busy.length && !live) {
      busy.sort(function (x, y) { return x[0] - y[0]; });
      var reach = 0;
      for (i = 0; i < busy.length; i++) { if (busy[i][0] - reach > 3) add('tip', 'still', null, { time: X.round(reach), seconds: X.round(busy[i][0] - reach, 1) }); reach = Math.max(reach, busy[i][1]); }
    }
    return { comp: c.name, layers: c.numLayers, total: total, issues: issues };
  };
  X.READ.review_scene = X.READ.selected_names = 1;
})();
