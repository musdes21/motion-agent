// UI tests: the real page in headless Edge or Chrome, with js/demo.js standing in for After Effects and the engines.
//   node test/ui/run.js [--shots <folder>]
'use strict';
const path = require('path');
const assert = require('assert');
const { launch } = require('./browser.js');
const shots = process.argv.indexOf('--shots') > 0 ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const WIDTHS = [280, 320, 360, 420, 600, 900], VIEWS = ['assistant', 'library', 'tools', 'history', 'settings'];

// Anything sticking out of the panel, or text cut without an ellipsis.
const LAYOUT = `(function(){var bad=[],W=innerWidth;if(document.documentElement.scrollWidth>W)bad.push('page scrolls sideways');
[].forEach.call(document.querySelectorAll('#app *, .onboard *, .menu *, .dialog *'),function(n){if(!n.offsetParent||n.closest('svg'))return;var r=n.getBoundingClientRect();if(!r.width||!r.height)return;var s=getComputedStyle(n),name=n.tagName.toLowerCase()+'.'+String(n.className).split(' ')[0]+' "'+n.textContent.slice(0,24)+'"';
for(var p=n.parentElement,cut=false;p;p=p.parentElement){var o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll'||(o==='hidden'&&p!==document.body)){var q=p.getBoundingClientRect();if(o!=='hidden'||r.left<q.left-1||r.right>q.right+1)cut=getComputedStyle(p).textOverflow==='ellipsis'||p.matches('pre,.table,.code pre');break;}}
if((r.left<-1||r.right>W+1)&&!cut)bad.push('outside: '+name);
if(n.children.length===0&&n.scrollWidth>n.clientWidth+1&&s.overflowX!=='visible'&&s.textOverflow!=='ellipsis'&&!n.matches('input,textarea,select,pre,code'))bad.push('cut: '+name);
if(n.matches('.scroll,.log')&&n.scrollWidth>n.clientWidth+1)bad.push('scrolls sideways: '+name);
if(n.matches('button')){[].forEach.call(n.querySelectorAll('span'),function(c){var k=c.getBoundingClientRect();if(k.width&&(k.left<r.left-1||k.right>r.right+1)&&getComputedStyle(n).overflow==='visible')bad.push('spills out of button: '+name)})}});
return bad.filter(function(x,i){return bad.indexOf(x)===i}).slice(0,8)})()`;

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const last = (type) => `App.agent.chat.items.filter(function(i){return i.type===${JSON.stringify(type)}}).pop()`;
async function ask(p, text) { await p.run(`App.composerSet(${JSON.stringify(text)})`); await p.click('.send'); }
const done = (p) => p.until('!App.agent.run && App.agent.chat.items.length > 1', 30000);

