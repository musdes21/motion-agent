/* Motion Agent: Markdown to DOM nodes. Text is only ever set as text, so nothing in a reply can become markup or script. */
(function (App) {
  'use strict';
  var el = App.el;
  var INLINE = /(`+)([\s\S]+?)\1|\*\*([^*]+(?:\*[^*]+)*)\*\*|(?:^|(?=[\s(]))(\s?)\*([^*\s](?:[^*\n]*[^*\s])?)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/;
  function inline(s, into) {
    var m, guard = 0;
    while (s && guard++ < 2000 && (m = INLINE.exec(s))) {
      if (m.index) into.appendChild(document.createTextNode(s.slice(0, m.index)));
      if (m[1]) into.appendChild(el('code', { text: m[2].trim() || m[2], dir: 'ltr' }));
      else if (m[3]) inline(m[3], into.appendChild(el('strong')));
      else if (m[5]) { if (m[4]) into.appendChild(document.createTextNode(m[4])); inline(m[5], into.appendChild(el('em'))); }
      else into.appendChild(el('a', { text: m[6], href: '#', 'data-tip': m[7], onclick: (function (url) { return function (e) { e.preventDefault(); App.openUrl(url); }; })(m[7]) }));
      s = s.slice(m.index + m[0].length);
    }
    if (s) into.appendChild(document.createTextNode(s));
    return into;
  }
  function codeBlock(lang, code) {
    return el('div.code', { dir: 'ltr' }, el('div.code-head', {}, el('span', { text: lang || 'code' }), App.iconBtn('copy', App.t('copy'), function () { App.copy(code); })), el('pre', {}, el('code', { text: code })));
  }
  App.markdown = function (src) {
    var out = document.createDocumentFragment(), lines = String(src).replace(/\r\n?/g, '\n').split('\n'), i = 0, m;
    while (i < lines.length) {
      var line = lines[i];
      if ((m = /^\s*(```+|~~~+)\s*([\w+-]*)/.exec(line))) {
        var body = [], fence = m[1]; i++;
        while (i < lines.length && lines[i].trim().indexOf(fence) !== 0) body.push(lines[i++]);
        i++; out.appendChild(codeBlock(m[2], body.join('\n'))); continue;
      }
      if (!line.trim()) { i++; continue; }
      if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) { out.appendChild(inline(m[2].replace(/\s+#+$/, ''), el('h' + Math.min(5, m[1].length + 2), { dir: 'auto' }))); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.appendChild(el('hr')); i++; continue; }
      if (/^\s*>/.test(line)) { var q = []; while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, '')); var b = el('blockquote', { dir: 'auto' }); b.appendChild(App.markdown(q.join('\n'))); out.appendChild(b); continue; }
      if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] || '') && /-/.test(lines[i + 1])) {
        var cells = function (r) { return r.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var head = cells(line), table = el('table'), tr = el('tr');
        head.forEach(function (c) { tr.appendChild(inline(c, el('th', { dir: 'auto' }))); });
        table.appendChild(el('thead', {}, tr)); i += 2;
        var tb = table.appendChild(el('tbody'));
        while (i < lines.length && /^\s*\|/.test(lines[i])) { var row = tb.appendChild(el('tr')); cells(lines[i++]).slice(0, head.length).forEach(function (c) { row.appendChild(inline(c, el('td', { dir: 'auto' }))); }); }
        out.appendChild(el('div.table', {}, table)); continue;
      }
      if (/^\s*([-*•+]|\d+[.)])\s+/.test(line)) { i = list(lines, i, out); continue; }
      var para = [];
      while (i < lines.length && lines[i].trim() && !/^\s*(```|~~~|#{1,4}\s|>|\||[-*•+]\s|\d+[.)]\s)/.test(lines[i])) para.push(lines[i++]);
      if (!para.length) para.push(lines[i++]);
      var p = el('p', { dir: 'auto' });
      para.forEach(function (l, k) { if (k) p.appendChild(el('br')); inline(l, p); });
      out.appendChild(p);
    }
    return out;
  };
  function list(lines, i, out) {
    var first = /^(\s*)([-*•+]|\d+[.)])\s+/.exec(lines[i]), indent = first[1].length, ordered = /\d/.test(first[2]);
    var box = el(ordered ? 'ol' : 'ul', { dir: 'auto', start: ordered && parseInt(first[2], 10) !== 1 ? parseInt(first[2], 10) : null }), li = null, m;
    while (i < lines.length) {
      m = /^(\s*)([-*•+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
      if (m && m[1].length > indent + 1 && li) { i = list(lines, i, li); continue; }
      if (m && m[1].length >= indent - 1 && /\d/.test(m[2]) === ordered) { li = box.appendChild(inline(m[3], el('li', { dir: 'auto' }))); i++; continue; }
      if (!m && li && lines[i].trim() && /^\s{2,}/.test(lines[i])) { li.appendChild(el('br')); inline(lines[i].trim(), li); i++; continue; }
      break;
    }
    out.appendChild(box);
    return i;
  }
})(window.App);
