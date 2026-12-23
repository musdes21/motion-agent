// The studio tools in the After Effects stand-in: what they build, what they refuse, and the maths of their expressions.
// How glass, gradients and 3D look can only be judged in After Effects (test/live/studio.js).
'use strict';
const test = require('node:test'), assert = require('assert');
const { createAE } = require('./fake/ae.js');
const T = 'ADBE Transform Group', POS = 'ADBE Position', SC = 'ADBE Scale', OP = 'ADBE Opacity';
function scene(n) { const ae = createAE(); assert.ok(ae.call('create_comp', { name: 'C', width: 1000, height: 500, duration: 10, frameRate: 25 }).ok); for (let i = n || 4; i > 0; i--) ae.addLayer('solid', { name: 'L' + i, width: 100, height: 50 }); (ae.names = Array.from({ length: n || 4 }, (_, i) => 'L' + (i + 1))).forEach((x, i) => ok(ae, 'set_property', { layer: x, property: 'position', value: [100 + i * 200, 100 + i * 50] })); return ae; }
function ok(ae, name, a) { const r = ae.call(name, a); assert.ok(r.ok, name + ': ' + r.error); return r.result; }
const no = (ae, name, a, re) => { const before = ae.comp().numLayers, r = ae.call(name, a); assert.strictEqual(r.ok, false, name + ' should refuse'); assert.match(r.error, re); assert.strictEqual(ae.comp().numLayers, before, 'nothing is left behind'); };
const tr = (ae, l, p) => ae.comp().layer(l).property(T).property(p);
const keysOf = (p) => Array.from({ length: p.numKeys }, (_, i) => [+p.keyTime(i + 1).toFixed(3), p.keyValue(i + 1)]);
const fx = (l, n) => { const g = l.property('ADBE Effect Parade'); for (let i = 1; i <= g.numProperties; i++) if (g.property(i).name === n) return g.property(i).property(1); return null; };
/** Runs an expression the way After Effects would, with the few functions these use. */
function evaluate(ae, layer, expr, value, time) {
  const wrap = (l) => ({ effect: (n) => () => { const f = fx(l, n); return f.numKeys ? f.keyValue(f.numKeys) : f.value; }, transform: { position: [...l.property(T).property(POS).value].slice(0, 2), anchorPoint: [0, 0] }, toComp: () => [...l.property(T).property(POS).value].slice(0, 2) });
  const me = wrap(layer), ease = (t, a, b, v1, v2) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))), s = k * k * (3 - 2 * k); return v1 + (v2 - v1) * s; };
  const box = { toComp: (p) => p, thisComp: { layer: (n) => wrap(ae.comp().layer(n)) }, value, time: time || 0, transform: me.transform, hasParent: false, effect: me.effect, ease, degreesToRadians: (d) => d * Math.PI / 180, sourceRectAtTime: () => ({ left: -50, top: -20, width: 100, height: 40 }) };
  return require('vm').runInNewContext(expr, box);
}
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.01, (m || '') + ' expected ' + b + ', got ' + a);