for (const lang of ['ar', 'en']) {
  test('layout: every view, every width, ' + lang, async (p) => {
    const bad = [];
    for (const w of WIDTHS) {
      await p.size(w, 760); await p.open('fast=1&lang=' + lang);
      await ask(p, lang === 'ar' ? 'حرّك العنوان الفرعي داخل Summer Launch' : 'Animate the subtitle in Summer Launch'); await done(p);
      for (const v of VIEWS) {
        await p.run(`App.go('${v}')`);
        if (v === 'settings') await p.run(`App.settings.advanced=true;App.rebuild();[].forEach.call(document.querySelectorAll('.section'),function(d){d.open=true})`);
        await p.sleep(80);
        for (const b of await p.run(LAYOUT)) bad.push(w + ' ' + v + ': ' + b);
        if (shots) await p.shot(path.join(shots, `${lang}-${w}-${v}.png`));
      }
      await p.run(`App.openMotion('lower-bar')`); await p.sleep(80);
      for (const b of await p.run(LAYOUT)) bad.push(w + ' motion: ' + b);
      if (shots) await p.shot(path.join(shots, `${lang}-${w}-motion.png`));
    }
    assert.deepStrictEqual(bad, []);
  });
  test('layout: welcome, plan, setup and largest text at 280, ' + lang, async (p) => {
    const bad = []; await p.size(280, 700);
    for (const q of ['sel=', 'comp=0', 'sel=image', 'sel=shape', 'sel=audio']) { await p.open('fast=1&lang=' + lang + '&' + q); await p.run(`App.settings.size='l';App.rebuild()`); for (const b of await p.run(LAYOUT)) bad.push(q + ': ' + b); }
    await p.run(`App.settings.mode='plan';App.rebuild()`); await ask(p, 'plan'); await done(p); await p.sleep(100);
    for (const b of await p.run(LAYOUT)) bad.push('plan: ' + b);
    if (shots) await p.shot(path.join(shots, `${lang}-280-plan.png`));
    await p.click('.plan .btn', lang === 'ar' ? 'تعديل' : 'Edit'); for (const b of await p.run(LAYOUT)) bad.push('plan edit: ' + b);
    await p.open('fast=1&setup=1&codex=missing&lang=' + lang);
    for (let i = 0; i < 4; i++) { await p.sleep(400); for (const b of await p.run(LAYOUT)) bad.push('setup ' + i + ': ' + b); if (shots) await p.shot(path.join(shots, `${lang}-280-setup${i}.png`)); if (i < 3) await p.click('.ob-foot .btn.primary'); }
    assert.deepStrictEqual(bad, []);
  });
}

test('every visible text has enough contrast in both themes', async (p) => {
  await p.size(420, 760); const bad = [];
  for (const theme of ['dark', 'light']) {
    await p.open('fast=1&lang=en&theme=' + theme); await ask(p, 'Animate the subtitle'); await done(p);
    for (const v of VIEWS) {
      await p.run(`App.go('${v}')`); await p.sleep(220);
      if (shots) await p.shot(path.join(shots, `theme-${theme}-${v}.png`));
      const found = await p.run(`(function(){function rgb(s){var m=s.match(/[\\d.]+/g).map(Number);return m.length<4?m.concat(1):m}function lum(c){return [.2126,.7152,.0722].reduce(function(a,k,i){var v=c[i]/255;return a+k*(v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4))},0)}
      function back(n){var layers=[];for(;n;n=n.parentElement){var c=rgb(getComputedStyle(n).backgroundColor);if(c[3])layers.push(c);if(c[3]===1)break}var b=layers.pop()||[255,255,255,1];while(layers.length){var t=layers.pop();b=[0,1,2].map(function(i){return t[i]*t[3]+b[i]*(1-t[3])}).concat(1)}return b}
      var out={};[].forEach.call(document.querySelectorAll('#app *'),function(n){if(!n.offsetParent||n.closest('svg,:disabled,.slide')||![].some.call(n.childNodes,function(c){return c.nodeType===3&&c.data.trim()}))return;for(var q=n;q;q=q.parentElement)if(+getComputedStyle(q).opacity<1)return;var a=lum(rgb(getComputedStyle(n).color)),b=lum(back(n)),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);if(r<4.5)out[n.className+' '+n.textContent.slice(0,20)+' '+r.toFixed(2)]=1});return Object.keys(out)})()`);
      found.forEach((f) => bad.push(theme + ' ' + v + ': ' + f));
    }
  }
  assert.deepStrictEqual(bad, []);
});

test('buttons all have a name', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await ask(p, 'Animate'); await done(p);
  for (const v of VIEWS) { await p.run(`App.go('${v}')`); assert.deepStrictEqual(await p.run(`[].filter.call(document.querySelectorAll('button,input,select,textarea'),function(n){return n.offsetParent&&!(n.getAttribute('aria-label')||n.textContent.trim()||n.placeholder||(n.labels&&n.labels.length))}).map(function(n){return n.outerHTML.slice(0,90)})`), [], v); }
});

