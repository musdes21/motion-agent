'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function host() {
  class CompItem {}
  const c = Object.assign(new CompItem(), {
    id: 1, name: 'Cards', width: 1080, height: 1920, duration: 6,
    frameRate: 30, pixelAspect: 1, motionBlur: false, bgColor: [0, 0, 0],
    renderers: ['ADBE Advanced 3d', 'ADBE Calder', 'ADBE Ernst']
  });
  const app = { project: { activeItem: c }, beginUndoGroup() {}, endUndoGroup() {} };
  const source = fs.readFileSync(path.join(__dirname, '../jsx/host.jsx'), 'utf8');
  const ctx = { app, CompItem, File: class {}, Folder: class {} };
  vm.runInNewContext(source, ctx);
  return { c, set: renderer => JSON.parse(ctx.MA.call('set_comp', JSON.stringify({ renderer }))) };
}

test('After Effects renderer aliases resolve to their actual host IDs', () => {
  const { c, set } = host();
  for (const [alias, internal] of [
    ['classic3d', 'ADBE Advanced 3d'], ['advanced3d', 'ADBE Calder'],
    ['cinema4d', 'ADBE Ernst'], ['ADBE Advanced 3d', 'ADBE Advanced 3d']
  ]) {
    const result = set(alias);
    assert.ok(result.ok, result.error);
    assert.equal(c.renderer, internal);
    assert.equal(result.result.renderer, internal);
  }
  c.renderers = ['ADBE Advanced 3d'];
  assert.equal(set('advanced3d').ok, false);
  assert.equal(c.renderer, 'ADBE Advanced 3d');
});
