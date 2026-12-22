/*  Motion Agent: small, fast reads for the panel (context bar, @ mentions, jump to layer). ES3. */
(function () {
  var T = MA.tools, X = MA.internals;
  var MAX = 40;

  function layerRef(l) {
    var o = { index: l.index, name: l.name, type: X.layerType(l) };
    if (o.type === 'text') { try { o.arabic = X.hasArabic(l.property('ADBE Text Properties').property('ADBE Text Document').value.text); } catch (e) {} }
    return o;
  }

  T.get_context = function () {
    var p = app.project, a = p.activeItem, o = { rev: X.revision(), project: p.file ? p.file.name.replace(/\.aepx?$/i, '') : null, comp: null, selected: [], count: 0, types: {} };
    try { o.project = o.project && decodeURI(o.project); } catch (e) {}
    if (a instanceof CompItem) {
      o.comp = { id: a.id, name: a.name, width: a.width, height: a.height, fps: X.round(a.frameRate), duration: X.round(a.duration), time: X.round(a.time), layers: a.numLayers };
      var sel = a.selectedLayers;
      o.count = sel.length;
      for (var i = 0; i < sel.length; i++) {
        var t = X.layerType(sel[i]);
        o.types[t] = (o.types[t] || 0) + 1;
        if (i < MAX) o.selected.push(layerRef(sel[i]));
      }
    }
    o.items = p.numItems;
    return o;
  };

  // Everything the user can point at with "@".
  T.list_mentions = function (a) {
    var out = [], q = String(a.query || '').toLowerCase(), c = app.project.activeItem, i;
    function hit(n) { return !q || String(n).toLowerCase().indexOf(q) >= 0; }
    if (c instanceof CompItem) {
      for (i = 1; i <= c.numLayers && out.length < 60; i++) {
        var l = c.layer(i);
        if (hit(l.name)) out.push({ kind: 'layer', name: l.name, type: X.layerType(l), index: i, comp: c.name });
      }
    }
    for (i = 1; i <= app.project.numItems && out.length < 140; i++) {
      var it = app.project.item(i), ty = X.itemType(it);
      if (ty !== 'solid' && hit(it.name)) out.push({ kind: ty === 'comp' ? 'comp' : 'item', name: it.name, type: ty, id: it.id });
    }
    return { items: out };
  };

  T.focus_layer = function (a) {
    var c = X.getComp(a.comp), l = null;
    c.openInViewer();
    if (X.has(a, 'layer')) {
      l = X.getLayer(c, a.layer);
      for (var i = 1; i <= c.numLayers; i++) c.layer(i).selected = false;
      l.selected = true;
      if (c.time < l.inPoint || c.time >= l.outPoint) c.time = Math.max(0, Math.min(l.inPoint, c.duration - c.frameDuration));
    }
    return { comp: c.name, layer: l ? l.name : null };
  };

  // The audio file behind the selected audio layer, or the first one in the comp.
  T.find_audio = function () {
    var c = X.getComp(), found = null, i, l;
    function ok(x) { try { return x.hasAudio && x.source && x.source.file ? x : null; } catch (e) { return null; } }
    for (i = 0; i < c.selectedLayers.length && !found; i++) found = ok(c.selectedLayers[i]);
    for (i = 1; i <= c.numLayers && !found; i++) { l = ok(c.layer(i)); if (l && X.layerType(l) === 'audio') found = l; }
    for (i = 1; i <= c.numLayers && !found; i++) found = ok(c.layer(i));
    if (!found) X.fail('No audio layer was found in this composition.');
    return { comp: c.name, layer: found.index, name: found.name, path: found.source.file.fsName, startTime: X.round(found.startTime), inPoint: X.round(found.inPoint), outPoint: X.round(found.outPoint), stretch: found.stretch };
  };

  X.READ.get_context = X.READ.list_mentions = X.READ.focus_layer = X.READ.find_audio = 1;
})();
