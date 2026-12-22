'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const media = require('../node/media');

function pulseTrack(t, bpm, duration = 8) {
  const sr = 16000;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-beat-test-'));
  const file = path.join(dir, 'pulse.wav');
  t.after(() => { fs.unlinkSync(file); fs.rmdirSync(dir); });
  const b = Buffer.alloc(44 + 2 * sr * duration);
  b.write('RIFF');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(2 * sr, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(b.length - 44, 40);
  if (bpm) {
    for (let s = 0.15; s < duration; s += 60 / bpm) {
      const i = Math.round(s * sr);
      for (let n = 0; n < 320 && i + n < duration * sr; n++) {
        const amp = Math.sin(n * 2 * Math.PI * 880 / sr) * Math.exp(-n / 72);
        b.writeInt16LE(Math.round(amp * 27000), 44 + 2 * (i + n));
      }
    }
  }
  fs.writeFileSync(file, b);
  return file;
}

const options = { skip: media.ffmpeg() ? false : 'Requires ffmpeg' };
test('silence has no tempo or generated markers', options, async t => {
  const file = pulseTrack(t, 0);
  for (const mode of ['onsets', 'grid']) {
    const r = await media.detectBeats({ path: file, mode });
    assert.equal(r.bpm, null);
    assert.deepEqual(r.beats, []);
  }
});
for (const bpm of [60, 90, 120, 150, 180]) {
  test('regular pulses at ' + bpm + ' BPM keep their tempo and phase', options, async t => {
    const file = pulseTrack(t, bpm);
    const r = await media.detectBeats({ path: file, mode: 'grid' });
    assert.ok(Math.abs(r.bpm - bpm) < 1, 'estimated ' + r.bpm);
    assert.equal(r.count, 8 * bpm / 60);
    r.beats.forEach((x, i) => assert.ok(Math.abs(x - (0.15 + i * 60 / bpm)) < 0.035, 'beat ' + i + ' at ' + x));
  });
}