test('cursor: visits the layers in order, clicks each, fits the time', () => {
  const ae = scene(), r = ok(ae, 'qt_cursor', { layers: ['L3', 'L1'], time: 1, move: 1, hold: 0.5 }), k = keysOf(tr(ae, 'MA Cursor', POS));
  assert.strictEqual(r.clicks, 2); const c3 = [100 + 2 * 200 + 50, 200 + 25], c1 = [150, 125];
  assert.deepStrictEqual(k.map((x) => x[0]), [1, 2, 2.5, 3.5]); assert.deepStrictEqual([...k[1][1]].slice(0, 2), c3); assert.deepStrictEqual([...k[3][1]].slice(0, 2), c1); assert.strictEqual(tr(ae, 'MA Cursor', SC).numKeys, 6); assert.ok(ae.comp().layer('MA Click 2'));
  const s = scene(); ok(s, 'qt_cursor', { layers: s.names, time: 9.5, move: 2, hold: 2 }); assert.ok(keysOf(tr(s, 'MA Cursor', POS)).every((x) => x[0] >= 0 && x[0] <= 10)); for (const st of ['hand', 'beam', 'cross', 'dot', 'ring']) ok(s, 'qt_cursor', { layers: [], style: st });
  no(ae, 'qt_cursor', { layers: ['L1'], style: 'x' }, /style must/);
});
test('proximity: full effect at the centre, none outside the radius, removable, keeps other expressions', () => {
  const ae = scene(); ok(ae, 'qt_cursor', { layers: [] }); const r = ok(ae, 'qt_proximity', { layers: ['L1', 'L2', 'MA Cursor'], preset: 'grow', radius: 300 }); assert.strictEqual(r.effector, 'MA Cursor'); assert.strictEqual(r.layers, 2);
  const cur = tr(ae, 'MA Cursor', POS), L = ae.comp().layer('L1'), e = tr(ae, 'L1', SC).expression; cur.setValue([100, 100]); near(evaluate(ae, L, e.replace('value*(', 'value[0]*('), [100, 100])[0] || evaluate(ae, L, e.replace('value*(', '100*('), 100), 135); cur.setValue([100, 460]); near(evaluate(ae, L, e.replace('value*(', '100*('), 100), 100);
  no(ae, 'qt_proximity', { layers: ['MA Cursor'] }, /should react/); assert.strictEqual(ok(ae, 'qt_proximity', { layers: ['L1', 'L2'], remove: true }).removed, 2); assert.strictEqual(tr(ae, 'L1', SC).expression, '');
  tr(ae, 'L3', OP).expression = '50'; no(ae, 'qt_proximity', { layers: ['L3'], preset: 'fade' }, /already has an expression/); for (const p of ['shrink', 'lift', 'push', 'pull', 'tilt', 'reveal', 'focus']) ok(scene(), 'qt_proximity', { layers: ['L1'], preset: p });
});
test('match cut: both scenes move as one, land in place, and layers are cut only where needed', () => {
  const ae = scene(); ok(ae, 'qt_matchcut', { layers: ['L1', 'L2'], incoming: ['L3'], type: 'left', duration: 1, time: 5 });
  const a = keysOf(tr(ae, 'MA Scene Out', POS)), b = keysOf(tr(ae, 'MA Scene In', POS)); near(a[1][1][0] - a[0][1][0], -1000); near(b[1][1][0] - b[0][1][0], -1000); near(b[1][1][0], 500); near(b[0][1][0], 1500); assert.strictEqual(ae.comp().layer('L1').outPoint, 5.5); assert.strictEqual(ae.comp().layer('L3').inPoint, 4.5); assert.strictEqual(ae.comp().layer('L3').parent.name, 'MA Scene In');
  const z = scene(); ok(z, 'qt_matchcut', { layers: ['L1'], incoming: ['L2'], type: 'zoomIn', zoom: 4, time: 5, blur: 20 }); assert.strictEqual(z.comp().layer('L1').outPoint, 5); assert.strictEqual(z.comp().layer('L2').inPoint, 5); near(tr(z, 'MA Scene In', SC).keyValue(1)[0], 25); assert.strictEqual(z.comp().layer(1).name.indexOf('MA') === 0, true); assert.ok(z.comp().layer('MA Cut Blur').adjustmentLayer);
  no(scene(), 'qt_matchcut', { layers: ['L1'], incoming: ['L1'], time: 5 }, /both scenes/); no(scene(), 'qt_matchcut', { layers: ['L1'], incoming: ['L2'], time: 0.1 }, /does not fit/); for (const t of ['right', 'up', 'down', 'zoomOut', 'path']) ok(scene(), 'qt_matchcut', { layers: ['L1'], incoming: ['L2'], type: t, time: 5 });
});
test('match cut respects a limited scope for the second scene too', () => { const ae = scene(); ae.select('L1'); ae.call('begin_run', { id: 'r', scope: 'selection' }); assert.ok(ae.call('qt_matchcut', { layers: ['L1'], incoming: ['L2'], time: 5 }, 'r').scope); });
test('camera path: a new comp, wide at both ends, inside the scene time, the scene untouched', () => {
  const ae = scene(), before = ae.comp().numLayers, r = ok(ae, 'qt_camera_path', { layers: ['L2', 'L4'], move: 2, hold: 2 }); assert.strictEqual(r.comp, 'C Camera'); assert.strictEqual(r.shots, 4); assert.strictEqual(ae.comp().name, 'C Camera');
  const an = keysOf(tr(ae, 'C', 'ADBE Anchor Point')), z = keysOf(tr(ae, 'C', SC)); assert.deepStrictEqual([...an[0][1]].slice(0, 2), [500, 250]); assert.deepStrictEqual([...an[2][1]].slice(0, 2), [350, 175]); near(z[0][1][0], 100); assert.ok(z[2][1][0] > 110); assert.ok(an.every((k) => k[0] <= 10.001)); near(an[an.length - 1][0], 10); assert.strictEqual(ae.project.item(1).numLayers, before);
});
test('grid, ring and sphere: every layer gets its own place, centred', () => {
  const ae = scene(6), r = ok(ae, 'qt_grid', { layers: ae.names, columns: 3, spacingX: 100, spacingY: 80, radius: 200 }), N = ae.comp().layer(r.created), at = (d) => ae.names.map((n) => [...evaluate(ae, ae.comp().layer(n), tr(ae, n, POS).expression, d ? [0, 0, 0] : [0, 0])]);
  assert.deepStrictEqual(at(), [[-100, -40], [0, -40], [100, -40], [-100, 40], [0, 40], [100, 40]]); fx(N, 'MA Layout').setValue(1); at().forEach((p) => near(Math.hypot(p[0], p[1]), 200)); fx(N, 'MA Layout').setValue(2); const s = at(true); s.forEach((p) => near(Math.hypot(p[0], p[1], p[2]), 200)); assert.strictEqual(new Set(s.map(String)).size, 6);
  fx(N, 'MA Layout').setValue(0); fx(N, 'MA Columns').setValue(3.5); assert.ok(at().every((p) => p.every(isFinite))); no(ae, 'qt_grid', { layers: ae.names }, /has a parent/); const q = scene(); ok(q, 'qt_grid', { layers: q.names, layout: 'sphere', animate: true }); assert.ok(q.comp().layer('L1').threeDLayer);
});
test('rectangle, glass, gradient, texture, box and guides build without errors', () => {
  const ae = scene(); assert.strictEqual(ok(ae, 'qt_rect', { width: 300 }).created, 'Rectangle'); const g = ok(ae, 'qt_glass', { width: 300, height: 200 }); assert.ok(ae.comp().layer(g.created).adjustmentLayer); assert.strictEqual(ae.comp().layer(g.rim).parent.name, g.created); assert.ok(ae.comp().layer(g.rim).index < ae.comp().layer(g.created).index);
  ok(ae, 'qt_gradient', { layers: ['Rectangle'], angle: 0 }); const e = ae.comp().layer('Rectangle').property('ADBE Effect Parade').property('MA Gradient'); assert.deepStrictEqual([1, 3].map((i) => [...evaluate(ae, ae.comp().layer('Rectangle'), e.property(i).expression, [0, 0])]), [[-50, 0], [50, 0]]); no(ae, 'qt_gradient', { layers: ['L1'] }, /not a text or shape/);
  for (const p of ['grid', 'dots', 'lines', 'diagonal', 'cross', 'checker']) { const r = ok(ae, 'qt_texture', { pattern: p, layers: [] }); assert.strictEqual(ae.comp().layer(r.created).index, ae.comp().numLayers, 'below everything when there is no background'); } no(ae, 'qt_texture', { pattern: 'dots', size: 4 }, /too fine/);
  ok(ae, 'qt_pins', { layers: ['L1'], animate: true }); no(ae, 'qt_pins', { layers: ['L1'], style: 'points' }, /not a shape layer/); for (const k of ['edges', 'margin', 'circles']) ok(ae, 'qt_guides', { layers: ['L1', 'L2'], kind: k, animate: true });
});
test('review: finds the mistakes, stays quiet on clean work, changes nothing', () => {
  const ae = scene(3), p = tr(ae, 'L1', POS); p.setValueAtTime(1, [100, 100]); p.setValueAtTime(2, [600, 100]); ok(ae, 'set_property', { layer: 'L2', property: 'position', value: [3000, 100] }); ae.comp().layer('L3').name = 'L2'; ae.addLayer('text', { name: 'Words', text: 'one two three four five six', inPoint: 0, outPoint: 0.5, startTime: 0 });
  const r = ae.call('review_scene'), codes = r.result.issues.map((i) => i.code); assert.ok(r.ok && !r.changed); for (const c of ['linear', 'offFrame', 'sameName', 'tooFast', 'still']) assert.ok(codes.includes(c), c + ' missing from ' + codes);
  const q = scene(1), c = tr(q, 'L1', POS); c.setValueAtTime(0, [100, 100]); c.setValueAtTime(2.9, [150, 100]); q.comp().layer('L1').outPoint = 3; ok(q, 'set_comp', { duration: 3 }); assert.deepStrictEqual(ok(q, 'review_scene').issues, []);
});
test('the agent is told about every studio tool, and only about tools that exist', () => { const { QUICK, BY_NAME } = require('../node/tools.js'), fs = require('fs'), src = fs.readFileSync(__dirname + '/../jsx/studio.jsx', 'utf8') + fs.readFileSync(__dirname + '/../jsx/quick.jsx', 'utf8'); for (const k of Object.keys(QUICK)) assert.ok(new RegExp('T\\.qt_' + k + ' =').test(src), k); for (const m of src.matchAll(/T\.qt_(\w+) =/g)) assert.ok(QUICK[m[1]] || ['reverse', 'copy', 'paste', 'precompose', 'organize', 'create'].includes(m[1]), m[1]); assert.ok(BY_NAME.review_scene.readOnly); });
