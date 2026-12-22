/* Motion Agent: the conversation: welcome screen, messages, step cards, plans, approvals and before/after. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, A = App.agent, PAGE = 60;
  var view, log, bottom, nodes, shown, stick, status, timer = 0;

  App.chatView = function () {
    nodes = {}; shown = PAGE; stick = true;
    log = el('div.log', { role: 'log', 'aria-live': 'polite', tabindex: 0, 'aria-label': t('assistant') });
    bottom = App.iconBtn('arrow-down', t('toBottom'), function () { stick = true; down(true); }, 'to-bottom');
    bottom.hidden = true;
    log.addEventListener('scroll', function () { stick = log.scrollHeight - log.scrollTop - log.clientHeight < 48; bottom.hidden = stick; });
    status = el('div.run-status', { role: 'status' });
    view = el('section.view.chat', {}, App.contextBar(), el('div.log-wrap', {}, log, bottom), status, App.composer());
    paint();
    paintRun();
    return view;
  };
  function down() { if (stick) log.scrollTop = log.scrollHeight; }
  function paint() {
    App.clear(log); nodes = {};
    var items = A.chat.items;
    if (!items.length) { log.appendChild(welcome()); return; }
    if (items.length > shown) log.appendChild(el('button.btn.earlier', { type: 'button', text: t('earlier'), onclick: function () { var h = log.scrollHeight; shown += PAGE; stick = false; paint(); log.scrollTop = log.scrollHeight - h; } }));
    items.slice(-shown).forEach(add);
    down(); requestAnimationFrame(down);
  }
  function add(item) { var n = nodes[item.id] = render(item); if (n) log.appendChild(n); }
  function swap(item) {
    var old = nodes[item.id];
    if (!old || !old.parentNode) return;
    var open = Array.prototype.map.call(old.querySelectorAll('details'), function (d) { return d.open; }), n = nodes[item.id] = render(item);
    Array.prototype.forEach.call(n.querySelectorAll('details'), function (d, i) { if (open[i]) d.open = true; });
    old.parentNode.replaceChild(n, old);
    down();
  }
  App.on('item', function (i) { if (!log) return; if (A.chat.items.length === 1) paint(); else add(i); down(); });
  App.on('update', function (i) { if (log) swap(i); });
  App.on('chat', function () { if (log) { shown = PAGE; stick = true; paint(); } });
  App.on('context', function () { var w = log && log.querySelector('.welcome'); if (w) refreshSuggest(w); });
  var deltaRaf = 0, deltaItem = null;
  App.on('delta', function (i) { deltaItem = i; if (!deltaRaf) deltaRaf = setTimeout(function () { deltaRaf = 0; if (deltaItem && deltaItem.live) swap(deltaItem); }, 60); });

  // ------------------------------------------------------------------ run status line
  function paintRun() {
    if (!status) return;
    clearInterval(timer); App.clear(status);
    var r = A.run;
    status.hidden = !r;
    if (!r) return;
    var time = el('span.run-time'), count = el('span.run-count');
    status.appendChild(el('span.dots', {}, el('i'), el('i'), el('i')));
    status.appendChild(el('span', { text: t('working') })); status.appendChild(count); status.appendChild(time);
    function tick() { time.textContent = App.elapsed(Date.now() - r.at); count.textContent = r.plan ? r.plan.steps.filter(function (s) { return s.status === 'done'; }).length + '/' + r.plan.steps.length : (r.count ? (r.count === 1 ? t('step1') : t('steps', { n: r.count })) : ''); }
    tick(); timer = setInterval(tick, 1000);
  }
  App.on('run', function () { paintRun(); down(); });

  // ------------------------------------------------------------------ welcome
  function welcome() {
    var w = el('div.welcome', {},
      el('div.hello', {}, el('img', { src: App.theme() === 'light' ? 'assets/brand/mark-light.svg' : 'assets/brand/mark.svg', alt: '', width: 44 }), el('h1', { text: t('helloTitle') }), el('p', { text: t('helloBody') })),
      el('div.suggest'));
    refreshSuggest(w);
    var skills = App.skills();
    if (skills.length) w.appendChild(el('div.block', {}, el('h2', { text: t('skills') }), el('div.skill-row', {}, skills.slice(0, 4).map(function (s) { return el('button.chip', { type: 'button', dir: 'auto', 'data-tip': App.settings.lang === 'ar' && s.descAr ? s.descAr : s.description, text: App.settings.lang === 'ar' && s.nameAr ? s.nameAr : s.name, onclick: function () { App.composerSet(App.settings.lang === 'ar' && s.promptAr ? s.promptAr : (s.prompt || s.name + ': ')); } }); }))));
    var recent = App.node.store.list().slice(0, 3);
    if (recent.length) w.appendChild(el('div.block', {}, el('div.block-head', {}, el('h2', { text: t('recent') }), el('button.link', { type: 'button', text: t('seeAll'), onclick: function () { App.go('history'); } })), recent.map(function (c) { return el('button.row', { type: 'button', onclick: function () { A.open(c.id); } }, icon('message-square'), el('span.row-main', {}, el('span.row-title', { text: c.title || t('untitledChat'), dir: 'auto' }), c.project && el('small', { text: c.project, dir: 'auto' })), el('small', { text: App.when(c.updated) })); })));
    return w;
  }
  function refreshSuggest(w) {
    var box = w.querySelector('.suggest'), list = App.suggestions(), key = App.settings.lang + list.map(function (s) { return s.key; }).join();
    if (box.getAttribute('data-key') === key) return;
    box.setAttribute('data-key', key);
    App.clear(box);
    box.appendChild(el('h2', { text: t(A.ctx && A.ctx.count ? 'suggestFor' : 'suggestStart') }));
    box.appendChild(el('div.cards', {}, list.map(function (s) { return el('button.card', { type: 'button', onclick: s.run }, icon(s.icon), el('span.card-label', { text: t(s.key) }), s.ai && el('span.card-ai', { 'data-tip': t('usesAi') }, icon('sparkles'))); })));
  }

  // ------------------------------------------------------------------ items
  function render(i) { return (R[i.type] || function () { return el('div'); })(i); }
  var R = {
    user: function (i) {
      var saved = App.node.store.read('prompts').indexOf(i.text) >= 0;
      return el('article.msg.user', { 'aria-label': t('you') },
        el('div.bubble', { dir: 'auto' }, i.text, i.atts && i.atts.length ? el('div.thumbs', {}, i.atts.map(function (a) { return el('img', { src: a.thumb, alt: a.name, 'data-tip': a.name }); })) : null),
        el('div.msg-actions', {}, App.iconBtn('copy', t('copy'), function () { App.copy(i.text); }), App.iconBtn('pencil', t('edit'), function () { App.composerSet(i.text); }), App.iconBtn('refresh-cw', t('retry'), function () { A.send({ text: i.text, atts: App.reloadAtts(i.atts), mode: i.mode === App.settings.mode ? i.mode : App.settings.mode }); }),
          App.iconBtn('star', t(saved ? 'unsavePrompt' : 'savePrompt'), function () { var p = App.node.store.read('prompts'), k = p.indexOf(i.text); if (k >= 0) p.splice(k, 1); else p.unshift(i.text); App.node.store.write('prompts', p.slice(0, 100)); swap(i); }, saved ? 'on' : '')));
    },
    assistant: function (i) {
      return el('article.msg.assistant' + (i.live ? '.live' : ''), { 'aria-label': 'Motion Agent' }, el('div.prose', {}, App.markdown(i.text)), !i.live && el('div.msg-actions', {}, App.iconBtn('copy', t('copy'), function () { App.copy(i.text); })));
    },
    notice: function (i) {
      var sign = /^signin-/.test(i.kind) ? i.kind.slice(7) : null, kind = sign ? 'warn' : i.kind;
      var n = el('div.notice' + (kind ? '.' + kind : ''), { role: kind === 'error' ? 'alert' : null }, icon(kind === 'error' ? 'circle-alert' : kind === 'warn' ? 'triangle-alert' : 'info'), el('span.notice-text', { text: i.text, dir: 'auto' }));
      if (sign && !i.closed) n.appendChild(App.btn(t('signIn'), { kind: 'primary', on: function () { App.signIn(sign, this).then(function (ok) { if (ok) { i.closed = true; i.text = t('signedIn'); i.kind = ''; swap(i); A.save(); } }); } }));
      return n;
    },
    steps: function (i) {
      var bad = i.steps.filter(function (s) { return s.state === 'error'; }).length, live = i.steps.some(function (s) { return s.state === 'running' || s.state === 'waiting'; });
      return el('div.steps', {}, el('div.steps-head', {}, icon(live ? 'loader-circle' : bad ? 'triangle-alert' : 'circle-check', live ? 'spin' : bad ? 'warn' : 'ok'), el('span', { text: i.steps.length === 1 ? t('step1') : t('steps', { n: i.steps.length }) }), bad ? el('span.bad', { text: t('failedN', { n: bad }) }) : null), i.steps.map(stepRow));
    },
    approval: function (i) {
      var title = { script: 'apScript', 'delete': 'apDelete', save: 'apSave', overwrite: 'apOverwrite', change: 'apChange' }[i.kind], wait = i.state === 'waiting' && A.decide[i.id];
      return el('div.approval' + (wait ? '.wait' : ''), { role: wait ? 'alertdialog' : null, 'aria-label': t(title) },
        el('div.ap-title', {}, icon(i.kind === 'delete' ? 'trash-2' : 'shield'), el('strong', { text: t(title) }), !wait && el('span.tag.' + (i.state === 'approved' ? 'ok' : 'off'), { text: t(i.state === 'approved' ? 'approved' : i.state === 'rejected' ? 'rejected' : 'interrupted') })),
        i.kind === 'change' && App.STEP_NAMES[i.tool] && el('p', { text: App.pick(App.STEP_NAMES[i.tool]) }), i.reason && el('p', { text: i.reason, dir: 'auto' }), i.kind === 'script' && wait && el('p.note', { text: t('apScriptNote') }),
        i.layers && el('ul.ap-list', {}, i.layers.map(function (l) { return el('li', {}, App.iso(l)); })), (i.kind === 'save' || i.kind === 'overwrite') && el('p', {}, App.iso(i.path || t('thisProject'), 'path')),
        i.detail && el('pre.ap-code', { dir: 'ltr', text: i.detail, tabindex: 0 }),
        wait && el('div.ap-actions', {}, App.btn(t('reject'), { on: function () { A.decide[i.id](false); } }), App.btn(t(i.kind === 'script' ? 'run' : i.kind === 'overwrite' ? 'replaceFile' : i.kind === 'delete' ? 'remove' : 'allow'), { kind: i.kind === 'delete' || i.kind === 'overwrite' ? 'danger' : 'primary', on: function () { A.decide[i.id](true); } })));
    },
    plan: plan,
    summary: function (i) {
      var can = i.changes && A.undoable(i.run);
      return el('div.summary', {}, el('div.sum-head', {}, icon(i.failed ? 'triangle-alert' : 'circle-check', i.failed ? 'warn' : 'ok'), el('span', { text: i.changes ? t('changesN', { n: i.changes }) : t('noChanges') }), i.failed ? el('span.bad', { text: t('failedN', { n: i.failed }) }) : null, el('span.sum-time', { text: App.elapsed(i.ms) })),
        i.frames && compareCard(i.frames),
        i.changes ? el('div.sum-actions', {}, i.frames && i.frames.before && App.btn(t('zoom'), { icon: 'maximize', on: function () { App.lightbox(i.frames.after, i.frames.before); } }), App.btn(t('refine'), { icon: 'pencil', on: function () { App.composerSet(t('refinePh')); } }), can ? App.btn(t('undoAll'), { icon: 'undo-2', on: function () { A.undoRun(i.run); } }) : null) : null);
    }
  };
  App.on('undo', function () { if (log) A.chat.items.forEach(function (i) { if (i.type === 'summary') swap(i); }); });

  // ------------------------------------------------------------------ one step
  function subject(s) {
    var a = s.input || {}, out = [], q = a.args || {};
    if (s.name === 'set_keyframes' || s.name === 'set_property' || s.name === 'set_expression') out.push(a.layer, String(a.property || '').split('>').pop());
    else if (s.name === 'apply_motion') { var m = window.MotionLibrary.filter(function (x) { return x.id === a.motion; })[0]; out.push(m ? App.pick(m.name) : a.motion, (a.layers || []).join(', ')); }
    else if (s.name === 'quick_tool') out.push(a.tool, q.edge || q.mode, (a.layers || []).join(', '));
    else if (s.name === 'run_script') out.push(a.reason);
    else if (s.name === 'add_effect') out.push(a.layer, a.effect);
    else out.push(a.name || a.text || a.layer || (a.layers || []).join(', ') || a.query || a.id || a.comp || (a.path && String(a.path).split(/[\\/]/).pop()));
    return out.filter(function (x) { return x !== undefined && x !== null && x !== ''; }).map(String).join(' · ').slice(0, 120);
  }
  function outcome(s) {
    if (s.state === 'error') return String(s.output || '').replace(/ \[line \d+\]$/, '');
    if (s.state !== 'done') return '';
    var o; try { o = JSON.parse(s.output); } catch (e) { return ''; }
    if (o && o.warnings && o.warnings.length) return o.warnings.join(' ');
    if (o && o.expressionError) return o.expressionError;
    return '';
  }
  function target(s) { var a = s.input || {}, o = null; try { o = JSON.parse(s.output); } catch (e) { /* not json */ } var l = a.layer !== undefined ? a.layer : (o && typeof o.name === 'string' && o.layer !== undefined ? o.name : (a.layers && a.layers[0])); if (l === undefined || l === null) return null; return { comp: a.comp || (o && o.comp) || undefined, layer: l }; }
  function step(s) {
    var n = App.STEP_NAMES[s.name], def = App.node.tools.BY_NAME[s.name] || {}, sub = subject(s), go = s.state === 'done' && !s.undone && s.name !== 'delete_layers' && target(s);
    var ic = { running: 'loader-circle', waiting: 'clock', done: 'check', error: 'circle-alert', interrupted: 'square' }[s.state];
    return el('details.step.' + s.state + (s.undone ? '.undone' : '') + (def.readOnly ? '.read' : ''), {},
      el('summary', {}, icon(ic, s.state === 'running' ? 'spin' : ''), el('span.step-main', {}, el('span.step-name', { text: n ? App.pick(n) : s.name }), sub && App.iso(sub, 'step-sub')), s.undone ? el('span.tag', { text: t('undone') }) : s.state === 'waiting' ? el('span.tag.warn', { text: t('waiting') }) : s.state === 'interrupted' ? el('span.tag', { text: t('interrupted') }) : s.ms > 900 ? el('small', { text: App.elapsed(s.ms) }) : null, icon('chevron-down', 'chev')),
      el('div.step-body', {},
        el('div.step-actions', {}, go && App.btn(t('goLayer'), { icon: 'crosshair', on: function () { App.host('focus_layer', go).then(function (r) { if (!r.ok) App.fail(r.error); }); } })),
        el('div.tech-label', { text: t('input') }), el('pre', { dir: 'ltr', text: JSON.stringify(s.input, null, 2).slice(0, 4000) }), s.output ? el('div.tech-label', { text: t('output') }) : null, s.output ? el('pre', { dir: 'ltr', text: pretty(s.output) }) : null));
  }
  function pretty(x) { try { return JSON.stringify(JSON.parse(x), null, 2).slice(0, 4000); } catch (e) { return x; } }
  // The outcome that matters is shown under the line, without opening the details.
  function stepRow(s) {
    var d = step(s), note = outcome(s), def = App.node.tools.BY_NAME[s.name] || {};
    var retry = s.state === 'error' && !def.readOnly && !A.run && s.name !== 'run_script';
    if (!note && !s.frame && !retry) return d;
    return el('div.step-wrap', {}, d, note && el('p.step-note' + (s.state === 'error' ? '.error' : ''), { text: note, dir: 'auto' }), s.frame && el('button.shot', { type: 'button', 'data-tip': t('zoom'), 'aria-label': t('zoom'), onclick: function () { App.lightbox(s.frame); } }, el('img', { src: s.frame, alt: '' })), retry && App.btn(t('retryStep'), { icon: 'refresh-cw', on: function () { A.retryStep(s); } }));
  }

  // ------------------------------------------------------------------ plan card
  function plan(i) {
    var wait = i.status === 'waiting', edit = wait && i.editing;
    var box = el('div.plan' + (wait ? '.wait' : ''), {}, el('div.plan-head', {}, icon('list-checks'), el('strong', { text: i.title || t('plan'), dir: 'auto' }), i.status === 'approved' && el('span.tag.ok', { text: t('planApproved') }), (i.status === 'cancelled' || i.status === 'replaced') && el('span.tag', { text: t('interrupted') })));
    var list = box.appendChild(el('ol'));
    i.steps.forEach(function (s, k) {
      var mark = s.status === 'done' ? icon('circle-check', 'ok') : s.status === 'started' ? icon('loader-circle', A.run && A.run.plan === i ? 'spin' : '') : s.status === 'skipped' ? icon('x') : el('span.n', { text: k + 1 });
      if (edit) {
        list.appendChild(el('li', {}, mark, el('div.plan-main', {}, el('input.input', { value: s.title, dir: 'auto', 'aria-label': t('planStep'), placeholder: t('planStep'), oninput: function () { s.title = this.value; } }), el('textarea.input', { value: s.detail, rows: 2, dir: 'auto', 'aria-label': t('details'), oninput: function () { s.detail = this.value; } })),
          el('div.plan-tools', {}, k ? App.iconBtn('arrow-up', t('planUp'), function () { i.steps.splice(k - 1, 0, i.steps.splice(k, 1)[0]); swap(i); }) : null, App.iconBtn('trash-2', t('remove'), function () { i.steps.splice(k, 1); swap(i); }))));
        return;
      }
      var names = function (key, v) { return v.length ? el('div.plan-names', {}, el('small', { text: t(key) }), v.map(function (n) { return App.iso(n, 'name-tag'); })) : null; };
      list.appendChild(el('li', {}, mark, el('div.plan-main', {}, el('span', { text: s.title, dir: 'auto' }), s.detail && el('small', { text: s.detail, dir: 'auto' }), names('planChanges', s.layers), names('planCreates', s.creates), s.approval && el('span.tag.warn', {}, t('planNeeds')))));
    });
    if (i.notes) box.appendChild(el('p.note', { text: i.notes, dir: 'auto' }));
    if (wait) box.appendChild(el('div.ap-actions', {},
      edit && App.btn(t('planAdd'), { icon: 'plus', on: function () { i.steps.push({ title: '', detail: '', layers: [], creates: [] }); swap(i); var f = nodes[i.id].querySelectorAll('input'); f[f.length - 1].focus(); } }),
      App.btn(t('cancel'), { disabled: !!A.run, on: function () { i.status = 'cancelled'; swap(i); A.chat.notes.push('The user cancelled your plan'); A.notice(t('planCancelled')); } }),
      App.btn(t(edit ? 'done' : 'planEdit'), { on: function () { i.steps = i.steps.filter(function (s) { return s.title.trim(); }); i.editing = !edit; swap(i); A.save(); } }),
      App.btn(t('planApprove'), { kind: 'primary', disabled: !!A.run || !i.steps.length, on: function () { i.steps = i.steps.filter(function (s) { return s.title.trim(); }); if (!i.steps.length) return; i.editing = false; swap(i); A.send({ text: t('planMsg'), plan: i, mode: 'agent' }); } })));
    return box;
  }
  App.on('run', function () { if (log) A.chat.items.forEach(function (i) { if (i.type === 'plan' && i.status === 'waiting' || i.type === 'steps' && i.steps.some(function (s) { return s.state === 'error'; })) swap(i); }); });

  // ------------------------------------------------------------------ before / after
  function compareCard(f) {
    var cap = el('div.cmp-cap', {}, el('span', { text: t(f.before ? 'compare' : 'newOnly') }), el('span', {}, App.iso(f.comp), ' · ', App.iso(App.time(f.time))));
    if (!f.before) return el('figure.cmp', {}, el('button.shot', { type: 'button', 'aria-label': t('zoom'), 'data-tip': t('zoom'), onclick: function () { App.lightbox(f.after); } }, el('img', { src: f.after, alt: t('after') })), cap);
    return el('figure.cmp', {}, slider(f), cap);
  }
  function slider(f) {
    var box = el('div.slide', { dir: 'ltr' }, el('img', { src: f.after, alt: t('after') }), el('img.b', { src: f.before, alt: t('before') }), el('span.lab.l', { text: t('before') }), el('span.lab.r', { text: t('after') }), el('i.bar'));
    var r = el('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': t('compare'), oninput: function () { box.style.setProperty('--x', this.value + '%'); } });
    box.appendChild(r); return box;
  }
  App.lightbox = function (src, before) {
    var z = 1, stage = el('div.lb-stage', {}, before ? slider({ before: before, after: src }) : el('img', { src: src, alt: '' }));
    function zoom(k) { z = Math.max(1, Math.min(4, z * k)); stage.firstChild.style.width = 100 * z + '%'; }
    stage.addEventListener('wheel', function (e) { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); } });
    App.dialog({ wide: true, node: el('div', {}, stage, el('div.lb-tools', {}, App.iconBtn('zoom-in', t('zoom'), function () { zoom(z >= 4 ? 0.25 : 1.6); }))) });
  };
})(window.App);
