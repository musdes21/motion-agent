/* Motion Agent: what the panel keeps on this computer: conversations, personal motions and favorites.
   Plain JSON files in the user's application-data folder, written atomically. Nothing is uploaded. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { makeDir } = require('./compat.js');

function defaultDir() {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Motion Agent');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Motion Agent');
  return path.join(os.homedir(), '.motion-agent');
}
function readJson(file, fallback) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return fallback; }
  try { return JSON.parse(text); } catch (e) {
    // Keep a damaged file for the user instead of writing over it.
    try { fs.renameSync(file, file + '.damaged-' + Date.now()); } catch (e2) { /* leave it */ }
    return fallback;
  }
}
function writeJson(file, value) {
  makeDir(path.dirname(file));
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, file);
}
const ID = /^[a-z0-9-]{6,40}$/;

function createStore(dir) {
  const root = dir || defaultDir();
  const chats = path.join(root, 'conversations');
  const indexFile = path.join(chats, 'index.json');
  const chatFile = (id) => { if (!ID.test(id)) throw new Error('Bad conversation id.'); return path.join(chats, id + '.json'); };
  const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  const meta = (c) => ({ id: c.id, title: c.title || '', engine: c.engine, created: c.created, updated: c.updated, pinned: !!c.pinned, project: c.project || null, count: (c.items || []).filter((i) => i.type === 'user').length });

  function list() {
    let idx = readJson(indexFile, null);
    if (!Array.isArray(idx)) {               // rebuild from the files themselves
      let files = [];
      try { files = fs.readdirSync(chats).filter((f) => f !== 'index.json' && /\.json$/.test(f)); } catch (e) { /* first use */ }
      idx = files.map((f) => readJson(path.join(chats, f), null)).filter((c) => c && ID.test(c.id || '')).map(meta);
      if (idx.length) writeJson(indexFile, idx);
    }
    return idx.sort((a, b) => (b.pinned - a.pinned) || (b.updated - a.updated));
  }
  function save(c) {
    c.updated = c.updated || Date.now();
    writeJson(chatFile(c.id), c);
    writeJson(indexFile, [meta(c)].concat(list().filter((m) => m.id !== c.id)));
  }
  const get = (id) => readJson(chatFile(id), null);
  function patch(id, change) { const c = get(id); if (!c) throw new Error('This conversation is no longer on disk.'); Object.assign(c, change); save(c); return c; }
  function remove(id) {
    try { fs.unlinkSync(chatFile(id)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    writeJson(indexFile, list().filter((m) => m.id !== id));
  }
  function search(q) {
    const s = String(q || '').trim().toLowerCase();
    if (!s) return list();
    return list().filter((m) => {
      if ((m.title + ' ' + (m.project || '')).toLowerCase().indexOf(s) >= 0) return true;
      const c = get(m.id);
      return !!c && c.items.some((i) => i.text && i.text.toLowerCase().indexOf(s) >= 0);
    });
  }
  // Small named lists: presets, favorites, favorite prompts, recent motions.
  const listFile = (name) => { if (!/^[a-z-]{2,30}$/.test(name)) throw new Error('Bad list name.'); return path.join(root, name + '.json'); };
  const read = (name) => { const v = readJson(listFile(name), []); return Array.isArray(v) ? v : []; };
  const write = (name, v) => writeJson(listFile(name), v);

  return { root, newId, list, save, get, patch, remove, search, read, write };
}
module.exports = { createStore, defaultDir, readJson, writeJson };
