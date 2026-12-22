/* Motion Agent: browser demo. Stands in for After Effects and the engines when the page is opened outside After Effects,
   for design work and UI tests. It is removed from the installed package by scripts/build.js. */
(function (App) {
  'use strict';
  if (App.cep) return;
  App.demo = true;
  window.module = { exports: {} };                    // node/tools.js is loaded right after this file
  var q = new URLSearchParams(location.search), rev = 10, runId = null, L = [
    { name: 'العنوان الرئيسي', type: 'text', arabic: true }, { name: 'Subtitle', type: 'text' }, { name: 'Logo Mark', type: 'shape' }, { name: 'Product Shot.png', type: 'image' }, { name: 'Music.wav', type: 'audio' }, { name: 'Background', type: 'solid' }];
  var comp = q.get('comp') === '0' ? null : { id: 7, name: 'Summer Launch 16x9', width: 1920, height: 1080, fps: 30, duration: 12, time: 2.4, layers: L.length };
  var sel = (q.get('sel') === null ? 'text' : q.get('sel')).split(',').filter(Boolean).map(function (x) { for (var i = 0; i < L.length; i++) if (L[i].type === x) return i; return -1; }).filter(function (i) { return i >= 0; });
  var calls = App.demoCalls = [];
  function wait(ms) { return new Promise(function (r) { setTimeout(r, q.get('fast') ? Math.min(ms, 5) : ms); }); }

  function frame() {
    var c = document.createElement('canvas'); c.width = 960; c.height = 540;
    var g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 960, 540); s.addColorStop(0, '#2B2350'); s.addColorStop(1, rev > 11 ? '#8B5CF6' : '#1C1733');
    g.fillStyle = s; g.fillRect(0, 0, 960, 540); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '600 74px Inter, sans-serif'; g.fillText(rev > 11 ? 'SUMMER LAUNCH' : 'Summer launch', 480, rev > 11 ? 270 : 300);
    if (rev > 11) { g.fillStyle = '#FBBF24'; g.fillRect(330, 310, 300, 10); }
    return c.toDataURL('image/png');
  }
  var READS = { get_context: function () { return { rev: rev, project: 'Summer Campaign', comp: comp, items: comp ? 9 : 0, count: comp ? sel.length : 0, selected: comp ? sel.map(function (i) { return { index: i + 1, name: L[i].name, type: L[i].type, arabic: L[i].arabic }; }) : [], types: comp ? sel.reduce(function (o, i) { o[L[i].type] = (o[L[i].type] || 0) + 1; return o; }, {}) : {} }; },
    get_project_info: function () { return { aeVersion: 'demo', projectFile: 'Summer Campaign.aep', unsavedChanges: true, comps: comp ? [{ name: comp.name, size: [1920, 1080], layers: L.length }] : [], activeComp: null }; },
    list_mentions: function () { return { items: L.map(function (l, i) { return { kind: 'layer', name: l.name, type: l.type, index: i + 1, comp: 'Summer Launch 16x9' }; }).concat([{ kind: 'comp', name: 'Summer Launch 16x9', type: 'comp', id: 7 }, { kind: 'item', name: 'Product Shot.png', type: 'image', id: 9 }]) }; },
    render_frame: function () { return { dataUrl: frame(), comp: comp ? comp.name : '', time: 2.4, width: 1920, height: 1080 }; },
    begin_run: function (a) { if (a.scope === 'selection' && !sel.length) throw new Error('No layers are selected. Select layers, or change the scope.'); runId = a.id; return {}; }, end_run: function () { runId = null; return {}; },
    find_audio: function () { return { path: 'demo.wav', comp: 'Summer Launch 16x9', layer: 5, startTime: 0, inPoint: 0, outPoint: 12, stretch: 100 }; }, focus_layer: function () { return {}; },
    selected_names: function () { if (!sel.length) throw new Error('Select at least one layer first.'); return { comp: comp.name, names: sel.map(function (i) { return L[i].name; }) }; },
    review_scene: function () { return { comp: comp.name, layers: L.length, total: 3, issues: [{ level: 'tip', code: 'still', time: 4, seconds: 5.5 }, { level: 'warn', code: 'linear', layer: 'Subtitle', index: 2, time: 1.2 }, { level: 'error', code: 'missing', layer: 'Product Shot.png', index: 4 }] }; },
    get_comp: function () { return { name: 'Summer Launch 16x9' }; }, capture_motion: function () { return { name: 'Logo Mark', job: { kind: 'layer', at: 'in', tracks: [{ prop: 'opacity', keys: [{ t: 0, v: 0 }, { t: 0.5, v: 100 }] }] } }; },
    undo_steps: function (a) { if (a.expect !== rev) return { undone: 0, blocked: true }; rev++; return { undone: a.count }; } };
  App.connectHost = function () { return wait(q.get('offline') ? 1 : 200).then(function () { if (q.get('offline')) throw new Error('offline'); return 'demo'; }); };
  App.host = function (name, args, id) {
    calls.push([name, args, id || null]);
    return wait(READS[name] ? 10 : 120).then(function () {
      if (q.get('offline')) return { ok: false, lost: true, error: App.t('disconnected') };
      var before = rev;
      try {
        if (READS[name]) return { ok: true, result: JSON.parse(JSON.stringify(READS[name](args))), before: before, rev: rev, changed: false };
        if (id && id !== runId) throw new Error('This request has ended. Nothing was changed.');
        if (args.fail || (name === 'set_keyframes' && args.property === 'glow')) throw new Error('No property "glow" on "Subtitle". It has: position, scale, rotation, opacity.');
      } catch (e) { return { ok: false, error: e.message, before: before, rev: rev, changed: false }; }
      rev++;
      return { ok: true, result: { comp: comp && comp.name, layer: 1, name: args.name || 'Subtitle', applied: [], warnings: [] }, before: before, rev: rev, changed: true };
    });
  };
  App.demoSelect = function (types) { sel = types.map(function (x) { for (var i = 0; i < L.length; i++) if (L[i].type === x) return i; return 0; }); App.refreshContext(); };
  App.demoEdit = function () { rev++; };
  App.applyPaths = function () {};

  // ------------------------------------------------------------------ in-memory services
  var chats = {}, lists = {}, copy = function (v) { return JSON.parse(JSON.stringify(v)); }, n = 0;
  function meta(c) { return { id: c.id, title: c.title, engine: c.engine, created: c.created, updated: c.updated, pinned: !!c.pinned, project: c.project }; }
  var store = { root: '', newId: function () { return 'demo-' + Date.now().toString(36) + (n++); }, list: function () { return Object.keys(chats).map(function (k) { return meta(chats[k]); }).sort(function (a, b) { return (b.pinned - a.pinned) || (b.updated - a.updated); }); },
    save: function (c) { chats[c.id] = copy(c); }, get: function (id) { return chats[id] ? copy(chats[id]) : null; }, patch: function (id, o) { Object.assign(chats[id], o); }, remove: function (id) { delete chats[id]; },
    search: function (s) { s = s.trim().toLowerCase(); return store.list().filter(function (m) { return !s || JSON.stringify(chats[m.id]).toLowerCase().indexOf(s) >= 0; }); }, read: function (k) { return copy(lists[k] || []); }, write: function (k, v) { lists[k] = copy(v); } };
  if (!q.get('empty')) [['مقدمة إعلان الصيف مع عنوان حركي', 'Summer Campaign.aep', 1, 36e5], ['Lower third for the interview', 'Interview S02.aep', 0, 9e7], ['شرح تعبير loopOut', null, 0, 4e8]].forEach(function (c, i) { var id = 'demo-seed-' + i; chats[id] = { id: id, title: c[0], project: c[1], pinned: !!c[2], engine: i === 1 ? 'codex' : 'claude', created: 1, updated: Date.now() - c[3], sessions: {}, notes: [], items: [{ id: 'i1', type: 'user', text: c[0] }, { id: 'i2', type: 'assistant', text: App.settings.lang === 'ar' ? 'محادثة تجريبية محفوظة.' : 'A saved demo chat.' }], next: 2 }; });

  function Engine(name) { this.name = name; this.opts = {}; this.h = {}; this.running = false; }
  Engine.prototype.on = function (e, f) { (this.h[e] = this.h[e] || []).push(f); };
  Engine.prototype.emit = function (e, v) { (this.h[e] || []).forEach(function (f) { f(v); }); };
  Engine.prototype.signIn = function () { return wait(300); };
  Engine.prototype.stop = function () { this.stopped = true; };
  Engine.prototype.start = function (o) {
    var self = this, k = 0, ar = App.settings.lang === 'ar', mode = o.mcpUrl; self.running = true; self.stopped = false; App.demoPrompt = o.prompt;
    var chain = Promise.resolve(), then = function (f) { chain = chain.then(function () { return self.stopped ? null : f(); }); };
    function say(text) { then(function () { if (self.name === 'codex') return wait(400).then(function () { self.emit('text', text); }); var parts = text.match(/[\s\S]{1,14}/g), i = 0; return new Promise(function (ok) { (function go() { if (self.stopped) { ok(); return; } if (i < parts.length) { self.emit('delta', parts[i++]); setTimeout(go, q.get('fast') ? 1 : 26); } else { self.emit('text', text); ok(); } })(); }); }); }
    function tool(name, input) { then(function () { var id = 'd' + (++k) + Date.now(); self.emit('tool_use', { id: id, name: 'mcp__ae__' + name, input: input }); return App.agent.callTool(name, input, mode).then(function (r) { return wait(250).then(function () { self.emit('tool_result', { id: id, content: r.content, isError: r.isError }); }); }); }); }
    then(function () { self.emit('init', { sessionId: 'demo', mcpServers: [{ name: 'ae', status: 'connected' }] }); return wait(400); });
    if (mode === 'chat') say(ar ? '`loopOut("cycle")` يكرر الإطارات المفتاحية بلا نهاية. **جرّبه** على خاصية `Rotation`:\n\n```js\nloopOut("cycle", 0)\n```\n\n- يبدأ التكرار بعد آخر إطار مفتاحي.\n- غيّر `0` إلى عدد المقاطع المطلوب تكرارها.' : '`loopOut("cycle")` repeats the keyframes forever. **Try it** on `Rotation`:\n\n```js\nloopOut("cycle", 0)\n```\n\n- The loop starts after the last keyframe.\n- Change `0` to the number of segments to repeat.');
    else if (mode === 'plan') { tool('get_comp', {}); tool('propose_plan', ar ? { title: 'افتتاحية Summer Launch', steps: [{ title: 'تحريك العنوان بالكلمات', detail: 'صعود 0.7 ث مع تتابع 0.08 ث', layers: ['العنوان الرئيسي'] }, { title: 'رسم خط تحت العنوان', detail: 'يبدأ بعد استقرار العنوان', creates: ['Accent Line'] }, { title: 'حذف الخلفية القديمة', layers: ['Background'], approval: true }], notes: 'افترضت أن المدة الكاملة 5 ثوانٍ.' } : { title: 'Summer Launch opener', steps: [{ title: 'Animate the title by word', detail: '0.7 s rise, 0.08 s stagger', layers: ['Main Title'] }, { title: 'Draw a line under the title', detail: 'Starts once the title settles', creates: ['Accent Line'] }, { title: 'Delete the old background', layers: ['Background'], approval: true }], notes: 'I assumed a total length of 5 seconds.' }); say(ar ? 'الخطة جاهزة للمراجعة.' : 'The plan is ready for review.'); }
    else {
      say(ar ? 'الجزء 1: أحرّك العنوان الفرعي وأضيف خطًا بلون العلامة.' : 'Part 1: animate the subtitle and add an accent line.');
      if (/approved_plan/.test(o.prompt)) tool('report_progress', { step: 1, status: 'started' });
      tool('get_comp', { comp: 'Summer Launch 16x9' }); tool('apply_motion', { motion: 'words-rise', layers: ['Subtitle'] }); tool('add_shape', { name: 'Accent Line', shape: 'rect', size: [300, 10], fill: '#FBBF24' });
      if (/approved_plan/.test(o.prompt)) { tool('report_progress', { step: 1, status: 'done' }); tool('report_progress', { step: 2, status: 'done' }); }
      tool('set_keyframes', { layer: 'Subtitle', property: 'glow', keys: [{ time: 0, value: 0 }] }); tool('render_frame', { time: 2.4 });
      if (/script|سكربت/.test(o.prompt.split('</ae_context>')[1])) tool('run_script', { code: 'app.project.activeItem.motionBlur = true;', reason: ar ? 'تفعيل ضبابية الحركة للتركيب.' : 'Turn on motion blur for the composition.' });
      say(ar ? 'تم. حرّكت **Subtitle** وأضفت **Accent Line** في `Summer Launch 16x9`.\n\nيمكنك تعديل السرعة من المؤثر `MA Progress`.' : 'Done. I animated **Subtitle** and added **Accent Line** in `Summer Launch 16x9`.\n\nChange the speed with the `MA Progress` effect.');
    }
    chain.then(function () { self.emit('result', { ok: true, sessionId: 'demo', turns: 3, durationMs: 4000 }); self.running = false; self.emit('exit', { code: 0, stopped: self.stopped }); });
  };
  App.node = { ext: '', get tools() { return window.module.exports; }, store: store, product: { version: '1.0.0', channel: 'demo', links: { support: 'https://github.com/musdes21/motion-agent/issues', docs: 'https://github.com/musdes21/motion-agent' }, updates: {} }, bridge: { start: function () { return Promise.resolve(); }, stop: function () {}, url: function (m) { return m; } },
    engines: { claude: new Engine('claude'), codex: new Engine('codex') }, secrets: { get: function () { return Promise.resolve(''); }, set: function () { return Promise.resolve(); }, remove: function () { return Promise.resolve(); } },
    diag: { checkClaude: function () { return wait(300).then(function () { return { engine: 'claude', state: q.get('claude') || 'ready', version: 'demo' }; }); }, checkCodex: function () { return wait(300).then(function () { return { engine: 'codex', state: q.get('codex') || 'signin', version: 'demo' }; }); }, redact: function (s) { return s; } },
    log: { add: function (w, m) { (App.demoLog = App.demoLog || []).push(w + ': ' + m); }, tail: function () { return (App.demoLog || []).join('\n'); }, clear: function () { App.demoLog = []; } }, license: { status: function () { return { state: 'off', usable: true }; } }, updater: {},
    media: { ffmpeg: function () { return 'ffmpeg'; }, whisper: function () { return null; }, detectBeats: function () { return wait(200).then(function () { return { bpm: 120, mode: 'grid', beats: [0.5, 1, 1.5, 2, 2.5, 3] }; }); }, skillDirs: function () { return [{}, { dir: '' }]; }, readSkill: function () { return {}; }, listSkills: function () { return [{ name: 'Beat sync', description: 'Cut or pulse animation on the beats of a music track.' }, { name: 'Kinetic title', description: 'Bold title that builds word by word.' }, { name: 'Lower third', description: 'Name and title bar.' }]; } } };
  if (q.get('lang')) App.settings.lang = q.get('lang');
  if (q.get('theme')) App.settings.theme = q.get('theme');
  App.settings.onboarded = !q.get('setup');
})(window.App);
