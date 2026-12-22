// Static checks: the code must run in After Effects 2020 (ExtendScript ES3, Chromium 61, Node 8.6) and the texts must be complete.
'use strict';
const test = require('node:test'), assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const walk = (d, x) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).reduce((a, e) => a.concat(e.isDirectory() ? walk(d + '/' + e.name, x) : e.name.endsWith(x) ? [d + '/' + e.name] : []), []);
let acorn = null; try { acorn = require('acorn'); } catch (e) { /* npm install */ }
const visit = (n, fn, up) => { if (!n || typeof n.type !== 'string') return; fn(n, up); for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach((c) => visit(c, fn, n)); else if (v && typeof v.type === 'string') visit(v, fn, n); } };

test('host scripts are ES3, with every nested ternary in parentheses', { skip: !acorn && 'acorn is not installed' }, () => {
  const bad = [], ES5 = /^(forEach|map|filter|reduce|some|every|trim|bind|keys|isArray)$/;
  for (const f of walk('jsx', '.jsx')) { const src = read(f), own = new Set(); const ast = acorn.parse(src, { ecmaVersion: 3, locations: true, preserveParens: true });
    visit(ast, (n) => { if (n.type === 'Property' && n.key.name) own.add(n.key.name); });
    visit(ast, (n, up) => { if (n.type === 'ConditionalExpression' && [n.test, n.consequent, n.alternate].some((c) => c.type === 'ConditionalExpression')) bad.push(f + ':' + n.loc.start.line + ' nested ternary'); if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && ES5.test(n.callee.property.name) && !own.has(n.callee.property.name) && !(n.callee.object.name === "X")) bad.push(f + ':' + n.loc.start.line + ' .' + n.callee.property.name + '()'); if (n.type === 'Identifier' && n.name === 'JSON' && up.type === 'MemberExpression') bad.push(f + ':' + n.loc.start.line + ' JSON'); });
  }
  assert.deepStrictEqual(bad, []);
});
test('panel and Node code avoid what Chromium 61 and Node 8.6 lack', { skip: !acorn && 'acorn is not installed' }, () => {
  const bad = [], NO = /\.replaceAll\(|\.at\(|structuredClone|randomUUID|allSettled|\brmSync|require\(['"](node:|fs\/promises)|AbortController|globalThis|\.replaceChildren\(|\?\?=|\.finally\(|\.flat(Map)?\(|fromEntries|matchAll\(|\.trim(Start|End)\(|queueMicrotask|ResizeObserver|toggleAttribute|navigator\.clipboard|recursive: true|withFileTypes|crypto\.(verify|sign)\(|writableEnded|new URL\(|dateStyle|RelativeTimeFormat|\(\?<|\\p\{/;
  for (const f of walk('js', '.js').concat(walk('node', '.js'))) { const src = read(f); try { acorn.parse(src, { ecmaVersion: 2018 }); if (/\bfor await\b|async \*|async function\s*\*/.test(src)) bad.push(f + ' async iteration'); } catch (e) { bad.push(f + ' ' + e.message); } src.split('\n').forEach((l, i) => { if (NO.test(l)) bad.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 80)); }); }
  assert.deepStrictEqual(bad, []);
});
test('the stylesheet avoids what Chromium 61 lacks', () => { const css = read('css/style.css').replace(/\/\*[\s\S]*?\*\//g, ''), bad = css.match(/[;{\s](gap|row-gap|column-gap|inset|aspect-ratio|accent-color|(margin|padding|border)-(inline|block)[a-z-]*|inset-[a-z-]+|overscroll-behavior|place-content)\s*:|:is\(|:where\(|:has\(|:focus-visible|[\s:(](min|max|clamp)\(|color-mix|@layer|@container|overflow-wrap: anywhere|conic-gradient|#[0-9a-fA-F]{8}\b/g); assert.deepStrictEqual(bad, null); });
test('every text exists in Arabic and English', () => {
  const App = {}; global.window = { App, MAIcons: {} }; new Function('window', read('js/core/strings.js'))(global.window); const S = App.STRINGS, bad = Object.keys(S).filter((k) => !Array.isArray(S[k]) || !S[k][0] || !S[k][1]), used = new Set();
  for (const f of walk('js', '.js')) for (const m of read(f).matchAll(/(?:\bt|App\.t)\('([\w]+)'/g)) used.add(m[1]);
  assert.deepStrictEqual(bad, []); assert.deepStrictEqual([...used].filter((k) => !S[k] && !/_$/.test(k)), []);
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join(); assert.deepStrictEqual(Object.keys(S).filter((k) => holes(S[k][0]) !== holes(S[k][1])), []);
});
test('messages a user can meet are translated', () => {
  const App = { settings: { lang: 'ar' } }; new Function('window', read('js/core/messages.js'))({ App }); const bad = [], dev = /^(Pass |Unknown motion|edge must|property must|type must|what must|(style|preset|layout|kind|pattern) must|Could not set )/;
  for (const f of ['jsx/quick.jsx', 'jsx/motion.jsx', 'jsx/context.jsx', 'jsx/studio.jsx']) for (const m of read(f).matchAll(/(?:fail|warn\.push)\(((?:'[^']*'|"[^"]*"|[^'"()]|\([^()]*\))+)\);/g)) { if (!/['"]/.test(m[1])) continue; const s = m[1].split(/(\'(?:[^\']*)\')/).map((x) => (/^'/.test(x) ? x.slice(1, -1) : x.trim() === '' ? '' : 'Name')).join(''); if (!dev.test(s) && App.say(s) === s) bad.push(f + ' ' + s); }
  assert.deepStrictEqual(bad, []);
});
test('icons used exist', () => { const w = {}; new Function('window', read('js/core/icons.js'))(w); const bad = []; for (const f of walk('js/ui', '.js').concat('js/main.js')) for (const m of read(f).matchAll(/(?:icon|iconBtn)\('([a-z0-9-]+)'|icon: '([a-z0-9-]+)'/g)) if (!w.MAIcons[m[1] || m[2]]) bad.push(f + ' ' + (m[1] || m[2])); assert.deepStrictEqual(bad, []); });
test('one version everywhere', () => { const v = JSON.parse(read('package.json')).version; assert.strictEqual(JSON.parse(read('config/product.json')).version, v); assert.deepStrictEqual([...new Set(read('CSXS/manifest.xml').match(/Version="(\d+\.\d+\.\d+)"/g))], ['Version="' + v + '"']); });
test('no secrets in the repository files', () => { const bad = []; for (const d of ['js', 'node', 'jsx', 'config', 'scripts', 'install']) for (const x of ['.js', '.json', '.jsx', '.ps1', '.sh', '.bat', '.command']) for (const f of walk(d, x)) if (/sk-ant-[\w-]{20,}|sk-[A-Za-z0-9]{32,}|BEGIN (RSA |EC )?PRIVATE KEY|ghp_\w{30,}/.test(read(f))) bad.push(f); assert.deepStrictEqual(bad, []); });
test('the services work without what Node 8.6 lacks (known differences, not the real old Node)', () => {
  const r = require('child_process').spawnSync(process.execPath, ['-r', path.join(__dirname, 'fake', 'old-node.js'), path.join(__dirname, 'services.js')], { encoding: 'utf8', env: Object.assign({}, process.env, { NODE_TEST_CONTEXT: '' }) });
  assert.strictEqual(r.status, 0, (r.stdout + r.stderr).split('\n').filter((l) => /not ok|Error|needs Node|✖/.test(l)).slice(0, 12).join('\n'));
});
