// The host scripts (jsx) in the small After Effects stand-in: protocol, scope, undo guard, rollback and geometry.
'use strict';
const test = require('node:test'), assert = require('assert');
const { createAE } = require('./fake/ae.js');
function scene() { const ae = createAE(); assert.ok(ae.call('create_comp', { name: 'C', width: 1000, height: 500, duration: 10, frameRate: 25 }).ok); for (const n of ['C3', 'B2', 'A1']) ae.addLayer('solid', { name: n, width: 100, height: 50 }); return ae; }
const T = 'ADBE Transform Group';
const val = (ae, l, p) => ae.comp().layer(l).property(T).property(p).value;

test('unknown tools and bad arguments are answers, not crashes', () => { const ae = createAE(); assert.match(ae.call('nope').error, /Unknown tool/); assert.match(ae.call('set_property', {}).error, /No active composition/); });
test('a change reports the revision; a read does not change it', () => {
  const ae = scene(), r = ae.call('set_property', { layer: 'A1', property: 'opacity', value: 40 }); assert.ok(r.ok && r.changed && r.rev > r.before); assert.strictEqual(val(ae, 'A1', 'ADBE Opacity'), 40);
  const g = ae.call('get_context'); assert.ok(g.ok, g.error); assert.strictEqual(g.changed, false); assert.strictEqual(g.result.comp.name, 'C');
});
test('undo refuses when the user has edited since', () => {
  const ae = scene(), r = ae.call('set_property', { layer: 'A1', property: 'opacity', value: 40 }); ae.comp().layer('B2').name = 'Edited';
  assert.deepStrictEqual(ae.call('undo_steps', { count: 1, expect: r.rev }).result, { undone: 0, blocked: true }); assert.strictEqual(val(ae, 'A1', 'ADBE Opacity'), 40);
});
test('undo takes back exactly the steps asked for', () => {
  const ae = scene(); ae.call('set_property', { layer: 'A1', property: 'opacity', value: 40 }); ae.call('set_property', { layer: 'A1', property: 'rotation', value: 9 }); const r = ae.call('set_property', { layer: 'B2', property: 'opacity', value: 7 });
  assert.strictEqual(ae.call('undo_steps', { count: 2, expect: r.rev }).result.undone, 2); assert.strictEqual(val(ae, 'A1', 'ADBE Opacity'), 40); assert.strictEqual(val(ae, 'A1', 'ADBE Rotate Z'), 0); assert.strictEqual(val(ae, 'B2', 'ADBE Opacity'), 100);
});
test('a tool that fails half way leaves nothing behind', () => { const ae = scene(), r = ae.call('run_script', { code: 'app.project.activeItem.layer("A1").name = "half"; throw new Error("stop")' }); assert.strictEqual(r.ok, false); assert.ok(r.rolledBack); assert.ok(ae.comp().layer('A1')); });
test('scope "selection": only the layers selected at the start, even if the selection changes', () => {
  const ae = scene(); ae.select('A1'); assert.ok(ae.call('begin_run', { id: 'r1', scope: 'selection' }).ok); ae.select('B2');
  assert.ok(ae.call('set_property', { layer: 'A1', property: 'opacity', value: 1 }, 'r1').ok); const no = ae.call('set_property', { layer: 'B2', property: 'opacity', value: 1 }, 'r1'); assert.ok(no.scope); assert.strictEqual(val(ae, 'B2', 'ADBE Opacity'), 100);
  assert.ok(ae.call('delete_layers', { layers: ['A1', 'C3'] }, 'r1').scope, 'one layer outside blocks the whole call'); assert.ok(ae.comp().layer('A1')); assert.ok(ae.call('run_script', { code: '1' }, 'r1').scope); assert.ok(ae.call('qt_organize', {}, 'r1').scope);
});
test('scope "comp": other comps are refused, new comps of the run are allowed', () => {
  const ae = scene(); ae.call('create_comp', { name: 'Other' }); ae.project.item(1).openInViewer(); ae.call('begin_run', { id: 'r', scope: 'comp' });
  assert.ok(ae.call('set_comp', { comp: 'Other', name: 'X' }, 'r').scope); assert.ok(ae.call('create_comp', { name: 'New' }, 'r').ok); assert.ok(ae.call('set_comp', { comp: 'New', name: 'New 2' }, 'r').ok);
});
test('calls from a finished or unknown request change nothing', () => { const ae = scene(); ae.call('begin_run', { id: 'r', scope: 'project' }); ae.call('end_run'); assert.match(ae.call('set_property', { layer: 'A1', property: 'opacity', value: 1 }, 'r').error, /has ended/); });
test('nothing selected and locked layers are refused in words', () => { const ae = scene(); assert.match(ae.call('begin_run', { id: 'r', scope: 'selection' }).error, /No layers are selected/); assert.match(ae.call('qt_align', { edge: 'left' }).error, /Select/); ae.select('A1'); ae.comp().layer('A1').locked = true; assert.match(ae.call('qt_align', { edge: 'left' }).error, /locked/); });
test('align, distribute and fit put layers where they say', () => {
  const ae = scene(); ae.select('A1'); let r = ae.call('qt_align', { edge: 'right', to: 'comp' }); assert.ok(r.ok, r.error); assert.strictEqual(val(ae, 'A1', 'ADBE Position')[0], 900); r = ae.call('qt_align', { edge: 'vcenter', to: 'comp' }); assert.strictEqual(val(ae, 'A1', 'ADBE Position')[1], 225);
  ['A1', 'B2', 'C3'].forEach((n, i) => ae.call('set_property', { layer: n, property: 'position', value: [[0, 700, 100][i], 0] })); ae.select('A1', 'B2', 'C3'); r = ae.call('qt_distribute', { axis: 'h' }); assert.ok(r.ok, r.error); assert.strictEqual(val(ae, 'C3', 'ADBE Position')[0], 350);
  ae.select('A1'); r = ae.call('qt_fit', { mode: 'fill' }); assert.ok(r.ok, r.error); assert.strictEqual(Math.round(val(ae, 'A1', 'ADBE Scale')[0]), 1000);
});
test('stagger, sequence and rename follow the layer order', () => {
  const ae = scene(); ae.select('A1', 'B2', 'C3'); let r = ae.call('qt_stagger', { frames: 5, order: 'top' }); assert.ok(r.ok, r.error); const s = ['A1', 'B2', 'C3'].map((n) => Math.round((ae.comp().layer(n).inPoint) * 25)); assert.deepStrictEqual(s, [0, 5, 10]);
  r = ae.call('qt_rename', { pattern: 'Item ##', start: 1 }); assert.ok(r.ok, r.error); assert.deepStrictEqual([1, 2, 3].map((i) => ae.comp().layer(i).name), ['Item 01', 'Item 02', 'Item 03']);
});
test('reverse mirrors the keys and keeps their span; easing sets both sides', () => {
  const ae = scene(), p = ae.comp().layer('A1').property(T).property('ADBE Opacity'); p.setValueAtTime(1, 0); p.setValueAtTime(3, 50); p.setValueAtTime(4, 100); ae.select('A1'); let r = ae.call('qt_reverse'); assert.ok(r.ok, r.error); assert.deepStrictEqual([1, 2, 3].map((i) => [p.keyTime(i), p.keyValue(i)]), [[1, 100], [2, 50], [4, 0]]);
  r = ae.call('qt_ease', { curve: [0.65, 0, 0.35, 1] }); assert.ok(r.ok, r.error); assert.strictEqual(p.keyOutInterpolationType(1), 6613);
});
test('odd text survives the trip: quotes, Arabic, line separators', () => { const ae = scene(), name = 'a"b\\c \u2028 عربي 😀'; assert.ok(ae.call('set_comp', { name }).ok); assert.strictEqual(ae.comp().name, name); });
