/* Live check of the studio tools inside After Effects. Use an empty test project. node test/live/studio.js [folder for frames]
   Everything here ran only in the stand-in until this passes: look at the saved frames too, a green line is not a good picture. */
'use strict';
const path = require('path'), fs = require('fs'), assert = require('assert');
const { connect } = require('../../scripts/ae-remote.js');
const esc = (s) => JSON.stringify(s).replace(/[\u007f-\uffff]/g, (x) => '\\u' + x.charCodeAt(0).toString(16).padStart(4, '0'));
const out = process.argv[2] || null;
(async () => {
  const c = await connect();
  for (const f of ['host', 'context', 'motion', 'quick', 'studio']) { const r = await c.jsx('try{$.evalFile(new File(' + esc(path.join(__dirname, '..', '..', 'jsx', f + '.jsx').replace(/\\/g, '/')) + '));"ok"}catch(e){e.message+" @"+e.line}'); assert.strictEqual(r, 'ok', f + ': ' + r); }
  const raw = async (n, a) => JSON.parse(await c.jsx('MA.call(' + esc(n) + ',' + esc(JSON.stringify(a || {})) + ')'));
  const ok = async (n, a) => { const r = await raw(n, a); assert(r.ok, n + ': ' + r.error); return r.result; };
  assert(!(await ok('get_project_info')).projectFile, 'Use a new, empty project.');
  const near = (a, b, e) => assert(Math.abs(a - b) < (e || 0.5), 'expected ' + b + ' got ' + a);
  let pass = 0, fails = 0, n = 0;
  const L = ['A', 'B', 'C', 'D'];
  const scene = async () => { const nm = 'ST ' + (++n); await ok('create_comp', { name: nm, width: 1280, height: 720, duration: 8, frameRate: 25 }); for (let i = 0; i < 4; i++) await ok('add_shape', { name: L[i], shape: 'rect', size: [180, 120], position: [200 + i * 290, 250 + (i % 2) * 200], fill: ['#7C6CF2', '#38D6C7', '#FFB454', '#FF5CA8'][i] }); return nm; };
  const val = async (l, p, t) => (await ok('get_property', { layer: l, property: p, time: t || 0 })).value;
  const frame = async (name, t) => { if (!out) return; fs.mkdirSync(out, { recursive: true }); const f = path.join(out, name + '.png').replace(/\\/g, '/'); await c.jsx('app.project.activeItem.saveFrameToPng(' + t + ',new File(' + esc(f) + '));"ok"'); };
  // Every expression in the comp must be free of errors at three times.
  const clean = async () => { const e = await c.jsx('(function(){var c=app.project.activeItem,o=[];function w(g){for(var i=1;i<=g.numProperties;i++){var p=g.property(i);if(p.propertyType===PropertyType.PROPERTY){if(p.canSetExpression&&p.expression!==""){for(var t=0;t<3;t++){try{p.valueAtTime(t*c.duration/3,false)}catch(x){}}if(p.expressionError||!p.expressionEnabled)o.push(p.name+": "+p.expressionError)}}else w(p)}}for(var i=1;i<=c.numLayers;i++)w(c.layer(i));return o.join(" | ")})()'); assert.strictEqual(e, ''); };
  const test = async (name, fn) => { try { await fn(); await clean(); pass++; } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message.split('\n')[0]); } };

  for (const s of ['arrow', 'hand', 'beam', 'cross', 'dot', 'ring']) await test('cursor ' + s, async () => { await scene(); await ok('qt_cursor', { layers: ['A', 'C'], style: s, time: 0, move: 1, hold: 1, size: 90 }); const p = await val('MA Cursor', 'position', 1); near(p[0], 200); near(p[1], 250); await frame('cursor-' + s, 1.2); });
  for (const p of ['grow', 'shrink', 'lift', 'push', 'pull', 'tilt', 'fade', 'reveal', 'focus']) await test('proximity ' + p, async () => { await scene(); await ok('qt_cursor', { layers: L, time: 0, move: 1, hold: 0.5 }); await ok('qt_proximity', { layers: L, preset: p, radius: 350 }); if (p === 'grow') { near((await val('A', 'scale', 1))[0], 135, 1); near((await val('D', 'scale', 1))[0], 100); } await frame('near-' + p, p === 'push' || p === 'pull' ? 0.55 : 1); });
  for (const t of ['left', 'right', 'up', 'down', 'zoomIn', 'zoomOut', 'path']) await test('match cut ' + t, async () => { await scene(); await ok('qt_matchcut', { layers: ['A', 'B'], incoming: ['C', 'D'], type: t, time: 4, blur: 10 }); await frame('cut-' + t + '-1', 3.8); await frame('cut-' + t + '-2', 4.2); });
  await test('camera path', async () => { await scene(); const r = await ok('qt_camera_path', { layers: ['A', 'D'], move: 1, hold: 1 }); assert.strictEqual(r.shots, 4); await frame('camera-wide', 0); await frame('camera-close', 2.5); });
  for (const l of ['grid', 'ring', 'sphere']) await test('layout ' + l, async () => { await scene(); await ok('qt_grid', { layers: L, layout: l, columns: 2 }); await frame('layout-' + l, 1); });
  await test('glass bends and blurs what lies below, in place', async () => { await scene(); await ok('qt_texture', { layers: [], pattern: 'grid', opacity: 60 }); await ok('qt_glass', { width: 600, height: 320, position: [500, 330], frost: 4, refraction: 70 }); near(Number(await c.jsx('app.project.activeItem.layer("Glass").property("ADBE Effect Parade").property("MA Lens").property(3).value[0]')), 500); await frame('glass', 1); });
  await test('gradient on text and shape', async () => { await scene(); await ok('add_text', { text: 'تدرج Gradient', fontSize: 120, position: [640, 600] }); await ok('qt_gradient', { layers: [1, 'A'], angle: 0 }); const g = JSON.parse(await c.jsx('(function(){var l=app.project.activeItem.layer("A"),e=l.property("ADBE Effect Parade").property("MA Gradient");return "["+e.property(1).value[0]+","+e.property(3).value[0]+"]"})()')); near(g[0], 110); near(g[1], 290); await frame('gradient', 1); });
  await test('live rectangle', async () => { await scene(); await ok('qt_rect', { width: 400, height: 200, radius: 40 }); await frame('rect', 1); });
  for (const p of ['grid', 'dots', 'lines', 'diagonal', 'cross', 'checker']) await test('pattern ' + p, async () => { await scene(); await ok('qt_texture', { layers: [], pattern: p, opacity: 60, speed: 40 }); await frame('pattern-' + p, 1); });
  await test('selection box and points', async () => { await scene(); await ok('add_shape', { name: 'Path', shape: 'path', vertices: [[-150, 0], [0, -120], [150, 0]], inTangents: [[0, 0], [-80, 0], [0, 0]], outTangents: [[0, 0], [80, 0], [0, 0]], position: [640, 560] }); await ok('qt_pins', { layers: ['A', 'B'], style: 'box' }); await ok('qt_pins', { layers: ['Path'], style: 'points' }); await frame('pins', 1); });
  for (const k of ['edges', 'margin', 'circles']) await test('guides ' + k, async () => { await scene(); await ok('qt_guides', { layers: ['A', 'B'], kind: k }); await frame('guides-' + k, 1); });
  await test('review', async () => { await scene(); await ok('set_transform', { layer: 'A', position: [5000, 100] }); const r = await ok('review_scene'); assert(r.issues.some((i) => i.code === 'offFrame' && i.layer === 'A'), JSON.stringify(r)); });
  console.log(pass + ' passed, ' + fails + ' failed');
  c.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
