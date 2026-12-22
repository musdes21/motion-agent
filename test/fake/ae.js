// A small After Effects stand-in for unit tests: a project, comps, layers with transform properties, keyframes, undo groups
// and a project revision. It runs the real jsx files. What needs real rendering or effects is tested in After Effects (test/live).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..', '..', 'jsx');
// Scripts test values with `instanceof Array`, so the arrays they get must come from their own context.
let Inside = Array;
const clone = (v) => (Array.isArray(v) ? Inside.from(v) : v);

// Effects, shape contents and text: a tree that accepts any property and remembers values, keys and expressions. It is not undone.
function node(match, text) {
  const kids = [], named = {}; let value = 0, keys = [];
  const P = { matchName: match, name: match, enabled: true, propertyType: 6213, propertyValueType: 6417, isSpatial: false, canSetExpression: true, expression: '', expressionError: '', dimensionsSeparated: false,
    get expressionEnabled() { return P.expression !== ''; }, get numProperties() { return kids.length; }, get numKeys() { return keys.length; }, get value() { return match === 'ADBE Text Document' ? { text } : clone(value); },
    canAddProperty: () => true, addProperty(m) { const k = node(m); kids.push(k); k.propertyIndex = kids.length; return k; }, remove() {}, setValue(v) { if (v === undefined || (typeof v === 'number' && !isFinite(v))) throw new Error('Bad value for ' + match); value = clone(v); },
    property(n) { if (typeof n === 'number' && kids[n - 1]) return kids[n - 1]; const f = kids.find((k) => k.name === n || k.matchName === n); return f || named[n] || (named[n] = node(String(n), text)); },
    valueAtTime: () => clone(value), setValuesAtTimes(t, v) { keys = t.map((x, i) => ({ t: x, v: v[i] })); }, setValueAtTime(t, v) { keys.push({ t, v }); }, nearestKeyIndex: (t) => 1 + keys.findIndex((k) => k.t === t), keyTime: (i) => keys[i - 1].t, keyValue: (i) => keys[i - 1].v, removeKey(i) { keys.splice(i - 1, 1); },
    setTemporalEaseAtKey(i, a, b) { a.concat(b).forEach((e) => { if (!isFinite(e.speed) || !isFinite(e.influence)) throw new Error('Bad ease'); }); }, setInterpolationTypeAtKey() {} };
  return P;
}

