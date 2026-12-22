/* Motion Agent: small building blocks: elements, icons, tooltips, menus, dialogs, toasts, fields. */
(function (App) {
  'use strict';
  /** el('div.card', {title, onclick, ...}, children...) */
  App.el = function (sel, props) {
    var p = sel.split('.'), e = document.createElement(p[0] || 'div'), i;
    if (p.length > 1) e.className = p.slice(1).join(' ');
    for (var k in props || {}) {
      var v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'tip') { e.setAttribute('data-tip', v); e.setAttribute('aria-label', v); }
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'style') e.style.cssText = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  };
  function add(e, c) {
    if (c === undefined || c === null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(e, x); });
    else e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  var el = App.el;
  App.clear = function (n) { while (n.firstChild) n.removeChild(n.firstChild); return n; };
  App.icon = function (name, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    s.innerHTML = window.MAIcons[name] || '';        // our own generated file, never user content
    return s;
  };
  App.btn = function (label, o) { o = o || {}; return el('button.btn' + (o.kind ? '.' + o.kind : ''), { type: 'button', onclick: o.on, disabled: o.disabled, tip: o.tip }, o.icon && App.icon(o.icon), label && el('span', { text: label })); };
  App.iconBtn = function (name, tip, on, cls) { return el('button.icon-btn' + (cls ? '.' + cls : ''), { type: 'button', tip: tip, onclick: on }, App.icon(name)); };
  /** Names, paths and code keep their own direction inside Arabic sentences. */
  App.iso = function (text, cls) { return el('bdi' + (cls ? '.' + cls : ''), { text: text }); };
  App.busy = function (button, promise) {
    if (button) { button.classList.add('busy'); button.disabled = true; }
    var end = function () { if (button) { button.classList.remove('busy'); button.disabled = false; } };
    promise.then(end, end);
    return promise;
  };

  // ------------------------------------------------------------------ keyboard focus ring (no :focus-visible in Chromium 74)
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab' || e.key.indexOf('Arrow') === 0) document.body.classList.add('kbd'); }, true);
  document.addEventListener('mousedown', function () { document.body.classList.remove('kbd'); }, true);

  // ------------------------------------------------------------------ tooltips
  var tip = null, tipTimer = 0, tipFor = null;
  function hideTip() { clearTimeout(tipTimer); tipFor = null; if (tip) { tip.parentNode.removeChild(tip); tip = null; } }
  function showTip(n) {
    hideTip(); tipFor = n;
    tipTimer = setTimeout(function () {
      if (!document.body.contains(n)) return;
      tip = el('div.tip', { role: 'tooltip', text: n.getAttribute('data-tip') });
      document.body.appendChild(tip);
      place(tip, n, 6, true);
    }, 450);
  }
  document.addEventListener('mouseover', function (e) { var n = e.target.closest && e.target.closest('[data-tip]'); if (n && n !== tipFor) showTip(n); else if (!n) hideTip(); });
  document.addEventListener('mousedown', function (e) { var n = e.target.closest && e.target.closest('[data-tip]'); hideTip(); tipFor = n; });
  document.addEventListener('focusin', function (e) { if (document.body.classList.contains('kbd') && e.target.hasAttribute('data-tip')) showTip(e.target); });
  ['mousedown', 'focusout', 'keydown', 'wheel'].forEach(function (ev) { document.addEventListener(ev, hideTip, { passive: true }); });
  document.documentElement.addEventListener('mouseleave', hideTip);

  /** Put a floating box next to its anchor, inside the panel. */
  function place(box, anchor, gap, center) {
    var a = anchor.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, w = box.offsetWidth, h = box.offsetHeight;
    var rtl = document.documentElement.dir === 'rtl';
    var x = center ? a.left + a.width / 2 - w / 2 : (rtl ? a.right - w : a.left);
    var y = a.bottom + gap + h <= H - 4 || a.top < h + gap ? a.bottom + gap : a.top - gap - h;
    box.style.left = Math.round(Math.max(6, Math.min(W - w - 6, x))) + 'px';
    box.style.top = Math.round(Math.max(6, Math.min(H - h - 6, y))) + 'px';
  }
  App.place = place;

  // ------------------------------------------------------------------ menus
  var menu = null;
  App.closeMenu = function (focus) {
    if (!menu) return false;
    var m = menu; menu = null;
    document.removeEventListener('mousedown', m.away, true);
    m.box.parentNode.removeChild(m.box);
    m.anchor.setAttribute('aria-expanded', 'false');
    if (focus) m.anchor.focus();
    if (m.onclose) m.onclose();
    return true;
  };
  /** items: {label, note, icon, on, checked, danger, disabled} | {head} | '-' | a node */
  App.menu = function (anchor, items, o) {
    var again = menu && menu.anchor === anchor;
    App.closeMenu();
    if (again) return null;
    var box = el('div.menu', { role: 'menu' });
    items.forEach(function (it) {
      if (!it) return;
      if (it === '-') { box.appendChild(el('div.menu-line')); return; }
      if (it.nodeType) { box.appendChild(it); return; }
      if (it.head) { box.appendChild(el('div.menu-head', { text: it.head })); return; }
      box.appendChild(el('button.menu-item' + (it.danger ? '.danger' : ''), { type: 'button', role: it.checked !== undefined ? 'menuitemradio' : 'menuitem', 'aria-checked': it.checked !== undefined ? String(!!it.checked) : null, disabled: it.disabled, onclick: function () { App.closeMenu(true); it.on(); } },
        it.icon ? App.icon(it.icon) : null,
        el('span.menu-text', {}, el('span', { text: it.label, dir: 'auto' }), it.note && el('small', { text: it.note })),
        it.checked ? App.icon('check', 'menu-check') : null));
    });
    document.body.appendChild(box);
    menu = { box: box, anchor: anchor, onclose: o && o.onclose, away: function (e) { if (!box.contains(e.target) && !anchor.contains(e.target)) App.closeMenu(); } };
    document.addEventListener('mousedown', menu.away, true);
    anchor.setAttribute('aria-expanded', 'true');
    place(box, anchor, 4);
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      var list = Array.prototype.slice.call(box.querySelectorAll('.menu-item:not([disabled])')), i = list.indexOf(document.activeElement);
      if (list.length) list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus();
    });
    var first = box.querySelector('[aria-checked="true"]') || box.querySelector('.menu-item:not([disabled])');
    if (first && !(o && o.nofocus)) first.focus();
    return box;
  };

  // ------------------------------------------------------------------ dialogs
  var dialogs = [];
  App.dialog = function (o) {
    return new Promise(function (resolve) {
      var last = document.activeElement, input = null;
      function end(v) { var i = dialogs.indexOf(cancel); if (i < 0) return; dialogs.splice(i, 1); wrap.parentNode.removeChild(wrap); if (last && last.focus) last.focus(); resolve(v); }
      function cancel() { end(null); }
      if (o.input !== undefined) input = el('input.input', { type: 'text', value: o.input, 'aria-label': o.title, dir: 'auto', maxlength: 80 });
      var ok = function () { if (input && !input.value.trim()) { input.focus(); return; } end(input ? input.value.trim() : true); };
      var yes = o.ok ? App.btn(o.ok, { kind: o.danger ? 'danger' : 'primary', on: ok }) : null;
      var box = el('div.dialog' + (o.wide ? '.wide' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title },
        o.title && el('h2', { text: o.title, dir: 'auto' }), o.body && el('p', { text: o.body, dir: 'auto' }), o.node, input,
        el('div.dialog-actions', {}, App.btn(o.cancel || App.t(o.ok ? 'cancel' : 'close'), { on: cancel }), yes));
      var wrap = el('div.overlay', { onmousedown: function (e) { if (e.target === wrap) cancel(); } }, box);
      box.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && input) { e.preventDefault(); ok(); }
        if (e.key === 'Tab') {
          var f = box.querySelectorAll('button:not([disabled]),input,select,textarea'), a = f[0], z = f[f.length - 1];
          if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
        }
      });
      document.body.appendChild(wrap);
      dialogs.push(cancel);
      if (input) { input.focus(); input.select(); } else (o.danger || !yes ? box.querySelector('.btn') : yes).focus();
    });
  };
  App.closeTop = function () { if (App.closeMenu(true)) return true; if (dialogs.length) { dialogs[dialogs.length - 1](); return true; } return false; };

  // ------------------------------------------------------------------ toasts
  App.dropUndo = function () { Array.prototype.forEach.call(document.querySelectorAll('#toasts .link'), function (b) { var n = b.parentNode; n.parentNode.removeChild(n); }); };
  App.toast = function (text, o) {
    o = o || {};
    var host = document.getElementById('toasts'), gone = false;
    function close() { if (gone) return; gone = true; clearTimeout(timer); if (n.parentNode) n.parentNode.removeChild(n); }
    var n = el('div.toast' + (o.kind ? '.' + o.kind : ''), { role: o.kind === 'error' ? 'alert' : 'status' },
      App.icon(o.kind === 'error' ? 'circle-alert' : o.kind === 'warn' ? 'triangle-alert' : 'circle-check'), el('span.toast-text', { text: text, dir: 'auto' }),
      o.action && el('button.link', { type: 'button', text: o.action, onclick: function () { close(); o.on(); } }), App.iconBtn('x', App.t('close'), close));
    // "Undo" always means the last change, so an older message must not keep offering it.
    if (o.action) App.dropUndo();
    while (host.children.length > 2) host.removeChild(host.firstChild);
    host.appendChild(n);
    var timer = setTimeout(close, o.kind === 'error' ? 9000 : 5000);
    n.addEventListener('mouseenter', function () { clearTimeout(timer); });
    n.addEventListener('mouseleave', function () { timer = setTimeout(close, 2500); });
  };
  App.fail = function (e, where) {
    var m = e && e.message ? e.message : String(e);
    if (App.log) App.log(where || 'panel', m);
    App.toast(App.say(m), { kind: 'error' });
  };

  // ------------------------------------------------------------------ fields
  App.field = function (label, control, note) {
    var id = 'f' + (App.field.n = (App.field.n || 0) + 1);
    var input = control.matches('input,select,textarea') ? control : control.querySelector('input,select,textarea');
    if (input) input.id = id;
    return el('div.field', {}, el('label', { text: label, 'for': input ? id : null }), control, note && el('p.note', { text: note }));
  };
  App.select = function (options, value, on) {
    var s = el('select.input', { onchange: function () { on(s.value); } }, options.map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
    s.value = value;
    return el('div.select', {}, s, App.icon('chevron-down'));
  };
  App.toggle = function (label, value, on, o) {
    var b = el('button.toggle', { type: 'button', role: 'switch', 'aria-checked': String(!!value), disabled: o && o.disabled, onclick: function () { var v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); on(v); } }, el('span.toggle-label', {}, el('span', { text: label }), o && o.note && el('small', { text: o.note })), el('span.knob'));
    return b;
  };
  App.segmented = function (options, value, on, label) {
    var box = el('div.seg', { role: 'group', 'aria-label': label });
    options.forEach(function (o) {
      box.appendChild(el('button', { type: 'button', 'aria-pressed': String(o[0] === value), tip: o[2] ? o[1] : null, onclick: function () {
        Array.prototype.forEach.call(box.children, function (c) { c.setAttribute('aria-pressed', String(c === this)); }, this);
        on(o[0]);
      } }, o[2] ? App.icon(o[2]) : o[1]));
    });
    return box;
  };
  /** A slider with an exact number box. */
  App.range = function (label, o, on) {
    var r = el('input.range', { type: 'range', min: o.min, max: o.max, step: o.step || 1, value: o.value, 'aria-label': label });
    var n = el('input.input.num', { type: 'number', min: o.min, max: o.max, step: o.step || 1, value: o.value, 'aria-label': label, dir: 'ltr', lang: 'en' });
    function paint() { r.style.setProperty('--p', (100 * (r.value - o.min) / (o.max - o.min)) + '%'); }
    r.addEventListener('input', function () { n.value = r.value; paint(); on(+r.value); });
    n.addEventListener('change', function () { var v = Math.min(o.max, Math.max(o.min, isFinite(n.valueAsNumber) ? n.valueAsNumber : o.value)); n.value = v; r.value = v; paint(); on(v); });
    paint();
    var wide = o.max - o.min > 100000;
    return el('div.range-field', {}, el('span.range-label', { text: label + (o.unit ? ' (' + o.unit + ')' : '') }), n, wide ? null : r);
  };
  App.time = function (s) { var m = Math.floor(s / 60), r = Math.round((s - m * 60) * 100) / 100; return m + ':' + (r < 10 ? '0' : '') + r; };
  App.elapsed = function (ms) { var s = ms / 1000; return s < 60 ? (s < 10 ? s.toFixed(1) : Math.round(s)) + App.t('sec') : Math.floor(s / 60) + App.t('min') + ' ' + Math.round(s % 60) + App.t('sec'); };
  App.copy = function (text) {
    var a = el('textarea', { value: text, style: 'position:fixed;opacity:0' });
    document.body.appendChild(a); a.select();
    var ok = document.execCommand('copy');
    document.body.removeChild(a);
    App.toast(App.t(ok ? 'copied' : 'errorT'), ok ? {} : { kind: 'error' });
  };
})(window.App);
