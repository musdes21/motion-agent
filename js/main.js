/* Motion Agent panel: the chat UI, the link to After Effects (evalScript) and the Claude engine.
   Runs in CEP with Node in mixed context. Written for Chromium 74 / Node 12 (After Effects 2021):
   no optional chaining, no nullish coalescing. Opened in a normal browser it shows a demo. */
(function () {
  'use strict';

  var IS_CEP = typeof window.__adobe_cep__ !== 'undefined' && typeof window.require === 'function';
  var $ = function (s) { return document.querySelector(s); };

  // ------------------------------------------------------------------ strings
  var STR = {
    en: {
      modeAgent: 'Agent', modeChat: 'Chat', newChat: 'New chat', settings: 'Settings', send: 'Send',
      language: 'Language', model: 'Model', modelDefault: 'Default', claudePath: 'Claude path', auto: 'Auto',
      claudeHint: 'Uses Claude Code signed in with your own Claude plan. Leave the path empty to find it automatically.',
      signInNeeded: 'Your Claude Code session has expired. Sign in again to continue.',
      signIn: 'Sign in to Claude', signingIn: 'Complete sign-in in your browser…',
      signedIn: 'Signed in to Claude. You can send your request now.',
      signInFailed: 'Sign-in did not finish. Try again or run claude auth login in a terminal.',
      keyFailed: 'Claude could not authenticate. Check your Anthropic API key in Settings.',
      partialRun: 'Review the completed steps before continuing. Nothing will be sent again automatically.',
      reloadTools: 'Reload tools', done: 'Done',
      emptyTitle: 'You ask. It builds.',
      emptyBody: 'Describe what you want. Motion Agent builds it in your open project: comps, layers, keyframes, effects and expressions.',
      placeholder: 'Describe what to build…', placeholderChat: 'Ask about your project, an expression or a script…',
      hintAgent: 'Agent mode: builds in your project', hintChat: 'Chat mode: answers only, changes nothing',
      chips: ['Kinetic title "MOTION AGENT" with a light sweep, 5s, 1920x1080', 'Lower third "Name — Title" with a clean slide-in', 'Explain what the expressions on the selected comp do'],
      connecting: 'Connecting to After Effects…', ready: 'Ready', working: 'Working…', stopped: 'Stopped. What was built stays in the project; undo step by step with Ctrl/Cmd+Z.',
      hostFail: 'Could not load the After Effects tools: ', demo: 'Demo: open this panel inside After Effects to use it.',
      approveScript: 'Run this script?', approveSave: 'Replace this file?', approve: 'Run', approveOverwrite: 'Replace', reject: 'Reject',
      confirmDelete: 'Allow Codex to delete these layers?', confirmSave: 'Allow Codex to save this project?',
      saveHere: 'Current project file', allowChange: 'Allow once',
      approved: 'Approved', rejected: 'Rejected', newSession: 'New conversation started.',
      turns: 'turns', seconds: 's', mcpFail: 'Claude could not reach the panel\'s tools. Try again, or restart the panel.',
      busy: 'Wait for the current request to finish, or press Stop.',
      ffmpegPath: 'ffmpeg path', whisperPath: 'whisper.cpp path (voice)', whisperModel: 'Whisper model (.bin)', voiceLang: 'Voice language',
      voice: 'Voice: click to talk, click again to stop', transcribing: 'Turning your voice into text…', listening: 'Listening… click the mic again to stop.',
      micFail: 'Could not use the microphone: ',
      attach: 'Attach an image or design (or paste / drop it here)',
      undoStep: 'Undo the agent\'s last step', undone: 'undone',
      engine: 'Engine', apiKey: 'Anthropic API key (optional)', apiKeyPh: 'Empty = use your Claude plan', codexPath: 'Codex path', codexModel: 'Codex model', engineSwitched: 'Engine:'
    },
    ar: {
      modeAgent: 'Agent', modeChat: 'محادثة', newChat: 'محادثة جديدة', settings: 'الإعدادات', send: 'إرسال',
      language: 'اللغة', model: 'النموذج', modelDefault: 'الافتراضي', claudePath: 'مسار Claude', auto: 'تلقائي',
      claudeHint: 'تستخدم Claude Code المسجَّل دخوله بخطة Claude الخاصة بك. اترك المسار فارغاً ليُكتشف تلقائياً.',
      signInNeeded: 'انتهت جلسة Claude Code. سجّل الدخول مجددًا للمتابعة.',
      signIn: 'تسجيل الدخول إلى Claude', signingIn: 'أكمل تسجيل الدخول في المتصفح…',
      signedIn: 'تم تسجيل الدخول إلى Claude. يمكنك إرسال طلبك الآن.',
      signInFailed: 'لم يكتمل تسجيل الدخول. حاول مجددًا أو شغّل الأمر ‎claude auth login‎ في الطرفية.',
      keyFailed: 'تعذّر تسجيل الدخول. راجع مفتاح Anthropic API في الإعدادات.',
      partialRun: 'راجع الخطوات المنفّذة قبل المتابعة. لن يُعاد إرسال الطلب تلقائيًا.',
      reloadTools: 'إعادة تحميل الأدوات', done: 'تم',
      emptyTitle: 'أنت تطلب. وهو يبني.',
      emptyBody: 'صِف ما تريد، و Motion Agent يبنيه في مشروعك المفتوح: تراكيب وطبقات وإطارات مفتاحية ومؤثرات وتعبيرات.',
      placeholder: 'صِف ما تريد بناءه…', placeholderChat: 'اسأل عن مشروعك أو عن تعبير أو سكربت…',
      hintAgent: 'وضع Agent: يبني في مشروعك', hintChat: 'وضع المحادثة: يجيب فقط ولا يغيّر شيئاً',
      chips: ['عنوان حركي "MOTION AGENT" مع لمعة ضوء، 5 ثوانٍ، 1920x1080', 'شريط اسم سفلي "الاسم — المسمى" بدخول انزلاقي نظيف', 'اشرح ما تفعله التعبيرات في التركيب الحالي'],
      connecting: 'جارٍ الاتصال بـ After Effects…', ready: 'جاهز', working: 'يعمل…', stopped: 'توقف. ما تم بناؤه يبقى في المشروع، ويمكنك التراجع خطوة بخطوة بـ Ctrl/Cmd+Z.',
      hostFail: 'تعذّر تحميل أدوات After Effects: ', demo: 'عرض تجريبي: افتح اللوحة داخل After Effects لاستخدامها.',
      approveScript: 'تشغيل هذا السكربت؟', approveSave: 'استبدال هذا الملف؟', approve: 'تشغيل', approveOverwrite: 'استبدال', reject: 'رفض',
      confirmDelete: 'السماح لـ Codex بحذف هذه الطبقات؟', confirmSave: 'السماح لـ Codex بحفظ المشروع؟',
      saveHere: 'ملف المشروع الحالي', allowChange: 'سماح مرة واحدة',
      approved: 'تمت الموافقة', rejected: 'مرفوض', newSession: 'بدأت محادثة جديدة.',
      turns: 'جولات', seconds: 'ث', mcpFail: 'لم يستطع Claude الوصول إلى أدوات اللوحة. حاول مجدداً أو أعد فتح اللوحة.',
      busy: 'انتظر انتهاء الطلب الحالي أو اضغط إيقاف.',
      ffmpegPath: 'مسار ffmpeg', whisperPath: 'مسار whisper.cpp (الصوت)', whisperModel: 'نموذج Whisper (ملف .bin)', voiceLang: 'لغة الصوت',
      voice: 'الصوت: اضغط وتكلّم، واضغط مرة ثانية للإيقاف', transcribing: 'جارٍ تحويل صوتك إلى نص…', listening: 'أسمعك… اضغط المايك مرة ثانية للإيقاف.',
      micFail: 'تعذّر استخدام المايكروفون: ',
      attach: 'أرفق صورة أو تصميم (أو الصقه أو اسحبه هنا)',
      undoStep: 'تراجع عن آخر خطوة للوكيل', undone: 'تم التراجع',
      engine: 'المحرك', apiKey: 'مفتاح Anthropic API (اختياري)', apiKeyPh: 'فارغ = استخدام خطة Claude', codexPath: 'مسار Codex', codexModel: 'نموذج Codex', engineSwitched: 'المحرك:'
    }
  };

  // ------------------------------------------------------------------ state
  var settings = loadSettings();
  var state = {
    mode: localStorage.getItem('ma.mode') || 'agent',
    sessionId: null,          // set from the chosen engine at boot
    running: false,
    steps: {},          // tool_use id -> { el, name, input }
    stepCount: 0,
    thinkingEl: null
  };

  function loadSettings() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem('ma.settings') || '{}'); } catch (e) { s = {}; }
    return { lang: s.lang || 'ar', engine: s.engine || 'claude', model: s.model || '', claudePath: s.claudePath || '', apiKey: s.apiKey || '', codexPath: s.codexPath || '', codexModel: s.codexModel || '', ffmpegPath: s.ffmpegPath || '', whisperPath: s.whisperPath || '', whisperModel: s.whisperModel || '', voiceLang: s.voiceLang || 'auto' };
  }
  function saveSettings() { localStorage.setItem('ma.settings', JSON.stringify(settings)); }
  function t(k) { var d = STR[settings.lang] || STR.en; return d[k] !== undefined ? d[k] : STR.en[k]; }

  // ------------------------------------------------------------------ Node side (CEP only)
  var path, fs, EXT, tools, bridge, engine, engines, media;
  if (IS_CEP) {
    path = window.require('path');
    fs = window.require('fs');
    EXT = extensionPath();
    tools = window.require(path.join(EXT, 'node', 'tools.js'));
    media = window.require(path.join(EXT, 'node', 'media.js'));
    applyMediaPaths();
    var B = window.require(path.join(EXT, 'node', 'bridge.js'));
    var E = window.require(path.join(EXT, 'node', 'engine-claude.js'));
    bridge = B.createBridge({ listTools: tools.forMode, callTool: callTool, log: function (m) { console.log('[bridge] ' + m); } });
    var X = window.require(path.join(EXT, 'node', 'engine-codex.js'));
    var promptFile = path.join(EXT, 'prompts', 'system.md');
    engines = {
      claude: new E.ClaudeEngine({ systemPromptFile: promptFile, claudePath: settings.claudePath, apiKey: settings.apiKey }),
      codex: new X.CodexEngine({ systemPromptFile: promptFile, codexPath: settings.codexPath })
    };
    wireEngine(engines.claude);
    wireEngine(engines.codex);
    useEngine(settings.engine);
  }

  function extensionPath() {
    var p = decodeURI(window.__adobe_cep__.getSystemPath('extension'));
    p = p.replace(/^file:\/\/\/([A-Za-z]:)/, '$1').replace(/^file:\/\//, '');
    return p;
  }

  function evalScript(code) {
    return new Promise(function (resolve) { window.__adobe_cep__.evalScript(code, resolve); });
  }
  // A JS string literal that ExtendScript reads back exactly: only printable ASCII, everything else \uXXXX.
  function jsxStr(s) {
    return '"' + String(s).replace(/[\\"]/g, '\\$&').replace(/[\u0000-\u001f\u007f-\uffff]/g, function (c) {
      return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4);
    }) + '"';
  }
  function loadHost() {
    var file = path.join(EXT, 'jsx', 'host.jsx').replace(/\\/g, '/');
    return evalScript('try{$.evalFile(' + jsxStr(file) + ');MA.version}catch(e){"ERR "+e.toString()+" line "+e.line}').then(function (r) {
      if (!/^\d+\.\d+\.\d+$/.test(r)) throw new Error(r || 'no answer');
      return r;
    });
  }
  function host(name, args) {
    return evalScript('MA.call(' + jsxStr(name) + ',' + jsxStr(JSON.stringify(args || {})) + ')').then(function (r) {
      try { return JSON.parse(r); } catch (e) { return { ok: false, error: 'After Effects answered: ' + r }; }
    });
  }

  // ------------------------------------------------------------------ tools called by Claude (through the bridge)
  function textResult(obj, isError) { return { content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }], isError: !!isError }; }

  function callTool(name, args, mode) {
    var def = Object.prototype.hasOwnProperty.call(tools.BY_NAME, name) && tools.BY_NAME[name];
    if (!def) return Promise.resolve(textResult('Unknown tool: ' + name, true));
    if (mode === 'chat' && !def.readOnly) return Promise.resolve(textResult('Chat mode is read-only. Ask the user to switch to Agent mode to make changes.', true));

    var gate = Promise.resolve(true);
    if (def.approval === 'always') gate = askApproval(name, args, 'script');
    else if (settings.engine === 'codex' && name === 'delete_layers') gate = askApproval(name, args, 'delete');
    else if (settings.engine === 'codex' && name === 'save_project') gate = askApproval(name, args, 'save');
    else if (name === 'save_project' && args.path) gate = needsOverwrite(args.path).then(function (yes) { return yes ? askApproval(name, args, 'overwrite') : true; });

    return gate.then(function (ok) {
      if (!ok) return textResult('The user rejected this step. Do not retry it; continue without it or ask what they want instead.', true);
      if (def.runner === 'node') return nodeTool(name, args).catch(function (e) { return textResult(e.message, true); });
      return host(name, args).then(function (r) {
        if (!r.ok) return textResult(r.error, true);
        if (name === 'render_frame') return frameResult(r.result, args.maxSize || 1024);
        return textResult(r.result);
      });
    });
  }

  function applyMediaPaths() {
    if (!media) return;
    var ff = settings.ffmpegPath;
    media.paths.ffmpeg = ff;
    media.paths.ffprobe = ff ? ff.replace(/ffmpeg(\.exe)?$/i, function (m, ext) { return 'ffprobe' + (ext || ''); }) : '';
    media.paths.whisper = settings.whisperPath;
    media.paths.whisperModel = settings.whisperModel;
  }

  /** Tools that run here in Node: skills, beats, reference video. */
  function nodeTool(name, args) {
    if (name === 'list_skills') return Promise.resolve(textResult({ skills: media.listSkills(EXT), userFolder: media.skillDirs(EXT)[1].dir }));
    if (name === 'read_skill') return Promise.resolve(textResult(media.readSkill(EXT, args.id)));
    if (name === 'detect_beats') return media.detectBeats(args).then(function (r) { return textResult(r); });
    if (name === 'analyze_reference') {
      return media.analyzeReference(args).then(function (r) {
        var content = [{ type: 'text', text: JSON.stringify(r.meta) }];
        r.images.forEach(function (im) {
          content.push({ type: 'text', text: 'Frame at ' + im.time + 's' });
          content.push({ type: 'image', data: im.data, mimeType: 'image/jpeg' });
        });
        if (r.images.length) showFrame('data:image/jpeg;base64,' + r.images[Math.floor(r.images.length / 2)].data);
        return { content: content };
      });
    }
    if (name === 'add_beat_markers') return addBeatMarkers(args);
    return Promise.resolve(textResult('Unknown tool: ' + name, true));
  }

  function addBeatMarkers(a) {
    var opts = { path: a.path, mode: a.mode, sensitivity: a.sensitivity };
    return media.detectBeats(opts).then(function (b) {
      var times = b.beats, i;
      if (b.strength && a.minStrength) times = times.filter(function (t, k) { return b.strength[k] >= a.minStrength; });
      if (a.every > 1) times = times.filter(function (t, k) { return k % a.every === 0; });
      var offsetP = a.offset !== undefined ? Promise.resolve(a.offset)
        : (a.layer !== undefined ? host('get_layer', { comp: a.comp, layer: a.layer }).then(function (r) { return r.ok ? (r.result.startTime || 0) : 0; }) : Promise.resolve(0));
      return offsetP.then(function (off) {
        var markers = [];
        for (i = 0; i < times.length && i < 1000; i++) markers.push({ time: Math.round((times[i] + off) * 1000) / 1000, comment: 'beat ' + (i + 1), label: a.label });
        return host('add_marker', { comp: a.comp, layer: a.layer, markers: markers }).then(function (r) {
          if (!r.ok) return textResult(r.error, true);
          return textResult({ bpm: b.bpm, added: markers.length, mode: b.mode, first: markers.slice(0, 8).map(function (m) { return m.time; }), offset: off });
        });
      });
    });
  }

  function needsOverwrite(p) {
    return host('get_project_info', {}).then(function (r) {
      var cur = r.ok && r.result.projectFile ? path.resolve(r.result.projectFile).toLowerCase() : '';
      return fs.existsSync(p) && path.resolve(p).toLowerCase() !== cur;
    });
  }

  // Some CEP builds drop draws until the first canvas readback. Initialize
  // the backing store before drawing so the first encoded frame is not black.
  function imageContext(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize the image canvas.');
    ctx.getImageData(0, 0, 1, 1);
    return ctx;
  }
  function frameResult(info, maxSize) {
    return waitForFile(info.path, 20000).then(function () {
      var url = 'data:image/png;base64,' + fs.readFileSync(info.path).toString('base64');
      return loadImage(url);
    }).then(function (img) {
      var s = Math.min(1, maxSize / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      var g = imageContext(c);
      g.fillStyle = '#000';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      var dataUrl = c.toDataURL('image/jpeg', 0.85);
      try { fs.unlinkSync(info.path); } catch (e) { /* temp file */ }
      showFrame(dataUrl);
      var meta = { comp: info.comp, time: info.time, size: [info.width, info.height] };
      return { content: [{ type: 'image', data: dataUrl.split(',')[1], mimeType: 'image/jpeg' }, { type: 'text', text: JSON.stringify(meta) }] };
    }).catch(function (e) {
      return textResult('Could not read the rendered frame: ' + e.message, true);
    });
  }
  function waitForFile(p, timeout) {
    var start = Date.now(), last = -1;
    return new Promise(function (resolve, reject) {
      (function poll() {
        var size = -1;
        try { size = fs.statSync(p).size; } catch (e) { size = -1; }
        if (size > 0 && size === last) return resolve();
        last = size;
        if (Date.now() - start > timeout) return reject(new Error('timed out waiting for ' + p));
        setTimeout(poll, 150);
      })();
    });
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('bad image')); };
      img.src = src;
    });
  }

  // ------------------------------------------------------------------ engine events -> UI
  function sessionKey() { return 'ma.session.' + settings.engine; }
  /** Pick Claude or Codex; each keeps its own conversation. */
  function useEngine(name) {
    settings.engine = name === 'codex' ? 'codex' : 'claude';
    if (!engines) return;
    engine = engines[settings.engine];
    state.sessionId = localStorage.getItem(sessionKey()) || (settings.engine === 'claude' ? localStorage.getItem('ma.session') : null);
  }
  function showSignIn(engine, auth) {
    hideThinking();
    var pending = state.pending;
    if (pending && !pending.usedTool) {
      // A failed first turn can emit a session ID before authentication fails.
      state.sessionId = pending.previousId;
      if (state.sessionId) localStorage.setItem(sessionKey(), state.sessionId);
      else localStorage.removeItem(sessionKey());
      if (!$('#input').value && !attachments.length) {
        $('#input').value = pending.text;
        attachments = pending.atts;
        renderAttachments();
        autosize();
      }
    } else if (pending) addNotice(t('partialRun'), 'warn');
    if (auth.apiKey) { addNotice(t('keyFailed'), 'err'); return; }
    var box = el('div', 'notice warn');
    var msg = el('div', '', t('signInNeeded'));
    var button = el('button', 'btn primary', t('signIn'));
    box.appendChild(msg);
    box.appendChild(button);
    append(box);
    button.addEventListener('click', function () {
      if (state.running || settings.engine !== 'claude') return;
      if (settings.apiKey) { msg.textContent = t('keyFailed'); return; }
      button.disabled = true;
      msg.textContent = t('signingIn');
      engine.signIn().then(function () {
        button.hidden = true;
        msg.textContent = t('signedIn');
        box.className = 'notice';
      }).catch(function () {
        button.disabled = false;
        msg.textContent = t('signInFailed');
      });
    });
  }

  function wireEngine(engine) {
    engine.on('auth_required', function (auth) { showSignIn(engine, auth); });
    engine.on('init', function (e) {
      if (e.sessionId) { state.sessionId = e.sessionId; localStorage.setItem(sessionKey(), e.sessionId); }
      var ae = null;
      for (var i = 0; i < e.mcpServers.length; i++) if (e.mcpServers[i].name === 'ae') ae = e.mcpServers[i];
      if (!ae || ae.status !== 'connected') addNotice(t('mcpFail'), 'err');
    });
    engine.on('text', function (text) { hideThinking(); addAssistant(text); showThinking(); });
    engine.on('tool_use', function (u) {
      if (state.pending) state.pending.usedTool = true;
      hideThinking(); addStep(u);
    });
    engine.on('tool_result', function (r) { finishStep(r); showThinking(); });
    engine.on('result', function (r) {
      hideThinking();
      if (r.sessionId) { state.sessionId = r.sessionId; localStorage.setItem(sessionKey(), r.sessionId); }
      if (!r.ok && r.text) addNotice(r.text, 'err');
      else if (!r.ok) addNotice(r.subtype, 'err');
      var meta = [];
      if (r.turns) meta.push(r.turns + ' ' + t('turns'));
      if (r.durationMs) meta.push(Math.round(r.durationMs / 1000) + t('seconds'));
      if (meta.length) addMeta(meta.join(' · '));
    });
    engine.on('error', function (e) { hideThinking(); addNotice(e.message, 'err'); });
    engine.on('exit', function (e) {
      cancelApprovals.slice().forEach(function (cancel) { cancel(); });
      state.pending = null;
      hideThinking();
      for (var id in state.steps) if (state.steps[id].el.className.indexOf('running') >= 0) setStepState(state.steps[id].el, 'error');
      if (e.stopped) addNotice(t('stopped'), 'warn');
      setRunning(false);
    });
  }

  // ------------------------------------------------------------------ send / stop
  function send() {
    var input = $('#input');
    var text = input.value.trim();
    var atts = attachments.slice(0);
    if (!text && atts.length) text = settings.lang === 'ar' ? 'حوّل هذا التصميم إلى موشن.' : 'Turn this design into motion.';
    if (!text) return;
    if (state.running) { addNotice(t('busy'), 'warn'); return; }
    if (engine && engine.loginPending) { addNotice(t('signingIn'), 'warn'); return; }
    input.value = '';
    clearAttachments();
    autosize();
    hideEmpty();
    addUser(text, atts);
    if (!IS_CEP) { demoReply(); return; }
    state.pending = { text: text, atts: atts, previousId: state.sessionId, usedTool: false };
    setRunning(true);
    showThinking();
    host('get_project_info', {}).then(function (r) {
      var prompt = buildPrompt(text, r.ok ? r.result : null, atts);
      var images = atts.map(function (a) { return { mediaType: a.mediaType, data: a.data }; });
      var model = settings.engine === 'codex' ? settings.codexModel : settings.model;
      engine.start({ prompt: prompt, images: images, imagePaths: atts.map(function (a) { return a.path; }), mcpUrl: bridge.url(state.mode), sessionId: state.sessionId, model: model });
    }).catch(function (e) {
      state.pending = null;
      hideThinking();
      addNotice(e.message, 'err');
      setRunning(false);
    });
  }

  function buildPrompt(text, info, atts) {
    var lines = ['<ae_context>', 'Mode: ' + (state.mode === 'chat' ? 'Chat (read-only: answer, do not change the project)' : 'Agent (build in the project)')];
    if (info) {
      lines.push('After Effects ' + info.aeVersion + ' · project: ' + (info.projectFile || 'never saved') + (info.unsavedChanges ? ' (unsaved changes)' : ''));
      var a = info.activeComp;
      if (a) lines.push('Active comp: "' + a.name + '" ' + a.size[0] + 'x' + a.size[1] + ', ' + a.fps + ' fps, ' + a.duration + 's, ' + a.layers + ' layers, playhead at ' + a.time + 's');
      else lines.push('No active comp.');
      if (info.comps.length) {
        var names = info.comps.slice(0, 20).map(function (c) { return '"' + c.name + '" (' + c.size[0] + 'x' + c.size[1] + ', ' + c.layers + ' layers)'; });
        lines.push('Comps: ' + names.join(', ') + (info.comps.length > 20 ? ', …' : ''));
      } else {
        lines.push('The project has no comps.');
      }
    }
    if (atts && atts.length) {
      lines.push('Attached images (shown to you with this message; the originals are on disk, import them with import_file when the design needs them):');
      atts.forEach(function (a, i) { lines.push((i + 1) + '. ' + a.name + ' (' + a.width + 'x' + a.height + '): ' + a.path); });
    }
    lines.push('</ae_context>', '', text);
    return lines.join('\n');
  }

  function stop() { if (engine && engine.running) engine.stop(); }

  function setRunning(on) {
    state.running = on;
    document.body.classList.toggle('running', on);
    setStatus(on ? 'busy' : 'ok', on ? t('working') : t('ready'));
    updateSendButton();
    updateUndoButton();
  }

  // ------------------------------------------------------------------ rendering
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function log() { return $('#log'); }
  function scrollDown() { var l = log(); l.scrollTop = l.scrollHeight; }
  function append(node) {
    var l = log();
    if (state.thinkingEl && state.thinkingEl.parentNode === l) l.insertBefore(node, state.thinkingEl); else l.appendChild(node);
    scrollDown();
    return node;
  }
  function hideEmpty() { var e = $('#empty'); if (e) e.hidden = true; }

  function addUser(text, atts) {
    var m = el('div', 'msg user');
    var b = el('div', 'bubble', text);
    if (atts && atts.length) {
      var th = el('div', 'thumbs');
      atts.forEach(function (a) { var img = el('img'); img.src = a.thumb; th.appendChild(img); });
      b.appendChild(th);
    }
    m.appendChild(b);
    append(m);
  }

  // ------------------------------------------------------------------ attachments (images and designs)
  var attachments = [];
  var MAX_ATT = 6;
  function addFiles(list) {
    var files = Array.prototype.slice.call(list || []).filter(function (f) { return /^image\//.test(f.type); });
    files.slice(0, MAX_ATT - attachments.length).forEach(function (f) {
      var r = new FileReader();
      r.onload = function () { prepareImage(r.result, f.name || 'pasted.png', f.path).then(function (a) { attachments.push(a); renderAttachments(); updateSendButton(); }).catch(function (e) { addNotice(e.message, 'err'); }); };
      r.readAsDataURL(f);
    });
  }
  /** Scale for Claude (longest side 1568), keep a small thumbnail, and make sure the original is on disk for import_file. */
  function prepareImage(dataUrl, name, diskPath) {
    return loadImage(dataUrl).then(function (img) {
      var s = Math.min(1, 1568 / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      imageContext(c).drawImage(img, 0, 0, c.width, c.height);
      var png = /png|gif|webp/i.test(dataUrl.slice(5, 20));
      var out = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
      if (out.length > 6500000) out = c.toDataURL('image/jpeg', 0.85);
      var t2 = document.createElement('canvas');
      var ts = 104 / Math.max(img.width, img.height);
      t2.width = Math.max(1, Math.round(img.width * ts));
      t2.height = Math.max(1, Math.round(img.height * ts));
      imageContext(t2).drawImage(img, 0, 0, t2.width, t2.height);
      var p = diskPath && IS_CEP && fs.existsSync(diskPath) ? diskPath : saveDataUrl(dataUrl, name);
      return { name: name, path: p, width: img.width, height: img.height, mediaType: out.slice(5, out.indexOf(';')), data: out.split(',')[1], thumb: t2.toDataURL('image/jpeg', 0.8) };
    });
  }
  function saveDataUrl(dataUrl, name) {
    if (!IS_CEP) return name;
    var os = window.require('os');
    var dir = path.join(os.tmpdir(), 'motion-agent', 'attachments');
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* exists */ }
    var ext = (/^data:image\/(\w+)/.exec(dataUrl) || [0, 'png'])[1].replace('jpeg', 'jpg');
    var file = path.join(dir, Date.now() + '-' + String(name).replace(/[^\w.\-]+/g, '_').replace(/\.\w+$/, '') + '.' + ext);
    fs.writeFileSync(file, window.require('buffer').Buffer.from(dataUrl.split(',')[1], 'base64'));
    return file;
  }
  function renderAttachments() {
    var box = $('#attachments');
    box.innerHTML = '';
    box.hidden = !attachments.length;
    attachments.forEach(function (a, i) {
      var d = el('div', 'att');
      var img = el('img');
      img.src = a.thumb;
      img.title = a.name;
      var x = el('button', null, '×');
      x.addEventListener('click', function () { attachments.splice(i, 1); renderAttachments(); updateSendButton(); });
      d.appendChild(img);
      d.appendChild(x);
      box.appendChild(d);
    });
  }
  function clearAttachments() { attachments = []; renderAttachments(); }
  function addAssistant(text) {
    var m = el('div', 'msg assistant');
    var b = el('div', 'bubble');
    b.innerHTML = markdown(text);
    b.dir = 'auto';
    m.appendChild(b);
    append(m);
  }
  function addNotice(text, kind) { append(el('div', 'notice' + (kind ? ' ' + kind : ''), text)); }
  function addMeta(text) { append(el('div', 'meta', text)); }

  function showThinking() {
    if (state.thinkingEl || !state.running) return;
    var d = el('div', 'thinking');
    d.appendChild(el('i'));
    d.appendChild(el('i'));
    d.appendChild(el('i'));
    d.appendChild(document.createTextNode(t('working')));
    state.thinkingEl = d;
    log().appendChild(d);
    scrollDown();
  }
  function hideThinking() {
    if (state.thinkingEl && state.thinkingEl.parentNode) state.thinkingEl.parentNode.removeChild(state.thinkingEl);
    state.thinkingEl = null;
  }

  function shortName(n) { return String(n).replace(/^mcp__ae__/, ''); }
  function compactJson(o) {
    var s = JSON.stringify(o);
    return s && s.length > 600 ? s.slice(0, 600) + '…' : s;
  }
  function addStep(u) {
    state.stepCount++;
    var name = shortName(u.name);
    var card = el('div', 'step running');
    var head = el('div', 'step-head');
    head.appendChild(el('span', 'ring'));
    head.appendChild(el('span', 'num', state.stepCount + '.'));
    head.appendChild(el('span', 'tool', name));
    card.appendChild(head);
    var input = u.input || {};
    var shown = {};
    for (var k in input) if (k !== 'code' && k !== 'reason') shown[k] = input[k];
    if (Object.keys(shown).length) {
      var pre = el('pre', 'args', compactJson(shown));
      pre.addEventListener('click', function () { pre.classList.toggle('open'); });
      card.appendChild(pre);
    }
    append(card);
    state.steps[u.id] = { el: card, name: name, input: input };
  }
  function setStepState(card, s) { card.className = 'step ' + s; }
  function resultText(content) {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    var parts = [];
    for (var i = 0; i < content.length; i++) if (content[i].type === 'text') parts.push(content[i].text);
    return parts.join('\n');
  }
  function summarize(name, text) {
    var o = null;
    try { o = JSON.parse(text); } catch (e) { return text.length > 220 ? text.slice(0, 220) + '…' : text; }
    if (!o || typeof o !== 'object') return String(o);
    if (o.warnings && o.warnings.length) return '⚠ ' + o.warnings.join(' ');
    if (o.error) return 'Expression error: ' + o.error;
    if (name === 'create_comp') return 'Created comp "' + o.name + '" ' + o.width + 'x' + o.height + ', ' + o.duration + 's @ ' + o.frameRate + 'fps';
    if (o.layer !== undefined && o.name !== undefined && o.comp) return 'Layer ' + o.layer + ' "' + o.name + '" in "' + o.comp + '"';
    if (name === 'set_keyframes') return o.numKeys + ' keys on ' + o.name;
    var s = JSON.stringify(o);
    return s.length > 220 ? s.slice(0, 220) + '…' : s;
  }
  function finishStep(r) {
    var st = state.steps[r.id];
    if (!st) return;
    var text = resultText(r.content);
    setStepState(st.el, r.isError ? 'error' : 'done');
    var def = tools && tools.BY_NAME[st.name];
    if (!r.isError && def && !def.readOnly && def.runner !== 'node') { undoStack.push(st.el); updateUndoButton(); }
    else if (!r.isError && st.name === 'add_beat_markers') { undoStack.push(st.el); updateUndoButton(); }
    if (st.name === 'render_frame' && !r.isError) return;     // the frame itself is shown
    var res = st.el.querySelector('.res') || st.el.appendChild(el('div', 'res'));
    res.textContent = r.isError ? text : summarize(st.name, text);
    scrollDown();
  }
  function showFrame(dataUrl) {
    var cards = log().querySelectorAll('.step.running');
    var card = cards.length ? cards[cards.length - 1] : null;
    var img = el('img', 'frame');
    img.src = dataUrl;
    if (card) card.appendChild(img); else append(img);
    scrollDown();
  }

  /** Show an approval box in the step that asked, and wait for the user's choice. */
  var cancelApprovals = [];
  function askApproval(name, args, kind) {
    return new Promise(function (resolve) {
      var cards = log().querySelectorAll('.step.running');
      var card = cards.length ? cards[cards.length - 1] : null;
      if (card) setStepState(card, 'waiting');
      var box = el('div', 'approval');
      var title = { script: 'approveScript', overwrite: 'approveSave', delete: 'confirmDelete', save: 'confirmSave' }[kind];
      var detail = kind === 'script' ? args.code : kind === 'delete' ? JSON.stringify(args, null, 2) : args.path || t('saveHere');
      box.appendChild(el('div', 'ap-title', t(title)));
      if (args.reason) box.appendChild(el('div', 'ap-reason', args.reason));
      box.appendChild(el('pre', null, detail));
      var actions = el('div', 'ap-actions');
      var yes = el('button', 'btn primary', t(kind === 'script' ? 'approve' : kind === 'overwrite' ? 'approveOverwrite' : 'allowChange'));
      var no = el('button', 'btn danger', t('reject'));
      actions.appendChild(yes);
      actions.appendChild(no);
      box.appendChild(actions);
      function cancel() { decide(false); }
      cancelApprovals.push(cancel);
      function decide(ok) {
        var index = cancelApprovals.indexOf(cancel);
        if (index < 0) return;
        cancelApprovals.splice(index, 1);
        actions.parentNode.removeChild(actions);
        box.classList.add('done');
        box.appendChild(el('div', 'ap-verdict', ok ? '✓ ' + t('approved') : '✕ ' + t('rejected')));
        if (card) setStepState(card, 'running');
        resolve(ok);
      }
      yes.addEventListener('click', function () { decide(true); });
      no.addEventListener('click', function () { decide(false); });
      if (card) card.appendChild(box); else append(box);
      scrollDown();
    });
  }

  // Minimal, safe markdown: escape first, then code blocks, inline code, bold, bullet lists.
  function escapeHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function markdown(src) {
    var blocks = [];
    var s = escapeHtml(src).replace(/```[a-zA-Z]*\n?([\s\S]*?)```/g, function (m, code) {
      blocks.push('<pre>' + code.replace(/\n$/, '') + '</pre>');
      return '\u0000' + (blocks.length - 1) + '\u0000';
    });
    s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    var out = [], list = [];
    s.split(/\n/).forEach(function (line) {
      var m = /^\s*[-*•]\s+(.*)$/.exec(line);
      if (m) { list.push('<li>' + m[1] + '</li>'); return; }
      if (list.length) { out.push('<ul>' + list.join('') + '</ul>'); list = []; }
      if (line.trim()) out.push('<p>' + line + '</p>');
    });
    if (list.length) out.push('<ul>' + list.join('') + '</ul>');
    return out.join('').replace(/\u0000(\d+)\u0000/g, function (m, i) { return blocks[+i]; }).replace(/<p>(<pre>[\s\S]*?<\/pre>)<\/p>/g, '$1');
  }

  // ------------------------------------------------------------------ chrome: status, modes, language, settings
  function setStatus(kind, text) {
    var s = $('#status');
    s.className = 'status ' + (kind || '');
    $('#status-text').textContent = text + (IS_CEP && kind === 'ok' ? ' · ' + (settings.engine === 'codex' ? 'Codex' : 'Claude Code') : '');
  }
  function applyLang() {
    var lang = settings.lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = t(nodes[i].getAttribute('data-i18n'));
    nodes = document.querySelectorAll('[data-i18n-title]');
    for (i = 0; i < nodes.length; i++) nodes[i].title = t(nodes[i].getAttribute('data-i18n-title'));
    nodes = document.querySelectorAll('[data-i18n-ph]');
    for (i = 0; i < nodes.length; i++) nodes[i].placeholder = t(nodes[i].getAttribute('data-i18n-ph'));
    applyMode();
    renderChips();
  }
  function applyMode() {
    var btns = document.querySelectorAll('.mode');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].getAttribute('data-mode') === state.mode);
    $('#mode-hint').textContent = state.mode === 'chat' ? t('hintChat') : t('hintAgent');
    $('#input').placeholder = state.mode === 'chat' ? t('placeholderChat') : t('placeholder');
  }
  function renderChips() {
    var box = $('#chips');
    box.innerHTML = '';
    t('chips').forEach(function (c) {
      var b = el('button', 'chip', c);
      b.dir = 'auto';
      b.addEventListener('click', function () { $('#input').value = c; autosize(); updateSendButton(); $('#input').focus(); });
      box.appendChild(b);
    });
  }
  function autosize() {
    var i = $('#input');
    i.style.height = 'auto';
    i.style.height = Math.min(180, i.scrollHeight) + 'px';
  }
  function updateSendButton() { $('#btn-send').classList.toggle('ready', (!!$('#input').value.trim() || attachments.length > 0) && !state.running); }

  // ------------------------------------------------------------------ undo the agent's steps from the panel
  var undoStack = [];
  function updateUndoButton() { $('#btn-undo').disabled = state.running || !undoStack.length; }
  function undoLast() {
    if (state.running || !undoStack.length) return;
    var card = undoStack.pop();
    updateUndoButton();
    host('undo_last', {}).then(function (r) {
      if (!r.ok) { addNotice(r.error, 'err'); undoStack.push(card); updateUndoButton(); return; }
      card.classList.add('undone');
      var tag = card.querySelector('.undone-tag') || card.querySelector('.step-head').appendChild(el('span', 'undone-tag'));
      tag.textContent = t('undone');
    });
  }

  function newChat() {
    if (state.running) return;
    undoStack = [];
    updateUndoButton();
    state.sessionId = null;
    localStorage.removeItem(sessionKey());
    localStorage.removeItem('ma.session');
    state.steps = {};
    state.stepCount = 0;
    var l = log();
    var nodes = l.querySelectorAll('.msg, .step, .notice, .meta, .frame, .approval');
    for (var i = 0; i < nodes.length; i++) if (nodes[i].parentNode === l) l.removeChild(nodes[i]);
    $('#empty').hidden = false;
  }

  function bindUi() {
    $('#btn-send').addEventListener('click', function () { if (state.running) stop(); else send(); });
    var input = $('#input');
    input.addEventListener('input', function () { autosize(); updateSendButton(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    var modes = document.querySelectorAll('.mode');
    for (var i = 0; i < modes.length; i++) {
      modes[i].addEventListener('click', function () {
        state.mode = this.getAttribute('data-mode');
        localStorage.setItem('ma.mode', state.mode);
        applyMode();
      });
    }
    $('#btn-new').addEventListener('click', newChat);
    $('#btn-undo').addEventListener('click', undoLast);
    $('#btn-settings').addEventListener('click', function () { $('#settings').hidden = !$('#settings').hidden; });
    $('#btn-close-settings').addEventListener('click', function () { $('#settings').hidden = true; });
    $('#set-lang').value = settings.lang;
    $('#set-model').value = settings.model;
    $('#set-claude').value = settings.claudePath;
    $('#set-lang').addEventListener('change', function () { settings.lang = this.value; saveSettings(); applyLang(); });
    $('#set-model').addEventListener('change', function () { settings.model = this.value; saveSettings(); });
    $('#set-claude').addEventListener('change', function () {
      settings.claudePath = this.value.trim();
      saveSettings();
      if (engines) engines.claude.opts.claudePath = settings.claudePath;
    });
    $('#set-engine').value = settings.engine;
    $('#set-apikey').value = settings.apiKey;
    $('#set-codex').value = settings.codexPath;
    $('#set-codex-model').value = settings.codexModel;
    $('#set-engine').addEventListener('change', function () {
      if (state.running) { this.value = settings.engine; return; }
      useEngine(this.value); saveSettings(); applyEngineFields(); addNotice(t('engineSwitched') + ' ' + this.options[this.selectedIndex].text, 'warn');
      if ($('#status').classList.contains('ok')) setStatus('ok', t('ready'));
    });
    $('#set-apikey').addEventListener('change', function () { settings.apiKey = this.value.trim(); saveSettings(); if (engines) engines.claude.opts.apiKey = settings.apiKey; });
    $('#set-codex').addEventListener('change', function () { settings.codexPath = this.value.trim(); saveSettings(); if (engines) engines.codex.opts.codexPath = settings.codexPath; });
    $('#set-codex-model').addEventListener('change', function () { settings.codexModel = this.value.trim(); saveSettings(); });
    applyEngineFields();
    $('#set-ffmpeg').value = settings.ffmpegPath;
    $('#set-whisper').value = settings.whisperPath;
    $('#set-whisper-model').value = settings.whisperModel;
    $('#set-voice-lang').value = settings.voiceLang;
    [['#set-ffmpeg', 'ffmpegPath'], ['#set-whisper', 'whisperPath'], ['#set-whisper-model', 'whisperModel'], ['#set-voice-lang', 'voiceLang']].forEach(function (f) {
      $(f[0]).addEventListener('change', function () { settings[f[1]] = this.value.trim(); saveSettings(); applyMediaPaths(); });
    });
    $('#btn-mic').addEventListener('click', toggleVoice);
    $('#btn-attach').addEventListener('click', function () { $('#file-pick').click(); });
    $('#file-pick').addEventListener('change', function () { addFiles(this.files); this.value = ''; });
    input.addEventListener('paste', function (e) {
      var items = (e.clipboardData && e.clipboardData.items) || [], files = [];
      for (var k = 0; k < items.length; k++) if (items[k].kind === 'file') files.push(items[k].getAsFile());
      if (files.length) { e.preventDefault(); addFiles(files); }
    });
    var box = $('#box');
    ['dragenter', 'dragover'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.add('drop'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.remove('drop'); }); });
    box.addEventListener('drop', function (e) { addFiles(e.dataTransfer && e.dataTransfer.files); });
    $('#btn-reload-host').addEventListener('click', function () { if (IS_CEP) connectHost(); });
    window.addEventListener('beforeunload', function () { stop(); if (bridge) bridge.stop(); });
  }

  function applyEngineFields() {
    var codex = settings.engine === 'codex';
    var show = function (id, on) { var n = $(id); if (n) n.closest('.field').hidden = !on; };
    show('#set-model', !codex); show('#set-claude', !codex); show('#set-apikey', !codex);
    show('#set-codex', codex); show('#set-codex-model', codex);
    var hint = document.querySelector('[data-i18n="claudeHint"]');
    if (hint) hint.hidden = codex;
  }

  function connectHost() {
    setStatus('busy', t('connecting'));
    return loadHost().then(function (v) {
      setStatus('ok', t('ready') + ' · v' + v);
    }).catch(function (e) {
      setStatus('err', t('hostFail') + e.message);
    });
  }

  // ------------------------------------------------------------------ voice: record in the panel, transcribe locally with whisper.cpp
  var rec = null;
  function toggleVoice() {
    var btn = $('#btn-mic');
    if (rec) { rec.stop(); return; }
    if (!IS_CEP) { addNotice(t('demo'), 'warn'); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { addNotice(t('micFail') + 'MediaRecorder', 'err'); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var chunks = [];
      var mime = MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        stream.getTracks().forEach(function (tr) { tr.stop(); });
        rec = null;
        btn.classList.remove('recording');
        if (!chunks.length) return;
        btn.classList.add('busy');
        setStatus('busy', t('transcribing'));
        blobToFile(new Blob(chunks, { type: 'audio/webm' })).then(function (file) {
          return media.transcribe(file, settings.voiceLang).then(function (text) {
            try { fs.unlinkSync(file); } catch (e) { /* temp */ }
            return text;
          });
        }).then(function (text) {
          var input = $('#input');
          input.value = (input.value ? input.value + ' ' : '') + text;
          autosize();
          updateSendButton();
          input.focus();
        }).catch(function (e) {
          addNotice(e.message, 'err');
        }).then(function () {
          btn.classList.remove('busy');
          setStatus(state.running ? 'busy' : 'ok', state.running ? t('working') : t('ready'));
        });
      };
      rec.start();
      btn.classList.add('recording');
      setStatus('busy', t('listening'));
    }).catch(function (e) {
      addNotice(t('micFail') + (e.message || e.name), 'err');
    });
  }
  function blobToFile(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var os = window.require('os');
        var file = path.join(os.tmpdir(), 'motion-agent-voice-' + Date.now() + '.webm');
        fs.writeFileSync(file, window.require('buffer').Buffer.from(new Uint8Array(r.result)));
        resolve(file);
      };
      r.onerror = function () { reject(new Error('could not read the recording')); };
      r.readAsArrayBuffer(blob);
    });
  }

  // ------------------------------------------------------------------ demo (opened outside After Effects)
  function demoReply() {
    setRunning(true);
    showThinking();
    setTimeout(function () {
      hideThinking();
      addAssistant(settings.lang === 'ar' ? 'الجزء 1: إنشاء التركيب والخلفية.' : 'Part 1: comp and background.');
      addStep({ id: 'd1', name: 'mcp__ae__create_comp', input: { name: 'Title', width: 1920, height: 1080, duration: 5, frameRate: 30 } });
      finishStep({ id: 'd1', content: [{ type: 'text', text: '{"id":12,"name":"Title","width":1920,"height":1080,"duration":5,"frameRate":30}' }] });
      addStep({ id: 'd2', name: 'mcp__ae__run_script', input: { code: 'app.project.activeItem.layer(1).motionBlur = true;', reason: 'Demo approval' } });
      askApproval('run_script', { code: 'app.project.activeItem.layer(1).motionBlur = true;', reason: settings.lang === 'ar' ? 'مثال على طلب موافقة.' : 'An example approval.' }, 'script').then(function (ok) {
        finishStep({ id: 'd2', content: [{ type: 'text', text: ok ? '{"value":true}' : 'Rejected' }], isError: !ok });
        addNotice(t('demo'), 'warn');
        setRunning(false);
      });
      showThinking();
    }, 700);
  }

  // ------------------------------------------------------------------ boot
  bindUi();
  applyLang();
  updateSendButton();
  if (IS_CEP) {
    bridge.start().then(connectHost).catch(function (e) { setStatus('err', e.message); });
  } else {
    setStatus('', t('demo'));
  }
})();
