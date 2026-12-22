/* Motion Agent: the motion format, shared by the panel's previews, the tests and the After Effects engine.
   A motion resolves (with the user's settings) to a "job": plain numbers and keyframes. The preview draws the
   job and jsx/motion.jsx writes the same job into After Effects, so what is previewed is what is applied.

   Units: position offsets of a layer are fractions of the comp height. Text offsets and scene sizes are fractions of
   the comp's shorter side, so scenes fit vertical and horizontal video ("cover" elements use the comp's own width and
   height, circles its diagonal). Element x/y are fractions of the comp width/height; scale and opacity are percent of the layer's own value; blur is pixels at 1080p.
   A key is { t: seconds, v: value, e: [x1,y1,x2,y2] } where e eases INTO the key; missing = linear; 'hold' = step. */
(function (root, factory) {
  // CEP pages have `module` too, so the page is recognised by its document.
  if (typeof document !== 'undefined') root.MotionCore = factory();
  else module.exports = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EASE = {
    out: [0.16, 1, 0.3, 1], outSoft: [0.33, 1, 0.68, 1], in: [0.55, 0, 0.85, 0.35],
    inOut: [0.65, 0, 0.35, 1], back: [0.34, 1.56, 0.64, 1], sine: [0.37, 0, 0.63, 1]
  };
  const PROPS = { position: 2, scale: 2, rotation: 1, opacity: 1, blur: 1, wipe: 1, trimStart: 1, trimEnd: 1 };
  const DEFAULTS = { position: [0, 0], scale: [100, 100], rotation: 0, opacity: 100, blur: 0, wipe: 100, trimStart: 0, trimEnd: 100 };
  const CATEGORIES = ['text', 'logo', 'transitions', 'social', 'lower', 'shape', 'camera', 'typography', 'infographics', 'effects', 'expressions', 'audio', 'arabic'];

  function bezier(e, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 28; i++) {
      t = (lo + hi) / 2;
      const X = 3 * (1 - t) * (1 - t) * t * e[0] + 3 * (1 - t) * t * t * e[2] + t * t * t;
      if (X < x) lo = t; else hi = t;
    }
    return 3 * (1 - t) * (1 - t) * t * e[1] + 3 * (1 - t) * t * t * e[3] + t * t * t;
  }
  const mix = (a, b, k) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k;

  /** Value of a track at a time. */
  function valueAt(keys, t) {
    if (t <= keys[0].t) return keys[0].v;
    for (let i = 1; i < keys.length; i++) {
      const a = keys[i - 1], b = keys[i];
      if (t < b.t) {
        if (b.e === 'hold') return a.v;
        const u = (t - a.t) / (b.t - a.t);
        return mix(a.v, b.v, b.e ? bezier(b.e, u) : u);
      }
    }
    return keys[keys.length - 1].v;
  }
  /** How far a text unit still is from rest: 1 = fully displaced, 0 = in place. */
  function unitAmount(job, i, t) {
    const u = Math.max(0, Math.min(1, (t - i * job.stagger) / job.duration));
    if (job.hold) return t >= i * job.stagger && t > 0 ? 0 : 1;
    return 1 - bezier(job.ease, u);
  }
  function textTotal(job, n) { return job.hold ? Math.max(job.stagger, job.stagger * n) : job.duration + job.stagger * Math.max(0, n - 1); }
  /** Split into animated units. Arabic letters join, so Arabic never splits below a word. */
  const ARABIC = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  function unitsOf(text, by) {
    const mode = by === 'chars' && ARABIC.test(text) ? 'words' : by;
    if (mode === 'all') return [text];
    if (mode === 'lines') return text.split(/[\r\n]+/).filter(Boolean);
    if (mode === 'words') return text.split(/\s+/).filter(Boolean);
    return Array.from(text).filter((c) => /\S/.test(c));
  }

  /** Oscillation used by expression motions. */
  function osc(fn, t) { return Math.sin((t / fn.period + (fn.phase || 0)) * 2 * Math.PI); }

  // ---------------------------------------------------------------- settings -> job
  function defaults(motion, lang) {
    const out = {};
    (motion.params || []).forEach((p) => {
      out[p.id] = p.def && typeof p.def === 'object' && !Array.isArray(p.def) ? (p.def[lang] || p.def.en) : p.def;
    });
    return out;
  }
  /** Keep only known settings, in range and of the right type. */
  function cleanParams(motion, given, lang) {
    const out = defaults(motion, lang);
    (motion.params || []).forEach((p) => {
      const v = given ? given[p.id] : undefined;
      if (v === undefined || v === null || v === '') return;
      if (p.type === 'number') { const n = Number(v); if (isFinite(n)) out[p.id] = Math.min(p.max, Math.max(p.min, n)); }
      else if (p.type === 'color') { if (/^#[0-9a-f]{6}$/i.test(v)) out[p.id] = String(v); }
      else if (p.type === 'select') { if (p.options.some((o) => o.id === v)) out[p.id] = v; }
      else if (p.type === 'text') out[p.id] = String(v).slice(0, 300);
    });
    return out;
  }
  function resolve(motion, params, lang) {
    const job = motion.job ? JSON.parse(JSON.stringify(motion.job)) : motion.build(cleanParams(motion, params, lang));
    job.name = typeof motion.name === 'string' ? motion.name : motion.name.en;
    const errors = validateJob(job);
    if (errors.length) throw new Error('Motion "' + job.name + '": ' + errors[0]);
    return job;
  }

  // ---------------------------------------------------------------- validation (also guards imported presets)
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  function checkEase(e) { return e === undefined || e === 'hold' || (Array.isArray(e) && e.length === 4 && num(e[0], 0.01, 1) && num(e[2], 0, 0.99) && num(e[1], -3, 4) && num(e[3], -3, 4)); }
  function checkTracks(tracks, errors, where) {
    if (!Array.isArray(tracks) || !tracks.length || tracks.length > 12) { errors.push(where + ': needs 1-12 tracks'); return; }
    const seen = {};
    tracks.forEach((tr) => {
      const size = tr && PROPS[tr.prop];
      if (!size || !Object.prototype.hasOwnProperty.call(PROPS, tr.prop)) { errors.push(where + ': unknown property'); return; }
      if (seen[tr.prop]) errors.push(where + ': "' + tr.prop + '" is used twice');
      seen[tr.prop] = true;
      if (!Array.isArray(tr.keys) || tr.keys.length < 1 || tr.keys.length > 200) { errors.push(where + ': bad keys'); return; }
      let last = -1;
      tr.keys.forEach((k) => {
        if (!k || !num(k.t, 0, 3600) || k.t <= last) { errors.push(where + ': key times must increase'); return; }
        last = k.t;
        const okV = size === 1 ? num(k.v, -100000, 100000) : Array.isArray(k.v) && k.v.length === 2 && k.v.every((v) => num(v, -100000, 100000));
        if (!okV) errors.push(where + ': bad value for ' + tr.prop);
        if (!checkEase(k.e)) errors.push(where + ': bad ease');
        // Spatial and path keys cannot overshoot through their ease in After Effects.
        else if (Array.isArray(k.e) && tr.prop === 'position' && (k.e[1] < 0 || k.e[1] > 1 || k.e[3] < 0 || k.e[3] > 1)) errors.push(where + ': position eases must stay within 0-1');
        else if (Array.isArray(k.e) && tr.prop === 'wipe' && (k.e[1] !== 0 || k.e[3] !== 1)) errors.push(where + ': wipe eases must start and end at rest');
      });
    });
  }
  function validateJob(j) {
    const errors = [];
    if (!j || typeof j !== 'object') return ['not a motion'];
    if (['layer', 'text', 'scene', 'camera', 'beat', 'expr'].indexOf(j.kind) < 0) return ['unknown kind'];
    if (j.at !== undefined && ['in', 'out'].indexOf(j.at) < 0) errors.push('bad "at"');
    if (j.kind === 'layer' || j.kind === 'beat') checkTracks(j.tracks, errors, 'layer');
    if (j.kind === 'layer' && j.wipeFrom !== undefined && ['left', 'right', 'top', 'bottom'].indexOf(j.wipeFrom) < 0) errors.push('bad wipe side');
    if (j.kind === 'text') {
      if (['chars', 'words', 'lines', 'all'].indexOf(j.by) < 0) errors.push('bad text unit');
      if (!num(j.duration, 0.01, 30) || !num(j.stagger, 0, 10)) errors.push('bad text timing');
      if (!checkEase(j.ease) || j.ease === 'hold' || (!j.ease && !j.hold)) errors.push('bad text ease');
      const f = j.from || {};
      ['opacity', 'rotation', 'blur', 'tracking'].forEach((k) => { if (f[k] !== undefined && !num(f[k], -5000, 5000)) errors.push('bad ' + k); });
      ['position', 'scale'].forEach((k) => { if (f[k] !== undefined && !(Array.isArray(f[k]) && f[k].length === 2 && f[k].every((v) => num(v, -5000, 5000)))) errors.push('bad ' + k); });
    }
    if (j.kind === 'expr') {
      if (['position', 'scale', 'rotation'].indexOf(j.prop) < 0) errors.push('bad expression property');
      if (!Array.isArray(j.amp) || j.amp.length !== 2 || !j.amp.every((v) => num(v, -1000, 1000)) || !num(j.period, 0.05, 120)) errors.push('bad oscillation');
    }
    if (j.kind === 'beat' && !num(j.every, 1, 64)) errors.push('bad beat interval');
    if (j.kind === 'camera') {
      ['distance', 'panX', 'panY'].forEach((k) => { if (!Array.isArray(j[k]) || j[k].length !== 2 || !j[k].every((v) => num(v, k === 'distance' ? 0.2 : -2, 5))) errors.push('bad camera ' + k); });
      if (!num(j.duration, 0.1, 600) || !checkEase(j.ease)) errors.push('bad camera timing');
    }
    if (j.kind === 'scene') {
      if (!num(j.duration, 0.1, 600)) errors.push('bad duration');
      if (!Array.isArray(j.elements) || !j.elements.length || j.elements.length > 60) errors.push('needs 1-60 elements');
      else j.elements.forEach((e) => {
        if (!e || ['rect', 'ellipse', 'text'].indexOf(e.type) < 0) { errors.push('unknown element'); return; }
        if (!num(e.x, -5, 5) || !num(e.y, -5, 5)) errors.push('bad element position');
        if (e.type !== 'text' && (!num(e.w, 0.0001, 10) || !num(e.h, 0.0001, 10))) errors.push('bad element size');
        if (e.type === 'text' && (typeof e.text !== 'string' || !num(e.size, 0.005, 1))) errors.push('bad text element');
        ['fill', 'stroke'].forEach((k) => { if (e[k] && !/^#[0-9a-f]{6}$/i.test(e[k])) errors.push('bad color'); });
        if (e.fit && (!Array.isArray(e.fit.to) || !num(e.fit.pad, 0, 2))) errors.push('bad fit');
        if (e.tracks) checkTracks(e.tracks, errors, e.name || e.type);
      });
    }
    return errors;
  }

  // ---------------------------------------------------------------- user presets (import / export)
  const FORMAT = 'motion-agent-preset';
  function exportPreset(p) { return JSON.stringify({ format: FORMAT, version: 1, presets: (Array.isArray(p) ? p : [p]).map(stripPreset) }, null, 2); }
  function stripPreset(p) {
    const out = { name: String(p.name).slice(0, 80) };
    if (p.base) { out.base = p.base; out.params = p.params || {}; } else out.job = p.job;
    return out;
  }
  /** Parse an imported file. Presets are data only: anything that is not a known, valid motion is refused. */
  function importPresets(text, library) {
    let data;
    if (String(text).length > 2e6) throw new Error('This file is too large to be a preset.');
    try { data = JSON.parse(text); } catch (e) { throw new Error('This is not a Motion Agent preset file.'); }
    if (!data || data.format !== FORMAT || !Array.isArray(data.presets)) throw new Error('This is not a Motion Agent preset file.');
    if (data.version !== 1) throw new Error('This preset was made with a newer version of Motion Agent.');
    if (!data.presets.length || data.presets.length > 200) throw new Error('The file has no presets.');
    return data.presets.map((p) => {
      if (!p || typeof p.name !== 'string' || !p.name.trim()) throw new Error('A preset in this file has no name.');
      if (p.base !== undefined) {
        const base = library.filter((m) => m.id === p.base)[0];
        if (!base) throw new Error('"' + p.name.slice(0, 80) + '" is based on a motion this version does not have.');
        return { name: p.name.slice(0, 80), base: base.id, params: cleanParams(base, p.params) };
      }
      const errors = p.job && ['layer'].indexOf(p.job.kind) >= 0 ? validateJob(p.job) : ['unsupported kind'];
      if (errors.length) throw new Error('"' + p.name.slice(0, 80) + '" is not valid: ' + errors[0]);
      const j = p.job;
      return { name: p.name.slice(0, 80), job: { kind: 'layer', at: j.at || 'in', wipeFrom: j.wipeFrom, tracks: j.tracks.map((tr) => ({ prop: tr.prop, keys: tr.keys.map((k) => ({ t: k.t, v: k.v, e: k.e })) })) } };
    });
  }

  /** Turn a beat motion into plain keyframes: the pulse on every Nth beat, at rest just before the next one. */
  function expandBeats(job, beats, frame) {
    const hits = beats.filter((b, i) => i % Math.max(1, Math.round(job.every || 1)) === 0);
    return { kind: 'layer', name: job.name, absolute: true, tracks: job.tracks.map((tr) => {
      const keys = [], rest = tr.keys[tr.keys.length - 1].v;
      hits.forEach((b, i) => {
        const end = i + 1 < hits.length ? hits[i + 1] - frame * 1.5 : Infinity;
        const last = keys.length ? keys[keys.length - 1].t : -Infinity;
        if (b - frame > last + frame / 2) keys.push({ t: Math.max(0, b - frame), v: rest });
        tr.keys.forEach((k) => {
          const t = b + k.t;
          if (t < end && (!keys.length || t > keys[keys.length - 1].t + frame / 4)) keys.push(k.e ? { t, v: k.v, e: k.e } : { t, v: k.v });
        });
      });
      return { prop: tr.prop, keys };
    }) };
  }

  /** Length of a job in seconds (text jobs depend on the text). */
  function lengthOf(job, text) {
    if (job.kind === 'text') return textTotal(job, unitsOf(text || 'Motion Design', job.by).length);
    if (job.kind === 'expr') return job.period;
    if (job.duration) return job.duration;
    return (job.tracks || []).reduce((m, tr) => Math.max(m, tr.keys[tr.keys.length - 1].t), 0);
  }

  return { EASE, PROPS, DEFAULTS, CATEGORIES, ARABIC, bezier, valueAt, unitAmount, textTotal, unitsOf, osc, defaults, cleanParams, resolve, validateJob, exportPreset, importPresets, expandBeats, lengthOf };
});