test('agent: steps, failure note, retry, before/after, undo of the whole request', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await ask(p, 'Animate the subtitle'); await done(p);
  const steps = await p.run(last('steps') + '.steps.map(function(s){return s.name+":"+s.state})');
  assert.deepStrictEqual(steps, ['get_comp:done', 'apply_motion:done', 'add_shape:done', 'set_keyframes:error', 'render_frame:done']);
  assert.ok(await p.run(`document.querySelector('.step-note.error').textContent.indexOf('No property "glow"')===0`));
  await p.until(`document.querySelector('.slide .b')`);
  assert.strictEqual(await p.run(last('summary') + '.changes'), 2);
  await p.run(`App.demoCalls.length=0`); await p.click('.summary .btn', 'Undo'); await p.click('.dialog .btn.primary');
  await p.until(`App.demoCalls.some(function(c){return c[0]==='undo_steps'&&c[1].count===2})`);
  await p.until(`document.querySelectorAll('.step.undone').length===2`);
});

test('undo stops when the user has edited since', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await ask(p, 'Animate'); await done(p);
  await p.run('App.demoEdit()'); await p.click('.summary .btn', 'Undo'); await p.until(`document.querySelector('.toast,.dialog')`, 5000);
  assert.strictEqual(await p.run(`document.querySelectorAll('.step.undone').length`), 0);
});

test('plan: nothing changes before approval; edited plan is what runs', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await p.run(`App.settings.mode='plan';App.rebuild();App.demoCalls.length=0`); await ask(p, 'Build an opener'); await done(p);
  const changing = `App.demoCalls.map(function(c){return c[0]}).filter(function(n){return /^(add_|set_|apply_|delete_|create_|run_)/.test(n)})`;
  assert.deepStrictEqual(await p.run(changing), []);
  await p.click('.plan .btn', 'Edit'); await p.click('.plan li:last-child .icon-btn[aria-label="Delete"], .plan li:last-child .plan-tools .icon-btn:last-child');
  await p.run(`(function(){var i=document.querySelector('.plan input');i.value='Animate the title slowly';i.dispatchEvent(new Event('input'))})()`);
  if (shots) await p.shot(path.join(shots, 'plan-edit.png'));
  await p.click('.plan .btn.primary'); await done(p);
  const prompt = await p.run('App.demoPrompt');
  assert.ok(prompt.includes('Animate the title slowly') && !prompt.includes('Delete the old background'));
  assert.ok((await p.run(changing)).length > 0);
  assert.strictEqual(await p.run(last('plan') + '.status'), 'approved');
});

test('scripts wait for approval; rejecting runs nothing', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await p.run('App.demoCalls.length=0'); await ask(p, 'Use a script for motion blur');
  await p.until(`document.querySelector('.approval.wait')`); if (shots) await p.shot(path.join(shots, 'approval.png'));
  await p.click('.approval .btn', 'Reject'); await done(p);
  assert.ok(!(await p.run(`App.demoCalls.some(function(c){return c[0]==='run_script'})`)));
  await ask(p, 'Use a script for motion blur'); await p.until(`document.querySelector('.approval.wait')`); await p.click('.approval.wait .btn.primary'); await done(p);
  assert.ok(await p.run(`App.demoCalls.some(function(c){return c[0]==='run_script'})`));
});

test('scope "selected layers" refuses to start with nothing selected and gives the text back', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en&sel='); await p.run(`App.settings.scope='selection';App.rebuild()`); await ask(p, 'Animate this'); await p.sleep(300);
  assert.strictEqual(await p.run(`document.querySelector('.composer textarea').value`), 'Animate this');
  assert.strictEqual(await p.run('App.agent.run'), null);
});

test('stop ends the request', async (p) => {
  await p.size(360, 760); await p.open('lang=en'); await ask(p, 'Animate'); await p.until('App.agent.run'); await p.sleep(500); await p.click('.send.stop'); await p.until('!App.agent.run', 6000);
});

