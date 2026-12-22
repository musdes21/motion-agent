/* Motion Agent: one request from start to finish: the engine, the tools it calls, approvals, undo and saving. */
(function (App) {
  'use strict';
  var t = App.t, HISTORY_CHARS = 9000;
  var A = App.agent = { chat: null, run: null, undo: [], ctx: null };
  var approvals = [];

  function result(o, isError) { return { content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }], isError: !!isError }; }
  function short(n) { return String(n).replace(/^mcp__ae__/, ''); }
  A.short = short;

  // ------------------------------------------------------------------ conversations
  A.blank = function () { return { id: App.node.store.newId(), title: '', engine: App.settings.engine, created: Date.now(), updated: Date.now(), pinned: false, project: null, sessions: {}, notes: [], items: [] }; };
  var saveTimer = 0, saving = null;
  function writeChat() {
    clearTimeout(saveTimer); saveTimer = 0;
    var c = saving; saving = null;
    if (!c || !c.items.length) return;
    try { App.node.store.save(c); App.emit('chats'); } catch (e) { App.log('save', e.message); App.toast(e.message, { kind: 'error' }); }
  }
  A.flush = writeChat;
  A.save = function (now) { if (saving && saving !== A.chat) writeChat(); saving = A.chat; saving.updated = Date.now(); if (now) writeChat(); else if (!saveTimer) saveTimer = setTimeout(writeChat, 800); };
  A.open = function (id) {
    if (A.run) { App.toast(t('busy'), { kind: 'warn' }); return false; }
    writeChat();
    var c = id ? App.node.store.get(id) : A.blank();
    if (!c || !Array.isArray(c.items)) { App.toast(t('noFound'), { kind: 'warn' }); return false; }
    c.sessions = c.sessions || {}; c.notes = c.notes || [];
    // Undo is only offered for work done since the panel was opened.
    A.chat = c;
    if (id) localStorage.setItem('ma.chat', id); else localStorage.removeItem('ma.chat');
    App.emit('chat');
    return true;
  };
  function push(item) { item.id = 'i' + (A.chat.next = (A.chat.next || 0) + 1); A.chat.items.push(item); App.emit('item', item); return item; }
  function changed(item) { App.emit('update', item); A.save(); }
  A.notice = function (text, kind) { closeSteps(); push({ type: 'notice', text: text, kind: kind || '' }); A.save(); };

  // ------------------------------------------------------------------ steps
  function closeSteps() { if (A.run) { A.run.group = null; A.run.live = null; } }
  function addStep(u) {
    var r = A.run, name = short(u.name);
    r.live = null;
    if (name === 'propose_plan' || name === 'report_progress') { r.steps[u.id] = { hidden: true, name: name }; return; }
    if (!r.group) r.group = push({ type: 'steps', steps: [], at: Date.now() });
    var s = { id: u.id, name: name, input: u.input || {}, state: 'running', at: Date.now() };
    r.steps[u.id] = s; r.count++;
    s.group = r.group.id;
    r.group.steps.push(s);
    changed(r.group);
  }
  function groupOf(s) { return A.chat.items.filter(function (i) { return i.id === s.group; })[0]; }
  function touch(s) { var g = groupOf(s); if (g) changed(g); }
  function finishStep(x) {
    var s = A.run && A.run.steps[x.id];
    if (!s || s.hidden) return;
    s.state = x.isError ? 'error' : 'done';
    s.ms = Date.now() - s.at;
    var text = typeof x.content === 'string' ? x.content : (Array.isArray(x.content) ? x.content : []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('\n');
    s.output = text.length > 4000 ? text.slice(0, 4000) + '…' : text;
    if (x.isError) A.run.failed++;
    touch(s);
    App.refreshContext();
  }
  /** The step on screen that a tool call belongs to (the engine announces the step, the bridge gets the call). */
  function claim(name, args) {
    var tries = 0, key = JSON.stringify(args || {});
    return new Promise(function (resolve) {
      (function look() {
        var r = A.run, found = null, k, s;
        if (!r) { resolve(null); return; }
        for (k in r.steps) { s = r.steps[k]; if (s.name === name && !s.claimed && s.state === 'running') { if (JSON.stringify(s.input) === key) { found = s; break; } found = found || s; } }
        if (found) { found.claimed = true; resolve(found); } else if (++tries > 8) resolve(null); else setTimeout(look, 50);
      })();
    });
  }

  // ------------------------------------------------------------------ undo journal
  A.record = function (r, label, o) {
    if (!r || !r.ok || !r.changed) return;
    o = o || {};
    A.undo.push({ before: r.before, rev: r.rev, rev0: r.rev, label: label, step: o.step || null, run: o.run || null });
    if (A.undo.length > 200) A.undo.shift();
    if (A.run && o.run === A.run.id) A.run.changes++;
    App.emit('undo');
  };
  function popUndone(n, rev) {
    for (var i = 0; i < n; i++) {
      var e = A.undo.pop(), prev = A.undo[A.undo.length - 1];
      if (e.step) { e.step.undone = true; touch(e.step); }
      if (e.run) A.chat.notes.push('The user undid your step: ' + e.label);
      if (prev && prev.rev0 === e.before) prev.rev = rev;       // nothing happened in between: still ours to undo
    }
    App.emit('undo'); App.refreshContext();
  }
  /** How many of the latest changes belong to this request with no other edit in between. */
  A.undoable = function (runId) {
    var n = 0, i;
    for (i = A.undo.length - 1; i >= 0 && A.undo[i].run === runId; i--) {
      if (n && A.undo[i].rev0 !== A.undo[i + 1].before) break;
      n++;
    }
    return n;
  };
  A.undoSteps = function (n) {
    var top = A.undo[A.undo.length - 1];
    if (!top || A.run) return Promise.resolve(false);
    var sure = top.rev === null ? App.dialog({ title: t('undo'), body: t('undoUnsure'), ok: t('undo') }) : Promise.resolve(true);
    return sure.then(function (ok) {
      if (!ok) return false;
      return App.host('undo_steps', { count: n, expect: top.rev === null ? undefined : top.rev }).then(function (r) {
        if (!r.ok) { App.fail(r.error, 'undo'); return false; }
        if (r.result.blocked) { App.toast(t('undoBlocked'), { kind: 'warn' }); return false; }
        popUndone(n, r.rev);
        App.toast(t('undoneN', { n: n === 1 ? top.label : n }));
        return true;
      });
    });
  };
  A.undoRun = function (runId) {
    var all = A.undo.filter(function (e) { return e.run === runId; }).length, n = A.undoable(runId);
    if (!n) { App.toast(t(all ? 'undoBlocked' : 'nothingUndo'), { kind: 'warn' }); return; }
    App.dialog({ title: t('undoAll'), body: n < all ? t('partUndo', { n: n }) : t('undoAllQ', { n: n }), ok: t('undo') }).then(function (ok) { if (ok) A.undoSteps(n); });
  };

  // ------------------------------------------------------------------ frames
  var loadImage = App.loadImage = function (src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error('The image could not be read.')); }; i.src = src; }); };
  // Some CEP builds drop draws until the first canvas readback, which gives black frames.
  App.context2d = function (c) { var g = c.getContext('2d'); if (!g) throw new Error('Could not initialize the image canvas.'); g.getImageData(0, 0, 1, 1); return g; };
  App.scaleImage = function (img, max, type, q, bg) {
    var s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
    var g = App.context2d(c);
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(type, q);
  };
  function waitFile(p, ms) {
    var fs = App.node.fs, start = Date.now(), last = -1;
    return new Promise(function (ok, no) {
      (function poll() {
        var size = -1;
        try { size = fs.statSync(p).size; } catch (e) { size = -1; }
        if (size > 0 && size === last) { ok(); return; }
        last = size;
        if (Date.now() - start > ms) { no(new Error('After Effects did not finish the frame in time.')); return; }
        setTimeout(poll, 120);
      })();
    });
  }
  /** Render a real frame. Resolves {comp, time, width, height, full, thumb}. */
  A.frame = function (args, max) {
    return App.host('render_frame', args).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      var f = r.result, ready = f.dataUrl ? Promise.resolve(f.dataUrl) : waitFile(f.path, 25000).then(function () { return 'data:image/png;base64,' + App.node.fs.readFileSync(f.path).toString('base64'); });
      return ready.then(loadImage).then(function (img) {
        if (f.path) { try { App.node.fs.unlinkSync(f.path); } catch (e) { /* cleaned at the next start */ } }
        return { comp: f.comp, time: f.time, width: f.width, height: f.height, full: App.scaleImage(img, max || 1024, 'image/jpeg', 0.86, '#000'), thumb: App.scaleImage(img, 720, 'image/jpeg', 0.8, '#000') };
      });
    });
  };

  // ------------------------------------------------------------------ approvals
  A.ask = function (kind, args, step) {
    return new Promise(function (resolve) {
      var item = push({ type: 'approval', kind: kind, detail: kind === 'script' ? args.code : null, reason: args.reason || '', path: args.path || '', layers: kind === 'delete' ? (args.layers || []).map(String) : null, tool: step ? step.name : args.tool, state: 'waiting' });
      if (step) { step.state = 'waiting'; touch(step); }
      function decide(ok, silent) {
        var i = approvals.indexOf(cancel);
        if (i < 0) return;
        approvals.splice(i, 1);
        item.state = ok ? 'approved' : (silent ? 'cancelled' : 'rejected');
        if (step) { step.state = 'running'; touch(step); }
        A.decide[item.id] = null; changed(item); resolve(ok);
      }
      function cancel() { decide(false, true); }
      approvals.push(cancel);
      A.decide[item.id] = decide;
      if (A.run) A.run.group = null;
      App.emit('update', item);
    });
  };
  A.decide = {};

  function overwrites(p) {
    var N = App.node;
    return App.host('get_project_info', {}).then(function (r) {
      var cur = r.ok && r.result.projectFile ? N.path.resolve(r.result.projectFile).toLowerCase() : '';
      return N.fs.existsSync(p) && N.path.resolve(p).toLowerCase() !== cur;
    });
  }
  function gate(def, args, step) {
    var s = App.settings, name = def.name;
    if (def.readOnly) return Promise.resolve(true);
    if (s.permModify === 'never') return Promise.reject(new Error('The user turned off changes to the project in Settings > Permissions. Do not retry; tell them.'));
    if (def.approval === 'always') return A.ask('script', args, step);
    if (name === 'delete_layers' && s.confirmDelete) return A.ask('delete', args, step);
    if (name === 'save_project') return (args.path ? overwrites(args.path) : Promise.resolve(false)).then(function (yes) { return yes ? A.ask('overwrite', args, step) : (s.confirmSave || s.permModify === 'ask' ? A.ask('save', args, step) : true); });
    if (s.permModify === 'ask') return A.ask('change', Object.assign({}, args, { tool: name }), step);
    return Promise.resolve(true);
  }

  // ------------------------------------------------------------------ tools (called by the engine through the local bridge)
  A.callTool = function (name, args, mode, known) {
    var T = App.node.tools, def = Object.prototype.hasOwnProperty.call(T.BY_NAME, name) && T.BY_NAME[name], run = A.run;
    args = args && typeof args === 'object' ? args : {};
    if (!def) return Promise.resolve(result('Unknown tool: ' + name, true));
    if (!run) return Promise.resolve(result('This request has ended. Nothing was changed.', true));
    // The mode comes from the bridge address and from the panel; the stricter one wins.
    if (!def.readOnly && (mode !== 'agent' || run.mode !== 'agent')) return Promise.resolve(result('This mode is read-only. Nothing was changed. Ask the user to switch to Agent mode.', true));
    return (known ? Promise.resolve(known) : claim(name, args)).then(function (step) {
      return gate(def, args, step).then(function (ok) {
        if (!ok) return result('The user rejected this step. Do not retry it; continue without it or ask what they want instead.', true);
        if (A.run !== run) return result('This request has ended. Nothing was changed.', true);
        if (def.runner === 'node') return nodeTool(name, args, run, step);
        if (def.runner === 'panel') return panelTool(name, args, run, step);
        if (name === 'render_frame') return A.frame({ comp: args.comp, time: args.time }, args.maxSize || 1024).then(function (f) {
          if (step) { step.frame = f.thumb; touch(step); }
          return { content: [{ type: 'image', data: f.full.split(',')[1], mimeType: 'image/jpeg' }, { type: 'text', text: JSON.stringify({ comp: f.comp, time: f.time, size: [f.width, f.height] }) }] };
        });
        return App.host(name, args, def.readOnly ? null : run.id).then(function (r) { A.record(r, stepLabel(name, args), { step: step, run: run.id }); return r.ok ? result(r.result) : result(r.error, true); });
      });
    }).catch(function (e) { App.log('tool ' + name, e.message); return result(e.message, true); });
  };
  function stepLabel(name, args) { var n = App.STEP_NAMES[name]; return (n ? App.pick(n) : name) + (args && (args.name || args.layer) ? ' · ' + (args.name || args.layer) : ''); }
  A.stepLabel = stepLabel;

  function nodeTool(name, args, run, step) {
    var M = App.node.media, ext = App.node.ext;
    if (name === 'list_skills') return Promise.resolve(result({ skills: M.listSkills(ext), userFolder: M.skillDirs(ext)[1].dir }));
    if (name === 'read_skill') return Promise.resolve(result(M.readSkill(ext, args.id)));
    if (name === 'detect_beats') return M.detectBeats(args).then(function (r) { return result(r); });
    if (name === 'analyze_reference') return M.analyzeReference(args).then(function (r) {
      var c = [{ type: 'text', text: JSON.stringify(r.meta) }];
      r.images.forEach(function (im) { c.push({ type: 'text', text: 'Frame at ' + im.time + 's' }, { type: 'image', data: im.data, mimeType: 'image/jpeg' }); });
      if (r.images.length && step) { step.frame = 'data:image/jpeg;base64,' + r.images[Math.floor(r.images.length / 2)].data; touch(step); }
      return { content: c };
    });
    if (name === 'add_beat_markers') return A.beatMarkers(args, run.id, step).then(function (o) { return result(o); });
    return Promise.resolve(result('Unknown tool: ' + name, true));
  }
  A.beatMarkers = function (a, runId, step) {
    return App.node.media.detectBeats({ path: a.path, mode: a.mode, sensitivity: a.sensitivity }).then(function (b) {
      var times = b.beats;
      if (b.strength && a.minStrength) times = times.filter(function (x, k) { return b.strength[k] >= a.minStrength; });
      if (a.every > 1) times = times.filter(function (x, k) { return k % a.every === 0; });
      if (!times.length) throw new Error(t('noBeats'));
      var off = a.offset !== undefined ? Promise.resolve(a.offset) : (a.layer !== undefined ? App.host('get_layer', { comp: a.comp, layer: a.layer }).then(function (r) { return r.ok ? (r.result.startTime || 0) : 0; }) : Promise.resolve(0));
      return off.then(function (o) {
        var m = times.slice(0, 1000).map(function (x, i) { return { time: Math.round((x + o) * 1000) / 1000, comment: 'beat ' + (i + 1), label: a.label }; });
        return App.host('add_marker', { comp: a.comp, layer: a.layer, markers: m }, runId).then(function (r) {
          if (!r.ok) throw new Error(r.error);
          A.record(r, stepLabel('add_beat_markers'), { step: step, run: runId });
          return { bpm: b.bpm, added: m.length, mode: b.mode, first: m.slice(0, 8).map(function (x) { return x.time; }), offset: o };
        });
      });
    });
  };
  /** Apply a library motion or a preset. Shared by the Library and the assistant. */
  A.applyMotion = function (motion, params, o, runId, step) {
    var C = window.MotionCore, job = C.resolve(motion, params, App.settings.lang), args = Object.assign({}, o), ready = Promise.resolve(job);
    if (job.kind === 'beat') ready = App.host('find_audio', { comp: o.comp }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      return App.node.media.detectBeats({ path: r.result.path, mode: 'grid' }).then(function (b) {
        var k = (r.result.stretch || 100) / 100, a = r.result, beats = b.beats.map(function (x) { return a.startTime + x * k; }).filter(function (x) { return x >= Math.max(0, a.inPoint) && x <= a.outPoint; });
        if (!beats.length) throw new Error(t('noBeats'));
        return C.expandBeats(job, beats.slice(0, 400), 1 / ((A.ctx && A.ctx.comp && A.ctx.comp.fps) || 30));
      });
    });
    return ready.then(function (j) {
      args.job = j;
      return App.host('apply_job', args, runId).then(function (r) { A.record(r, typeof motion.name === 'string' ? motion.name : App.pick(motion.name), { step: step, run: runId }); if (!r.ok) throw new Error(r.error); return r.result; });
    });
  };
  function panelTool(name, args, run, step) {
    var L = window.MotionLibrary, i;
    if (name === 'list_motions') return Promise.resolve(result({ motions: L.filter(function (m) { return !args.category || m.cat.indexOf(args.category) >= 0; }).map(function (m) {
      return { id: m.id, name: m.name.en, about: m.desc.en, categories: m.cat, needs: m.needs === 'none' ? 'nothing (creates its own layers)' : m.needs + ' layer(s)', params: (m.params || []).map(function (p) { return p.type === 'number' ? { id: p.id, min: p.min, max: p.max, 'default': p.def, unit: p.unit || undefined } : { id: p.id, type: p.type, 'default': p.def && p.def.en ? p.def.en : p.def, options: p.options ? p.options.map(function (o) { return o.id; }) : undefined }; }) };
    }) }));
    if (name === 'apply_motion') {
      var m = L.filter(function (x) { return x.id === args.motion; })[0];
      if (!m) return Promise.resolve(result('No motion "' + args.motion + '". Call list_motions for the ids.', true));
      var o = {}; ['comp', 'layers', 'time', 'gap', 'replace'].forEach(function (k) { if (args[k] !== undefined) o[k] = args[k]; });
      return A.applyMotion(m, args.params, o, run.id, step).then(function (r) { return result(r); });
    }
    if (name === 'quick_tool') {
      if (!Object.prototype.hasOwnProperty.call(App.node.tools.QUICK, args.tool)) return Promise.resolve(result('Unknown quick tool. Use one of: ' + Object.keys(App.node.tools.QUICK).join(', '), true));
      return App.host('qt_' + args.tool, Object.assign({}, args.args, { comp: args.comp, layers: args.layers }), run.id).then(function (r) { A.record(r, stepLabel(name), { step: step, run: run.id }); return r.ok ? result(r.result) : result(r.error, true); });
    }
    if (name === 'propose_plan') {
      if (run.mode !== 'plan') return Promise.resolve(result('Plans are only used in Plan mode.', true));
      var steps = (Array.isArray(args.steps) ? args.steps : []).slice(0, 40).map(function (s) { var list = function (v) { return (Array.isArray(v) ? v : []).map(String).slice(0, 20); }; return { title: String(s.title || ''), detail: String(s.detail || ''), layers: list(s.layers), creates: list(s.creates), approval: !!s.approval }; }).filter(function (s) { return s.title; });
      if (!steps.length) return Promise.resolve(result('The plan has no steps.', true));
      A.chat.items.forEach(function (x) { if (x.type === 'plan' && x.status === 'waiting') { x.status = 'replaced'; changed(x); } });
      closeSteps();
      push({ type: 'plan', title: String(args.title || ''), notes: String(args.notes || ''), steps: steps, status: 'waiting', scope: run.scope, selection: run.selection });
      A.save();
      return Promise.resolve(result('The plan is on the user\'s screen. Stop here with at most one short sentence. They will edit, approve or cancel it.'));
    }
    if (name === 'report_progress') {
      i = Math.round(args.step) - 1;
      if (run.plan && run.plan.steps[i]) { run.plan.steps[i].status = args.status; changed(run.plan); }
      return Promise.resolve(result('ok'));
    }
    return Promise.resolve(result('Unknown tool: ' + name, true));
  }

  // ------------------------------------------------------------------ prompt
  function transcript(items) {
    var out = [], n = 0, i, s;
    for (i = items.length - 1; i >= 0 && n < HISTORY_CHARS; i--) {
      if (items[i].type !== 'user' && items[i].type !== 'assistant') continue;
      s = (items[i].type === 'user' ? 'User: ' : 'You: ') + items[i].text.slice(0, 1500);
      n += s.length; out.unshift(s);
    }
    return out.join('\n');
  }
  function buildPrompt(text, o, info, ctx) {
    var s = App.settings, L = ['<ae_context>'], c = ctx && ctx.comp;
    L.push('Mode: ' + { chat: 'Chat (read-only: answer, do not change the project)', plan: 'Plan (read-only: look at the project, then call propose_plan once and stop)', agent: 'Agent (build in the project)' }[o.mode]);
    if (o.mode !== 'chat') L.push('Scope: ' + { selection: 'only the selected layers, plus layers you add. Enforced by the panel.', comp: 'only the active composition. Enforced by the panel.', project: 'the entire project' }[o.scope]);
    if (info) L.push('After Effects ' + info.aeVersion + ', project: ' + (info.projectFile || 'never saved') + (info.unsavedChanges ? ' (unsaved changes)' : ''));
    if (c) L.push('Active comp: ' + JSON.stringify(c.name) + ' ' + c.width + 'x' + c.height + ', ' + c.fps + ' fps, ' + c.duration + 's, ' + c.layers + ' layers, playhead at ' + c.time + 's'); else L.push('No active comp.');
    if (c) L.push(ctx.count ? 'Selected layers (' + ctx.count + '): ' + ctx.selected.map(function (l) { return JSON.stringify(l.name) + ' (' + l.type + ', index ' + l.index + ')'; }).join(', ') + (ctx.count > ctx.selected.length ? ', …' : '') : 'No layers are selected.');
    if (info && info.comps.length) L.push('Comps: ' + info.comps.slice(0, 20).map(function (x) { return JSON.stringify(x.name) + ' (' + x.size[0] + 'x' + x.size[1] + ', ' + x.layers + ' layers)'; }).join(', ') + (info.comps.length > 20 ? ', …' : '')); else if (info) L.push('The project has no comps.');
    if (o.mentions && o.mentions.length) L.push('The user pointed at: ' + o.mentions.map(function (m) { return JSON.stringify(m.name) + ' (' + m.kind + (m.type ? ', ' + m.type : '') + (m.id ? ', id ' + m.id : '') + (m.comp ? ', in comp ' + JSON.stringify(m.comp) : '') + ')'; }).join(', '));
    if (o.atts && o.atts.length) { L.push('Attached images (shown to you with this message; the originals are on disk, import them with import_file when the design needs them):'); o.atts.forEach(function (a, i) { L.push((i + 1) + '. ' + a.name + ' (' + a.width + 'x' + a.height + '): ' + a.path); }); }
    if (A.chat.notes.length) L.push('Since your last turn: ' + A.chat.notes.slice(-12).join('; ') + '.');
    L.push('Reply language: ' + (s.lang === 'ar' ? 'Arabic unless the user writes in another language' : 'the language the user writes in'));
    L.push('</ae_context>');
    if (!A.chat.sessions[s.engine] && o.earlier) L.push('', '<conversation_so_far>', o.earlier, '</conversation_so_far>');
    if (o.plan) L.push('', '<approved_plan>', JSON.stringify({ title: o.plan.title, notes: o.plan.notes || undefined, steps: o.plan.steps.map(function (p, i) { return { step: i + 1, title: p.title, detail: p.detail || undefined, layers: p.layers.length ? p.layers : undefined, creates: p.creates.length ? p.creates : undefined }; }) }), '</approved_plan>', 'The user reviewed and approved exactly this plan. Do these steps in order and nothing beyond them. Call report_progress when each step starts and when it is done.');
    L.push('', text);
    return L.join('\n');
  }

  // ------------------------------------------------------------------ send, stop
  /** o: {text, atts, mentions, plan, mode} */
  A.send = function (o) {
    var s = App.settings, engine = App.node.engines[s.engine];
    if (A.run) { App.toast(t('busy'), { kind: 'warn' }); return Promise.resolve(false); }
    if (engine.loginPending) { App.toast(t('signingIn'), { kind: 'warn' }); return Promise.resolve(false); }
    if (o.text.length > 20000) { App.toast(t('tooLong'), { kind: 'warn' }); return Promise.resolve(false); }
    var mode = o.mode || s.mode;
    if (mode === 'agent' && s.permModify === 'never') { App.toast(t('modifyOff'), { kind: 'warn' }); return Promise.resolve(false); }
    if (!App.node.license.status().usable) { App.toast(t('licNone'), { kind: 'warn', action: t('settings'), on: function () { App.go('settings'); } }); return Promise.resolve(false); }
    var chat = A.chat, run = A.run = { id: 'r' + Date.now().toString(36), engine: s.engine, mode: mode, scope: o.plan ? o.plan.scope : s.scope, at: Date.now(), steps: {}, count: 0, changes: 0, failed: 0, group: null, live: null, previous: chat.sessions[s.engine] || null, plan: o.plan || null, request: o };
    var earlier = transcript(chat.items);
    App.emit('run');
    return App.host('begin_run', { id: run.id, scope: mode === 'agent' ? run.scope : 'project' }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      return Promise.all([App.host('get_project_info', {}), App.host('get_context', {})]);
    }).then(function (r) {
      var info = r[0].ok ? r[0].result : null, ctx = r[1].ok ? r[1].result : null;
      if (A.run !== run) return false;
      run.selection = ctx && ctx.comp ? ctx.comp.id + ':' + ctx.selected.map(function (l) { return l.index + l.name; }).join('|') : '';
      if (o.plan && o.plan.scope === 'selection' && o.plan.selection !== run.selection) throw new Error(t('planScopeOff'));
      if (o.plan) { o.plan.status = 'approved'; changed(o.plan); }
      if (!chat.title) chat.title = o.text.replace(/\s+/g, ' ').slice(0, 60);
      chat.engine = s.engine; chat.project = info && info.projectFile ? info.projectFile.split(/[\\/]/).pop() : chat.project;
      run.user = push({ type: 'user', text: o.text, atts: (o.atts || []).map(function (a) { return { name: a.name, path: a.path, thumb: a.thumb, width: a.width, height: a.height, mediaType: a.mediaType }; }), at: Date.now(), mode: mode });
      localStorage.setItem('ma.chat', chat.id);
      A.save(true);
      var before = mode === 'agent' && s.captureFrames && ctx && ctx.comp && ctx.comp.layers ? A.frame({ comp: ctx.comp.id, time: ctx.comp.time }, 720).then(function (f) { run.before = f; run.beforeComp = ctx.comp.id; }, function () {}) : Promise.resolve();
      return before.then(function () {
        if (A.run !== run) return false;
        var prompt = buildPrompt(o.text, { mode: mode, scope: run.scope, atts: o.atts, mentions: o.mentions, plan: o.plan, earlier: earlier }, info, ctx);
        chat.notes = [];
        engine.start({ prompt: prompt, images: (o.atts || []).map(function (a) { return { mediaType: a.mediaType, data: a.data }; }), imagePaths: (o.atts || []).map(function (a) { return a.path; }), mcpUrl: App.node.bridge.url(mode), sessionId: run.previous, model: s.engine === 'codex' ? s.codexModel : s.model });
        return true;
      });
    }).catch(function (e) {
      App.log('send', e.message);
      if (run.user) A.notice(e.message, 'error'); else App.toast(e.message, { kind: 'error' });
      finish(run, false);
      return false;
    });
  };
  A.stop = function () {
    var run = A.run;
    if (!run) return;
    run.stopping = true; App.emit('run');
    if (run.retry) { finish(run, true); return; }
    var e = App.node.engines[run.engine];
    App.host('end_run', {});                         // from here on, After Effects refuses this request's changes
    if (e.running) e.stop(); else finish(run, true);
  };
  function finish(run, stopped) {
    if (A.run !== run) return;
    approvals.slice().forEach(function (c) { c(); });
    for (var k in run.steps) { var s = run.steps[k]; if (s.state === 'running' || s.state === 'waiting') { s.state = 'interrupted'; s.ms = Date.now() - s.at; touch(s); } }
    if (stopped) A.notice(t('stopped'), 'warn');
    closeSteps();
    var sum = null;
    if (run.user && (run.changes || (run.count && run.mode === 'agent'))) sum = push({ type: 'summary', run: run.id, ms: Date.now() - run.at, changes: run.changes, failed: run.failed, steps: run.count });
    App.host('end_run', {});
    A.run = null;
    App.emit('run'); App.emit('undo'); App.refreshContext();
    if (run.user) A.save(true);
    if (sum && run.changes && App.settings.captureFrames) compare(run, sum);
  }
  /** After a request that changed something: the same moment again, next to how it was. */
  function compare(run, sum) {
    var chat = A.chat, at = run.before ? Promise.resolve({ comp: run.beforeComp, time: run.before.time }) : App.host('get_context', {}).then(function (r) { var c = r.ok && r.result.comp; return c ? { comp: c.id, time: c.time > 0 ? c.time : c.duration * 0.4 } : null; });
    at.then(function (w) { return w && A.frame(w, 720); }).then(function (f) {
      if (!f || A.chat !== chat) return;
      sum.frames = { before: run.before ? run.before.thumb : null, after: f.thumb, comp: f.comp, time: f.time };
      changed(sum);
    }).catch(function (e) { App.log('compare', e.message); });
  }
  A.retryStep = function (step) {
    if (A.run) return;
    var run = A.run = { id: 'r' + Date.now().toString(36), retry: true, engine: null, mode: 'agent', scope: App.settings.scope, at: Date.now(), steps: {}, count: 1, changes: 0, failed: 0 };
    step.state = 'running'; step.at = Date.now(); step.output = ''; touch(step);
    App.emit('run');
    App.host('begin_run', { id: run.id, scope: run.scope }).then(function (r) { return r.ok ? A.callTool(step.name, step.input, 'agent', step) : result(r.error, true); }).then(function (x) {
      if (A.run !== run) return;
      run.steps[step.id] = step; finishStep({ id: step.id, content: x.content, isError: x.isError });
      A.chat.notes.push('The user retried your failed step "' + stepLabel(step.name, step.input) + '": ' + (x.isError ? 'it failed again' : 'it worked'));
      finish(run, false);
    });
  };

  // ------------------------------------------------------------------ engine events
  A.wire = function (name, engine) {
    var mine = function (fn) { return function (v) { if (A.run && A.run.engine === name) fn(v, A.run); }; };
    engine.on('init', mine(function (e, run) {
      if (e.sessionId) A.chat.sessions[name] = e.sessionId;
      var ae = (e.mcpServers || []).filter(function (m) { return m.name === 'ae'; })[0];
      if (!ae || ae.status !== 'connected') A.notice(t('mcpFail'), 'error');
    }));
    engine.on('delta', mine(function (d, run) {
      run.group = null;
      if (!run.live) run.live = push({ type: 'assistant', text: '', live: true });
      run.live.text += d;
      App.emit('delta', run.live);
    }));
    engine.on('text', mine(function (text, run) {
      run.group = null;
      if (run.live) { run.live.text = text; run.live.live = false; changed(run.live); run.live = null; } else { push({ type: 'assistant', text: text }); A.save(); }
    }));
    engine.on('tool_use', mine(function (u) { addStep(u); }));
    engine.on('tool_result', mine(function (r) { finishStep(r); }));
    engine.on('auth_required', mine(function (a, run) {
      run.auth = true;
      if (run.previous) A.chat.sessions[name] = run.previous; else delete A.chat.sessions[name];
      if (run.count) A.notice(t('partialRun'), 'warn');
      A.notice(a.apiKey ? t('keyFailed') : t('signInNeeded', { e: name === 'codex' ? 'Codex' : 'Claude Code' }), a.apiKey ? 'error' : 'signin-' + name);
      if (!run.count) App.emit('restore', run.request);
    }));
    engine.on('result', mine(function (r, run) {
      if (r.sessionId) A.chat.sessions[name] = r.sessionId;
      if (!r.ok && !run.auth) problem(name, r.text || r.subtype || t('runFailed'));
    }));
    engine.on('error', mine(function (e, run) { if (!run.auth) problem(name, e.message); }));
    engine.on('exit', mine(function (e, run) { if (run.live) { run.live.live = false; changed(run.live); } finish(run, !!e.stopped); }));
  };
  function problem(name, text) {
    App.log(name, text);
    if (/no conversation found|session.{0,40}not found|no rollout found/i.test(text)) { delete A.chat.sessions[name]; A.notice(t('sessionLost'), 'warn'); return; }
    text = App.say(text); A.notice(text.length > 700 ? text.slice(0, 700) + '…' : text, 'error');
  }
})(window.App);
