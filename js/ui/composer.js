/* Motion Agent: the context bar, the message box, suggestions, @ mentions, attachments and dictation. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, A = App.agent;
  var input, attBox, sendBtn, modeBtn, scopeBtn, micBtn, hint, bar, atts = [], mentions = [], MAX = 6;
  var TYPES = { text: 'tText', shape: 'tShape', image: 'tImage', video: 'tVideo', audio: 'tAudio', comp: 'tComp', solid: 'tSolid', 'null': 'tNull', camera: 'tCamera', light: 'tLight', adjustment: 'tAdjustment' };
  App.typeName = function (x) { return t(TYPES[x] || 'tOther'); };

  // ------------------------------------------------------------------ context bar
  App.contextBar = function () { bar = el('div.ctx'); paintCtx(); return bar; };
  function paintCtx() {
    if (!bar) return;
    var c = A.ctx, comp = c && c.comp;
    App.clear(bar);
    if (App.link === 'lost') { bar.appendChild(icon('circle-alert', 'warn')); bar.appendChild(el('span.ctx-name', { text: t('disconnected') })); bar.appendChild(el('button.link', { type: 'button', text: t('reconnect'), onclick: function () { App.busy(this, App.connect()); } })); return; }
    bar.appendChild(icon('film'));
    if (!comp) { bar.appendChild(el('span.ctx-name', { text: t(c && !c.items ? 'emptyProject' : 'noComp') })); return; }
    var meta = [comp.width + '×' + comp.height, comp.fps + ' fps', App.time(comp.time) + ' / ' + App.time(comp.duration)];
    bar.appendChild(el('span.ctx-name', { 'data-tip': comp.name + '\n' + meta.join(' · ') }, App.iso(comp.name)));
    bar.appendChild(el('span.ctx-meta', { dir: 'ltr', text: meta.join(' · ') }));
    var names = c.selected.slice(0, 8).map(function (l) { return l.name + ' (' + App.typeName(l.type) + ')'; }).join('\n') + (c.count > 8 ? '\n…' : '');
    var kinds = Object.keys(c.types).map(function (k) { return App.typeName(k) + (c.types[k] > 1 ? ' ' + c.types[k] : ''); }).join(', ');
    bar.appendChild(el('span.ctx-sel' + (c.count ? '.on' : ''), { 'data-tip': c.count ? names : null }, c.count ? el('span', { text: t('nSelected', { n: c.count }) }) : el('span', { text: t('noSelection') }), c.count ? el('span.ctx-kinds', { text: kinds }) : null));
  }
  App.on('context', function () { paintCtx(); paintScope(); });

  // ------------------------------------------------------------------ suggestions for the selection
  App.suggestions = function () {
    var c = A.ctx, out = [], T = (c && c.types) || {};
    function add(key, ic, run, ai) { out.push({ key: key, icon: ic, run: run, ai: !!ai }); }
    function motion(key, ic, id) { add(key, ic, function () { App.openMotion(id); }); }
    function ask(key, ic, prompt) { add(key, ic, function () { App.composerSet(t(prompt)); }, true); }
    function tool(key, ic, name, args) { add(key, ic, function () { App.quick(name, args); }); }
    if (!c || !c.comp) { tool('sComp', 'film', 'create', { what: 'comp' }); ask('sScene', 'layers', 'pScene'); add('library', 'sparkles', function () { App.go('library'); }); return out; }
    if (!c.count) { tool('sTitle', 'type', 'create', { what: 'title' }); motion('sBg', 'image', 'soft-orbs'); motion('sLower', 'tag', 'lower-bar'); ask('sScene', 'layers', 'pScene'); return out; }
    if (T.text) {
      var ar = c.selected.some(function (l) { return l.arabic; });
      if (ar) motion('sArabic', 'type', arabicId()); else motion('sChars', 'type', 'char-cascade');
      motion('sWords', 'layers', 'words-rise'); motion('sType', 'keyboard', 'typewriter'); ask('sKinetic', 'waves', 'pKinetic');
    } else if (T.shape) {
      motion('sTrim', 'pencil', 'stroke-draw'); motion('sPop', 'circle-dot', 'squash-pop'); motion('sStroke', 'waves', 'stroke-travel');
      if (T.shape >= 2) ask('sMorph', 'shapes', 'pMorph'); else motion('sFloat', 'wind', 'float');
    } else if (T.audio && Object.keys(T).length === 1) {
      add('detectBpm', 'activity', function () { App.beats(false); }); add('beatMarkers', 'bookmark', function () { App.beats(true); }); motion('sSync', 'music', 'beat-pulse');
    } else { motion('sZoom', 'zoom-in', 'slow-zoom'); motion('sCine', 'film', 'logo-soft-reveal'); motion('sFloat', 'wind', 'float'); ask('sParallax', 'layers', 'pParallax'); }
    return out;
  };
  function arabicId() { var m = window.MotionLibrary.filter(function (x) { return x.cat[0] === 'arabic' && x.needs === 'text'; })[0]; return m ? m.id : 'words-rise'; }

  // ------------------------------------------------------------------ message box
  App.composer = function () {
    var s = App.settings, box;
    input = el('textarea', { rows: 1, dir: 'auto', 'aria-label': t('assistant'), value: input ? input.value : (localStorage.getItem('ma.draft') || '') });
    attBox = el('div.atts');
    modeBtn = el('button.pill', { type: 'button', 'aria-haspopup': 'menu', onclick: modeMenu });
    scopeBtn = el('button.pill.scope', { type: 'button', 'aria-haspopup': 'menu', onclick: scopeMenu });
    micBtn = App.iconBtn('mic', t('voice'), function () { App.dictate(); });
    sendBtn = el('button.send', { type: 'button', onclick: function () { if (A.run) A.stop(); else submit(); } });
    var pick = el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: function () { addFiles(this.files); this.value = ''; } }); pick.hidden = true;
    hint = el('div.rec'); hint.hidden = true;
    box = el('div.box', {}, attBox, input, hint, el('div.box-row', {}, modeBtn, scopeBtn, el('span.grow'), pick,
      App.iconBtn('lightbulb', t('ideas'), ideas), App.iconBtn('at-sign', t('mention'), function () { insert('@'); suggestMentions(); }, 'opt'), App.iconBtn('paperclip', t('attach'), function () { pick.click(); }), micBtn, sendBtn), el('div.drop-note', { text: t('dropHere') }));
    input.addEventListener('input', function () { grow(); paintSend(); localStorage.setItem('ma.draft', input.value); suggestMentions(); });
    input.addEventListener('keydown', function (e) {
      if (mention && mentionKey(e)) return;
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      if (App.settings.sendWith === 'enter' || e.ctrlKey || e.metaKey) { e.preventDefault(); if (!A.run) submit(); }
    });
    input.addEventListener('blur', function () { setTimeout(closeMention, 150); });
    input.addEventListener('paste', function (e) {
      var f = Array.prototype.filter.call((e.clipboardData && e.clipboardData.items) || [], function (i) { return i.kind === 'file'; }).map(function (i) { return i.getAsFile(); });
      if (f.length) { e.preventDefault(); addFiles(f); }
    });
    var depth = 0;
    box.addEventListener('dragenter', function (e) { e.preventDefault(); depth++; box.classList.add('drop'); });
    box.addEventListener('dragover', function (e) { e.preventDefault(); });
    box.addEventListener('dragleave', function () { if (--depth <= 0) { depth = 0; box.classList.remove('drop'); } });
    box.addEventListener('drop', function (e) { e.preventDefault(); depth = 0; box.classList.remove('drop'); addFiles(e.dataTransfer.files); });
    paintMode(); paintAtts(); paintSend(); setTimeout(grow, 0);
    return el('footer.composer', {}, box);
  };
  // An empty box takes the panel's direction, so the placeholder reads correctly.
  function grow() { input.dir = input.value ? 'auto' : document.documentElement.dir; input.style.height = 'auto'; input.style.height = Math.min(Math.max(120, window.innerHeight * 0.3), input.scrollHeight) + 'px'; }
  // The panel can start with no width at all, and it changes with the workspace.
  var width = 0;
  window.addEventListener('resize', function () { if (input && window.innerWidth !== width) { width = window.innerWidth; grow(); } });
  function insert(s) { var a = input.selectionStart, b = input.selectionEnd, v = input.value; if (a && !/\s$/.test(v.slice(0, a)) && s === '@') s = ' @'; input.value = v.slice(0, a) + s + v.slice(b); input.focus(); input.setSelectionRange(a + s.length, a + s.length); grow(); paintSend(); localStorage.setItem('ma.draft', input.value); }
  App.composerSet = function (text) { App.go('assistant'); input.value = text; localStorage.setItem('ma.draft', text); grow(); paintSend(); input.focus(); input.setSelectionRange(text.length, text.length); };
  function paintSend() {
    if (!sendBtn) return;
    var r = A.run;
    App.clear(sendBtn).appendChild(icon(r ? 'square' : 'arrow-up'));
    sendBtn.className = 'send' + (r ? ' stop' : '');
    sendBtn.disabled = r ? !!r.stopping : !input.value.trim() && !atts.length;
    sendBtn.setAttribute('data-tip', t(r ? 'stop' : 'send')); sendBtn.setAttribute('aria-label', t(r ? 'stop' : 'send'));
  }
  App.on('run', paintSend);
  function submit() {
    var text = input.value.trim(), a = atts.slice(), sent = input.value;
    if (!text && !a.length) return;
    if (!text) text = t('designToMotion');
    var used = mentions.filter(function (m) { return text.indexOf('@"' + m.name + '"') >= 0; });
    var before = A.chat.items.length;
    input.value = ''; atts = []; paintAtts(); grow(); paintSend(); localStorage.removeItem('ma.draft');
    A.send({ text: text, atts: a, mentions: used }).then(function (ok) {
      // A request that never started gives the text back.
      if (!ok && A.chat.items.length === before && !input.value) { input.value = sent; atts = a; paintAtts(); grow(); paintSend(); localStorage.setItem('ma.draft', sent); } else mentions = [];
    });
  }
  App.on('restore', function (o) { if (input && !input.value && !atts.length) { input.value = o.text; atts = o.atts || []; paintAtts(); grow(); paintSend(); localStorage.setItem('ma.draft', o.text); } });

  // ------------------------------------------------------------------ mode and scope
  var MODES = [['agent', 'modeAgent', 'sparkles'], ['plan', 'modePlan', 'list-checks'], ['chat', 'modeChat', 'message-square']], SCOPES = [['selection', 'scSelection', 'square-dashed'], ['comp', 'scComp', 'film'], ['project', 'scProject', 'folder']];
  function paintMode() {
    var m = MODES.filter(function (x) { return x[0] === App.settings.mode; })[0];
    App.clear(modeBtn); modeBtn.appendChild(icon(m[2])); modeBtn.appendChild(el('span', { text: t(m[1]) })); modeBtn.appendChild(icon('chevron-down', 'chev'));
    modeBtn.setAttribute('data-tip', t(m[1] + 'D')); modeBtn.setAttribute('aria-label', t('mode') + ': ' + t(m[1]));
    input.placeholder = t({ agent: 'phAgent', plan: 'phPlan', chat: 'phChat' }[m[0]]);
    scopeBtn.hidden = m[0] === 'chat'; paintScope();
  }
  function paintScope() {
    if (!scopeBtn) return;
    var x = SCOPES.filter(function (k) { return k[0] === App.settings.scope; })[0], bad = x[0] === 'selection' ? !(A.ctx && A.ctx.count) : x[0] === 'comp' && !(A.ctx && A.ctx.comp);
    App.clear(scopeBtn); scopeBtn.appendChild(icon(x[2])); scopeBtn.appendChild(el('span', { text: t(x[1]) })); scopeBtn.appendChild(icon('chevron-down', 'chev'));
    scopeBtn.classList.toggle('warn', bad); scopeBtn.setAttribute('data-tip', bad ? t(x[0] === 'selection' ? 'noSelection' : 'noComp') : t(x[1] + 'D')); scopeBtn.setAttribute('aria-label', t('scope') + ': ' + t(x[1]));
  }
  function modeMenu() { App.menu(modeBtn, MODES.map(function (m) { return { label: t(m[1]), note: t(m[1] + 'D'), icon: m[2], checked: App.settings.mode === m[0], on: function () { App.settings.mode = m[0]; App.saveSettings(); paintMode(); } }; })); }
  function scopeMenu() { App.menu(scopeBtn, SCOPES.map(function (m) { return { label: t(m[1]), note: t(m[1] + 'D'), icon: m[2], checked: App.settings.scope === m[0], on: function () { App.settings.scope = m[0]; App.saveSettings(); paintScope(); } }; })); }
  function ideas() {
    var saved = App.node.store.read('prompts');
    App.menu(this, App.suggestions().map(function (s) { return { label: t(s.key), icon: s.icon, on: s.run }; }).concat(['-', { head: t('savedPrompts') }], saved.length ? saved.slice(0, 12).map(function (p) { return { label: p.length > 70 ? p.slice(0, 70) + '…' : p, icon: 'star', on: function () { App.composerSet(p); } }; }) : [el('p.note.menu-note', { text: t('noSaved') })]));
  }

  // ------------------------------------------------------------------ @ mentions
  var mention = null, cache = null;
  function closeMention() { if (mention) { mention.box.parentNode.removeChild(mention.box); mention = null; } }
  function suggestMentions() {
    var m = /(?:^|\s)@([^@"\n]{0,40})$/.exec(input.value.slice(0, input.selectionStart));
    if (!m) { closeMention(); return; }
    if (!cache || Date.now() - cache.at > 4000) cache = { at: Date.now(), p: App.host('list_mentions', {}).then(function (r) { return r.ok ? r.result.items : []; }) };
    var q = m[1].toLowerCase();
    cache.p.then(function (items) {
      if (document.activeElement !== input) return;
      var hits = items.filter(function (i) { return i.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
      if (!hits.length && q) { closeMention(); return; }
      closeMention();
      var box = el('div.menu.mentions', { role: 'listbox' });
      hits.forEach(function (h, i) { box.appendChild(el('button.menu-item' + (i ? '' : '.on'), { type: 'button', role: 'option', onmousedown: function (e) { e.preventDefault(); choose(h, m[1].length); } }, icon({ layer: { text: 'type', shape: 'shapes', audio: 'music', camera: 'camera' }[h.type] || 'layers', comp: 'film', item: 'file' }[h.kind]), el('span.menu-text', {}, App.iso(h.name)), el('small', { text: h.kind === 'layer' ? App.typeName(h.type) : t(h.kind === 'comp' ? 'kComp' : 'kItem') }))); });
      if (!hits.length) box.appendChild(el('p.note.menu-note', { text: t('noMentions') }));
      document.body.appendChild(box);
      mention = { box: box, hits: hits, i: 0, len: m[1].length };
      App.place(box, input, 6);
      box.style.top = Math.max(6, input.getBoundingClientRect().top - box.offsetHeight - 8) + 'px';
    });
  }
  function choose(h, len) {
    var a = input.selectionStart, v = input.value, s = '@"' + h.name + '" ';
    input.value = v.slice(0, a - len - 1) + s + v.slice(a);
    input.setSelectionRange(a - len - 1 + s.length, a - len - 1 + s.length);
    mentions.push(h); closeMention(); grow(); paintSend(); localStorage.setItem('ma.draft', input.value);
  }
  function mentionKey(e) {
    var m = mention, list = m.box.querySelectorAll('.menu-item');
    if (e.key === 'Escape') { e.stopPropagation(); closeMention(); return true; }
    if (!list.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[m.i].classList.remove('on'); m.i = (m.i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; list[m.i].classList.add('on'); list[m.i].scrollIntoView({ block: 'nearest' }); return true; }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(m.hits[m.i], m.len); return true; }
    return false;
  }

  // ------------------------------------------------------------------ attachments
  function addFiles(list) {
    var all = Array.prototype.slice.call(list || []), f = all.filter(function (x) { return /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/.test(x.type); });
    if (f.length < all.length) App.toast(t('attachOnly'), { kind: 'warn' });
    if (atts.length + f.length > MAX) App.toast(t('attachMax'), { kind: 'warn' });
    f.slice(0, MAX - atts.length).forEach(function (x) {
      var r = new FileReader();
      r.onload = function () { prepare(r.result, x.name || 'pasted.png', x.path).then(function (a) { if (atts.length < MAX) atts.push(a); paintAtts(); paintSend(); }).catch(function (e) { App.fail(e, 'attach'); }); };
      r.readAsDataURL(x);
    });
  }
  /** Scale for the model (longest side 1568) and keep the original on disk for import_file. */
  function prepare(url, name, disk) {
    return App.loadImage(url).then(function (img) {
      var out = App.scaleImage(img, 1568, /png|gif|webp|svg/i.test(url.slice(5, 20)) ? 'image/png' : 'image/jpeg', 0.9);
      if (out.length > 6500000) out = App.scaleImage(img, 1568, 'image/jpeg', 0.85, '#fff');
      return { name: name, path: disk && App.node.fs && App.node.fs.existsSync(disk) ? disk : keep(url, name), width: img.width, height: img.height, mediaType: out.slice(5, out.indexOf(';')), data: out.split(',')[1], thumb: App.scaleImage(img, 128, 'image/jpeg', 0.8, '#fff') };
    });
  }
  function keep(url, name) {
    var N = App.node;
    if (!N.fs) return name;
    var dir = N.path.join(N.os.tmpdir(), 'motion-agent', 'attachments'), ext = (/^data:image\/(\w+)/.exec(url) || [0, 'png'])[1].replace('jpeg', 'jpg');
    N.fs.mkdirSync(dir, { recursive: true });
    var file = N.path.join(dir, Date.now() + '-' + String(name).replace(/\.\w+$/, '').replace(/[^\w.\-]+/g, '_').slice(0, 60) + '.' + ext);
    N.fs.writeFileSync(file, N.Buffer.from(url.split(',')[1], 'base64'));
    return file;
  }
  /** Old messages keep only a thumbnail; the image itself is read again from disk when it is still there. */
  App.reloadAtts = function (list) {
    var N = App.node;
    return (list || []).map(function (a) { try { return N.fs && N.fs.statSync(a.path).size < 8e6 && /png|jpeg|gif|webp/.test(a.mediaType) ? Object.assign({}, a, { data: N.fs.readFileSync(a.path).toString('base64') }) : null; } catch (e) { return null; } }).filter(Boolean);
  };
  function paintAtts() {
    if (!attBox) return;
    App.clear(attBox); attBox.hidden = !atts.length;
    atts.forEach(function (a, i) { attBox.appendChild(el('div.att', { 'data-tip': a.name }, el('img', { src: a.thumb, alt: a.name }), App.iconBtn('x', t('remove'), function () { atts.splice(i, 1); paintAtts(); paintSend(); }))); });
  }

  // ------------------------------------------------------------------ dictation: recorded here, transcribed on this computer
  var rec = null;
  App.record = function (o) {
    if (!navigator.mediaDevices || !window.MediaRecorder) return Promise.reject(new Error(t('micFail')));
    var audio = App.settings.mic ? { deviceId: { ideal: App.settings.mic } } : true;
    return navigator.mediaDevices.getUserMedia({ audio: audio }).then(function (stream) {
      var chunks = [], ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), buf, peak = 0, raf, start = Date.now(), cancelled = false;
      an.fftSize = 512; buf = new Uint8Array(an.fftSize); ac.createMediaStreamSource(stream).connect(an);
      var m = new MediaRecorder(stream, MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? { mimeType: 'audio/webm;codecs=opus' } : undefined);
      m.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      var ended = new Promise(function (ok) { m.onstop = function () { cancelAnimationFrame(raf); stream.getTracks().forEach(function (x) { x.stop(); }); ac.close(); ok(cancelled ? null : { blob: new Blob(chunks, { type: 'audio/webm' }), peak: peak, ms: Date.now() - start }); }; });
      (function meter() { an.getByteTimeDomainData(buf); var p = 0; for (var i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i] - 128) / 128); peak = Math.max(peak, p); if (o.level) o.level(p, Date.now() - start); raf = requestAnimationFrame(meter); })();
      m.start();
      return { stop: function () { if (m.state !== 'inactive') m.stop(); }, cancel: function () { cancelled = true; if (m.state !== 'inactive') m.stop(); }, ended: ended };
    }, function (e) { App.log('mic', e.name + ' ' + e.message); throw new Error(t('micFail')); });
  };
  App.dictate = function () {
    if (rec) { rec.stop(); return; }
    if (!App.cep) { App.toast(t('demoBanner'), { kind: 'warn' }); return; }
    var wave = el('span.wave', {}, el('i'), el('i'), el('i'), el('i'), el('i')), time = el('span.rec-time', { dir: 'ltr' });
    rec = { stop: function () {} };
    App.record({ level: function (p, ms) { time.textContent = App.time(Math.floor(ms / 1000)); Array.prototype.forEach.call(wave.children, function (b, i) { b.style.transform = 'scaleY(' + Math.max(0.12, Math.min(1, p * (1.6 + (i % 3)))) + ')'; }); if (ms > 300000) rec.stop(); } }).then(function (r) {
      rec = r; micBtn.classList.add('rec-on');
      App.clear(hint); hint.hidden = false;
      [wave, el('span', { text: t('recording') }), time, el('span.grow'), App.iconBtn('x', t('cancel'), r.cancel), App.iconBtn('check', t('done'), r.stop)].forEach(function (n) { hint.appendChild(n); });
      return r.ended;
    }).then(function (x) {
      rec = null; micBtn.classList.remove('rec-on');
      if (!x) { hint.hidden = true; return; }
      App.clear(hint); hint.appendChild(icon('loader-circle', 'spin')); hint.appendChild(el('span', { text: t('transcribing') }));
      return App.saveBlob(x.blob).then(function (file) {
        var end = function () { try { App.node.fs.unlinkSync(file); } catch (e) { /* removed at the next start */ } };
        return App.node.media.transcribe(file, App.settings.voiceLang).then(function (text) { end(); if (!text) { App.toast(t('noSpeech'), { kind: 'warn' }); return; } insert((input.value && !/\s$/.test(input.value.slice(0, input.selectionStart)) ? ' ' : '') + text); }, function (e) { end(); throw e; });
      }).then(function () { hint.hidden = true; });
    }).catch(function (e) { rec = null; hint.hidden = true; micBtn.classList.remove('rec-on'); App.fail(e, 'voice'); });
  };
  App.saveBlob = function (blob) {
    return new Promise(function (ok, no) {
      var r = new FileReader(), N = App.node;
      r.onload = function () { var dir = N.path.join(N.os.tmpdir(), 'motion-agent'), f = N.path.join(dir, 'voice-' + Date.now() + '.webm'); N.fs.mkdirSync(dir, { recursive: true }); N.fs.writeFileSync(f, N.Buffer.from(new Uint8Array(r.result))); ok(f); };
      r.onerror = function () { no(new Error(t('micFail'))); };
      r.readAsArrayBuffer(blob);
    });
  };
  App.stopRecording = function () { if (rec && rec.cancel) rec.cancel(); };
})(window.App);