test('chats: saved, restored after reload, searched, renamed, pinned, deleted with confirmation', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await ask(p, 'Animate the neon subtitle'); await done(p); await p.run(`App.go('history')`);
  const rows = `[].map.call(document.querySelectorAll('.history .row-title'),function(n){return n.textContent})`;
  assert.ok((await p.run(rows)).some((t) => t.includes('neon')));
  await p.run(`(function(){var i=document.querySelector('.history input');i.value='neon';i.dispatchEvent(new Event('input'))})()`); await p.sleep(300);
  assert.strictEqual((await p.run(rows)).length, 1);
  await p.click('.row-wrap .icon-btn'); await p.click('.menu-item', 'Rename'); await p.run(`document.querySelector('.dialog input').value='Neon title'`); await p.click('.dialog .btn.primary'); await p.sleep(80);
  await p.run(`(function(){var i=document.querySelector('.history input');i.value='';i.dispatchEvent(new Event('input'))})()`); await p.sleep(300);
  assert.ok((await p.run(rows)).includes('Neon title'));
  const n = (await p.run(rows)).length;
  await p.click('.row-wrap.on .icon-btn'); await p.click('.menu-item.danger'); assert.strictEqual((await p.run(rows)).length, n, 'asks first'); await p.click('.dialog .btn.danger'); await p.sleep(80);
  assert.strictEqual((await p.run(rows)).length, n - 1);
});

test('the draft survives a reload and @ inserts a real layer', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await p.click('.composer textarea'); await p.type('Move @Sub'); await p.until(`document.querySelector('.mentions .menu-item')`);
  if (shots) await p.shot(path.join(shots, 'mention.png'));
  await p.key('Enter'); assert.strictEqual(await p.run(`document.querySelector('.composer textarea').value`), 'Move @"Subtitle" ');
  await p.open('fast=1&lang=en', true); assert.strictEqual(await p.run(`document.querySelector('.composer textarea').value`), 'Move @"Subtitle" ');
  await p.click('.send'); await done(p); assert.ok(/Subtitle/.test(await p.run('App.demoPrompt')));
});

test('chat mode shows code left to right, and never touches the project', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=ar'); await p.run(`App.settings.mode='chat';App.rebuild();App.demoCalls.length=0`); await ask(p, 'اشرح loopOut'); await done(p);
  assert.strictEqual(await p.run(`getComputedStyle(document.querySelector('.code pre')).direction`), 'ltr');
  assert.ok(!(await p.run(`App.demoCalls.some(function(c){return !/^(get_|begin_run|end_run|list_|render_)/.test(c[0])})`)));
  if (shots) await p.shot(path.join(shots, 'chat-ar.png'));
});

test('markdown never becomes markup', async (p) => {
  await p.open('fast=1&lang=en');
  assert.strictEqual(await p.run(`(function(){var d=document.createElement('div');d.appendChild(App.markdown('<img src=x onerror=alert(1)> [a](javascript:alert(1)) <script>1</script>'));return d.querySelectorAll('img,script,a[href^="javascript"]').length})()`), 0);
});

test('library: search, categories, settings, apply, favourites, presets', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await p.run(`App.go('library')`);
  assert.ok(await p.run(`document.querySelectorAll('.motion').length`) >= 30);
  await p.run(`(function(){var i=document.querySelector('.library input');i.value='typewriter';i.dispatchEvent(new Event('input'))})()`);
  assert.strictEqual(await p.run(`document.querySelectorAll('.motion').length`), 1);
  await p.click('.motion .fav'); await p.click('.motion-open'); await p.run('App.demoCalls.length=0'); await p.click('.foot .btn.primary');
  await p.until(`App.demoCalls.some(function(c){return c[0]==='apply_job'&&c[1].job})`);
  await p.click('.bar .icon-btn[aria-label="More"], .bar .icon-btn:last-child'); await p.click('.menu-item', 'Save'); await p.run(`document.querySelector('.dialog input').value='My type'`); await p.click('.dialog .btn.primary'); await p.sleep(100);
  assert.deepStrictEqual(await p.run(`[].map.call(document.querySelectorAll('.motion-name'),function(n){return n.textContent})`), ['My type']);
  await p.run('App.demoSelect(["shape"])'); await p.until('App.agent.ctx.types.shape'); await p.run(`App.openMotion('typewriter')`);
  assert.ok(await p.run(`document.querySelector('.foot .btn').disabled`), 'a text motion cannot be applied to a shape');
});

