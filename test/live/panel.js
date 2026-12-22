// The real panel, bridge and host scripts inside After Effects, driven by the fake engines in test/fake (no account, no cost).
// Development only: needs the panel open and an EMPTY, unsaved project. It refuses to run in any other project.
//   node test/live/panel.js [screenshot folder]
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { connect } = require('../../scripts/ae-remote.js');
const shots = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)), J = JSON.stringify;
(async () => {
  let c = await connect();
  const until = async (code, ms) => { const end = Date.now() + (ms || 20000); for (;;) { try { if (await c.js('!!(' + code + ')')) return; } catch (e) { /* loading */ } if (Date.now() > end) throw new Error('Timed out: ' + code); await sleep(80); } };
  const reload = async () => { await c.send('Page.reload'); await sleep(700); await until('window.__ready && App.link==="on"'); };
  const mine = 'app.project.file===null && (app.project.numItems===0 || (function(){for(var i=1;i<=app.project.numItems;i++)if(app.project.item(i).name==="MA panel test")return true;return false})())';
  if (await c.jsx(mine) !== 'true') throw new Error('Open an empty, unsaved project first. This test never runs in a real project.');
  await c.js('App.node.log.clear();1');
  const saved = await c.js('JSON.stringify(localStorage)'), before = await c.js('App.node.store.list().map(function(x){return x.id})'), lists = await c.js('JSON.stringify(["favorites","recents","presets","prompts"].map(function(k){return [k,App.node.store.read(k)]}))');
  const ext = process.platform === 'win32' ? '.cmd' : '', fake = path.join(__dirname, '..', 'fake');
  const set = (o) => c.js(`Object.assign(App.settings,${J(o)});App.saveSettings();App.applyPaths();App.rebuild();1`);
  let failed = 0;
  await c.jsx('app.project.numItems?app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES):0;if(!app.project)app.newProject();1');   // only ever the unsaved test project checked above
  const test = async (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY) && !/^set up/.test(name)) return; try { await fn(); console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n      ' + String(e.message).slice(0, 700)); await c.js('App.closeTop();if(App.agent.run)App.agent.stop();1'); await sleep(300); } };
  const start = (text, calls, more) => c.js(`App.agent.send({text:${J(text + '\nCALLS:' + J(calls || []) + '\nSAY:' + J((more && more.say) || 'OK') + ((more && more.wait) ? '\nWAIT:' + more.wait + '\n' : ''))}});1`);
  const end = () => until('!App.agent.run', 40000);
  const states = () => c.js('App.agent.chat.items.filter(function(i){return i.type==="steps"}).reduce(function(a,i){return a.concat(i.steps.map(function(s){return s.name+":"+s.state}))},[])');
  const fresh = () => c.js('App.agent.open(null);App.go("assistant");1');
  const layers = async () => JSON.parse(await c.jsx('(function(){var k=app.project.activeItem,o=[];if(!k)return "[]";for(var i=1;i<=k.numLayers;i++)o.push("\\""+k.layer(i).name+"\\"");return "["+o.join(",")+"]"})()'));
  const select = (names) => c.jsx('(function(){var k=app.project.activeItem,w=' + J(names) + ';for(var i=1;i<=k.numLayers;i++){var s=false;for(var j=0;j<w.length;j++)if(k.layer(i).name===w[j])s=true;k.layer(i).selected=s}return 1})()').then(() => c.js('App.refreshContext();1')).then(() => sleep(500));
  const shot = async (name, w, h) => { if (!shots) return; await c.send('Emulation.setDeviceMetricsOverride', { width: w || 380, height: h || 780, deviceScaleFactor: 2, mobile: false }); await sleep(500); const r = await c.send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')); await c.send('Emulation.clearDeviceMetricsOverride'); };
  try {
    await test('set up the experimental comp', async () => {
      await set({ claudePath: path.join(fake, 'claude' + ext), codexPath: path.join(fake, 'codex' + ext), engine: 'claude', mode: 'agent', scope: 'project', permModify: 'auto', confirmDelete: true, confirmSave: true, captureFrames: true, onboarded: true, lang: 'ar' });
      assert.strictEqual((await c.js('App.checkEngine("claude")')).version, '9.9.9');
      await fresh(); await start('أنشئ تركيبًا وعنوانًا', [['create_comp', { name: 'MA panel test', width: 1280, height: 720, duration: 5, frameRate: 25, bgColor: '#171719' }], ['add_text', { text: 'Motion Agent', name: 'Title', fontSize: 120 }], ['add_text', { text: 'حرّك أفكارك "الآن"', name: 'عنوان فرعي', fontSize: 70, position: [640, 480] }]]); await end();
      assert.deepStrictEqual(await layers(), ['عنوان فرعي', 'Title']);
    });
    await test('Claude: streamed text, library motion, frame and before/after', async () => {
      await fresh(); await start('حرّك العنوان', [['apply_motion', { motion: 'words-rise', layers: ['Title'] }], ['apply_motion', { motion: 'ar-flow', layers: ['عنوان فرعي'] }], ['render_frame', { time: 1.5 }]], { say: 'تم تحريك **Title** و**عنوان فرعي**. غيّر السرعة من المؤثر `MA Progress`.' }); await end();
      assert.deepStrictEqual(await states(), ['apply_motion:done', 'apply_motion:done', 'render_frame:done']);
      await until('App.agent.chat.items.some(function(i){return i.type==="summary"&&i.frames&&i.frames.before&&i.frames.after})'); await shot('ae-agent');
    });
    await test('undo takes back the whole request and nothing else', async () => {
      const run = await c.js('App.agent.chat.items.filter(function(i){return i.type==="summary"}).pop().run'), n = await c.js(`App.agent.undoable(${J(run)})`); assert.strictEqual(n, 2);
      await c.js(`App.agent.undoSteps(${n})`); assert.strictEqual(await c.jsx('app.project.activeItem.layer("Title").property("ADBE Text Properties").property("ADBE Text Animators").numProperties'), '0'); assert.deepStrictEqual(await layers(), ['عنوان فرعي', 'Title']);
    });
    await test('undo is refused after the user edits by hand', async () => {
      await fresh(); await start('x', [['set_property', { layer: 'Title', property: 'opacity', value: 60 }]]); await end();
      await c.jsx('app.beginUndoGroup("user");app.project.activeItem.layer("Title").property("ADBE Transform Group").property("ADBE Rotate Z").setValue(12);app.endUndoGroup();1');
      assert.strictEqual(await c.js('App.agent.undoSteps(1)'), false); assert.strictEqual(await c.jsx('app.project.activeItem.layer("Title").property("ADBE Transform Group").property("ADBE Rotate Z").value'), '12');
      await c.jsx('app.project.activeItem.layer("Title").property("ADBE Transform Group").property("ADBE Rotate Z").setValue(0);1');
    });
    await test('scope "selected layers" is enforced in After Effects', async () => {
      await select(['Title']); await set({ scope: 'selection' }); await fresh();
      await start('x', [['set_property', { layer: 'Title', property: 'opacity', value: 80 }], ['set_property', { layer: 'عنوان فرعي', property: 'opacity', value: 10 }]]); await end();
      assert.deepStrictEqual(await states(), ['set_property:done', 'set_property:error']); assert.strictEqual(await c.jsx('app.project.activeItem.layer("عنوان فرعي").property("ADBE Transform Group").property("ADBE Opacity").value'), '100'); await set({ scope: 'project' });
    });
    await test('chat and plan modes cannot change the project', async () => {
      for (const mode of ['chat', 'plan']) { await set({ mode }); await fresh(); const rev = await c.jsx('app.project.revision'); await start('x', [['add_text', { text: 'no' }], ['run_script', { code: '1', reason: 'no' }]]); await end(); assert.ok((await states()).every((s) => /error/.test(s)), mode + ' ' + (await states())); assert.strictEqual(await c.jsx('app.project.revision'), rev); }
    });
    await test('plan: approve runs it, with progress', async () => {
      await set({ mode: 'plan' }); await fresh(); await start('خطة', [['propose_plan', { title: 'افتتاحية قصيرة', steps: [{ title: 'تحريك العنوان', detail: 'صعود الكلمات خلال 0.7 ث', layers: ['Title'] }, { title: 'إضافة خط تحت العنوان', creates: ['Accent Line'] }] }]], { say: 'الخطة جاهزة للمراجعة.' }); await end(); await shot('ae-plan');
      assert.strictEqual(await c.js('App.agent.chat.items.filter(function(i){return i.type==="plan"}).pop().status'), 'waiting');
      await c.js(`(function(){var p=App.agent.chat.items.filter(function(i){return i.type==='plan'}).pop();App.agent.send({text:'نفّذ\\nCALLS:'+JSON.stringify([['report_progress',{step:1,status:'started'}],['apply_motion',{motion:'words-rise',layers:['Title']}],['report_progress',{step:1,status:'done'}],['add_shape',{name:'Accent Line',shape:'rect',size:[300,8],fill:'#8B5CF6',position:[640,400]}],['report_progress',{step:2,status:'done'}]])+'\\nSAY:"تم"',plan:p,mode:'agent'})})();1`); await end();
      assert.deepStrictEqual(await c.js('App.agent.chat.items.filter(function(i){return i.type==="plan"}).pop().steps.map(function(s){return s.status})'), ['done', 'done']); assert.ok((await layers()).includes('Accent Line')); await set({ mode: 'agent' });
    });
    await test('delete asks first; saying no keeps the layer', async () => {
      await fresh(); await start('x', [['delete_layers', { layers: ['Accent Line'] }]]); await until('document.querySelector(".approval.wait")'); await shot('ae-approval'); await c.js('document.querySelector(".approval.wait .btn").click();1'); await end(); assert.ok((await layers()).includes('Accent Line'));
      await start('x', [['delete_layers', { layers: ['Accent Line'] }]]); await until('document.querySelector(".approval.wait")'); await c.js('document.querySelector(".approval.wait .btn.danger").click();1'); await end(); assert.ok(!(await layers()).includes('Accent Line'));
    });
    await test('a script waits for approval, then runs once', async () => {
      await fresh(); await start('x', [['run_script', { code: 'app.project.activeItem.layer("Title").label = 9; "done"', reason: 'Label the title' }]]); await until('document.querySelector(".approval.wait")'); assert.notStrictEqual(await c.jsx('app.project.activeItem.layer("Title").label'), '9'); await c.js('document.querySelector(".approval.wait .btn.primary").click();1'); await end(); assert.strictEqual(await c.jsx('app.project.activeItem.layer("Title").label'), '9');
    });
    await test('errors are readable and the step can be retried', async () => {
      await fresh(); await start('x', [['set_property', { layer: 'Gone', property: 'opacity', value: 5 }]]); await end(); assert.deepStrictEqual(await states(), ['set_property:error']); assert.ok(/Title/.test(await c.js('document.querySelector(".step-note.error").textContent')), 'lists the layers that exist');
      await c.jsx('app.project.activeItem.layers.addNull().name="Gone";1'); await c.js('App.agent.retryStep(App.agent.chat.items.filter(function(i){return i.type==="steps"}).pop().steps[0]);1'); await end(); assert.deepStrictEqual(await states(), ['set_property:done']);
    });
    await test('stop ends the engine and no later call gets through', async () => {
      await fresh(); await start('x', [['add_text', { text: 'late', name: 'Late' }]], { wait: 3000 }); await sleep(900); await c.js('App.agent.stop();1'); await until('!App.agent.run', 6000); await sleep(3000); assert.ok(!(await layers()).includes('Late'));
    });
    await test('signed out: a sign-in card, not a raw error', async () => { await fresh(); await c.js('App.agent.send({text:"FAIL:auth"});1'); await end(); assert.ok(await c.js('App.agent.chat.items.some(function(i){return i.kind==="signin-claude"})')); });
    await test('Codex runs through the same tools', async () => {
      await set({ engine: 'codex' }); await fresh(); await start('حرّك', [['quick_tool', { tool: 'align', args: { edge: 'hcenter', to: 'comp' }, layers: ['Title'] }], ['get_comp', {}]], { say: 'تم التوسيط.' }); await end(); assert.deepStrictEqual(await states(), ['quick_tool:done', 'get_comp:done']); await set({ engine: 'claude' });
    });
    await test('library and quick tools without any engine', async () => {
      await select(['Title']); await c.js('App.openMotion("focus-words");1'); await until('document.querySelector(".foot .btn")&&!document.querySelector(".foot .btn").disabled'); await shot('ae-motion'); await c.js('document.querySelector(".foot .btn").click();1'); await until('document.querySelector(".toast")'); await sleep(400);
      assert.strictEqual(await c.jsx('app.project.activeItem.layer("Title").property("ADBE Text Properties").property("ADBE Text Animators").numProperties>0'), 'true');
      await c.js('App.quick("anchor",{x:0.5,y:0.5})'); assert.strictEqual(await c.js('App.agent.undo.length>=2'), true); await c.js('App.go("library");1'); await c.js('document.querySelector(".flip")&&document.querySelector(".flip").click();1'); await shot('ae-library'); await c.js('App.go("tools");1'); await shot('ae-tools'); await c.js('App.go("settings");1'); await shot('ae-settings');
    });
    await test('beats: a generated click track is measured and marked', async () => {
      const wav = path.join(os.tmpdir(), 'ma-click.wav'), rate = 22050, pcm = Buffer.alloc(rate * 5 * 2); for (let b = 0; b < 10; b++) for (let i = 0; i < 1200; i++) pcm.writeInt16LE(Math.round(26000 * Math.exp(-i / 250) * Math.sin(i * 0.3)), (Math.round(b * 0.5 * rate) + i) * 2);
      const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); fs.writeFileSync(wav, Buffer.concat([h, pcm]));
      await c.jsx('app.project.activeItem.layers.add(app.project.importFile(new ImportOptions(new File(' + J(wav.replace(/\\/g, '/')) + ')))).name="Click";1'); await select(['Click']); await c.js('App.beats(true)'); const n = +(await c.jsx('app.project.activeItem.layer("Click").property("ADBE Marker").numKeys')); assert.ok(n >= 8 && n <= 11, n + ' markers');
    });
    await test('the chat is there again after the panel reloads', async () => { await c.js('App.agent.flush();1'); const id = await c.js('App.agent.chat.id'), n = await c.js('App.agent.chat.items.length'); await reload(); assert.strictEqual(await c.js('App.agent.chat.id'), id); assert.strictEqual(await c.js('App.agent.chat.items.length'), n); });
    await test('an API key saved in plain text by version 0.1 moves to the system key store', async () => {
      if (await c.js('App.node.secrets.get("anthropic")')) { console.log('      skipped: a real key is stored'); return; }
      await c.js('(function(){var s=JSON.parse(localStorage["ma.settings"]);s.apiKey="sk-test-not-a-key";localStorage["ma.settings"]=JSON.stringify(s)})();App.saveSettings=function(){};1'); await reload(); await until('App.node.engines.claude.opts.apiKey==="sk-test-not-a-key"');
      assert.ok(!/sk-test/.test(await c.js('JSON.stringify(localStorage)'))); const raw = await c.js('App.node.fs.existsSync(App.node.path.join(App.node.store.root,"secrets.json"))?App.node.fs.readFileSync(App.node.path.join(App.node.store.root,"secrets.json"),"utf8"):""'); assert.ok(!/sk-test/.test(raw));
      await c.js('App.node.secrets.remove("anthropic").then(function(){App.node.engines.claude.opts.apiKey="";})');
    });
    await test('no page errors were logged', async () => { assert.deepStrictEqual((await c.js('App.node.log.tail(80)')).split('\n').filter((l) => /\[(page|promise|host)/.test(l)), []); });
  } finally {
    // Put the user's panel back exactly as it was.
    await c.js(`(function(){var keep=${J(before)};App.agent.flush();App.node.store.list().forEach(function(x){if(keep.indexOf(x.id)<0)App.node.store.remove(x.id)});${lists}.forEach(function(l){App.node.store.write(l[0],l[1])});App.agent.flush=function(){};App.agent.save=function(){};App.saveSettings=function(){};localStorage.clear();var s=JSON.parse(${J(saved)});for(var k in s)localStorage.setItem(k,s[k]);})();1`);
    await reload(); c.close();
  }
  console.log(failed ? failed + ' failed' : 'All live panel tests passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
