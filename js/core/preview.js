/* Motion Agent: draws a motion job on a canvas with the same math the After Effects engine uses (js/shared/motion.js). */
(function (App) {
  'use strict';
  var M = window.MotionCore, PAD = 0.7;                // seconds of rest around the motion
  var FONT = '"Inter","IBM Plex Sans Arabic",sans-serif';
  var picture = null;

  function image(w, h) {                               // an original sample picture: dunes at dusk
    if (picture && picture.width === w && picture.height === h) return picture;
    var c = picture = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, '#2B2350'); s.addColorStop(0.55, '#8B5CF6'); s.addColorStop(1, '#F6A96B');
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.fillStyle = '#FFE3C2'; g.beginPath(); g.arc(w * 0.68, h * 0.42, h * 0.11, 0, 7); g.fill();
    [['#4B3A7C', 0.62, 0.10, 1.1], ['#33285C', 0.74, 0.08, 2.4], ['#1C1733', 0.87, 0.06, 4.2]].forEach(function (d) {
      g.fillStyle = d[0]; g.beginPath(); g.moveTo(0, h);
      for (var x = 0; x <= w; x += 4) g.lineTo(x, h * (d[1] + Math.sin(x / w * 5 + d[3]) * d[2]));
      g.lineTo(w, h); g.fill();
    });
    return c;
  }
  function round(g, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function track(tracks, prop, t) { for (var i = 0; i < (tracks || []).length; i++) if (tracks[i].prop === prop) return M.valueAt(tracks[i].keys, t); return undefined; }
  var or = function (v, d) { return v === undefined ? d : v; };

  /** Draw something with a layer's animated transform. unit = pixels for one position unit. */
  function layer(g, o, draw) {
    var t = o.t, tr = o.tracks, pos = or(track(tr, 'position', t), [0, 0]), sc = or(track(tr, 'scale', t), [100, 100]), rot = or(track(tr, 'rotation', t), 0), op = or(track(tr, 'opacity', t), 100), bl = or(track(tr, 'blur', t), 0) + (o.blur || 0);
    if (o.fn) { var w = M.osc(o.fn, t); if (o.fn.prop === 'position') pos = [pos[0] + o.fn.amp[0] * w, pos[1] + o.fn.amp[1] * w]; else if (o.fn.prop === 'rotation') rot += o.fn.amp[0] * w; else sc = [sc[0] * (1 + o.fn.amp[0] / 100 * w), sc[1] * (1 + o.fn.amp[1] / 100 * w)]; }
    if (op <= 0 || !sc[0] || !sc[1]) return;
    g.save();
    g.globalAlpha *= Math.max(0, Math.min(1, op / 100)) * or(o.opacity, 100) / 100;
    if (bl > 0.05) g.filter = 'blur(' + (bl * o.min / 1080 / 2.4).toFixed(2) + 'px)';
    g.translate(o.x + pos[0] * o.unit[0], o.y + pos[1] * o.unit[1]);
    g.rotate(rot * Math.PI / 180);
    g.scale(sc[0] / 100, sc[1] / 100);
    draw(g, o);
    g.restore();
  }
  function setFont(g, size, bold) { g.font = (bold ? 600 : 500) + ' ' + size + 'px ' + FONT; g.textBaseline = 'alphabetic'; }

  function text(g, job, t, str, W, H) {
    var min = Math.min(W, H), size = min * 0.17, rtl = M.ARABIC.test(str), units = M.unitsOf(str, job.by), f = job.from || {}, by = rtl && job.by === 'chars' ? 'words' : job.by;
    setFont(g, size, true); g.fillStyle = '#F5F5F7';
    var full = g.measureText(str).width;
    if (full > W * 0.86) { size *= W * 0.86 / full; setFont(g, size, true); full = g.measureText(str).width; }
    g.textAlign = 'center'; g.direction = rtl ? 'rtl' : 'ltr';
    var j = by !== job.by && job.hold ? Object.assign({}, job, { stagger: Math.max(job.stagger * 4, 0.12) }) : job;
    var at = 0, base = H / 2 + size * (rtl ? 0.28 : 0.35), left = (W - full) / 2;
    if (job.mask) { g.save(); g.beginPath(); g.rect(0, base - size * 1.02, W, size * 1.4); g.clip(); }
    units.forEach(function (u, i) {
      var k = str.indexOf(u, at), pre = str.slice(0, k), x0 = g.measureText(pre).width, uw = g.measureText(u).width;
      at = k + u.length;
      var a = M.unitAmount(j, i, t);
      var x = rtl ? left + full - x0 - uw / 2 : left + x0 + uw / 2;
      if (f.tracking) x = W / 2 + (x - W / 2) * (1 + a * f.tracking / 1000 * size * units.length / Math.max(1, full));
      g.save();
      g.globalAlpha = f.opacity === undefined ? 1 : 1 + (f.opacity / 100 - 1) * a;
      g.globalAlpha = Math.max(0, Math.min(1, 1 + ((f.opacity === undefined ? 100 : f.opacity) / 100 - 1) * Math.max(0, a)));
      if (f.blur && a > 0.01) g.filter = 'blur(' + (f.blur * a * min / 1080 / 1.6).toFixed(2) + 'px)';
      var px = f.position ? f.position[0] * min * a : 0, py = f.position ? f.position[1] * min * a : 0;
      if (job.mask && f.position && f.position[1] > 0) py = Math.max(size * 1.3, f.position[1] * min) * a;
      g.translate(x + px, base - size * 0.3 + py);
      if (f.rotation) g.rotate(f.rotation * a * Math.PI / 180);
      if (f.scale) g.scale(Math.max(0.001, 1 + (f.scale[0] / 100 - 1) * a), Math.max(0.001, 1 + (f.scale[1] / 100 - 1) * a));
      g.fillText(u, 0, size * 0.3);
      g.restore();
    });
    if (job.mask) g.restore();
  }
  function trimmed(g, len, s, e, draw) {               // a path drawn from s% to e%
    if (e <= s) return;
    g.setLineDash([len * (e - s) / 100, len * 2]); g.lineDashOffset = -len * s / 100; draw(); g.setLineDash([]);
  }
  function scene(g, job, t, W, H) {
    var u = Math.min(W, H), diag = Math.sqrt(W * W + H * H), widths = {};
    job.elements.forEach(function (e) { if (e.type === 'text') { setFont(g, e.size * u, e.bold); widths[e.name] = g.measureText(e.text).width; } });
    job.elements.forEach(function (e) {
      layer(g, { t: t, tracks: e.tracks, fn: e.fn, x: e.x * W + (e.dx || 0) * u, y: e.y * H, unit: e.cover ? [W, H] : [u, u], min: u, blur: e.blur ? e.blur * 0.55 : 0, opacity: e.opacity }, function (g) {
        if (e.type === 'text') {
          var str = e.text, c = e.count;
          if (c) str = String(Math.round(M.valueAt([{ t: 0, v: c.from }, { t: c.duration, v: c.to, e: c.ease }], t))).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (c.suffix || '');
          var ar = M.ARABIC.test(str);
          setFont(g, e.size * u, e.bold); g.fillStyle = e.fill || '#FFFFFF'; g.direction = ar ? 'rtl' : 'ltr'; g.textAlign = e.align || 'center';
          g.fillText(str, 0, e.size * u * (ar ? 0.25 : 0.35));
          return;
        }
        var k = e.cover ? (e.type === 'ellipse' ? [diag, diag] : [W, H]) : [u, u], w = e.w * k[0], h = e.h * k[1];
        if (e.fit) w = Math.max.apply(null, e.fit.to.map(function (n) { return widths[n] || 0; })) + e.fit.pad * u;
        var a = e.anchor || [0.5, 0.5], x = -a[0] * w, y = -a[1] * h, s = or(track(e.tracks, 'trimStart', t), 0), en = or(track(e.tracks, 'trimEnd', t), 100);
        if (e.type === 'rect') round(g, x, y, w, h, (e.round || 0) * u); else { g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, -Math.PI / 2, Math.PI * 1.5); }
        if (e.fill) { g.fillStyle = e.fill; g.fill(); }
        if (e.stroke) { g.strokeStyle = e.stroke; g.lineWidth = (e.strokeWidth || 0.01) * u; g.lineCap = 'round'; trimmed(g, e.type === 'rect' ? 2 * (w + h) : Math.PI * (w + h) / 2, s, en, function () { g.stroke(); }); }
      });
    });
  }
  function mark(g, s) {                                // the brand mark, centered
    g.scale(s / 32, s / 32); g.translate(-17, -17);
    g.strokeStyle = '#8B5CF6'; g.lineWidth = 3.6; g.lineCap = 'round'; g.lineJoin = 'miter';
    g.stroke(new Path2D('M5 26C5 14 8 6.5 11 6.5S15.5 13 16 19.5C16.5 13 18 6.5 21 6.5c2.2 0 4 4 5 10'));
    g.fillStyle = '#F5F5F7'; g.fill(new Path2D('M26.4 20.1l4 4-4 4-4-4z'));
  }

  /** One frame. o: {motion, params, lang, text?}. `clock` runs from 0 to App.preview.length(). */
  function resolve(o) { return M.resolve(o.motion, o.params, o.lang); }
  function sampleText(o) { return o.motion.sample === 'arabic' || (o.lang === 'ar' && !o.motion.latin) ? 'حركة بلا حدود' : 'Motion Design'; }
  function info(o) {
    var job = o.job = o.job || resolve(o), str = sampleText(o), len;
    if (job.kind === 'beat') len = 2; else if (job.kind === 'expr') len = job.period; else len = M.lengthOf(job, str);
    var loop = job.kind === 'expr' || job.kind === 'beat', out = job.at === 'out';
    return { job: job, len: len, lead: loop || job.kind === 'scene' ? 0 : (out ? PAD : 0.15), total: loop ? len : len + (job.kind === 'scene' ? 0.3 : PAD + 0.15), text: str };
  }
  function draw(canvas, o, clock) {
    var W = canvas.width, H = canvas.height, g = canvas.getContext('2d'), n = info(o), job = n.job, t = Math.max(0, clock - n.lead), s = o.motion.sample || 'mark';
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.clearRect(0, 0, W, H);
    g.fillStyle = '#121214'; g.fillRect(0, 0, W, H);
    if (job.kind === 'text') { text(g, job, t, n.text, W, H); return; }
    if (job.kind === 'scene') { scene(g, job, t, W, H); return; }
    if (job.kind === 'camera') {
      var k = M.valueAt([{ t: 0, v: [job.distance[0], job.panX[0], job.panY[0]] }, { t: job.duration, v: [job.distance[1], job.panX[1], job.panY[1]], e: job.ease }], t), z = 1 / k[0];
      g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-k[1] * W, -k[2] * H); g.drawImage(image(W, H), -W / 2, -H / 2); g.restore(); return;
    }
    var tracks = job.tracks, fn = null;
    if (job.kind === 'expr') { tracks = []; fn = job; }
    if (job.kind === 'beat') { var step = 0.5 * Math.max(1, Math.round(job.every)); t = t % step; }
    if (s === 'stroke') {
      layer(g, { t: t, tracks: tracks, fn: fn, x: W / 2, y: H / 2, unit: [H, H], min: Math.min(W, H) }, function (g) {
        g.strokeStyle = '#A78BFA'; g.lineWidth = H * 0.035; g.lineCap = 'round'; g.lineJoin = 'round';
        var p = new Path2D('M' + -W * 0.32 + ' ' + H * 0.12 + 'C' + -W * 0.12 + ' ' + -H * 0.5 + ' ' + W * 0.08 + ' ' + H * 0.5 + ' ' + W * 0.32 + ' ' + -H * 0.14);
        trimmed(g, W * 0.86, or(track(tracks, 'trimStart', t), 0), or(track(tracks, 'trimEnd', t), 100), function () { g.stroke(p); });
      });
      return;
    }
    var wipe = track(tracks, 'wipe', t);
    layer(g, { t: t, tracks: tracks, fn: fn, x: W / 2, y: H / 2, unit: [H, H], min: Math.min(W, H) }, function (g) {
      var bw = s === 'image' ? W : H * 0.62, bh = s === 'image' ? H : H * 0.62;
      if (wipe !== undefined) { var f = job.wipeFrom || 'left', q = wipe / 100; g.beginPath(); if (f === 'left') g.rect(-bw / 2, -bh / 2, bw * q, bh); else if (f === 'right') g.rect(bw / 2 - bw * q, -bh / 2, bw * q, bh); else if (f === 'top') g.rect(-bw / 2, -bh / 2, bw, bh * q); else g.rect(-bw / 2, bh / 2 - bh * q, bw, bh * q); g.clip(); }
      if (s === 'image') g.drawImage(image(W, H), -W / 2, -H / 2); else mark(g, H * 0.58);
    });
  }
  /** A still that says the most: most of the way in, or the middle of a scene. */
  function poster(canvas, o) { var n = info(o), k = n.job.kind; draw(canvas, o, o.motion.poster ? n.lead + n.len * o.motion.poster : k === 'scene' ? n.len * 0.5 : k === 'expr' ? n.len * 0.25 : k === 'beat' ? 0.05 : n.job.at === 'out' ? n.lead + n.len * 0.5 : n.lead + n.len * 0.42); }

  // One shared clock; canvases play only while something asks them to.
  var playing = [], raf = 0;
  function tick(now) {
    raf = 0;
    playing = playing.filter(function (p) { return document.body.contains(p.canvas); });
    playing.forEach(function (p) { if (!p.start) p.start = now; draw(p.canvas, p.o, ((now - p.start) / 1000) % info(p.o).total); });
    if (playing.length && !document.hidden) raf = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && playing.length && !raf) raf = requestAnimationFrame(tick); });
  App.preview = {
    draw: draw, poster: poster, length: function (o) { return info(o).total; },
    play: function (canvas, o) { App.preview.stop(canvas); playing.push({ canvas: canvas, o: o, start: 0 }); if (!raf) raf = requestAnimationFrame(tick); },
    stop: function (canvas) { playing = playing.filter(function (p) { return p.canvas !== canvas; }); },
    playing: function () { return playing.length; }
  };
})(window.App);