test('all previews draw and differ over time', async (p) => {
  await p.open('fast=1&lang=ar');
  const bad = await p.run(`MotionLibrary.filter(function(m){var c=document.createElement('canvas');c.width=160;c.height=90;var o={motion:m,params:{},lang:'ar'},n=App.preview.length(o),seen={};for(var i=0;i<12;i++){App.preview.draw(c,o,n*i/12);seen[c.toDataURL()]=1}return Object.keys(seen).length<3}).map(function(m){return m.id})`);
  assert.deepStrictEqual(bad, []);
});

test('quick tools call After Effects directly', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await p.run(`App.go('tools');App.demoCalls.length=0`);
  await p.click('.anchor button'); await p.until(`App.demoCalls.some(function(c){return c[0]==='qt_anchor'&&c[1].x===0&&c[1].y===0})`);
  await p.click('.tool-row', 'Stagger'); await p.click('.tool-body .btn.primary'); await p.until(`App.demoCalls.some(function(c){return c[0]==='qt_stagger'&&c[1].frames===3})`);
  assert.ok(await p.run('App.agent.undo.length>=2')); assert.strictEqual(await p.run(`document.querySelectorAll('#toasts .link').length`), 1, 'one undo offer, for the last change');
});

test('studio tools: scenes for a match cut, a cursor, and the scene review', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en&sel=text'); await p.run(`App.go('tools');App.demoCalls.length=0`);
  await p.click('.tool-row', 'Match cut'); await p.click('.tool-body .btn.primary'); await p.until(`/both scenes/.test(document.querySelector('#toasts').textContent)`); assert.strictEqual(await p.run(`App.demoCalls.some(function(c){return c[0]==='qt_matchcut'})`), false);
  await p.click('.scene-set .btn'); await p.until(`document.querySelectorAll('.scene-names .note')[0].textContent!=='No layers yet'`); await p.run(`App.demoSelect(['shape'])`); await p.sleep(60); await p.click('.scene-set:nth-of-type(2) .btn, .scene-set + .scene-set .btn'); await p.until(`document.querySelectorAll('.scene-names .note')[1].textContent==='Logo Mark'`);
  await p.click('.tool-body > .btn.primary, .tool-body .btn.primary'); await p.until(`App.demoCalls.some(function(c){return c[0]==='qt_matchcut'&&c[1].incoming[0]==='Logo Mark'&&c[1].layers.length===1})`);
  await p.click('.tool-row', 'Cursor'); await p.click('.tool-body .btn.primary'); await p.until(`App.demoCalls.some(function(c){return c[0]==='qt_cursor'&&c[1].click===true})`);
  await p.click('.tool-row', 'Review the scene'); await p.click('.tool-body .btn.primary'); await p.until(`document.querySelectorAll('.review li').length===3`); assert.ok(await p.run(`/missing/.test(document.querySelector('.review li').textContent)`)); await p.click('.review .link'); await p.until(`App.demoCalls.some(function(c){return c[0]==='focus_layer'&&c[1].layer===4})`);
});

