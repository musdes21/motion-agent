/* Motion Agent: saved conversations, on this computer only. */
(function (App) {
  'use strict';
  var el = App.el, t = App.t, icon = App.icon, A = App.agent, view = null, q = '', list = null, timer = 0;
  App.when = function (ms) {
    var d = new Date(ms), now = new Date(), loc = App.settings.lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en';
    return d.toDateString() === now.toDateString() ? d.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(loc, d.getFullYear() === now.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  };
  App.historyView = function () {
    list = el('div.scroll');
    view = el('section.view.history', {}, el('div.bar', {}, el('div.search', {}, icon('search'), el('input.input', { type: 'search', value: q, placeholder: t('searchChats'), 'aria-label': t('searchChats'), dir: 'auto', oninput: function () { q = this.value; clearTimeout(timer); timer = setTimeout(fill, 180); } })), App.btn(t('newChat'), { icon: 'plus', kind: 'primary', on: App.newChat })), list);
    fill(); return view;
  };
  App.on('chats', function () { if (view && document.body.contains(view)) fill(); });
  function fill() {
    var S = App.node.store, all = S.search(q), today = new Date().toDateString(), y = new Date(Date.now() - 864e5).toDateString(), last = null;
    App.clear(list);
    if (!all.length) { list.appendChild(el('p.empty', { text: t(q ? 'noFound' : 'noChats') })); return; }
    all.forEach(function (c) {
      var d = new Date(c.updated).toDateString(), g = c.pinned ? 'pinned' : d === today ? 'today' : d === y ? 'yesterday' : 'older';
      if (g !== last) { list.appendChild(el('h2.list-head', { text: t(g) })); last = g; }
      var on = A.chat && A.chat.id === c.id;
      list.appendChild(el('div.row-wrap' + (on ? '.on' : ''), {}, el('button.row', { type: 'button', 'aria-current': on ? 'true' : null, onclick: function () { if (A.open(c.id)) App.go('assistant'); } }, icon(c.pinned ? 'pin' : 'message-square'), el('span.row-main', {}, el('span.row-title', { text: c.title || t('untitledChat'), dir: 'auto' }), el('small', {}, c.project ? App.iso(c.project) : (c.engine === 'codex' ? 'Codex' : 'Claude Code'))), el('small', { text: App.when(c.updated) })),
        App.iconBtn('ellipsis', t('more'), function () { menu(this, c); })));
    });
  }
  function menu(btn, c) {
    var S = App.node.store, cur = A.chat && A.chat.id === c.id;
    function patch(o) { if (cur) { Object.assign(A.chat, o); A.save(true); } else { var full = S.get(c.id); if (!full) return; S.patch(c.id, o); } fill(); }
    App.menu(btn, [{ label: t('rename'), icon: 'pencil', on: function () { App.dialog({ title: t('rename'), input: c.title, ok: t('save') }).then(function (n) { if (n) patch({ title: n }); }); } },
      { label: t(c.pinned ? 'unpin' : 'pin'), icon: 'pin', on: function () { patch({ pinned: !c.pinned }); } },
      { label: t('remove'), icon: 'trash-2', danger: true, disabled: cur && !!A.run, on: function () { App.dialog({ title: t('delChatQ', { n: c.title || t('untitledChat') }), ok: t('remove'), danger: true }).then(function (yes) { if (!yes) return; A.flush(); S.remove(c.id); if (cur) A.open(null); fill(); }); } }]);
  }
})(window.App);