function createAE() {
  let S = { items: [], active: null, next: 1 }, revision = 1, group = null; const undo = [];
  // Everything lives in plain data (S); the objects scripts see are views of it, so undo is a swap of the data.
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const touch = () => { if (group) { if (!group.saved) { group.saved = group.before; } } revision++; };
  class CompItem {} class FootageItem {} class FolderItem {} class AVLayer {} class TextLayer {} class ShapeLayer {} class CameraLayer {} class LightLayer {}
  const views = {};
  const view = (key, make) => views[key] || (views[key] = make());
  const DEF = { 'ADBE Anchor Point': [0, 0, 0], 'ADBE Position': [0, 0, 0], 'ADBE Scale': [100, 100, 100], 'ADBE Rotate Z': 0, 'ADBE Opacity': 100 };
  const NAME = { 'ADBE Anchor Point': 'Anchor Point', 'ADBE Position': 'Position', 'ADBE Scale': 'Scale', 'ADBE Rotate Z': 'Rotation', 'ADBE Opacity': 'Opacity' };
  const comp = (id) => S.items.find((i) => i.id === id);
  const layerData = (cid, uid) => { const l = comp(cid) && comp(cid).layers.find((x) => x.uid === uid); if (!l) throw new Error('Object is invalid'); return l; };

  function propView(cid, uid, match) {
    return view('p' + cid + '/' + uid + '/' + match, () => {
      const d = () => { const l = layerData(cid, uid); return l.props[match] || (l.props[match] = { value: clone(DEF[match]), keys: [], expr: '' }); };
      const at = (t) => { const p = d(), k = p.keys; if (!k.length) return clone(p.value); if (t <= k[0].t) return clone(k[0].v); for (let i = 1; i < k.length; i++) if (t <= k[i].t) { const f = (t - k[i - 1].t) / (k[i].t - k[i - 1].t); return Array.isArray(k[i].v) ? clone(k[i].v).map((v, j) => k[i - 1].v[j] + (v - k[i - 1].v[j]) * f) : k[i - 1].v + (k[i].v - k[i - 1].v) * f; } return clone(k[k.length - 1].v); };
      const P = {
        name: NAME[match], matchName: match, propertyType: 6212, canSetExpression: true, canVaryOverTime: true, isTimeVarying: false, unitsText: '', hasMin: false, hasMax: false, elided: false, enabled: true, dimensionsSeparated: false,
        propertyValueType: match === 'ADBE Position' || match === 'ADBE Anchor Point' ? 6413 : match === 'ADBE Scale' ? 6414 : 6417, isSpatial: match === 'ADBE Position' || match === 'ADBE Anchor Point',
        get numKeys() { return d().keys.length; }, get value() { return at(comp(cid).time); }, get expression() { return d().expr; }, set expression(v) { d().expr = v; touch(); }, get expressionEnabled() { return !!d().expr; }, set expressionEnabled(v) { /* follows the expression */ }, expressionError: '',
        get selectedKeys() { return []; }, get parentProperty() { return layerView(cid, uid).property('ADBE Transform Group'); }, propertyDepth: 2, propertyIndex: 1,
        setValue(v) { if (d().keys.length) throw new Error('Property has keyframes'); if (Array.isArray(DEF[match]) !== Array.isArray(v)) throw new Error('Value has the wrong type'); d().value = Array.isArray(v) && v.length === 2 ? v.concat(DEF[match][2]) : clone(v); touch(); },
        setValueAtTime(t, v) { P.addKey(t); d().keys.find((k) => Math.abs(k.t - t) < 1e-6).v = Array.isArray(v) && v.length === 2 ? v.concat(DEF[match][2]) : clone(v); touch(); },
        setValuesAtTimes(ts, vs) { for (let i = 0; i < ts.length; i++) P.setValueAtTime(ts[i], vs[i]); },
        addKey(t) { const k = d().keys; let i = k.findIndex((x) => Math.abs(x.t - t) < 1e-6); if (i < 0) { k.push({ t, v: at(t), i: 6612, o: 6612, ie: [{ speed: 0, influence: 16.7 }], oe: [{ speed: 0, influence: 16.7 }] }); k.sort((a, b) => a.t - b.t); i = k.findIndex((x) => x.t === t); touch(); } return i + 1; },
        removeKey(i) { d().keys.splice(i - 1, 1); touch(); }, keyTime: (i) => d().keys[i - 1].t, keyValue: (i) => clone(d().keys[i - 1].v), valueAtTime: (t) => at(t), nearestKeyIndex: (t) => 1 + d().keys.reduce((b, k, i, all) => (Math.abs(k.t - t) < Math.abs(all[b].t - t) ? i : b), 0),
        keyInInterpolationType: (i) => d().keys[i - 1].i, keyOutInterpolationType: (i) => d().keys[i - 1].o, setInterpolationTypeAtKey(i, a, b) { d().keys[i - 1].i = a; d().keys[i - 1].o = b === undefined ? a : b; touch(); }, isInterpolationTypeValid: () => true,
        keyInTemporalEase: (i) => d().keys[i - 1].ie, keyOutTemporalEase: (i) => d().keys[i - 1].oe, setTemporalEaseAtKey(i, a, b) { d().keys[i - 1].ie = copy(a); d().keys[i - 1].oe = copy(b || a); touch(); },
        keyTemporalContinuous: () => false, keyTemporalAutoBezier: () => false, setTemporalContinuousAtKey() {}, setTemporalAutoBezierAtKey() {}, keySpatialContinuous: () => false, keySpatialAutoBezier: () => false, setSpatialContinuousAtKey() {}, setSpatialAutoBezierAtKey() {}, keyInSpatialTangent: () => [0, 0, 0], keyOutSpatialTangent: () => [0, 0, 0], setSpatialTangentsAtKey() {}, keyRoving: () => false, setRovingAtKey() {}, keySelected: () => false,
      };
      return P;
    });
  }
  function layerView(cid, uid) {
    return view('l' + cid + '/' + uid, () => {
      const d = () => layerData(cid, uid), K = { text: TextLayer, shape: ShapeLayer, camera: CameraLayer }[d().kind] || AVLayer, L = new K();
      return build(L);
      function build(o) {
        const prop = (k) => Object.defineProperty(o, k, { get: () => d()[k], set: (v) => { d()[k] = v; touch(); }, enumerable: true });
        ['name', 'inPoint', 'outPoint', 'stretch', 'enabled', 'locked', 'selected', 'threeDLayer', 'motionBlur', 'label', 'shy', 'solo', 'comment', 'adjustmentLayer', 'guideLayer', 'nullLayer', 'hasVideo', 'hasAudio', 'width', 'height', 'blendingMode'].forEach(prop);
        Object.defineProperty(o, 'startTime', { get: () => d().startTime, set: (v) => { const k = v - d().startTime; d().startTime = v; d().inPoint += k; d().outPoint += k; touch(); } });
        Object.defineProperties(o, { index: { get: () => comp(cid).layers.findIndex((l) => l.uid === uid) + 1 }, containingComp: { get: () => itemView(cid) }, parent: { get: () => (d().parent ? layerView(cid, d().parent) : null), set: (v) => { d().parent = v ? comp(cid).layers[v.index - 1].uid : null; touch(); } }, source: { get: () => null }, matchName: { value: 'ADBE AV Layer' }, propertyType: { value: 6214 }, transform: { get: () => o.property('ADBE Transform Group') } });
        o.remove = () => { const c = comp(cid); c.layers.splice(o.index - 1, 1); touch(); };
        o.sourceRectAtTime = () => ({ left: 0, top: 0, width: d().width, height: d().height });
        o.numProperties = 1;
        o.property = (n) => (n === 'ADBE Transform Group' || n === 'Transform' ? { name: 'Transform', matchName: 'ADBE Transform Group', propertyType: 6213, numProperties: 5, parentProperty: o, property: (m) => { const keys = Object.keys(DEF), k = typeof m === 'number' ? keys[m - 1] : keys.find((x) => x === m || NAME[x] === m); return k ? propView(cid, uid, k) : null; } } : ['ADBE Effect Parade', 'ADBE Root Vectors Group', 'ADBE Text Properties', 'ADBE Mask Parade'].includes(n) ? (d().tree[n] || (d().tree[n] = node(n, n === 'ADBE Text Properties' ? d().text || 'Text' : undefined))) : null);
        o.moveBefore = (b) => shiftTo(b.index); o.moveAfter = (b) => shiftTo(b.index + 1); o.moveToEnd = () => shiftTo(comp(cid).layers.length + 1);
        function shiftTo(i) { const all = comp(cid).layers, from = o.index - 1, me = all.splice(from, 1)[0]; all.splice(i - 1 - (from < i - 1 ? 1 : 0), 0, me); touch(); }
        return o;
      }
    });
  }
  function itemView(id) {
    return view('i' + id, () => {
      const c = new CompItem(), d = () => comp(id);
      ['name', 'width', 'height', 'duration', 'frameRate', 'time', 'bgColor', 'motionBlur', 'workAreaStart', 'workAreaDuration', 'comment', 'label'].forEach((k) => Object.defineProperty(c, k, { get: () => d()[k], set: (v) => { d()[k] = v; if (k !== 'time') touch(); } }));
      const make = (kind, o) => { const uid = S.next++; d().layers.unshift(Object.assign({ uid, kind, name: kind, inPoint: 0, outPoint: d().duration, startTime: 0, stretch: 100, enabled: true, locked: false, selected: false, threeDLayer: false, motionBlur: false, label: 1, hasVideo: true, hasAudio: false, width: 100, height: 50, props: {}, tree: {}, parent: null }, o)); touch(); return layerView(id, uid); };
      Object.defineProperties(c, { id: { value: id }, numLayers: { get: () => d().layers.length }, frameDuration: { get: () => 1 / d().frameRate }, pixelAspect: { value: 1 }, renderer: { value: 'ADBE Advanced 3d' }, parentFolder: { get: () => project.rootFolder }, typeName: { value: 'Composition' }, selectedLayers: { get: () => clone(d().layers.filter((l) => l.selected).map((l) => layerView(id, l.uid))) } });
      c.layer = (n) => { const l = typeof n === 'number' ? d().layers[n - 1] : d().layers.find((x) => x.name === n); if (!l) { if (typeof n === 'number') throw new Error('Layer index out of range'); return null; } return layerView(id, l.uid); };
      c.layers = { addNull: () => make('null', { nullLayer: true }), addShape: () => make('shape'), add: (x) => make('precomp', { name: x.name, width: x.width, height: x.height }), byName: (n) => c.layer(n), test: make }; c.openInViewer = () => { S.active = id; }; c.selectedProperties = [];
      return c;
    });
  }
  const project = { file: null, dirty: true, rootFolder: Object.assign(new FolderItem(), { name: 'Root', id: 0 }), renderQueue: { items: {} }, selection: [], get revision() { return revision; }, get numItems() { return S.items.length; }, item: (i) => itemView(S.items[i - 1].id), get activeItem() { return S.active ? itemView(S.active) : null; },
    items: { addComp(name, width, height, pa, duration, frameRate) { const id = S.next++; S.items.push({ id, name, width, height, duration, frameRate, time: 0, bgColor: [0, 0, 0], motionBlur: false, workAreaStart: 0, workAreaDuration: duration, layers: [] }); touch(); return itemView(id); } } };
  const app = { project, version: '24.0x1', buildName: 'test', beginUndoGroup(name) { group = { name, before: copy(S) }; }, endUndoGroup() { if (group && group.saved) undo.push(group); group = null; }, executeCommand(n) { if (n === 16 && undo.length) { S = undo.pop().before; revision++; } }, preferences: { havePref: () => false } };
  function KeyframeEase(speed, influence) { this.speed = speed; this.influence = influence; }
  const box = { app, Shape: function () {}, CompItem, FootageItem, FolderItem, AVLayer, TextLayer, ShapeLayer, CameraLayer, LightLayer, KeyframeEase, File: function (p) { this.fsName = p; this.exists = false; }, Folder: function (p) { this.fsName = p; }, $: { fileName: '', os: 'test', sleep() {} },
    KeyframeInterpolationType: { LINEAR: 6612, BEZIER: 6613, HOLD: 6614 }, PropertyType: { PROPERTY: 6212, INDEXED_GROUP: 6213, NAMED_GROUP: 6214 }, PropertyValueType: { NO_VALUE: 6412, ThreeD_SPATIAL: 6413, ThreeD: 6414, TwoD_SPATIAL: 6415, TwoD: 6416, OneD: 6417, COLOR: 6418, CUSTOM_VALUE: 6419, MARKER: 6420, LAYER_INDEX: 6421, MASK_INDEX: 6422, SHAPE: 6423, TEXT_DOCUMENT: 6424 }, BlendingMode: { NORMAL: 5012 }, ParagraphJustification: {}, TrackMatteType: {}, LightType: {}, MaskMode: {} };
  vm.createContext(box);
  Inside = vm.runInContext('Array', box);
  for (const f of ['host.jsx', 'context.jsx', 'motion.jsx', 'quick.jsx', 'studio.jsx']) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), box, { filename: f });
  const call = (name, args, run) => JSON.parse(vm.runInContext('MA', box).call(name, JSON.stringify(args || {}), run));
  return { call, app, project, get revision() { return revision; }, comp: () => project.activeItem, addLayer: (kind, o) => project.activeItem.layers.test(kind, o), select: (...names) => S.items.forEach((c) => c.layers.forEach((l) => { l.selected = names.includes(l.name); })) };
}
module.exports = { createAE };