for (const lang of ['ar', 'en']) for (const w of [280, 360, 600]) test('studio tools: every one opens cleanly, ' + lang + ' ' + w, async (p) => {
  await p.size(w, 760); await p.open('fast=1&lang=' + lang); await p.run(`App.go('tools')`);
  const bad = await p.run(`(function(){var out=[],q='.tool-row',n=document.querySelectorAll(q).length;for(var i=0;i<n;i++){var r=document.querySelectorAll(q)[i];if(!r.hasAttribute('aria-expanded'))continue;if(r.getAttribute('aria-expanded')!=='true')r.click();${LAYOUT}.forEach(function(b){out.push(document.querySelectorAll(q)[i].textContent+': '+b)})}return out})()`);
  if (shots && w === 360) for (const [k, i] of [['cursor', 0], ['cut', 2], ['glass', 6], ['pins', 9]]) { await p.run(`(function(){var r=document.querySelectorAll('.tool-row')[${i}+2];if(r.getAttribute('aria-expanded')!=='true')r.click();document.querySelector('.tool.open').scrollIntoView({block:'center'})})()`); await p.sleep(150); await p.shot(path.join(shots, `${lang}-tool-${k}.png`)); }
  await p.run(`App.review()`); await p.until(`document.querySelectorAll('.review li').length===3`); await p.sleep(400); for (const b of await p.run(LAYOUT)) bad.push('review: ' + b); if (shots && w === 360) await p.shot(path.join(shots, `${lang}-review.png`));
  assert.deepStrictEqual(bad, []);
});

test('lost connection is shown and nothing pretends to work', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en&offline=1'); assert.strictEqual(await p.run('App.link'), 'lost');
  assert.ok(await p.run(`!!document.querySelector('.ctx .link')`)); await ask(p, 'Animate'); await p.sleep(300); assert.strictEqual(await p.run('App.agent.run'), null);
});

test('keyboard: Alt+number, menus, Escape', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en'); await p.key('3', 'Digit3', 1); assert.strictEqual(await p.run('App.openView()'), 'tools');
  await p.click('.engine-pill'); assert.ok(await p.run(`!!document.querySelector('.menu')`)); await p.key('Escape'); assert.ok(!(await p.run(`!!document.querySelector('.menu')`)));
});

test('a long chat stays quick', async (p) => {
  await p.size(360, 760); await p.open('fast=1&lang=en');
  const ms = await p.run(`(function(){var c=App.agent.chat;for(var i=0;i<1500;i++)c.items.push({id:'x'+i,type:i%2?'assistant':'user',text:'Message '+i+' with **some** text and \`code\`'});var t=performance.now();App.emit('chat');document.querySelector('.log').offsetHeight;return performance.now()-t})()`);
  assert.ok(ms < 400, ms + ' ms'); assert.ok(await p.run(`document.querySelectorAll('.log > *').length`) < 80);
});

// Several browsers share the list. The timing test runs alone at the end so the others cannot slow it down.
(async () => {
  const only = process.env.ONLY, list = tests.filter((t) => !only || t[0].includes(only)), queue = list.filter((t) => !/quick$/.test(t[0])), alone = list.filter((t) => /quick$/.test(t[0]));
  let failed = 0;
  async function work(p, from) {
    for (let t = from.shift(); t; t = from.shift()) {
      const [name, fn] = t, at = Date.now(); p.errors.length = 0;
      try { await fn(p); assert.deepStrictEqual(p.errors, [], 'page errors'); console.log('ok    ' + name + ' (' + (Date.now() - at) + ' ms)'); } catch (e) { failed++; console.log('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 24).join('\n      ')); if (shots) await p.shot(path.join(shots, 'fail-' + failed + '.png')); }
    }
  }
  const pages = await Promise.all(Array.from({ length: Math.min(4, Math.max(1, queue.length)) }, launch));
  await Promise.all(pages.map((p) => work(p, queue)));
  await work(pages[0], alone);
  await Promise.all(pages.map((p) => p.close()));
  console.log(failed ? failed + ' failed' : 'All UI tests passed'); process.exit(failed ? 1 : 0);
})();
