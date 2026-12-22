/*  Motion Agent: the tool library that runs inside After Effects.
    ExtendScript is ES3: no let/const, no arrow functions, no Array.indexOf/forEach, no JSON object,
    no reserved words after a dot (so no ".in" or ".default"). Every tool takes one plain args object
    and returns a plain object. MA.call(name, argsJson) wraps each write tool in its own undo group,
    so the user can take back the agent's work one step at a time with Ctrl/Cmd+Z. */

var MA = (function () {
  var VERSION = '1.0.0';
  var T = {};          // tools
  var lastCompId = null;

  // ------------------------------------------------------------------ JSON
  var ESC = { '\b': '\\b', '\t': '\\t', '\n': '\\n', '\f': '\\f', '\r': '\\r', '"': '\\"', '\\': '\\\\' };
  function quote(s) {
    // Everything outside printable ASCII is written as \uXXXX, so the string survives evalScript untouched.
    return '"' + String(s).replace(/[\\"\u0000-\u001f\u007f-\uffff]/g, function (c) {
      return ESC[c] || ('\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4));
    }) + '"';
  }
  function stringify(v, depth) {
    depth = depth || 0;
    if (depth > 24 || v === null || v === undefined) return 'null';
    var t = typeof v;
    if (t === 'number') return isFinite(v) ? String(v) : 'null';
    if (t === 'boolean') return String(v);
    if (t === 'string') return quote(v);
    if (t === 'function') return 'null';
    if (v instanceof Array) {
      var a = [];
      for (var i = 0; i < v.length; i++) a.push(stringify(v[i], depth + 1));
      return '[' + a.join(',') + ']';
    }
    if (v instanceof File || v instanceof Folder) return quote(v.fsName);
    var parts = [];
    for (var k in v) {
      if (v.hasOwnProperty(k) && v[k] !== undefined && typeof v[k] !== 'function') {
        parts.push(quote(k) + ':' + stringify(v[k], depth + 1));
      }
    }
    return '{' + parts.join(',') + '}';
  }
  function parse(s) { return eval('(' + s + ')'); }

  // ------------------------------------------------------------------ small helpers
  function fail(msg) { throw new Error(msg); }
  function has(o, k) { return o !== null && o !== undefined && o[k] !== undefined && o[k] !== null; }
  function trim(s) { return String(s).replace(/^\s+|\s+$/g, ''); }
  function round(n, p) { var m = Math.pow(10, p === undefined ? 3 : p); return Math.round(n * m) / m; }
  function roundVal(v) {
    if (typeof v === 'number') return round(v);
    if (v instanceof Array) { var o = []; for (var i = 0; i < v.length; i++) o.push(roundVal(v[i])); return o; }
    return v;
  }
  function inList(arr, x) { for (var i = 0; i < arr.length; i++) if (arr[i] === x) return true; return false; }
  function aeMajor() { return parseFloat(app.version); }
  function hasArabic(s) { return /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(String(s)); }

  function color(c, withAlpha) {
    if (c === undefined || c === null) return null;
    var out, i;
    if (typeof c === 'string') {
      var h = c.replace(/^#/, '');
      if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
      if (!/^[0-9a-fA-F]{6}$/.test(h)) fail('Bad color "' + c + '". Use [r,g,b] from 0 to 1 or "#RRGGBB".');
      out = [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255];
    } else if (c instanceof Array) {
      var big = false;
      for (i = 0; i < c.length && i < 3; i++) if (c[i] > 1) big = true;
      out = [];
      for (i = 0; i < 3; i++) out.push(big ? (c[i] || 0) / 255 : (c[i] || 0));
    } else {
      fail('Bad color. Use [r,g,b] from 0 to 1 or "#RRGGBB".');
    }
    if (withAlpha) out.push(1);
    return out;
  }

  // ------------------------------------------------------------------ finding things
  function allItems() { var a = []; for (var i = 1; i <= app.project.numItems; i++) a.push(app.project.item(i)); return a; }
  function itemType(it) {
    if (it instanceof CompItem) return 'comp';
    if (it instanceof FolderItem) return 'folder';
    if (it instanceof FootageItem) {
      if (it.mainSource instanceof SolidSource) return 'solid';
      if (it.mainSource instanceof PlaceholderSource) return 'placeholder';
      if (!it.hasVideo && it.hasAudio) return 'audio';
      if (it.mainSource.isStill) return 'image';
      return 'video';
    }
    return 'item';
  }
  function findItem(ref, test) {
    if (ref === undefined || ref === null || ref === '') return null;
    if (typeof ref === 'number') {
      try { var byId = app.project.itemByID(ref); if (byId && (!test || test(byId))) return byId; } catch (e) {}
    }
    var items = allItems();
    for (var i = 0; i < items.length; i++) if (items[i].name === String(ref) && (!test || test(items[i]))) return items[i];
    return null;
  }
  function isComp(it) { return it instanceof CompItem; }
  // AVItem itself is not a constructor in the ExtendScript host.
  function isAVItem(it) { return it instanceof CompItem || it instanceof FootageItem; }
  function isFolder(it) { return it instanceof FolderItem; }
  function compNames() {
    var n = [], items = allItems();
    for (var i = 0; i < items.length && n.length < 30; i++) if (items[i] instanceof CompItem) n.push('"' + items[i].name + '"');
    return n.length ? ' Comps: ' + n.join(', ') : ' The project has no comps.';
  }
  function getComp(ref) {
    if (ref === undefined || ref === null || ref === '') {
      var a = app.project.activeItem;
      if (a instanceof CompItem) return a;
      if (lastCompId !== null) { try { var last = app.project.itemByID(lastCompId); if (last instanceof CompItem) return last; } catch (e) {} }
      fail('No active composition. Pass "comp" (name or id), or create one with create_comp.' + compNames());
    }
    var c = findItem(ref, isComp);
    if (!c) fail('Composition not found: ' + ref + '.' + compNames());
    return c;
  }
  function getFolder(ref, create) {
    if (ref === undefined || ref === null || ref === '') return app.project.rootFolder;
    var f = findItem(ref, isFolder);
    if (!f && create) f = app.project.items.addFolder(String(ref));
    if (!f) fail('Folder not found: ' + ref);
    return f;
  }
  function layerNames(comp) {
    var n = [];
    for (var i = 1; i <= comp.numLayers && i <= 40; i++) n.push(i + ':"' + comp.layer(i).name + '"');
    return n.length ? n.join(', ') : '(no layers)';
  }
  function getLayer(comp, ref) {
    if (ref === undefined || ref === null || ref === '') fail('Pass "layer" (index or name).');
    if (typeof ref === 'number') {
      if (ref < 1 || ref > comp.numLayers) fail('Layer ' + ref + ' is out of range in "' + comp.name + '" (1-' + comp.numLayers + ').');
      return comp.layer(ref);
    }
    var l = null;
    try { l = comp.layer(String(ref)); } catch (e) { l = null; }
    if (!l && /^\d+$/.test(String(ref))) return getLayer(comp, parseInt(ref, 10));
    if (!l) fail('Layer "' + ref + '" not found in "' + comp.name + '". Layers: ' + layerNames(comp));
    return l;
  }
  function layerType(l) {
    if (l instanceof TextLayer) return 'text';
    if (l instanceof ShapeLayer) return 'shape';
    if (l instanceof CameraLayer) return 'camera';
    if (l instanceof LightLayer) return 'light';
    if (l.nullLayer) return 'null';
    if (l.adjustmentLayer) return 'adjustment';
    var s = l.source;
    if (s instanceof CompItem) return 'precomp';
    if (s && s.mainSource instanceof SolidSource) return 'solid';
    if (s) return itemType(s);
    return 'layer';
  }

  // ------------------------------------------------------------------ properties
  var SHORT = {
    anchor: 'ADBE Transform Group>ADBE Anchor Point',
    anchorpoint: 'ADBE Transform Group>ADBE Anchor Point',
    position: 'ADBE Transform Group>ADBE Position',
    positionx: 'ADBE Transform Group>ADBE Position_0',
    positiony: 'ADBE Transform Group>ADBE Position_1',
    positionz: 'ADBE Transform Group>ADBE Position_2',
    scale: 'ADBE Transform Group>ADBE Scale',
    rotation: 'ADBE Transform Group>ADBE Rotate Z',
    zrotation: 'ADBE Transform Group>ADBE Rotate Z',
    xrotation: 'ADBE Transform Group>ADBE Rotate X',
    yrotation: 'ADBE Transform Group>ADBE Rotate Y',
    orientation: 'ADBE Transform Group>ADBE Orientation',
    opacity: 'ADBE Transform Group>ADBE Opacity',
    pointofinterest: 'ADBE Transform Group>ADBE Point of Interest',
    zoom: 'ADBE Camera Options Group>ADBE Camera Zoom',
    sourcetext: 'ADBE Text Properties>ADBE Text Document',
    intensity: 'ADBE Light Options Group>ADBE Light Intensity',
    lightcolor: 'ADBE Light Options Group>ADBE Light Color',
    timeremap: 'ADBE Time Remapping'
  };
  function childNames(g) {
    var out = [];
    try {
      for (var i = 1; i <= g.numProperties && i <= 60; i++) {
        var c = g.property(i);
        out.push('"' + c.name + '" (' + c.matchName + ')');
      }
    } catch (e) {}
    return out.length ? out.join(', ') : '(none)';
  }
  function resolveProp(layer, path) {
    if (path === undefined || path === null || path === '') fail('Pass "property".');
    var segs;
    if (path instanceof Array) {
      segs = path;
    } else {
      var key = String(path).replace(/[\s_\-]/g, '').toLowerCase();
      segs = (SHORT[key] || String(path)).split('>');
    }
    var p = layer, trail = [];
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (typeof s === 'string') s = trim(s);
      var next = null;
      if (typeof s === 'string' && /^\d+$/.test(s)) s = parseInt(s, 10);
      try { next = p.property(s); } catch (e) { next = null; }
      if (!next) fail('Property "' + s + '" not found under "' + (trail.length ? trail.join(' > ') : layer.name) + '". Available: ' + childNames(p));
      p = next;
      trail.push(p.name);
    }
    if (p.propertyType !== PropertyType.PROPERTY) fail('"' + trail.join(' > ') + '" is a group, not a property. Inside it: ' + childNames(p));
    return p;
  }
  function pathOf(prop) {
    var segs = [], p = prop;
    while (p && p.parentProperty) {
      var parent = p.parentProperty;
      segs.unshift(parent.propertyType === PropertyType.INDEXED_GROUP ? String(p.propertyIndex) : p.matchName);
      p = parent;
    }
    return segs.join('>');
  }
  function dims(p) {
    var t = p.propertyValueType;
    if (t === PropertyValueType.TwoD || t === PropertyValueType.TwoD_SPATIAL) return 2;
    if (t === PropertyValueType.ThreeD || t === PropertyValueType.ThreeD_SPATIAL) return 3;
    return 1;
  }
  function makeShape(o) {
    if (!o || !(o.vertices instanceof Array) || o.vertices.length < 2) fail('A path needs "vertices": [[x,y],[x,y],...] (at least 2).');
    var n = o.vertices.length, zeros = [];
    for (var i = 0; i < n; i++) zeros.push([0, 0]);
    var s = new Shape();
    s.vertices = o.vertices;
    s.inTangents = o.inTangents || zeros;
    s.outTangents = o.outTangents || zeros;
    s.closed = o.closed !== false;
    return s;
  }
  function readVal(v) {
    if (v === null || v === undefined) return null;
    if (typeof TextDocument !== 'undefined' && v instanceof TextDocument) {
      var td = { text: v.text };
      try { td.font = v.font; td.fontSize = round(v.fontSize); td.justification = isRTL(v) ? swapSide(justName(v.justification)) : justName(v.justification); } catch (e) {}
      try { if (v.applyFill) td.color = roundVal(v.fillColor); } catch (e2) {}
      try { if (v.applyStroke) { td.strokeColor = roundVal(v.strokeColor); td.strokeWidth = v.strokeWidth; } } catch (e3) {}
      try { td.tracking = v.tracking; if (!v.autoLeading) td.leading = v.leading; } catch (e4) {}
      return td;
    }
    if (typeof Shape !== 'undefined' && v instanceof Shape) return { vertices: roundVal(v.vertices), closed: v.closed };
    if (typeof MarkerValue !== 'undefined' && v instanceof MarkerValue) return { comment: v.comment, duration: v.duration };
    if (typeof v === 'object' && !(v instanceof Array)) return String(v);
    return roundVal(v);
  }
  function toValue(p, v, comp) {
    var t = p.propertyValueType, n, i, arr;
    if (t === PropertyValueType.NO_VALUE || t === PropertyValueType.CUSTOM_VALUE) fail('"' + p.name + '" cannot be set to a value.');
    if (t === PropertyValueType.COLOR) return color(v, true);
    if (t === PropertyValueType.LAYER_INDEX) { if (v === null || v === 0 || v === '') return 0; return getLayer(comp, v).index; }
    if (t === PropertyValueType.MASK_INDEX) return v;
    if (t === PropertyValueType.SHAPE) return makeShape(v);
    if (t === PropertyValueType.TEXT_DOCUMENT) {
      var td = p.numKeys > 0 ? p.valueAtTime(comp.time, true) : p.value;
      if (typeof v === 'string') td.text = v; else applyTextDoc(td, v, []);
      return td;
    }
    if (t === PropertyValueType.OneD) {
      if (v instanceof Array) v = v[0];
      if (typeof v === 'boolean') v = v ? 1 : 0;
      if (typeof v !== 'number') fail('"' + p.name + '" needs a number.');
      return v;
    }
    n = dims(p);
    if (typeof v === 'number') { arr = []; for (i = 0; i < n; i++) arr.push(v); return arr; }   // e.g. scale: 50
    if (!(v instanceof Array)) fail('"' + p.name + '" needs an array of ' + n + ' numbers.');
    if (v.length > n) return v.slice(0, n);
    if (v.length < n) {
      var cur = p.value;
      arr = v.slice(0);
      for (i = v.length; i < n; i++) arr.push(cur instanceof Array ? cur[i] : 0);
      return arr;
    }
    return v;
  }
  function setVal(p, v, comp, time) {
    var val = toValue(p, v, comp);
    if (p.numKeys > 0) p.setValueAtTime(time !== undefined && time !== null ? time : comp.time, val);
    else p.setValue(val);
  }
  function tprop(layer, key) { return resolveProp(layer, key); }

  // ------------------------------------------------------------------ text
  function justify(j) {
    var m = {
      left: ParagraphJustification.LEFT_JUSTIFY,
      center: ParagraphJustification.CENTER_JUSTIFY,
      right: ParagraphJustification.RIGHT_JUSTIFY,
      full: ParagraphJustification.FULL_JUSTIFY_LASTLINE_LEFT
    };
    if (!m[j]) fail('justification must be left, center, right or full.');
    return m[j];
  }
  function justName(j) {
    if (j === ParagraphJustification.CENTER_JUSTIFY) return 'center';
    if (j === ParagraphJustification.RIGHT_JUSTIFY) return 'right';
    if (j === ParagraphJustification.LEFT_JUSTIFY) return 'left';
    return 'full';
  }
  // In a right-to-left paragraph After Effects reads left/right as start/end, so the sides swap.
  function isRTL(td) { try { return typeof ParagraphDirection !== 'undefined' && td.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT; } catch (e) { return false; } }
  function swapSide(j) { return { left: 'right', right: 'left' }[j] || j; }
  /** Align by what the viewer sees, whatever the paragraph direction. */
  function align(td, side, arabic) {
    if (arabic) setRTL(td, []);
    td.justification = justify(isRTL(td) ? swapSide(side) : side);
  }
  function setRTL(td, warn) {
    try {
      if (typeof ParagraphDirection !== 'undefined' && ParagraphDirection.DIRECTION_RIGHT_TO_LEFT !== undefined) {
        td.direction = ParagraphDirection.DIRECTION_RIGHT_TO_LEFT;
      }
    } catch (e) {}
    try {
      if (typeof ComposerEngine !== 'undefined' && ComposerEngine.UNIVERSAL_TYPE_ENGINE !== undefined) {
        td.composerEngine = ComposerEngine.UNIVERSAL_TYPE_ENGINE;
      }
    } catch (e2) {
      warn.push('Arabic text: if letters look disconnected, switch Preferences > Type > Text Engine to "South Asian and Middle Eastern".');
    }
  }
  function applyTextDoc(td, a, warn) {
    function tryset(label, fn) { try { fn(); } catch (e) { warn.push('Could not set ' + label + ': ' + e.message); } }
    if (has(a, 'text')) td.text = String(a.text);
    if (has(a, 'font')) tryset('font', function () { td.font = String(a.font); });
    if (has(a, 'fontSize')) tryset('fontSize', function () { td.fontSize = a.fontSize; });
    if (has(a, 'color')) tryset('color', function () { td.applyFill = true; td.fillColor = color(a.color); });
    if (has(a, 'strokeColor')) tryset('strokeColor', function () { td.applyStroke = true; td.strokeColor = color(a.strokeColor); });
    if (has(a, 'strokeWidth')) tryset('strokeWidth', function () { td.applyStroke = a.strokeWidth > 0; td.strokeWidth = a.strokeWidth; td.strokeOverFill = false; });
    if (has(a, 'tracking')) tryset('tracking', function () { td.tracking = a.tracking; });
    if (has(a, 'leading')) tryset('leading', function () { td.autoLeading = false; td.leading = a.leading; });
    if (has(a, 'allCaps')) tryset('allCaps', function () { td.allCaps = !!a.allCaps; });
    if (has(a, 'fauxBold')) tryset('fauxBold', function () { td.fauxBold = !!a.fauxBold; });
    if (has(a, 'fauxItalic')) tryset('fauxItalic', function () { td.fauxItalic = !!a.fauxItalic; });
    var rtl = has(a, 'direction') ? a.direction === 'rtl' : hasArabic(td.text);
    var side = has(a, 'justification') ? a.justification : null;
    if (rtl) setRTL(td, warn);
    if (side) tryset('justification', function () { td.justification = justify(isRTL(td) ? swapSide(side) : side); });
  }
  function checkFont(prop, wanted, warn) {
    if (!wanted) return;
    var got = prop.value.font;
    if (got !== wanted) warn.push('Font "' + wanted + '" is not installed; After Effects used "' + got + '". Use find_fonts for exact PostScript names.');
  }
  function centerAnchor(layer, comp) {
    var r = layer.sourceRectAtTime(comp.time, false);
    var ap = layer.property('ADBE Transform Group').property('ADBE Anchor Point');
    var cur = ap.value;
    var v = [r.left + r.width / 2, r.top + r.height / 2];
    if (cur.length > 2) v.push(cur[2]);
    if (ap.numKeys > 0) ap.setValueAtTime(comp.time, v); else ap.setValue(v);
  }

  // ------------------------------------------------------------------ enums
  function blend(name) {
    var k = String(name).replace(/([a-z])([A-Z])/g, '$1_$2').replace(/[\s\-]+/g, '_').toUpperCase();
    if (BlendingMode[k] === undefined) fail('Unknown blend mode "' + name + '". Examples: normal, add, screen, multiply, overlay, soft-light, color-dodge.');
    return BlendingMode[k];
  }
  function matteType(name) {
    var m = {
      alpha: TrackMatteType.ALPHA, alphainverted: TrackMatteType.ALPHA_INVERTED,
      luma: TrackMatteType.LUMA, lumainverted: TrackMatteType.LUMA_INVERTED, none: TrackMatteType.NO_TRACK_MATTE
    };
    var k = String(name || 'alpha').replace(/[\s_\-]/g, '').toLowerCase();
    if (m[k] === undefined) fail('Track matte type must be alpha, alphaInverted, luma, lumaInverted or none.');
    return m[k];
  }
  function maskMode(name) {
    var m = {
      add: MaskMode.ADD, subtract: MaskMode.SUBTRACT, intersect: MaskMode.INTERSECT, lighten: MaskMode.LIGHTEN,
      darken: MaskMode.DARKEN, difference: MaskMode.DIFFERENCE, none: MaskMode.NONE
    };
    var k = String(name).toLowerCase();
    if (m[k] === undefined) fail('Mask mode must be add, subtract, intersect, lighten, darken, difference or none.');
    return m[k];
  }

  // ------------------------------------------------------------------ shared output
  function compOut(c) {
    return { id: c.id, name: c.name, width: c.width, height: c.height, duration: round(c.duration), frameRate: round(c.frameRate), pixelAspect: c.pixelAspect };
  }
  function layerOut(layer, comp, warn) {
    track(layer);
    var o = { comp: comp.name, layer: layer.index, name: layer.name, type: layerType(layer) };
    if (warn && warn.length) o.warnings = warn;
    return o;
  }
  function layerSummary(l) {
    var s = { index: l.index, name: l.name, type: layerType(l), inPoint: round(l.inPoint), outPoint: round(l.outPoint) };
    if (l.startTime !== 0) s.startTime = round(l.startTime);
    if (l.parent) s.parent = l.parent.index;
    if (!l.enabled) s.enabled = false;
    try { if (l.threeDLayer) s.threeD = true; } catch (e) {}
    try { if (l.hasTrackMatte) s.trackMatte = true; } catch (e2) {}
    try { if (l.source && !l.nullLayer && !l.adjustmentLayer) s.source = l.source.name; } catch (e3) {}
    try {
      var fx = l.property('ADBE Effect Parade');
      if (fx && fx.numProperties) { s.effects = []; for (var i = 1; i <= fx.numProperties; i++) s.effects.push(fx.property(i).name); }
    } catch (e4) {}
    if (l instanceof TextLayer) {
      try { s.text = String(l.property('ADBE Text Properties').property('ADBE Text Document').value.text).substr(0, 80); } catch (e5) {}
    }
    try {
      var tg = l.property('ADBE Transform Group'), anim = [];
      for (var j = 1; j <= tg.numProperties; j++) {
        var p = tg.property(j);
        if (p.numKeys > 0 || (p.canSetExpression && p.expressionEnabled)) anim.push(p.name);
      }
      if (anim.length) s.animated = anim;
    } catch (e6) {}
    return s;
  }
  function scanAnimated(g, out, depth) {
    if (depth > 7 || out.length >= 50) return;
    for (var i = 1; i <= g.numProperties; i++) {
      var p;
      try { p = g.property(i); } catch (e) { continue; }
      if (!p) continue;
      if (p.propertyType === PropertyType.PROPERTY) {
        var expr = false;
        try { expr = p.canSetExpression && p.expressionEnabled; } catch (e2) {}
        if (p.numKeys > 0 || expr) {
          var o = { path: pathOf(p), name: p.name, keys: p.numKeys };
          if (expr) o.expression = String(p.expression).substr(0, 300);
          out.push(o);
        }
      } else {
        scanAnimated(p, out, depth + 1);
      }
    }
  }
  function paramList(fx, max) {
    var list = [];
    for (var i = 1; i <= fx.numProperties && list.length < max; i++) {
      var p = fx.property(i);
      if (p.propertyType !== PropertyType.PROPERTY) continue;
      if (p.propertyValueType === PropertyValueType.NO_VALUE) continue;
      var o = { name: p.name, matchName: p.matchName };
      try { o.value = readVal(p.value); } catch (e) {}
      list.push(o);
    }
    return list;
  }

  // ------------------------------------------------------------------ READ TOOLS
  T.get_project_info = function () {
    var p = app.project, comps = [], other = 0;
    for (var i = 1; i <= p.numItems; i++) {
      var it = p.item(i);
      if (it instanceof CompItem) {
        if (comps.length < 60) comps.push({ id: it.id, name: it.name, size: [it.width, it.height], duration: round(it.duration), fps: round(it.frameRate), layers: it.numLayers });
      } else {
        other++;
      }
    }
    var a = p.activeItem, dirty = null;
    try { dirty = p.dirty; } catch (e) {}
    return {
      aeVersion: app.version,
      projectFile: p.file ? p.file.fsName : null,
      unsavedChanges: dirty,
      itemCount: p.numItems,
      comps: comps,
      otherItems: other,
      activeComp: (a instanceof CompItem) ? { id: a.id, name: a.name, size: [a.width, a.height], fps: round(a.frameRate), duration: round(a.duration), time: round(a.time), layers: a.numLayers } : null
    };
  };

  T.list_items = function (a) {
    var type = a.type || 'all', folder = has(a, 'folder') ? getFolder(a.folder, false) : null, out = [];
    var items = allItems();
    for (var i = 0; i < items.length && out.length < 200; i++) {
      var it = items[i], ty = itemType(it);
      if (type !== 'all' && ty !== type && !(type === 'footage' && (ty === 'image' || ty === 'video' || ty === 'audio'))) continue;
      if (folder && it.parentFolder !== folder) continue;
      var o = { id: it.id, name: it.name, type: ty };
      if (it.parentFolder && it.parentFolder !== app.project.rootFolder) o.folder = it.parentFolder.name;
      if (isAVItem(it)) { o.size = [it.width, it.height]; if (it.duration) o.duration = round(it.duration); }
      try { if (it instanceof FootageItem && it.file) o.file = it.file.fsName; } catch (e) {}
      out.push(o);
    }
    return { count: out.length, items: out };
  };

  T.get_comp = function (a) {
    var c = getComp(a.comp), layers = [], markers = [];
    for (var i = 1; i <= c.numLayers && i <= 300; i++) layers.push(layerSummary(c.layer(i)));
    try {
      var mp = c.markerProperty;
      for (var k = 1; k <= mp.numKeys && k <= 100; k++) markers.push({ time: round(mp.keyTime(k)), comment: mp.keyValue(k).comment });
    } catch (e) {}
    var o = compOut(c);
    o.bgColor = roundVal(c.bgColor);
    o.time = round(c.time);
    o.workArea = [round(c.workAreaStart), round(c.workAreaDuration)];
    o.motionBlur = c.motionBlur;
    o.shutterAngle = c.shutterAngle;
    try { o.renderer = c.renderer; } catch (e2) {}
    o.numLayers = c.numLayers;
    o.layers = layers;
    if (markers.length) o.markers = markers;
    return o;
  };

  T.get_layer = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), o = layerSummary(l), i;
    var tg = l.property('ADBE Transform Group'), tr = {};
    for (i = 1; i <= tg.numProperties; i++) {
      var p = tg.property(i);
      try { if (p.enabled !== false) tr[p.name] = readVal(p.value); } catch (e) {}
    }
    o.transform = tr;
    var anim = [];
    try { scanAnimated(l, anim, 0); } catch (e2) {}
    if (anim.length) o.animated = anim;
    var fx = l.property('ADBE Effect Parade');
    if (fx && fx.numProperties) {
      o.effects = [];
      for (i = 1; i <= fx.numProperties; i++) {
        var e = fx.property(i);
        o.effects.push({ index: i, name: e.name, matchName: e.matchName, path: 'ADBE Effect Parade>' + i, enabled: e.enabled, params: paramList(e, 25) });
      }
    }
    var masks = l.property('ADBE Mask Parade');
    if (masks && masks.numProperties) {
      o.masks = [];
      for (i = 1; i <= masks.numProperties; i++) o.masks.push({ index: i, name: masks.property(i).name, inverted: masks.property(i).inverted });
    }
    if (l instanceof TextLayer) o.textDocument = readVal(l.property('ADBE Text Properties').property('ADBE Text Document').value);
    if (l instanceof ShapeLayer) {
      var root = l.property('ADBE Root Vectors Group'), groups = [];
      for (i = 1; i <= root.numProperties && i <= 40; i++) groups.push({ index: i, name: root.property(i).name, matchName: root.property(i).matchName });
      o.contents = groups;
    }
    try { o.size = [l.width, l.height]; } catch (e3) {}
    try { o.blendMode = String(l.blendingMode); o.motionBlur = l.motionBlur; } catch (e4) {}
    return o;
  };

  T.get_property = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), p = resolveProp(l, a.property);
    var t = has(a, 'time') ? a.time : c.time;
    var o = { path: pathOf(p), name: p.name, value: readVal(p.valueAtTime(t, false)), numKeys: p.numKeys, time: round(t) };
    if (p.numKeys > 0) {
      o.keys = [];
      for (var k = 1; k <= p.numKeys && k <= 80; k++) o.keys.push({ time: round(p.keyTime(k)), value: readVal(p.keyValue(k)) });
    }
    try {
      if (p.canSetExpression && p.expression) { o.expression = p.expression; o.expressionEnabled = p.expressionEnabled; o.expressionError = p.expressionError || null; }
    } catch (e) {}
    return o;
  };

  T.list_properties = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), g = l, i;
    if (has(a, 'property') && a.property !== '') {
      var segs = String(a.property).split('>');
      for (i = 0; i < segs.length; i++) {
        var s = trim(segs[i]), next = null;
        if (/^\d+$/.test(s)) s = parseInt(s, 10);
        try { next = g.property(s); } catch (e) { next = null; }
        if (!next) fail('"' + s + '" not found. Available: ' + childNames(g));
        g = next;
      }
    }
    if (g.propertyType === PropertyType.PROPERTY) return T.get_property({ comp: c.name, layer: l.index, property: a.property });
    var out = [];
    for (i = 1; i <= g.numProperties && out.length < 100; i++) {
      var p = g.property(i), o = { index: i, name: p.name, matchName: p.matchName };
      if (p.propertyType === PropertyType.PROPERTY) {
        try { if (p.propertyValueType !== PropertyValueType.NO_VALUE) o.value = readVal(p.value); } catch (e2) {}
        if (p.numKeys > 0) o.keys = p.numKeys;
        try { if (p.canSetExpression && p.expressionEnabled) o.expression = true; } catch (e3) {}
      } else {
        o.group = true;
        o.children = p.numProperties;
      }
      out.push(o);
    }
    return { path: g === l ? '' : pathOf(g), name: g.name, children: out };
  };

  T.find_effects = function (a) {
    var q = String(a.query || '').toLowerCase(), cat = a.category ? String(a.category).toLowerCase() : null;
    var e = app.effects, out = [];
    for (var i = 0; i < e.length && out.length < 40; i++) {
      var dn = e[i].displayName, mn = e[i].matchName, ct = e[i].category;
      if (!dn) continue;
      if (cat && String(ct).toLowerCase().indexOf(cat) < 0) continue;
      if (q && dn.toLowerCase().indexOf(q) < 0 && mn.toLowerCase().indexOf(q) < 0) continue;
      out.push({ displayName: dn, matchName: mn, category: ct });
    }
    return { count: out.length, effects: out };
  };

  T.find_fonts = function (a) {
    if (!app.fonts || !app.fonts.allFonts) fail('Font listing needs After Effects 2024 or newer. Ask the user for the exact PostScript font name.');
    var q = String(a.query || '').toLowerCase(), out = [], all = app.fonts.allFonts;
    for (var i = 0; i < all.length && out.length < 50; i++) {
      var fam = all[i] instanceof Array ? all[i] : [all[i]];
      for (var j = 0; j < fam.length && out.length < 50; j++) {
        var f = fam[j], ps = f.postScriptName, family = f.familyName, style = f.styleName;
        var hay = (ps + ' ' + family).toLowerCase();
        if (q && hay.indexOf(q) < 0) continue;
        out.push({ postScriptName: ps, family: family, style: style });
      }
    }
    return { count: out.length, fonts: out, note: 'Pass postScriptName as "font".' };
  };

  T.render_frame = function (a) {
    var c = getComp(a.comp);
    var t = has(a, 'time') ? a.time : c.time;
    var dir = new Folder(Folder.temp.fsName + '/motion-agent');
    if (!dir.exists) dir.create();
    var f = new File(dir.fsName + '/frame_' + c.id + '_' + new Date().getTime() + '.png');
    c.saveFrameToPng(t, f);
    return { path: f.fsName, comp: c.name, time: round(t), width: c.width, height: c.height };
  };

  // ------------------------------------------------------------------ COMPS, ITEMS
  T.create_comp = function (a) {
    var w = Math.round(a.width || 1920), h = Math.round(a.height || 1080);
    var c = app.project.items.addComp(a.name || 'Comp 1', w, h, a.pixelAspect || 1, a.duration || 10, a.frameRate || 30);
    if (has(a, 'bgColor')) c.bgColor = color(a.bgColor);
    if (has(a, 'folder')) c.parentFolder = getFolder(a.folder, true);
    if (has(a, 'motionBlur')) c.motionBlur = !!a.motionBlur;
    if (a.open !== false) { try { c.openInViewer(); } catch (e) {} }
    lastCompId = c.id;
    trackComp(c);
    return compOut(c);
  };

  // AE's legacy internal name for Classic 3D contains the word "Advanced".
  var RENDERERS = { classic3d: 'ADBE Advanced 3d', advanced3d: 'ADBE Calder', cinema4d: 'ADBE Ernst' };
  T.set_comp = function (a) {
    var c = getComp(a.comp);
    if (has(a, 'name')) c.name = a.name;
    if (has(a, 'width')) c.width = Math.round(a.width);
    if (has(a, 'height')) c.height = Math.round(a.height);
    if (has(a, 'pixelAspect')) c.pixelAspect = a.pixelAspect;
    if (has(a, 'duration')) c.duration = a.duration;
    if (has(a, 'frameRate')) c.frameRate = a.frameRate;
    if (has(a, 'bgColor')) c.bgColor = color(a.bgColor);
    if (has(a, 'motionBlur')) c.motionBlur = !!a.motionBlur;
    if (has(a, 'shutterAngle')) c.shutterAngle = a.shutterAngle;
    if (has(a, 'shutterPhase')) c.shutterPhase = a.shutterPhase;
    if (has(a, 'workAreaStart')) c.workAreaStart = a.workAreaStart;
    if (has(a, 'workAreaDuration')) c.workAreaDuration = a.workAreaDuration;
    if (has(a, 'time')) c.time = a.time;
    if (has(a, 'renderer')) {
      var r = RENDERERS[String(a.renderer).toLowerCase()] || a.renderer;
      if (!inList(c.renderers, r)) fail('Renderer "' + a.renderer + '" is not available. Available: ' + c.renderers.join(', '));
      c.renderer = r;
    }
    lastCompId = c.id;
    var o = compOut(c);
    o.motionBlur = c.motionBlur;
    o.renderer = c.renderer;
    o.bgColor = roundVal(c.bgColor);
    return o;
  };

  T.open_comp = function (a) {
    var c = getComp(a.comp);
    c.openInViewer();
    if (has(a, 'time')) c.time = a.time;
    lastCompId = c.id;
    return compOut(c);
  };

  T.create_folder = function (a) {
    if (!a.name) fail('Pass "name".');
    var f = app.project.items.addFolder(a.name);
    if (has(a, 'parent')) f.parentFolder = getFolder(a.parent, true);
    return { id: f.id, name: f.name };
  };

  function footageOut(item) {
    var o = { id: item.id, name: item.name, type: itemType(item) };
    if (isAVItem(item)) { o.size = [item.width, item.height]; o.duration = round(item.duration); o.frameRate = round(item.frameRate); }
    return o;
  }
  T.import_file = function (a) {
    var paths = a.paths || (a.path ? [a.path] : null);
    if (!paths || !paths.length) fail('Pass "path" or "paths".');
    var out = [], target = has(a, 'addToComp') ? getComp(a.addToComp) : null;
    for (var i = 0; i < paths.length; i++) {
      var f = new File(paths[i]);
      if (!f.exists) fail('File not found: ' + paths[i]);
      var io = new ImportOptions(f);
      if (a.sequence) io.sequence = true;
      if (a.importAs === 'comp' && io.canImportAs(ImportAsType.COMP)) io.importAs = ImportAsType.COMP;
      if (a.importAs === 'compCroppedLayers' && io.canImportAs(ImportAsType.COMP_CROPPED_LAYERS)) io.importAs = ImportAsType.COMP_CROPPED_LAYERS;
      var item = app.project.importFile(io);
      if (has(a, 'name') && paths.length === 1) item.name = a.name;
      if (has(a, 'folder')) item.parentFolder = getFolder(a.folder, true);
      var o = footageOut(item);
      if (target) {
        var l = target.layers.add(item);
        track(l);
        o.layer = l.index;
        o.comp = target.name;
      }
      out.push(o);
    }
    return out.length === 1 ? out[0] : { items: out };
  };

  // ------------------------------------------------------------------ LAYERS
  function common(layer, comp, a, defaultCenter) {
    if (has(a, 'name')) layer.name = String(a.name);
    if (has(a, 'threeD')) { try { layer.threeDLayer = !!a.threeD; } catch (e) {} }
    if (has(a, 'position')) setVal(tprop(layer, 'position'), a.position, comp);
    else if (defaultCenter) setVal(tprop(layer, 'position'), [comp.width / 2, comp.height / 2], comp);
    if (has(a, 'startTime')) layer.startTime = a.startTime;
    if (has(a, 'inPoint')) layer.inPoint = a.inPoint;
    if (has(a, 'outPoint')) layer.outPoint = a.outPoint;
    if (has(a, 'duration')) layer.outPoint = layer.inPoint + a.duration;
    if (has(a, 'parent')) layer.parent = getLayer(comp, a.parent);
    if (has(a, 'label')) layer.label = a.label;
    if (has(a, 'blendMode')) layer.blendingMode = blend(a.blendMode);
    if (has(a, 'opacity')) setVal(tprop(layer, 'opacity'), a.opacity, comp);
    if (has(a, 'scale')) setVal(tprop(layer, 'scale'), a.scale, comp);
    if (has(a, 'rotation')) setVal(tprop(layer, 'rotation'), a.rotation, comp);
  }

  T.add_solid = function (a) {
    var c = getComp(a.comp);
    var l = c.layers.addSolid(color(a.color || [0.5, 0.5, 0.5]), a.name || 'Solid', Math.round(a.width || c.width), Math.round(a.height || c.height), c.pixelAspect, c.duration);
    common(l, c, a, false);
    return layerOut(l, c);
  };

  T.add_null = function (a) {
    var c = getComp(a.comp);
    var l = c.layers.addNull(c.duration);
    if (!has(a, 'name')) l.name = 'Null';
    common(l, c, a, false);
    return layerOut(l, c);
  };

  T.add_adjustment = function (a) {
    var c = getComp(a.comp);
    var l = c.layers.addSolid([1, 1, 1], a.name || 'Adjustment Layer', c.width, c.height, c.pixelAspect, c.duration);
    l.adjustmentLayer = true;
    common(l, c, a, false);
    return layerOut(l, c);
  };

  T.add_item_layer = function (a) {
    var c = getComp(a.comp);
    var item = findItem(a.item, isAVItem);
    if (!item) fail('Item not found: ' + a.item + '. Use list_items.');
    if (item === c) fail('A comp cannot contain itself.');
    var l = c.layers.add(item);
    common(l, c, a, false);
    return layerOut(l, c);
  };

  T.add_text = function (a) {
    var c = getComp(a.comp), warn = [];
    if (!has(a, 'text')) fail('Pass "text".');
    var l = (a.box instanceof Array) ? c.layers.addBoxText([a.box[0], a.box[1]], String(a.text)) : c.layers.addText(String(a.text));
    var prop = l.property('ADBE Text Properties').property('ADBE Text Document');
    var td = prop.value;
    if (!has(a, 'justification') && !(a.box instanceof Array)) a.justification = 'center';
    applyTextDoc(td, a, warn);
    prop.setValue(td);
    checkFont(prop, a.font, warn);
    if (a.anchorCenter !== false) centerAnchor(l, c);
    if (!has(a, 'name')) l.name = String(a.text).replace(/[\r\n]+/g, ' ').substr(0, 40);
    common(l, c, a, true);
    return layerOut(l, c, warn);
  };

  T.set_text = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), warn = [];
    if (!(l instanceof TextLayer)) fail('"' + l.name + '" is not a text layer.');
    var prop = l.property('ADBE Text Properties').property('ADBE Text Document');
    var t = has(a, 'time') ? a.time : c.time;
    var td = prop.numKeys > 0 ? prop.valueAtTime(t, true) : prop.value;
    applyTextDoc(td, a, warn);
    if (prop.numKeys > 0) prop.setValueAtTime(t, td); else prop.setValue(td);
    checkFont(prop, a.font, warn);
    if (a.anchorCenter) centerAnchor(l, c);
    var o = layerOut(l, c, warn);
    o.textDocument = readVal(prop.value);
    return o;
  };

  T.add_shape = function (a) {
    var c = getComp(a.comp), l, warn = [];
    var type = a.shape || 'rect';
    if (has(a, 'layer')) {
      l = getLayer(c, a.layer);
      if (!(l instanceof ShapeLayer)) fail('"' + l.name + '" is not a shape layer.');
    } else {
      l = c.layers.addShape();
      l.name = a.name || (type.charAt(0).toUpperCase() + type.substr(1));
    }
    var gi = l.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group').propertyIndex;
    // Adding a property invalidates earlier references in ExtendScript, so every access walks down again.
    function G() { return l.property('ADBE Root Vectors Group').property(gi); }
    function V() { return G().property('ADBE Vectors Group'); }
    function add(match) { return V().addProperty(match).propertyIndex; }
    var si;
    if (type === 'rect') {
      si = add('ADBE Vector Shape - Rect');
      V().property(si).property('ADBE Vector Rect Size').setValue(a.size || [400, 400]);
      if (has(a, 'roundness')) V().property(si).property('ADBE Vector Rect Roundness').setValue(a.roundness);
    } else if (type === 'ellipse') {
      si = add('ADBE Vector Shape - Ellipse');
      V().property(si).property('ADBE Vector Ellipse Size').setValue(a.size || [400, 400]);
    } else if (type === 'polygon' || type === 'star') {
      si = add('ADBE Vector Shape - Star');
      V().property(si).property('ADBE Vector Star Type').setValue(type === 'star' ? 1 : 2);
      V().property(si).property('ADBE Vector Star Points').setValue(a.points || (type === 'star' ? 5 : 6));
      V().property(si).property('ADBE Vector Star Outer Radius').setValue(a.outerRadius || 200);
      if (type === 'star') V().property(si).property('ADBE Vector Star Inner Radius').setValue(a.innerRadius || (a.outerRadius || 200) / 2);
      if (has(a, 'roundness')) V().property(si).property('ADBE Vector Star Outer Roundess').setValue(a.roundness);
    } else if (type === 'path') {
      si = add('ADBE Vector Shape - Group');
      V().property(si).property('ADBE Vector Shape').setValue(makeShape({ vertices: a.vertices, inTangents: a.inTangents, outTangents: a.outTangents, closed: a.closed }));
    } else {
      fail('shape must be rect, ellipse, polygon, star or path.');
    }
    if (a.trim) {
      var ti = add('ADBE Vector Filter - Trim');
      if (has(a.trim, 'start')) V().property(ti).property('ADBE Vector Trim Start').setValue(a.trim.start);
      if (has(a.trim, 'end')) V().property(ti).property('ADBE Vector Trim End').setValue(a.trim.end);
      if (has(a.trim, 'offset')) V().property(ti).property('ADBE Vector Trim Offset').setValue(a.trim.offset);
    }
    var stroke = a.stroke;
    if (stroke) {
      var sti = add('ADBE Vector Graphic - Stroke');
      V().property(sti).property('ADBE Vector Stroke Color').setValue(color(stroke.color || [1, 1, 1], true));
      V().property(sti).property('ADBE Vector Stroke Width').setValue(has(stroke, 'width') ? stroke.width : 4);
      if (stroke.cap) V().property(sti).property('ADBE Vector Stroke Line Cap').setValue({ butt: 1, round: 2, projecting: 3 }[stroke.cap] || 1);
    }
    var fill = a.fill === undefined ? (stroke ? null : [1, 1, 1]) : a.fill;
    if (fill) {
      var fi = add('ADBE Vector Graphic - Fill');
      V().property(fi).property('ADBE Vector Fill Color').setValue(color(fill, true));
    }
    if (has(a, 'groupName')) G().name = a.groupName;
    else if (has(a, 'name') && has(a, 'layer')) G().name = a.name;
    if (has(a, 'offset')) G().property('ADBE Vector Transform Group').property('ADBE Vector Position').setValue(a.offset);
    if (!has(a, 'layer')) common(l, c, a, true);
    var o = layerOut(l, c, warn);
    o.group = gi;
    o.groupPath = 'ADBE Root Vectors Group>' + gi;
    return o;
  };

  T.add_camera = function (a) {
    var c = getComp(a.comp);
    var l = c.layers.addCamera(a.name || 'Camera', [c.width / 2, c.height / 2]);
    if (a.oneNode) l.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
    var opt = function (m) { return l.property('ADBE Camera Options Group').property(m); };
    if (has(a, 'zoom')) opt('ADBE Camera Zoom').setValue(a.zoom);
    if (has(a, 'depthOfField')) opt('ADBE Camera Depth of Field').setValue(a.depthOfField ? 1 : 0);
    if (has(a, 'focusDistance')) opt('ADBE Camera Focus Distance').setValue(a.focusDistance);
    if (has(a, 'aperture')) opt('ADBE Camera Aperture').setValue(a.aperture);
    if (has(a, 'blurLevel')) opt('ADBE Camera Blur Level').setValue(a.blurLevel);
    if (has(a, 'pointOfInterest') && !a.oneNode) setVal(tprop(l, 'pointOfInterest'), a.pointOfInterest, c);
    var rest = {};
    for (var k in a) if (a.hasOwnProperty(k) && k !== 'name') rest[k] = a[k];
    common(l, c, rest, false);
    var o = layerOut(l, c);
    o.zoom = round(opt('ADBE Camera Zoom').value);
    return o;
  };

  T.add_light = function (a) {
    var c = getComp(a.comp);
    var l = c.layers.addLight(a.name || 'Light', [c.width / 2, c.height / 2]);
    var types = { parallel: LightType.PARALLEL, spot: LightType.SPOT, point: LightType.POINT, ambient: LightType.AMBIENT };
    if (has(a, 'lightType')) { if (types[a.lightType] === undefined) fail('lightType must be parallel, spot, point or ambient.'); l.lightType = types[a.lightType]; }
    var opt = function (m) { return l.property('ADBE Light Options Group').property(m); };
    if (has(a, 'color')) opt('ADBE Light Color').setValue(color(a.color));
    if (has(a, 'intensity')) opt('ADBE Light Intensity').setValue(a.intensity);
    if (has(a, 'coneAngle')) opt('ADBE Light Cone Angle').setValue(a.coneAngle);
    if (has(a, 'coneFeather')) opt('ADBE Light Cone Feather 2').setValue(a.coneFeather);
    if (has(a, 'castsShadows')) opt('ADBE Light Casts Shadows').setValue(a.castsShadows ? 1 : 0);
    if (has(a, 'pointOfInterest')) setVal(tprop(l, 'pointOfInterest'), a.pointOfInterest, c);
    var rest = {};
    for (var k in a) if (a.hasOwnProperty(k) && k !== 'name' && k !== 'color') rest[k] = a[k];
    common(l, c, rest, false);
    return layerOut(l, c);
  };

  T.set_layer = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer);
    if (has(a, 'name')) l.name = String(a.name);
    if (a.hasOwnProperty('parent')) l.parent = (a.parent === null || a.parent === '' || a.parent === 0) ? null : getLayer(c, a.parent);
    if (has(a, 'threeD')) l.threeDLayer = !!a.threeD;
    if (has(a, 'startTime')) l.startTime = a.startTime;
    if (has(a, 'inPoint')) l.inPoint = a.inPoint;
    if (has(a, 'outPoint')) l.outPoint = a.outPoint;
    if (has(a, 'duration')) l.outPoint = l.inPoint + a.duration;
    if (has(a, 'stretch')) l.stretch = a.stretch;
    if (has(a, 'enabled')) l.enabled = !!a.enabled;
    if (has(a, 'solo')) l.solo = !!a.solo;
    if (has(a, 'shy')) l.shy = !!a.shy;
    if (has(a, 'locked')) l.locked = !!a.locked;
    if (has(a, 'label')) l.label = a.label;
    if (has(a, 'motionBlur')) l.motionBlur = !!a.motionBlur;
    if (has(a, 'adjustmentLayer')) l.adjustmentLayer = !!a.adjustmentLayer;
    if (has(a, 'collapseTransformation')) l.collapseTransformation = !!a.collapseTransformation;
    if (has(a, 'blendMode')) l.blendingMode = blend(a.blendMode);
    if (has(a, 'autoOrient')) {
      var ao = { none: AutoOrientType.NO_AUTO_ORIENT, path: AutoOrientType.ALONG_PATH, camera: AutoOrientType.CAMERA_OR_POINT_OF_INTEREST };
      if (ao[a.autoOrient] === undefined) fail('autoOrient must be none, path or camera.');
      l.autoOrient = ao[a.autoOrient];
    }
    if (has(a, 'trackMatte')) {
      var tm = a.trackMatte, type = matteType(tm.type);
      if (!has(tm, 'layer') || type === TrackMatteType.NO_TRACK_MATTE) {
        if (aeMajor() >= 23 && l.removeTrackMatte) l.removeTrackMatte(); else l.trackMatteType = TrackMatteType.NO_TRACK_MATTE;
      } else {
        var ml = getLayer(c, tm.layer);
        if (aeMajor() >= 23 && l.setTrackMatte) {
          l.setTrackMatte(ml, type);
        } else {
          ml.moveBefore(l);
          l.trackMatteType = type;
        }
      }
    }
    if (has(a, 'moveTo')) {
      var m = a.moveTo;
      if (m === 'top') l.moveToBeginning();
      else if (m === 'bottom') l.moveToEnd();
      else if (has(m, 'before')) l.moveBefore(getLayer(c, m.before));
      else if (has(m, 'after')) l.moveAfter(getLayer(c, m.after));
      else fail('moveTo must be "top", "bottom", {"before": layer} or {"after": layer}.');
    }
    return layerSummary(l);
  };

  var TRANSFORM_KEYS = ['anchorPoint', 'position', 'scale', 'rotation', 'opacity', 'orientation', 'xRotation', 'yRotation', 'zRotation', 'pointOfInterest'];
  T.set_transform = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), done = {};
    for (var i = 0; i < TRANSFORM_KEYS.length; i++) {
      var k = TRANSFORM_KEYS[i];
      if (!has(a, k)) continue;
      if (k === 'position') {
        var pos = tprop(l, 'position');
        if (pos.dimensionsSeparated) {
          var v = a.position;
          setVal(tprop(l, 'positionX'), v[0], c, a.time);
          setVal(tprop(l, 'positionY'), v[1], c, a.time);
          if (v.length > 2 && l.threeDLayer) setVal(tprop(l, 'positionZ'), v[2], c, a.time);
          done.position = v;
          continue;
        }
      }
      var p = tprop(l, k);
      setVal(p, a[k], c, a.time);
      done[k] = readVal(p.valueAtTime(has(a, 'time') ? a.time : c.time, false));
    }
    return { comp: c.name, layer: l.index, name: l.name, set: done };
  };

  T.set_property = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), p = resolveProp(l, a.property);
    if (!has(a, 'value')) fail('Pass "value".');
    setVal(p, a.value, c, a.time);
    return { path: pathOf(p), name: p.name, value: readVal(p.valueAtTime(has(a, 'time') ? a.time : c.time, false)) };
  };

  // Ease presets in CSS terms. in/out are AE influences (%) for the incoming and outgoing side of every key; 0 means linear.
  var EASES = {
    'linear': { inf: 0, outf: 0 },
    'easy-ease': { inf: 33.333, outf: 33.333 },
    'ease-out': { inf: 75, outf: 0 },
    'ease-in': { inf: 0, outf: 75 },
    'ease-in-out': { inf: 75, outf: 75 },
    'hold': { hold: true }
  };
  function easeArr(p, speed, influence) {
    var n = dims(p);
    if (p.isSpatial) n = 1;
    var out = [];
    for (var i = 0; i < n; i++) out.push(new KeyframeEase(speed, influence));
    return out;
  }
  function setEase(p, k, inf, outf) {
    var inE = inf > 0 ? easeArr(p, 0, Math.min(100, Math.max(0.1, inf))) : p.keyInTemporalEase(k);
    var outE = outf > 0 ? easeArr(p, 0, Math.min(100, Math.max(0.1, outf))) : p.keyOutTemporalEase(k);
    try {
      p.setTemporalEaseAtKey(k, inE, outE);
    } catch (e) {
      // Some property types want a different number of ease objects: try the other counts.
      var ok = false;
      for (var n = 1; n <= 3 && !ok; n++) {
        try {
          var a1 = [], a2 = [];
          for (var i = 0; i < n; i++) { a1.push(new KeyframeEase(0, inf > 0 ? inf : 16.67)); a2.push(new KeyframeEase(0, outf > 0 ? outf : 16.67)); }
          p.setTemporalEaseAtKey(k, a1, a2);
          ok = true;
        } catch (e2) {}
      }
    }
    var I = KeyframeInterpolationType;
    p.setInterpolationTypeAtKey(k, inf > 0 ? I.BEZIER : I.LINEAR, outf > 0 ? I.BEZIER : I.LINEAR);
  }
  T.set_keyframes = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), p = resolveProp(l, a.property), i, k;
    if (!(a.keys instanceof Array) || !a.keys.length) fail('Pass "keys": [{"time": 0, "value": ...}, ...].');
    if (!p.canVaryOverTime) fail('"' + p.name + '" cannot be animated.');
    if (p.dimensionsSeparated) fail('Position has separate dimensions on this layer: animate positionX / positionY instead.');
    if (a.clear) while (p.numKeys > 0) p.removeKey(1);
    var preset = EASES[a.ease || 'easy-ease'];
    if (!preset) fail('ease must be one of: linear, easy-ease, ease-out, ease-in, ease-in-out, hold.');
    for (i = 0; i < a.keys.length; i++) {
      var key = a.keys[i];
      if (!has(key, 'time') || !has(key, 'value')) fail('Every key needs "time" and "value".');
      p.setValueAtTime(key.time, toValue(p, key.value, c));
    }
    var I = KeyframeInterpolationType;
    for (i = 0; i < a.keys.length; i++) {
      var kk = a.keys[i];
      k = p.nearestKeyIndex(kk.time);
      var hold = kk.interpolation === 'hold' || (preset.hold && kk.interpolation !== 'linear' && kk.interpolation !== 'bezier');
      if (hold) { p.setInterpolationTypeAtKey(k, p.keyInInterpolationType(k), I.HOLD); continue; }
      var inf = has(kk, 'easeIn') ? kk.easeIn : preset.inf;
      var outf = has(kk, 'easeOut') ? kk.easeOut : preset.outf;
      if (kk.interpolation === 'linear') { inf = 0; outf = 0; }
      if (p.propertyValueType === PropertyValueType.TEXT_DOCUMENT || p.propertyValueType === PropertyValueType.LAYER_INDEX) continue;
      setEase(p, k, inf, outf);
      if (p.isSpatial && a.spatial === 'linear') {
        try {
          var z = p.value.length === 2 ? [0, 0] : [0, 0, 0];
          p.setSpatialAutoBezierAtKey(k, false);
          p.setSpatialContinuousAtKey(k, false);
          p.setSpatialTangentsAtKey(k, z, z);
        } catch (e) {}
      }
    }
    var out = [];
    for (k = 1; k <= p.numKeys && k <= 60; k++) out.push({ time: round(p.keyTime(k)), value: readVal(p.keyValue(k)) });
    return { comp: c.name, layer: l.index, path: pathOf(p), name: p.name, numKeys: p.numKeys, keys: out };
  };

  T.set_expression = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), p = resolveProp(l, a.property);
    if (!p.canSetExpression) fail('"' + p.name + '" cannot take an expression.');
    p.expression = a.expression || '';
    if (has(a, 'enabled')) p.expressionEnabled = !!a.enabled;
    var err = null, val = null;
    try { val = readVal(p.valueAtTime(c.time, false)); err = p.expressionError || null; } catch (e) { err = e.message; }
    return { path: pathOf(p), name: p.name, expressionEnabled: p.expressionEnabled, error: err, valueNow: val };
  };

  function effectMatch(key) {
    var e = app.effects, k = String(key).toLowerCase(), i;
    for (i = 0; i < e.length; i++) if (e[i].matchName.toLowerCase() === k) return e[i].matchName;
    for (i = 0; i < e.length; i++) if (e[i].displayName && e[i].displayName.toLowerCase() === k) return e[i].matchName;
    return null;
  }
  function setParams(l, idx, params, c, warn) {
    for (var key in params) {
      if (!params.hasOwnProperty(key)) continue;
      var fx = l.property('ADBE Effect Parade').property(idx), p = null;
      try { p = fx.property(key); } catch (e) { p = null; }
      if (!p) { warn.push('Effect "' + fx.name + '" has no parameter "' + key + '". Parameters: ' + childNames(fx)); continue; }
      try { setVal(p, params[key], c); } catch (e2) { warn.push('"' + key + '": ' + e2.message); }
    }
  }
  T.add_effect = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer), warn = [];
    var parade = l.property('ADBE Effect Parade');
    if (!parade) fail('"' + l.name + '" cannot take effects (cameras and lights cannot).');
    var match = effectMatch(a.effect);
    if (!match) fail('Effect "' + a.effect + '" not found. Use find_effects to get its match name.');
    if (!parade.canAddProperty(match)) fail('"' + a.effect + '" cannot be added to "' + l.name + '".');
    var idx = parade.addProperty(match).propertyIndex;
    if (has(a, 'name')) l.property('ADBE Effect Parade').property(idx).name = a.name;
    if (a.params) setParams(l, idx, a.params, c, warn);
    var fx = l.property('ADBE Effect Parade').property(idx);
    var o = { comp: c.name, layer: l.index, effectIndex: idx, name: fx.name, matchName: fx.matchName, path: 'ADBE Effect Parade>' + idx, params: paramList(fx, 30) };
    if (warn.length) o.warnings = warn;
    return o;
  };

  function rectShape(r) {
    var x = r[0], y = r[1], w = r[2], h = r[3];
    return makeShape({ vertices: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true });
  }
  function ellipseShape(r) {
    var rx = r[2] / 2, ry = r[3] / 2, cx = r[0] + rx, cy = r[1] + ry, k = 0.5523;
    return makeShape({
      vertices: [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]],
      inTangents: [[-k * rx, 0], [0, -k * ry], [k * rx, 0], [0, k * ry]],
      outTangents: [[k * rx, 0], [0, k * ry], [-k * rx, 0], [0, -k * ry]],
      closed: true
    });
  }
  T.add_mask = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer);
    var masks = l.property('ADBE Mask Parade');
    if (!masks) fail('"' + l.name + '" cannot take masks.');
    var mi = masks.addProperty('ADBE Mask Atom').propertyIndex;
    function M() { return l.property('ADBE Mask Parade').property(mi); }
    var w = c.width, h = c.height;
    try { w = l.width; h = l.height; } catch (e) {}
    var type = a.shape || 'rect', shape;
    if (type === 'path') shape = makeShape({ vertices: a.vertices, inTangents: a.inTangents, outTangents: a.outTangents, closed: a.closed });
    else if (type === 'ellipse') shape = ellipseShape(a.rect || [0, 0, w, h]);
    else if (type === 'rect') shape = rectShape(a.rect || [0, 0, w, h]);
    else fail('shape must be rect, ellipse or path.');
    M().property('ADBE Mask Shape').setValue(shape);
    if (has(a, 'mode')) M().maskMode = maskMode(a.mode);
    if (has(a, 'feather')) setVal(M().property('ADBE Mask Feather'), a.feather, c);
    if (has(a, 'expansion')) M().property('ADBE Mask Offset').setValue(a.expansion);
    if (has(a, 'opacity')) M().property('ADBE Mask Opacity').setValue(a.opacity);
    if (has(a, 'inverted')) M().inverted = !!a.inverted;
    if (has(a, 'name')) M().name = a.name;
    return { comp: c.name, layer: l.index, maskIndex: mi, name: M().name, shapePath: 'ADBE Mask Parade>' + mi + '>ADBE Mask Shape' };
  };

  T.precompose = function (a) {
    var c = getComp(a.comp), refs = a.layers || (has(a, 'layer') ? [a.layer] : null), idx = [], i;
    if (!refs || !refs.length) fail('Pass "layers": [names or indexes].');
    for (i = 0; i < refs.length; i++) idx.push(getLayer(c, refs[i]).index);
    idx.sort(function (x, y) { return x - y; });
    var moveAll = idx.length > 1 ? true : (a.moveAllAttributes !== false);
    var nc = c.layers.precompose(idx, a.name || 'Precomp', moveAll);
    trackComp(nc);
    var li = null;
    for (i = 1; i <= c.numLayers; i++) if (c.layer(i).source === nc) { li = i; track(c.layer(i)); break; }
    return { newComp: compOut(nc), layerInParent: li, parentComp: c.name };
  };

  T.duplicate_layer = function (a) {
    var c = getComp(a.comp), l = getLayer(c, a.layer);
    var d = l.duplicate();
    if (has(a, 'name')) d.name = a.name;
    return layerOut(d, c);
  };

  T.delete_layers = function (a) {
    var c = getComp(a.comp), refs = a.layers || (has(a, 'layer') ? [a.layer] : null), list = [], i;
    if (!refs || !refs.length) fail('Pass "layers".');
    for (i = 0; i < refs.length; i++) list.push(getLayer(c, refs[i]));
    list.sort(function (x, y) { return y.index - x.index; });
    var names = [];
    for (i = 0; i < list.length; i++) { names.push(list[i].name); list[i].remove(); }
    return { comp: c.name, deleted: names, numLayers: c.numLayers };
  };

  T.add_marker = function (a) {
    var c = getComp(a.comp), target, list = a.markers || [{ time: a.time, comment: a.comment, duration: a.duration, label: a.label }];
    target = has(a, 'layer') ? getLayer(c, a.layer).property('ADBE Marker') : c.markerProperty;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (!has(m, 'time')) fail('Every marker needs "time".');
      var mv = new MarkerValue(String(m.comment || ''));
      if (has(m, 'duration')) mv.duration = m.duration;
      if (has(m, 'label')) { try { mv.label = m.label; } catch (e) {} }
      target.setValueAtTime(m.time, mv);
    }
    return { comp: c.name, layer: has(a, 'layer') ? getLayer(c, a.layer).index : null, added: list.length, total: target.numKeys };
  };

  T.add_to_render_queue = function (a) {
    var c = getComp(a.comp);
    var rq = app.project.renderQueue.items.add(c);
    if (has(a, 'renderTemplate')) rq.applyTemplate(a.renderTemplate);
    var om = rq.outputModule(1);
    if (has(a, 'outputTemplate')) om.applyTemplate(a.outputTemplate);
    if (has(a, 'outputPath')) om.file = new File(a.outputPath);
    return { comp: c.name, queueIndex: app.project.renderQueue.numItems, output: om.file ? om.file.fsName : null, outputTemplates: om.templates, note: 'Queued, not rendered. The user starts the render.' };
  };

  T.save_project = function (a) {
    if (has(a, 'path')) app.project.save(new File(a.path));
    else if (app.project.file) app.project.save();
    else fail('The project was never saved. Pass "path" (a full .aep path).');
    return { saved: app.project.file.fsName };
  };

  T.run_script = function (a) {
    if (!a.code) fail('Pass "code".');
    var r = (function () { return eval(a.code); })();
    return { value: readVal(r) };
  };

  // ------------------------------------------------------------------ scope of a run
  // The panel opens a run with the scope the user picked. While it is open, write tools called with
  // its id may only touch what the scope allows, whatever the model asks for. The selection is captured
  // once as layer references, so clicking elsewhere in After Effects during a run changes nothing.
  var RUN = null;
  function sameLayer(a, b) {
    try { return a === b || (a.index === b.index && a.containingComp.id === b.containingComp.id); } catch (e) { return false; }
  }
  function track(layer) { if (RUN && RUN.active) RUN.layers.push(layer); }
  function trackComp(c) { if (RUN && RUN.active) RUN.comps.push(c.id); }
  function layerAllowed(l) {
    if (RUN.scope !== 'selection' || (inList(RUN.comps, l.containingComp.id) && l.containingComp.id !== RUN.home)) return true;
    for (var i = 0; i < RUN.layers.length; i++) if (sameLayer(RUN.layers[i], l)) return true;
    return false;
  }
  T.begin_run = function (a) {
    var c = app.project.activeItem, sel = [];
    var scope = a.scope || 'project';
    if (scope !== 'project' && !(c instanceof CompItem)) fail('Open a composition first, or set the scope to the entire project.');
    if (c instanceof CompItem) sel = c.selectedLayers;
    if (scope === 'selection' && !sel.length) fail('No layers are selected. Select layers, or change the scope.');
    var refs = [];
    for (var i = 0; i < sel.length; i++) refs.push(sel[i]);
    RUN = { id: String(a.id), scope: scope, home: c instanceof CompItem ? c.id : null, comps: c instanceof CompItem ? [c.id] : [], layers: refs, active: false };
    return { scope: scope, comp: c instanceof CompItem ? c.name : null, layers: refs.length };
  };
  // Layers a tool works on: the ones named, else the selection the run started with, else the current selection.
  function targets(c, a, min) {
    var out = [], i, src;
    if (has(a, 'layers') && a.layers instanceof Array) for (i = 0; i < a.layers.length; i++) out.push(getLayer(c, a.layers[i]));
    else if (has(a, 'layer')) out.push(getLayer(c, a.layer));
    else {
      src = RUN && RUN.active && RUN.home === c.id && RUN.layers.length ? RUN.layers : c.selectedLayers;
      for (i = 0; i < src.length; i++) out.push(src[i]);
    }
    min = min || 1;
    if (out.length < min) fail(min === 1 ? 'Select at least one layer first.' : 'Select at least ' + min + ' layers first.');
    for (i = 0; i < out.length; i++) if (out[i].locked) fail('"' + out[i].name + '" is locked. Unlock it first.');
    return out;
  }
  T.end_run = function () { RUN = null; return { ended: true }; };

  var FREE = { create_comp: 1, create_folder: 1, import_file: 1, save_project: 1 };
  function enforce(name, a) {
    if (!RUN || RUN.scope === 'project') return;
    if (name === 'run_script') fail('Scripts are not available in this scope because their reach cannot be limited. Use the dedicated tools, or ask the user to set the scope to the entire project.');
    var place = { selection: 'the selected layers', comp: 'the current composition' }[RUN.scope];
    if (name === 'qt_organize') fail('Out of scope: organizing the project needs the scope to be the entire project.');
    if (name === 'import_file') { if (!has(a, 'addToComp')) return; }
    else if (FREE[name]) return;
    var c = getComp(name === 'import_file' ? a.addToComp : a.comp);
    if (!inList(RUN.comps, c.id)) fail('Out of scope: the user limited this request to ' + place + '. "' + c.name + '" cannot be changed.');
    if (RUN.scope !== 'selection' || c.id !== RUN.home) return;
    if (name === 'set_comp') {
      for (var k in a) if (a.hasOwnProperty(k) && k !== 'comp' && k !== 'time') fail('Out of scope: composition settings cannot be changed while the scope is the selected layers.');
      return;
    }
    if (name === 'add_marker' && !has(a, 'layer')) fail('Out of scope: add markers to a selected layer, not to the composition.');
    var refs = has(a, 'layers') && a.layers instanceof Array ? a.layers : (has(a, 'layer') ? [a.layer] : []);
    if (a.incoming instanceof Array) refs = refs.concat(a.incoming);
    if (has(a, 'effector')) refs = refs.concat([a.effector]);
    for (var i = 0; i < refs.length; i++) {
      var l = getLayer(c, refs[i]);
      if (!layerAllowed(l)) fail('Out of scope: "' + l.name + '" was not selected. The user limited this request to the selected layers.');
    }
  }

  // ------------------------------------------------------------------ dispatcher
  function revision() { try { return app.project.revision === undefined ? null : app.project.revision; } catch (e) { return null; } }
  // Panel-only (never offered to the model). Undo runs only when nothing else changed the project
  // since the agent's last step: "expect" is the project revision the panel saw after that step.
  T.undo_steps = function (a) {
    var now = revision(), n = Math.max(1, a.count || 1);
    if (has(a, 'expect') && now !== null && now !== a.expect) return { undone: 0, blocked: true };
    for (var i = 0; i < n; i++) app.executeCommand(16);
    return { undone: n };
  };
  T.undo_last = function (a) { return T.undo_steps({ count: 1, expect: a.expect }); };
  var READ = { undo_last: 1, undo_steps: 1, begin_run: 1, end_run: 1, get_project_info: 1, list_items: 1, get_comp: 1, get_layer: 1, get_property: 1, list_properties: 1, find_effects: 1, find_fonts: 1, render_frame: 1 };

  function call(name, argsJson, runId) {
    var fn = T.hasOwnProperty(name) ? T[name] : null;
    if (!fn) return stringify({ ok: false, error: 'Unknown tool: ' + name });
    var args;
    try { args = argsJson ? parse(argsJson) : {}; } catch (e) { return stringify({ ok: false, error: 'Bad arguments: ' + e.message }); }
    if (!args || typeof args !== 'object') args = {};
    var undo = !READ[name], before = revision(), out;
    if (undo && runId !== undefined && runId !== null && runId !== '') {
      if (!RUN || RUN.id !== String(runId)) return stringify({ ok: false, error: 'This request has ended. Nothing was changed.' });
      try { enforce(name, args); } catch (scopeErr) { return stringify({ ok: false, error: scopeErr.message, scope: true }); }
      RUN.active = true;
    }
    if (undo) app.beginUndoGroup('Motion Agent: ' + name.replace(/^qt_/, '').replace(/_/g, ' '));
    try {
      out = { ok: true, result: fn(args) };
    } catch (err) {
      out = { ok: false, error: String(err.message || err) + (err.line && name !== 'run_script' && !err.plain ? ' [line ' + err.line + ']' : '') };
    } finally {
      if (undo) app.endUndoGroup();
      if (RUN) RUN.active = false;
    }
    var after = revision();
    if (undo && !out.ok && before !== null && after !== before) {
      // A tool that failed half way leaves nothing behind.
      app.executeCommand(16);
      out.rolledBack = true;
      after = revision();
    }
    out.before = before;
    out.rev = after;
    out.changed = undo && out.ok && (before === null || after !== before);
    return stringify(out);
  }

  // The other files in this folder add their tools through this.
  var internals = {
    READ: READ, SHORT: SHORT, fail: fail, has: has, trim: trim, round: round, inList: inList, hasArabic: hasArabic, color: color,
    allItems: allItems, itemType: itemType, getComp: getComp, getLayer: getLayer, getFolder: getFolder, layerType: layerType,
    resolveProp: resolveProp, dims: dims, easeArr: easeArr, readVal: readVal, layerOut: layerOut, compOut: compOut,
    centerAnchor: centerAnchor, track: track, trackComp: trackComp, targets: targets, makeShape: makeShape, setRTL: setRTL, align: align,
    rectShape: rectShape, quote: quote, revision: revision, aeMajor: aeMajor
  };
  return { version: VERSION, call: call, tools: T, internals: internals, stringify: stringify, parse: parse };
})();
