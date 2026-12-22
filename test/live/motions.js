/* Live check inside a running After Effects (developer machine only; needs the panel open and .debug).
   Applies every library motion to its own comp in the open project and compares what After Effects computes with
   what the preview draws.  Use an empty test project: node test/live/motions.js [--frames <folder>] [--only <id>] */
'use strict';
const path = require('path');
const { connect } = require('../../scripts/ae-remote.js');
const M = require('../../js/shared/motion.js');
const L = require('../../js/shared/library.js');
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const esc = (s) => JSON.stringify(s).replace(/[\u007f-\uffff]/g, (x) => '\\u' + x.charCodeAt(0).toString(16).padStart(4, '0'));
const W = 1280, H = 720;

(async () => {
  const c = await connect();
  for (const f of ['host', 'context', 'motion', 'quick', 'studio']) await c.jsx('$.evalFile(new File(' + esc(path.join(__dirname, '..', '..', 'jsx', f + '.jsx').replace(/\\/g, '/')) + '))');
  const call = async (n, a) => JSON.parse(await c.jsx('MA.call(' + esc(n) + ',' + esc(JSON.stringify(a)) + ')'));
  const project = await call('get_project_info', {});
  if (project.result.projectFile) throw new Error('A saved project is open. Run this in a new, empty project.');
  let bad = 0, compared = 0;
  const frames = arg('--frames'), only = arg('--only');
  for (const m of L) {
    if (only && m.id !== only) continue;
    const ar = m.sample === 'arabic', comp = 'Live ' + m.id;
    let job = M.resolve(m, {}, ar ? 'ar' : 'en');
    if (job.kind === 'beat') job = M.expandBeats(job, [0.5, 1, 1.5, 2], 1 / 30);
    await call('create_comp', { name: comp, width: W, height: H, duration: 6, bgColor: '#202023', open: true });
    if (m.needs === 'text' || ar) await call('add_text', { text: ar ? 'التصميم حركة وإيقاع' : 'Design in motion', fontSize: 90, font: 'Arial-BoldMT' });
    else if (m.needs === 'shape') await call('add_shape', { shape: 'ellipse', size: [300, 300], stroke: { color: '#8B5CF6', width: 20 } });
    else if (m.needs === 'any') await call('add_shape', { shape: 'rect', size: [300, 300], fill: '#8B5CF6' });
    const r = await call('apply_job', { job, layers: m.needs === 'none' ? undefined : [1], time: m.needs === 'none' ? 0 : undefined });
    if (!r.ok) { bad++; console.log('FAIL ' + m.id + ': ' + r.error); continue; }
    if (job.kind === 'layer') {
      const t0 = job.absolute ? 0 : r.result.applied[0].start, end = r.result.applied[0].end;
      for (const tr of job.tracks) {
        const prop = { position: 'position', scale: 'scale', rotation: 'rotation', opacity: 'opacity', blur: 'ADBE Effect Parade>1>ADBE Gaussian Blur 2-0001', trimStart: 'ADBE Root Vectors Group>2>ADBE Vector Trim Start', trimEnd: 'ADBE Root Vectors Group>2>ADBE Vector Trim End' }[tr.prop];
        if (!prop) continue;
        for (let i = 0; i <= 8; i++) {
          const t = t0 + (end - t0) * i / 8, got = (await call('get_property', { comp, layer: 1, property: prop, time: t })).result.value, v = M.valueAt(tr.keys, t - t0);
          const want = tr.prop === 'position' ? [W / 2 + v[0] * H, H / 2 + v[1] * H] : tr.prop === 'blur' ? v * H / 1080 : v;
          const pairs = Array.isArray(want) ? want.map((x, d) => [x, got[d]]) : [[want, got]];
          for (const [x, y] of pairs) { compared++; const clip = tr.prop === 'opacity' ? Math.max(0, Math.min(100, x)) : x; if (Math.abs(clip - y) > 0.6) { bad++; console.log('DIFF ' + m.id + ' ' + tr.prop + ' t=' + t.toFixed(3) + ' preview ' + clip.toFixed(2) + ' AE ' + y); } }
        }
      }
    }
    const errs = await c.jsx('(function(){var c=app.project.activeItem,o=[];function w(g){for(var i=1;i<=g.numProperties;i++){var p=g.property(i);if(p.propertyType===PropertyType.PROPERTY){if(p.canSetExpression&&p.expression!==""){try{p.valueAtTime(0.4,false)}catch(e){}if(p.expressionError)o.push(p.name+": "+p.expressionError)}}else w(p)}}for(var i=1;i<=c.numLayers;i++)w(c.layer(i));return o.join("; ")})()');
    if (errs) { bad++; console.log('EXPR ' + m.id + ': ' + errs); }
    if (frames) {
      const mid = m.id === 'blur-exit' ? 5.75 : job.kind === 'text' ? 0.42 : m.sample === 'scene' ? (/sweep|iris/.test(m.id) ? 0.45 : 0.9) : 0.4;
      const f = path.join(path.resolve(frames), m.id + '.png').replace(/\\/g, '/');
      await c.jsx('app.project.activeItem.saveFrameToPng(' + mid + ',new File(' + esc(f) + '))');
    }
  }
  console.log(bad ? bad + ' problem(s)' : 'All motions match', '(' + compared + ' values compared)');
  c.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
