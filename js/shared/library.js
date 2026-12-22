/* Motion Agent: the built-in motions. Each one is original, runs locally, and resolves to a job (see motion.js). */
(function (root, factory) {
  // CEP pages have `module` too, so the page is recognised by its document.
  if (typeof document !== 'undefined') root.MotionLibrary = factory(root.MotionCore);
  else module.exports = factory(require('./motion.js'));
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const E = M.EASE;
  const n = (id, en, ar, def, min, max, step, unit) => ({ id, type: 'number', name: { en, ar }, def, min, max, step, unit });
  const color = (id, en, ar, def) => ({ id, type: 'color', name: { en, ar }, def });
  const text = (id, en, ar, defEn, defAr) => ({ id, type: 'text', name: { en, ar }, def: { en: defEn, ar: defAr } });
  const select = (id, en, ar, def, options) => ({ id, type: 'select', name: { en, ar }, def, options: options.map((o) => ({ id: o[0], name: { en: o[1], ar: o[2] } })) });
  const DUR = (d, max) => n('duration', 'Duration', 'المدة', d, 0.1, max || 4, 0.05, 's');
  const STAG = (d) => n('stagger', 'Stagger', 'التتابع', d, 0, 0.6, 0.01, 's');
  const AMT = (d) => n('amount', 'Intensity', 'القوة', d === undefined ? 100 : d, 10, 250, 5, '%');
  const SIDE = select('side', 'Direction', 'الاتجاه', 'left', [['left', 'From the left', 'من اليسار'], ['right', 'From the right', 'من اليمين']]);
  const LEN = (d) => n('length', 'Total length', 'المدة الكاملة', d, 1.5, 20, 0.5, 's');
  const ACCENT = color('accent', 'Accent', 'اللون الأساسي', '#8B5CF6');
  const INK = color('ink', 'Text color', 'لون النص', '#FFFFFF');
  const k = (t, v, e) => (e ? { t, v, e } : { t, v });
  const tr = (prop, ...keys) => ({ prop, keys });
  const r3 = (v) => Math.round(v * 1000) / 1000;
  /** In and out around a hold: from -> rest at [a, a+d], rest -> to at the end. */
  const inOut = (prop, from, rest, a, d, end, to, e) => tr(prop, k(r3(a), from), k(r3(a + d), rest, e || E.out), k(r3(end - d * 0.7), rest), k(r3(end), to === undefined ? from : to, E.in));

  const M_ = [];
  const add = (m) => M_.push(m);

  // ---------------------------------------------------------------- text
  add({ id: 'words-rise', cat: ['text'], needs: 'text', sample: 'text', name: { en: 'Words Rise', ar: 'صعود الكلمات' },
    desc: { en: 'Words float up into place one after another.', ar: 'تصعد الكلمات إلى مكانها واحدة تلو الأخرى.' },
    params: [DUR(0.7), STAG(0.08), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'words', duration: p.duration, stagger: p.stagger, ease: E.out, from: { opacity: 0, position: [0, 0.06 * p.amount / 100] } }) });
  add({ id: 'char-cascade', cat: ['text'], needs: 'text', sample: 'text', name: { en: 'Character Cascade', ar: 'شلال الحروف' },
    desc: { en: 'Letters drop in with a small overshoot. Arabic text moves by word so letters stay joined.', ar: 'تهبط الحروف مع ارتداد خفيف. النص العربي يتحرك بالكلمة كي تبقى حروفه متصلة.' },
    params: [DUR(0.55), STAG(0.03), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'chars', duration: p.duration, stagger: p.stagger, ease: E.back, from: { opacity: 0, position: [0, -0.09 * p.amount / 100], rotation: -14 * p.amount / 100 } }) });
  add({ id: 'typewriter', cat: ['text'], needs: 'text', sample: 'text', name: { en: 'Typewriter', ar: 'الآلة الكاتبة' },
    desc: { en: 'Text appears one unit at a time with no fade.', ar: 'يظهر النص وحدة بعد وحدة دون تلاشٍ.' },
    params: [n('stagger', 'Speed per letter', 'زمن كل حرف', 0.05, 0.01, 0.5, 0.01, 's')],
    build: (p) => ({ kind: 'text', at: 'in', by: 'chars', hold: true, duration: 0.05, stagger: p.stagger, from: { opacity: 0 } }) });
  add({ id: 'focus-words', cat: ['text', 'arabic'], needs: 'text', sample: 'text', name: { en: 'Focus Words', ar: 'تركيز الكلمات' },
    desc: { en: 'Each word sharpens out of a soft blur.', ar: 'تتضح كل كلمة من ضبابية ناعمة.' },
    params: [DUR(0.8), STAG(0.1), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'words', duration: p.duration, stagger: p.stagger, ease: E.outSoft, from: { opacity: 0, blur: 24 * p.amount / 100 } }) });
  add({ id: 'words-pop', cat: ['text', 'social'], needs: 'text', sample: 'text', name: { en: 'Caption Pop', ar: 'نبضة الكابشن' },
    desc: { en: 'Punchy word by word scale for captions and hooks.', ar: 'تكبير سريع كلمة بكلمة للكابشن والعناوين الجاذبة.' },
    params: [DUR(0.35), STAG(0.12), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'words', duration: p.duration, stagger: p.stagger, ease: E.back, from: { opacity: 0, scale: [Math.max(0, 100 - 60 * p.amount / 100), Math.max(0, 100 - 60 * p.amount / 100)] } }) });

  // ---------------------------------------------------------------- typography
  add({ id: 'tracking-in', cat: ['typography'], needs: 'text', latin: true, sample: 'text', name: { en: 'Tracking In', ar: 'تقارب الحروف' },
    desc: { en: 'Wide letter spacing settles into place. For Latin text only: tracking breaks Arabic joins.', ar: 'تتقارب المسافات حتى تستقر. للنص اللاتيني فقط لأن التباعد يفصل الحروف العربية.' },
    params: [DUR(1.2), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'all', duration: p.duration, stagger: 0, ease: E.out, from: { opacity: 0, tracking: 60 * p.amount / 100 } }) });
  add({ id: 'masked-lines', cat: ['typography', 'text'], needs: 'text', sample: 'text', name: { en: 'Masked Rise', ar: 'صعود من خلف قناع' },
    desc: { en: 'Text slides up from behind an invisible edge.', ar: 'ينزلق النص للأعلى من خلف حافة غير مرئية.' },
    params: [DUR(0.8), STAG(0.07)],
    build: (p) => ({ kind: 'text', at: 'in', by: 'words', mask: true, duration: p.duration, stagger: p.stagger, ease: E.out, from: { position: [0, 0.2] } }) });
  add({ id: 'word-swing', cat: ['typography'], needs: 'text', sample: 'text', name: { en: 'Word Swing', ar: 'تأرجح الكلمات' },
    desc: { en: 'Words swing upright and settle with a light overshoot.', ar: 'تتأرجح الكلمات حتى تعتدل وتستقر بارتداد خفيف.' },
    params: [DUR(0.7), STAG(0.09), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'words', duration: p.duration, stagger: p.stagger, ease: E.back, from: { opacity: 0, rotation: 18 * p.amount / 100, position: [0, 0.04 * p.amount / 100] } }) });

  // ---------------------------------------------------------------- arabic
  add({ id: 'ar-flow', cat: ['arabic'], needs: 'text', sample: 'arabic', name: { en: 'Arabic Flow', ar: 'انسياب عربي' },
    desc: { en: 'Words glide in along the reading direction, right to left, with letters joined.', ar: 'تنساب الكلمات مع اتجاه القراءة من اليمين إلى اليسار وحروفها متصلة.' },
    params: [DUR(0.8), STAG(0.1), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'words', duration: p.duration, stagger: p.stagger, ease: E.out, from: { opacity: 0, position: [0.12 * p.amount / 100, 0] } }) });
  add({ id: 'ar-ink-reveal', poster: 0.62, cat: ['arabic'], needs: 'any', sample: 'arabic', name: { en: 'Calligraphy Reveal', ar: 'كشف الخط' },
    desc: { en: 'Unveils the line from right to left, like a pen crossing the page.', ar: 'يكشف السطر من اليمين إلى اليسار كأن القلم يعبر الصفحة.' },
    params: [DUR(1.2)],
    build: (p) => ({ kind: 'layer', at: 'in', wipeFrom: 'right', tracks: [tr('wipe', k(0, 0), k(p.duration, 100, E.inOut))] }) });
  add({ id: 'ar-lines-settle', cat: ['arabic', 'typography'], needs: 'text', sample: 'arabic', name: { en: 'Lines Settle', ar: 'استقرار الأسطر' },
    desc: { en: 'Whole lines scale down softly into place. Good for quotes and verses.', ar: 'تستقر الأسطر كاملة بتصغير ناعم. مناسب للاقتباسات والأبيات.' },
    params: [DUR(1), STAG(0.18), AMT()],
    build: (p) => ({ kind: 'text', at: 'in', by: 'lines', duration: p.duration, stagger: p.stagger, ease: E.out, from: { opacity: 0, scale: [100 + 18 * p.amount / 100, 100 + 18 * p.amount / 100], blur: 6 * p.amount / 100 } }) });

  // ---------------------------------------------------------------- logo
  add({ id: 'logo-spin-pop', cat: ['logo'], needs: 'any', sample: 'mark', name: { en: 'Spin Pop', ar: 'ظهور دوّار' },
    desc: { en: 'Scales up from nothing with a quarter turn and an overshoot.', ar: 'يكبر من الصفر مع ربع دورة وارتداد.' },
    params: [DUR(0.8), AMT()],
    build: (p) => ({ kind: 'layer', at: 'in', tracks: [tr('scale', k(0, [0, 0]), k(p.duration, [100, 100], E.back)), tr('rotation', k(0, -90 * p.amount / 100), k(p.duration, 0, E.out)), tr('opacity', k(0, 0), k(r3(p.duration * 0.25), 100))] }) });
  add({ id: 'logo-drop', cat: ['logo'], needs: 'any', sample: 'mark', name: { en: 'Weighted Drop', ar: 'سقوط بثقل' },
    desc: { en: 'Falls from above and bounces twice, losing energy each time.', ar: 'يسقط من الأعلى ويرتد مرتين مع فقدان الطاقة.' },
    params: [DUR(1.1), AMT()],
    build: (p) => { const d = p.duration, a = p.amount / 100; return { kind: 'layer', at: 'in', tracks: [
      tr('position', k(0, [0, -0.7 * a]), k(r3(d * 0.4), [0, 0], E.in), k(r3(d * 0.6), [0, -0.09 * a], E.outSoft), k(r3(d * 0.78), [0, 0], E.in), k(r3(d * 0.89), [0, -0.02 * a], E.outSoft), k(d, [0, 0], E.in)),
      tr('scale', k(r3(d * 0.36), [100, 100]), k(r3(d * 0.42), [108, 90], E.outSoft), k(r3(d * 0.56), [100, 100], E.sine))] }; } });
  add({ id: 'logo-soft-reveal', cat: ['logo', 'effects'], needs: 'any', sample: 'mark', name: { en: 'Cinematic Reveal', ar: 'كشف سينمائي' },
    desc: { en: 'Slow scale down out of a deep blur.', ar: 'تصغير بطيء خارج من ضبابية عميقة.' },
    params: [DUR(1.6), AMT()],
    build: (p) => ({ kind: 'layer', at: 'in', tracks: [tr('scale', k(0, [100 + 25 * p.amount / 100, 100 + 25 * p.amount / 100]), k(p.duration, [100, 100], E.out)), tr('blur', k(0, 45 * p.amount / 100), k(r3(p.duration * 0.8), 0, E.outSoft)), tr('opacity', k(0, 0), k(r3(p.duration * 0.6), 100, E.sine))] }) });

  // ---------------------------------------------------------------- transitions
  add({ id: 'panel-sweep', poster: 0.22, cat: ['transitions'], needs: 'none', sample: 'scene', name: { en: 'Panel Sweep', ar: 'اكتساح الألواح' },
    desc: { en: 'Two color panels sweep across the frame. Cut your shots at the midpoint.', ar: 'لوحان ملونان يكتسحان الإطار. اقطع اللقطتين عند المنتصف.' },
    params: [DUR(1), SIDE, ACCENT, color('second', 'Second color', 'اللون الثاني', '#29292E')],
    build: (p) => { const s = p.side === 'right' ? 1 : -1, d = p.duration, W = 1.3;
      const sweep = (name, fill, a, b) => ({ type: 'rect', name, x: 0.5, y: 0.5, w: W, h: 1.05, cover: true, fill, tracks: [tr('position', k(r3(d * a), [s * W, 0]), k(r3(d * (a + 0.38)), [0, 0], E.inOut), k(r3(d * (b - 0.38)) <= r3(d * (a + 0.38)) ? r3(d * (a + 0.38) + 0.01) : r3(d * (b - 0.38)), [0, 0]), k(r3(d * b), [-s * W, 0], E.inOut))] });
      return { kind: 'scene', duration: d, elements: [sweep('Sweep B', p.second, 0, 0.9), sweep('Sweep A', p.accent, 0.1, 1)] }; } });
  add({ id: 'zoom-through', cat: ['transitions'], needs: 'any', sample: 'image', name: { en: 'Zoom Through', ar: 'عبور بالتكبير' },
    desc: { en: 'The incoming shot lands from a fast blurred zoom.', ar: 'تصل اللقطة الجديدة من تكبير سريع ضبابي.' },
    params: [DUR(0.6), AMT()],
    build: (p) => ({ kind: 'layer', at: 'in', tracks: [tr('scale', k(0, [100 + 80 * p.amount / 100, 100 + 80 * p.amount / 100]), k(p.duration, [100, 100], E.out)), tr('blur', k(0, 40 * p.amount / 100), k(r3(p.duration * 0.7), 0, E.outSoft)), tr('opacity', k(0, 0), k(r3(p.duration * 0.25), 100))] }) });
  add({ id: 'iris-cover', poster: 0.2, cat: ['transitions'], needs: 'none', sample: 'scene', name: { en: 'Iris Cover', ar: 'غطاء دائري' },
    desc: { en: 'A circle grows to fill the frame, then fades to show the next shot.', ar: 'تكبر دائرة حتى تملأ الإطار ثم تتلاشى لتظهر اللقطة التالية.' },
    params: [DUR(1), ACCENT],
    build: (p) => ({ kind: 'scene', duration: p.duration, elements: [{ type: 'ellipse', name: 'Iris', x: 0.5, y: 0.5, w: 1.05, h: 1.05, cover: true, fill: p.accent, tracks: [tr('scale', k(0, [0, 0]), k(r3(p.duration * 0.55), [100, 100], E.inOut)), tr('opacity', k(r3(p.duration * 0.6), 100), k(p.duration, 0, E.outSoft))] }] }) });
  add({ id: 'edge-wipe', cat: ['transitions'], needs: 'any', sample: 'image', name: { en: 'Edge Wipe', ar: 'مسح من الحافة' },
    desc: { en: 'Clean straight wipe that uncovers the layer from one side.', ar: 'مسح مستقيم نظيف يكشف الطبقة من أحد الجوانب.' },
    params: [DUR(0.7), select('from', 'From', 'من', 'left', [['left', 'Left', 'اليسار'], ['right', 'Right', 'اليمين'], ['top', 'Top', 'الأعلى'], ['bottom', 'Bottom', 'الأسفل']])],
    build: (p) => ({ kind: 'layer', at: 'in', wipeFrom: p.from, tracks: [tr('wipe', k(0, 0), k(p.duration, 100, E.inOut))] }) });

  // ---------------------------------------------------------------- social
  const textW = (s, size) => Math.max(size * 2, String(s).length * size * 0.56);
  add({ id: 'cta-button', cat: ['social'], needs: 'none', sample: 'scene', name: { en: 'CTA Button', ar: 'زر الدعوة' },
    desc: { en: 'A pill button pops in, pulses twice, then leaves.', ar: 'زر بيضاوي يظهر وينبض مرتين ثم يغادر.' },
    params: [text('label', 'Label', 'النص', 'Follow for more', 'تابعنا للمزيد'), ACCENT, INK, LEN(3)],
    build: (p) => { const L = p.length, s = 0.055, w = textW(p.label, s) + 0.12;
      const sc = tr('scale', k(0, [0, 0]), k(0.5, [100, 100], E.back), k(r3(L * 0.4), [100, 100]), k(r3(L * 0.4 + 0.15), [108, 108], E.sine), k(r3(L * 0.4 + 0.35), [100, 100], E.sine), k(r3(L * 0.65), [100, 100]), k(r3(L * 0.65 + 0.15), [108, 108], E.sine), k(r3(L * 0.65 + 0.35), [100, 100], E.sine), k(r3(L - 0.25), [100, 100]), k(L, [0, 0], E.in));
      return { kind: 'scene', duration: L, elements: [{ type: 'rect', name: 'Button', x: 0.5, y: 0.5, w: r3(w), h: 0.13, fit: { to: ['Label'], pad: 0.12 }, round: 0.065, fill: p.accent, tracks: [sc] }, { type: 'text', name: 'Label', x: 0.5, y: 0.5, text: p.label, size: s, fill: p.ink, tracks: [JSON.parse(JSON.stringify(sc))] }] }; } });
  add({ id: 'handle-tag', cat: ['social'], needs: 'none', sample: 'scene', name: { en: 'Handle Tag', ar: 'وسم الحساب' },
    desc: { en: 'A dot opens into a tag that shows your account name.', ar: 'نقطة تنفتح إلى وسم يعرض اسم حسابك.' },
    params: [text('handle', 'Handle', 'الحساب', '@motionagent', '@motionagent'), ACCENT, color('base', 'Tag color', 'لون الوسم', '#202023'), INK, LEN(4)],
    build: (p) => { const L = p.length, s = 0.05, w = textW(p.handle, s) + 0.16, left = 0.08;
      return { kind: 'scene', duration: L, elements: [
        { type: 'rect', name: 'Tag', x: left, y: 0.85, w: r3(w), h: 0.1, fit: { to: ['Handle'], pad: 0.14 }, round: 0.05, fill: p.base, anchor: [0, 0.5], tracks: [inOut('scale', [0, 100], [100, 100], 0.25, 0.5, L - 0.1)] },
        { type: 'ellipse', name: 'Dot', x: left, y: 0.85, dx: 0.05, w: 0.06, h: 0.06, fill: p.accent, tracks: [inOut('scale', [0, 0], [100, 100], 0, 0.4, L, [0, 0], E.back)] },
        { type: 'text', name: 'Handle', x: left, y: 0.85, dx: 0.1, text: p.handle, size: s, fill: p.ink, align: 'left', tracks: [inOut('opacity', 0, 100, 0.5, 0.3, L - 0.25), tr('position', k(0.5, [-0.03, 0]), k(0.9, [0, 0], E.out))] }] }; } });

  // ---------------------------------------------------------------- lower thirds
  const LT = [text('title', 'Name', 'الاسم', 'Sara Ahmed', 'سارة أحمد'), text('sub', 'Title', 'المسمى', 'Creative Director', 'مديرة إبداعية'), select('side', 'Side', 'الجهة', 'auto', [['auto', 'Follow the text', 'حسب لغة النص'], ['left', 'Left', 'يسار'], ['right', 'Right', 'يمين']]), ACCENT, INK, LEN(5)];
  const sideOf = (p) => (p.side === 'auto' ? (M.ARABIC.test(p.title) ? 'right' : 'left') : p.side);
  add({ id: 'lower-bar', cat: ['lower'], needs: 'none', sample: 'scene', name: { en: 'Bar Slide', ar: 'شريط منزلق' },
    desc: { en: 'A solid bar opens from the edge, then the name and title slide in.', ar: 'شريط ينفتح من الحافة ثم ينزلق الاسم والمسمى.' }, params: LT,
    build: (p) => { const L = p.length, side = sideOf(p), g = side === 'right' ? -1 : 1, x = side === 'right' ? 0.94 : 0.06, ax = side === 'right' ? 1 : 0;
      const w = Math.max(textW(p.title, 0.065), textW(p.sub, 0.04)) + 0.1;
      const slide = (a) => tr('position', k(a, [-0.05 * g, 0]), k(r3(a + 0.5), [0, 0], E.out));
      return { kind: 'scene', duration: L, elements: [
        { type: 'rect', name: 'Bar', x, y: 0.83, w: r3(w), h: 0.17, fit: { to: ['Name', 'Title'], pad: 0.08 }, round: 0.012, fill: p.accent, anchor: [ax, 0.5], tracks: [inOut('scale', [0, 100], [100, 100], 0, 0.55, L)] },
        { type: 'text', name: 'Name', x, y: 0.8, dx: 0.04 * g, text: p.title, size: 0.065, bold: true, fill: p.ink, align: side, tracks: [inOut('opacity', 0, 100, 0.3, 0.35, L - 0.2), slide(0.3)] },
        { type: 'text', name: 'Title', x, y: 0.875, dx: 0.04 * g, text: p.sub, size: 0.04, fill: p.ink, align: side, tracks: [inOut('opacity', 0, 80, 0.42, 0.35, L - 0.25), slide(0.42)] }] }; } });
  add({ id: 'lower-line', cat: ['lower'], needs: 'none', sample: 'scene', name: { en: 'Accent Line', ar: 'خط فاصل' },
    desc: { en: 'A thin line grows, and the text moves out from beside it. No background box.', ar: 'خط رفيع يكبر ويخرج النص من جانبه. بلا خلفية.' }, params: LT,
    build: (p) => { const L = p.length, side = sideOf(p), g = side === 'right' ? -1 : 1, x = side === 'right' ? 0.94 : 0.06;
      const row = (name, t, y, size, a, o, bold) => ({ type: 'text', name, x, y, dx: 0.03 * g, text: t, size, bold, fill: p.ink, align: side, tracks: [inOut('opacity', 0, o, a, 0.4, L - 0.15), inOut('position', [-0.04 * g, 0], [0, 0], a, 0.6, L)] });
      return { kind: 'scene', duration: L, elements: [
        { type: 'rect', name: 'Line', x, y: 0.835, w: 0.008, h: 0.16, fill: p.accent, tracks: [inOut('scale', [100, 0], [100, 100], 0, 0.5, L)] },
        row('Name', p.title, 0.8, 0.065, 0.25, 100, true), row('Title', p.sub, 0.875, 0.04, 0.35, 75)] }; } });

  // ---------------------------------------------------------------- shape
  add({ id: 'stroke-draw', cat: ['shape'], needs: 'shape', sample: 'stroke', name: { en: 'Stroke Draw', ar: 'رسم المسار' },
    desc: { en: 'Draws the strokes of a shape layer with Trim Paths.', ar: 'يرسم خطوط طبقة الشكل باستخدام Trim Paths.' },
    params: [DUR(1.2)],
    build: (p) => ({ kind: 'layer', at: 'in', tracks: [tr('trimEnd', k(0, 0), k(p.duration, 100, E.inOut))] }) });
  add({ id: 'stroke-travel', cat: ['shape'], needs: 'shape', sample: 'stroke', name: { en: 'Stroke Travel', ar: 'عبور المسار' },
    desc: { en: 'A segment runs along the path and disappears at its end.', ar: 'جزء من الخط يجري على المسار ويختفي عند نهايته.' },
    params: [DUR(1.2)],
    build: (p) => ({ kind: 'layer', at: 'in', tracks: [tr('trimEnd', k(0, 0), k(r3(p.duration * 0.7), 100, E.inOut)), tr('trimStart', k(r3(p.duration * 0.25), 0), k(p.duration, 100, E.inOut))] }) });
  add({ id: 'squash-pop', cat: ['shape', 'logo'], needs: 'any', sample: 'mark', name: { en: 'Squash Pop', ar: 'ظهور مطاطي' },
    desc: { en: 'Pops in with squash and stretch before it settles.', ar: 'يظهر بانضغاط وتمدد قبل أن يستقر.' },
    params: [DUR(0.7), AMT()],
    build: (p) => { const a = p.amount / 100, d = p.duration; return { kind: 'layer', at: 'in', tracks: [tr('scale', k(0, [0, 0]), k(r3(d * 0.4), [100 + 18 * a, 100 - 14 * a], E.out), k(r3(d * 0.65), [100 - 8 * a, 100 + 9 * a], E.sine), k(r3(d * 0.84), [100 + 3 * a, 100 - 3 * a], E.sine), k(d, [100, 100], E.sine))] }; } });

  // ---------------------------------------------------------------- camera
  const CAM = [n('duration', 'Duration', 'المدة', 5, 0.5, 30, 0.5, 's'), AMT()];
  add({ id: 'camera-push', cat: ['camera'], needs: 'any', sample: 'image', name: { en: 'Camera Push In', ar: 'اقتراب الكاميرا' },
    desc: { en: 'Adds a camera that moves in on the selected layers. Makes them 3D.', ar: 'يضيف كاميرا تقترب من الطبقات المحددة ويحوّلها إلى 3D.' }, params: CAM,
    build: (p) => ({ kind: 'camera', duration: p.duration, ease: E.sine, distance: [1, r3(1 - 0.23 * p.amount / 100)], panX: [0, 0], panY: [0, 0] }) });
  add({ id: 'camera-drift', cat: ['camera'], needs: 'any', sample: 'image', name: { en: 'Camera Drift', ar: 'انجراف الكاميرا' },
    desc: { en: 'Adds a camera that slides sideways while easing closer.', ar: 'يضيف كاميرا تنزلق جانبًا وهي تقترب برفق.' }, params: CAM.concat([SIDE]),
    build: (p) => { const a = 0.04 * p.amount / 100, s = (p.side === 'left' ? -1 : 1) * a; return { kind: 'camera', duration: p.duration, ease: E.sine, distance: [r3(1 - 2 * a), r3(0.94 - 2 * a)], panX: [s, -s], panY: [0, 0] }; } });
  add({ id: 'slow-zoom', cat: ['camera'], needs: 'any', sample: 'image', name: { en: 'Slow Zoom', ar: 'تكبير بطيء' },
    desc: { en: 'Gentle documentary zoom on the layer itself. No camera needed.', ar: 'تكبير وثائقي هادئ على الطبقة نفسها دون كاميرا.' },
    params: [n('duration', 'Duration', 'المدة', 5, 0.5, 30, 0.5, 's'), AMT()],
    build: (p) => ({ kind: 'layer', at: 'in', tracks: [tr('scale', k(0, [100, 100]), k(p.duration, [100 + 12 * p.amount / 100, 100 + 12 * p.amount / 100], E.sine))] }) });

  // ---------------------------------------------------------------- infographics
  add({ id: 'bar-chart', cat: ['infographics'], needs: 'none', sample: 'scene', name: { en: 'Bar Chart', ar: 'أعمدة بيانية' },
    desc: { en: 'Bars grow to your values, one after another.', ar: 'تنمو الأعمدة حتى قيمك واحدًا بعد الآخر.' },
    params: [text('values', 'Values', 'القيم', '40, 65, 52, 88', '40, 65, 52, 88'), ACCENT, INK, STAG(0.12), LEN(4)],
    build: (p) => { const vals = String(p.values).split(/[,،;\s]+/).map(Number).filter((v) => isFinite(v) && v >= 0).slice(0, 10); const v = vals.length ? vals : [1]; const max = Math.max.apply(null, v) || 1, w = 0.9 / v.length, els = [];
      v.forEach((val, i) => { const a = r3(i * p.stagger), h = Math.max(0.004, 0.6 * val / max), dx = r3((i - (v.length - 1) / 2) * w * 1.25);
        els.push({ type: 'rect', name: 'Bar ' + (i + 1), x: 0.5, y: 0.82, dx, w: r3(w), h: r3(h), fill: p.accent, anchor: [0.5, 1], tracks: [tr('scale', k(a, [100, 0]), k(r3(a + 0.8), [100, 100], E.out))] });
        els.push({ type: 'text', name: 'Value ' + (i + 1), x: 0.5, y: 0.89, dx, text: String(val), size: 0.05, fill: p.ink, tracks: [tr('opacity', k(r3(a + 0.3), 0), k(r3(a + 0.7), 100))] }); });
      return { kind: 'scene', duration: p.length, elements: els }; } });
  add({ id: 'counter', cat: ['infographics'], needs: 'none', sample: 'scene', name: { en: 'Number Counter', ar: 'عدّاد أرقام' },
    desc: { en: 'Counts to your number and settles. The value stays editable on a slider.', ar: 'يعدّ حتى رقمك ثم يستقر. تبقى القيمة قابلة للتعديل من شريط تحكم.' },
    params: [n('to', 'Number', 'الرقم', 1250, 0, 10000000, 1, ''), text('suffix', 'After the number', 'بعد الرقم', '+', '+'), INK, DUR(1.6, 10), LEN(4)],
    build: (p) => ({ kind: 'scene', duration: p.length, elements: [{ type: 'text', name: 'Counter', x: 0.5, y: 0.5, text: '0', size: 0.2, bold: true, fill: p.ink, count: { from: 0, to: p.to, duration: Math.min(p.duration, p.length), ease: E.out, suffix: p.suffix }, tracks: [tr('opacity', k(0, 0), k(0.25, 100))] }] }) });
  add({ id: 'progress-ring', cat: ['infographics', 'shape'], needs: 'none', sample: 'scene', name: { en: 'Progress Ring', ar: 'حلقة التقدم' },
    desc: { en: 'A ring fills to your percentage with a matching counter.', ar: 'حلقة تمتلئ حتى نسبتك مع عدّاد مطابق.' },
    params: [n('value', 'Percent', 'النسبة', 72, 0, 100, 1, '%'), ACCENT, color('track', 'Track', 'المسار', '#35353C'), INK, DUR(1.4, 10), LEN(4)],
    build: (p) => ({ kind: 'scene', duration: p.length, elements: [
      { type: 'ellipse', name: 'Track', x: 0.5, y: 0.5, w: 0.55, h: 0.55, stroke: p.track, strokeWidth: 0.045 },
      { type: 'ellipse', name: 'Ring', x: 0.5, y: 0.5, w: 0.55, h: 0.55, stroke: p.accent, strokeWidth: 0.045, tracks: [tr('trimEnd', k(0, 0), k(Math.min(p.duration, p.length), p.value, E.out))] },
      { type: 'text', name: 'Percent', x: 0.5, y: 0.5, text: '0', size: 0.13, bold: true, fill: p.ink, count: { from: 0, to: p.value, duration: Math.min(p.duration, p.length), ease: E.out, suffix: '%' } }] }) });

  // ---------------------------------------------------------------- effects
  add({ id: 'blur-exit', cat: ['effects'], needs: 'any', sample: 'mark', name: { en: 'Blur Out', ar: 'خروج ضبابي' },
    desc: { en: 'The layer melts into a blur at its out point.', ar: 'تذوب الطبقة في ضبابية عند نهايتها.' },
    params: [DUR(0.6), AMT()],
    build: (p) => ({ kind: 'layer', at: 'out', tracks: [tr('blur', k(0, 0), k(p.duration, 50 * p.amount / 100, E.in)), tr('opacity', k(r3(p.duration * 0.3), 100), k(p.duration, 0, E.sine))] }) });
  add({ id: 'focus-pull', cat: ['effects'], needs: 'any', sample: 'image', name: { en: 'Focus Pull', ar: 'سحب التركيز' },
    desc: { en: 'Loses focus and finds it again, with a slight breath in scale.', ar: 'يفقد التركيز ثم يستعيده مع نَفَس بسيط في الحجم.' },
    params: [DUR(1.2), AMT()],
    build: (p) => ({ kind: 'layer', at: 'in', tracks: [tr('blur', k(0, 0), k(r3(p.duration * 0.45), 30 * p.amount / 100, E.inOut), k(p.duration, 0, E.inOut)), tr('scale', k(0, [100, 100]), k(r3(p.duration * 0.45), [104, 104], E.inOut), k(p.duration, [100, 100], E.inOut))] }) });
  add({ id: 'soft-orbs', cat: ['effects'], needs: 'none', sample: 'scene', name: { en: 'Soft Background', ar: 'خلفية ناعمة' },
    desc: { en: 'A full frame background with two slow, blurred lights.', ar: 'خلفية كاملة مع ضوءين ضبابيين بطيئين.' },
    params: [color('base', 'Background', 'الخلفية', '#171719'), ACCENT, color('second', 'Second light', 'الضوء الثاني', '#3B82F6'), LEN(10)],
    build: (p) => ({ kind: 'scene', duration: p.length, back: true, elements: [
      { type: 'rect', name: 'Base', x: 0.5, y: 0.5, w: 1.02, h: 1.02, cover: true, fill: p.base },
      { type: 'ellipse', name: 'Light 1', x: 0.28, y: 0.35, w: 0.7, h: 0.7, fill: p.accent, blur: 420, opacity: 60, fn: { prop: 'position', amp: [0.12, 0.06], period: 9 } },
      { type: 'ellipse', name: 'Light 2', x: 0.75, y: 0.7, w: 0.6, h: 0.6, fill: p.second, blur: 420, opacity: 50, fn: { prop: 'position', amp: [-0.1, 0.08], period: 11 } }] }) });

  // ---------------------------------------------------------------- expressions
  const PER = (d) => n('period', 'Cycle', 'الدورة', d, 0.2, 20, 0.1, 's');
  add({ id: 'float', cat: ['expressions'], needs: 'any', sample: 'mark', name: { en: 'Float', ar: 'طفو' },
    desc: { en: 'Endless gentle up and down movement, driven by an expression.', ar: 'حركة صعود وهبوط هادئة بلا نهاية عبر تعبير.' },
    params: [PER(3), AMT()], build: (p) => ({ kind: 'expr', prop: 'position', amp: [0, 0.03 * p.amount / 100], period: p.period }) });
  add({ id: 'pendulum', cat: ['expressions'], needs: 'any', sample: 'mark', name: { en: 'Pendulum', ar: 'بندول' },
    desc: { en: 'Swings around the anchor point forever.', ar: 'يتأرجح حول نقطة الارتكاز باستمرار.' },
    params: [PER(2), AMT()], build: (p) => ({ kind: 'expr', prop: 'rotation', amp: [12 * p.amount / 100, 0], period: p.period }) });
  add({ id: 'breathe', cat: ['expressions'], needs: 'any', sample: 'mark', name: { en: 'Breathe', ar: 'تنفّس' },
    desc: { en: 'Slow, looping scale pulse for idle elements.', ar: 'نبض حجم بطيء متكرر للعناصر الساكنة.' },
    params: [PER(3), AMT()], build: (p) => ({ kind: 'expr', prop: 'scale', amp: [4 * p.amount / 100, 4 * p.amount / 100], period: p.period }) });

  // ---------------------------------------------------------------- audio
  const DECAY = n('decay', 'Release', 'زمن العودة', 0.25, 0.05, 1, 0.05, 's');
  const EVERY = n('every', 'Every N beats', 'كل كم ضربة', 1, 1, 8, 1, '');
  add({ id: 'beat-pulse', cat: ['audio'], needs: 'any', audio: true, sample: 'mark', name: { en: 'Beat Pulse', ar: 'نبض الإيقاع' },
    desc: { en: 'Finds the beats in the comp\'s music and pulses the selected layers on them. Needs ffmpeg.', ar: 'يجد ضربات موسيقى التركيب وينبض الطبقات المحددة عليها. يحتاج ffmpeg.' },
    params: [AMT(), DECAY, EVERY], build: (p) => ({ kind: 'beat', every: p.every, tracks: [tr('scale', k(0, [100 + 10 * p.amount / 100, 100 + 10 * p.amount / 100]), k(p.decay, [100, 100], E.outSoft))] }) });
  add({ id: 'beat-flash', cat: ['audio'], needs: 'any', audio: true, sample: 'mark', name: { en: 'Beat Flash', ar: 'وميض الإيقاع' },
    desc: { en: 'Selected layers light up on each beat, then dim. Needs ffmpeg.', ar: 'تضيء الطبقات المحددة مع كل ضربة ثم تخفت. يحتاج ffmpeg.' },
    params: [n('low', 'Resting opacity', 'شفافية السكون', 35, 0, 95, 5, '%'), DECAY, EVERY], build: (p) => ({ kind: 'beat', every: p.every, tracks: [tr('opacity', k(0, 100), k(p.decay, p.low, E.outSoft))] }) });

  return M_;
});
