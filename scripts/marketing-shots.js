// Real screenshots of the panel inside After Effects for marketing/ and the guides. The replies come from the stand-in
// engine in test/fake; the layers, animation and frames are really made in After Effects. Needs an empty, unsaved project.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), J = JSON.stringify, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { connect } = require('./ae-remote.js');
const dir = path.join(__dirname, '..', 'marketing', 'screenshots'), next = path.join(os.tmpdir(), 'ma-fake-next.txt'), fake = path.join(__dirname, '..', 'test', 'fake', process.platform === 'win32' ? 'claude.cmd' : 'claude');
const TEXT = {
  ar: { comp: 'إطلاق الصيف', title: 'حرّك أفكارك', sub: 'عنوان فرعي', subText: 'موشن عربي داخل After Effects', ask: 'حرّك العنوان كلمةً كلمة، وأضف خطًا بنفسجيًا تحته، وخلفية هادئة', say1: 'الجزء 1: الخلفية والعنوان، ثم الخط.', say: 'تم. تحرّك **العنوان** كلمةً كلمة، ويظهر **خط** بنفسجي تحته فوق خلفية هادئة.\n\n- غيّر السرعة والتتابع من لوحة Effect Controls على طبقة العنوان.', plan: 'جهّز لي خطة لافتتاحية من 5 ثوانٍ', planT: 'افتتاحية من 5 ثوانٍ', steps: [{ title: 'خلفية هادئة متدرّجة', detail: 'من 0 إلى 5 ث، حركة بطيئة', creates: ['Soft Background'] }, { title: 'تحريك العنوان بالكلمات', detail: 'يبدأ عند 0.4 ث، صعود 0.7 ث وتتابع 0.08 ث', layers: ['العنوان'] }, { title: 'رسم خط تحت العنوان', detail: 'يبدأ بعد استقرار العنوان', creates: ['Accent Line'] }], planSay: 'الخطة جاهزة للمراجعة.', layer: 'العنوان' },
  en: { comp: 'Summer Launch', title: 'Move your ideas', sub: 'Subtitle', subText: 'Motion design inside After Effects', ask: 'Animate the title word by word, add a purple line under it and a calm background', say: 'Done. The **title** comes in word by word, with a purple **line** under it over a calm background.\n\n- Change the speed and stagger in Effect Controls on the title layer.', plan: 'Plan a 5 second opener', planT: '5 second opener', steps: [{ title: 'Calm gradient background', detail: '0 to 5 s, slow movement', creates: ['Soft Background'] }, { title: 'Animate the title by word', detail: 'Starts at 0.4 s, 0.7 s rise, 0.08 s stagger', layers: ['Title'] }, { title: 'Draw a line under the title', detail: 'Starts once the title settles', creates: ['Accent Line'] }], planSay: 'The plan is ready for review.', layer: 'Title' },
};
(async () => {
  const c = await connect(), until = async (x) => { for (let i = 0; i < 300; i++) { if (await c.js('!!(' + x + ')')) return; await sleep(80); } throw new Error('Timed out: ' + x); };
  if (await c.jsx('app.project.file===null&&app.project.numItems===0') !== 'true') throw new Error('Open an empty, unsaved project first.');
  const saved = await c.js('JSON.stringify(localStorage)'), before = await c.js('App.node.store.list().map(function(x){return x.id})');
  const shot = async (name, w, h) => { await c.send('Emulation.setDeviceMetricsOverride', { width: w || 400, height: h || 800, deviceScaleFactor: 2, mobile: false }); await sleep(700); const r = await c.send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const run = async (text, calls, say, mode) => { fs.writeFileSync(next, 'CALLS:' + J(calls) + '\nSAY:' + J(say)); await c.js(`App.settings.mode=${J(mode || 'agent')};App.rebuild();App.agent.send({text:${J(text)}});1`); await sleep(500); await until('!App.agent.run'); };
  try {
    for (const lang of ['ar', 'en']) {
      await c.js(`(function(){var keep=${J(before)};App.agent.flush();App.node.store.list().forEach(function(x){if(keep.indexOf(x.id)<0)App.node.store.remove(x.id)})})();1`);
      const T = TEXT[lang];
      await c.js(`Object.assign(App.settings,${J({ lang, theme: 'dark', size: 'm', density: 'comfortable', engine: 'claude', claudePath: fake, scope: 'project', captureFrames: true, permModify: 'auto', onboarded: true })});App.saveSettings();App.applyPaths();App.engineState={claude:{state:'ready'},codex:{state:'ready'}};App.agent.open(null);App.go("assistant");App.rebuild();1`);
      await c.jsx(`app.beginUndoGroup("s");var k=app.project.items.addComp(${J(T.comp)},1920,1080,1,5,30);k.bgColor=[.09,.09,.1];k.openInViewer();app.endUndoGroup();1`);
      const font = lang === 'ar' ? 'Arial-BoldMT' : 'Arial-BoldMT';
      for (const [n, t, s, y] of [[T.sub, T.subText, 58, 690], [T.layer, T.title, 190, 500]]) await c.js(`App.host('add_text',${J({ text: t, name: n, fontSize: s, font, color: '#FFFFFF', position: [960, y] })})`);
      await c.jsx('var k=app.project.activeItem;k.time=2.4;for(var i=1;i<=k.numLayers;i++)k.layer(i).selected=i===1;1'); await c.js('App.refreshContext();1'); await sleep(600);
      await shot(lang + '-welcome');
      await run(T.ask, [['apply_motion', { motion: 'soft-orbs', time: 0, params: { length: 5 } }], ['apply_motion', { motion: 'words-rise', layers: [T.layer], time: 0.4 }], ['add_shape', { name: 'Accent Line', shape: 'rect', size: [420, 12], fill: '#8B5CF6', position: [960, 600] }], ['set_keyframes', { layer: 'Accent Line', property: 'scale', ease: 'ease-out', keys: [{ time: 1, value: [0, 100] }, { time: 1.6, value: [100, 100] }] }]], T.say);
      await until('App.agent.chat.items.some(function(i){return i.frames})'); await sleep(400); await shot(lang + '-agent');
      await c.js('App.agent.open(null);1'); await run(T.plan, [['get_comp', {}], ['propose_plan', { title: T.planT, steps: T.steps }]], T.planSay, 'plan'); await shot(lang + '-plan');
      await c.js('App.settings.mode="agent";App.go("library");1'); await shot(lang + '-library'); await shot(lang + '-library-wide', 900, 640); await c.js('App.openMotion("lower-line");1'); await sleep(1200); await shot(lang + '-motion');
      await c.js('App.go("tools");1'); await shot(lang + '-tools'); await c.js('App.openSettings("engines");1'); await sleep(200); await c.js('document.querySelectorAll(".section")[0].open=false;1'); await shot(lang + '-settings');
      await c.js('App.settings.theme="light";App.applyLook();App.go("library");App.rebuild();1'); await shot(lang + '-light');
    }
  } finally {
    await c.send('Emulation.clearDeviceMetricsOverride');
    await c.js(`(function(){var keep=${J(before)};App.agent.flush();App.node.store.list().forEach(function(x){if(keep.indexOf(x.id)<0)App.node.store.remove(x.id)});App.agent.flush=App.agent.save=App.saveSettings=function(){};localStorage.clear();var s=JSON.parse(${J(saved)});for(var k in s)localStorage.setItem(k,s[k]);location.reload()})();1`); c.close();
  }
  console.log('Saved to ' + dir);
})().catch((e) => { console.error(e.message); process.exit(1); });
