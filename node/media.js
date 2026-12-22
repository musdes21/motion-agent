/* Motion Agent: work that runs in the panel's Node, not inside After Effects:
   beat detection in music, reference-video breakdown, speech-to-text, and the skills folder.
   Uses ffmpeg/ffprobe (and whisper.cpp for voice) found on PATH or set in Settings. Node 12 safe. */
'use strict';

const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';
const paths = { ffmpeg: '', ffprobe: '', whisper: '', whisperModel: '' };   // overridden from Settings

function which(name) {
  const exts = IS_WIN ? ['.exe', '.cmd', ''] : [''];
  const dirs = (process.env.PATH || '').split(path.delimiter);
  if (!IS_WIN) dirs.push('/opt/homebrew/bin', '/usr/local/bin');
  else dirs.push(path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links'));
  for (const d of dirs) {
    for (const e of exts) {
      const p = path.join(d, name + e);
      try { if (fs.statSync(p).isFile()) return p; } catch (err) { /* next */ }
    }
  }
  return '';
}
function tool(key, names) {
  if (paths[key] && fs.existsSync(paths[key])) return paths[key];
  for (const n of names) { const p = which(n); if (p) return p; }
  return '';
}
const ffmpeg = () => tool('ffmpeg', ['ffmpeg']);
const ffprobe = () => tool('ffprobe', ['ffprobe']);
// whisper.cpp: Settings, then PATH, then the default folder Documents/Motion Agent/whisper.
const WHISPER_HOME = path.join(os.homedir(), 'Documents', 'Motion Agent', 'whisper');
function whisper() {
  const found = tool('whisper', ['whisper-cli', 'whisper-cpp']);
  if (found) return found;
  const exe = IS_WIN ? 'whisper-cli.exe' : 'whisper-cli';
  for (const p of [path.join(WHISPER_HOME, 'bin', 'Release', exe), path.join(WHISPER_HOME, 'bin', exe), path.join(WHISPER_HOME, exe)]) {
    if (fs.existsSync(p)) return p;
  }
  return '';
}
function whisperModel() {
  if (paths.whisperModel && fs.existsSync(paths.whisperModel)) return paths.whisperModel;
  let files = [];
  try { files = fs.readdirSync(WHISPER_HOME).filter((f) => /^ggml-.*\.bin$/i.test(f)); } catch (e) { return ''; }
  files.sort((a, b) => fs.statSync(path.join(WHISPER_HOME, b)).size - fs.statSync(path.join(WHISPER_HOME, a)).size);
  return files.length ? path.join(WHISPER_HOME, files[0]) : '';
}

function need(exe, what) {
  if (!exe) throw new Error(what + ' was not found. Install it (for ffmpeg: "winget install ffmpeg" on Windows, "brew install ffmpeg" on Mac) or set its path in Settings.');
  return exe;
}

/** Run a program; resolve with stdout as a Buffer (and stderr text). */
function run(exe, args, opts) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { windowsHide: true });
    const out = [];
    let err = '';
    const limit = (opts && opts.timeout) || 120000;
    const timer = setTimeout(() => { child.kill(); reject(new Error(path.basename(exe) + ' took too long.')); }, limit);
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => { err += d; if (err.length > 400000) err = err.slice(-200000); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 && !(opts && opts.allowFail)) return reject(new Error(path.basename(exe) + ' failed: ' + err.trim().split('\n').slice(-3).join(' ')));
      resolve({ stdout: Buffer.concat(out), stderr: err });
    });
  });
}

function checkFile(p) {
  if (!p) throw new Error('Pass "path": the full path of the file on this computer.');
  if (!fs.existsSync(p)) throw new Error('File not found: ' + p);
  return p;
}

async function probe(file) {
  const r = await run(need(ffprobe(), 'ffprobe'), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  const j = JSON.parse(r.stdout.toString('utf8'));
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  let fps = null;
  if (v && v.avg_frame_rate && v.avg_frame_rate !== '0/0') { const q = v.avg_frame_rate.split('/'); fps = Math.round((+q[0] / +q[1]) * 1000) / 1000; }
  return {
    duration: j.format && j.format.duration ? Math.round(+j.format.duration * 1000) / 1000 : null,
    video: v ? { width: v.width, height: v.height, fps } : null,
    audio: a ? { sampleRate: +a.sample_rate, channels: a.channels } : null
  };
}

// ------------------------------------------------------------------ beats

/**
 * Find beats in a music file. Decodes to mono PCM with ffmpeg, builds an onset curve (spectral-flux-like,
 * from band energies), picks peaks above an adaptive threshold, then estimates the tempo and snaps a
 * regular beat grid to the strongest onsets.
 */
async function detectBeats(a) {
  const file = checkFile(a.path);
  const sr = 11025, hop = 256, win = 1024;
  const start = a.start || 0;
  const args = ['-v', 'error'];
  if (start) args.push('-ss', String(start));
  args.push('-i', file);
  if (a.end) args.push('-t', String(a.end - start));
  args.push('-ac', '1', '-ar', String(sr), '-f', 'f32le', '-');
  const pcmBuf = (await run(need(ffmpeg(), 'ffmpeg'), args, { timeout: 300000 })).stdout;
  const n = Math.floor(pcmBuf.length / 4);
  if (n < win) throw new Error('The audio is too short or has no sound.');
  const pcm = new Float32Array(n);
  for (let i = 0; i < n; i++) pcm[i] = pcmBuf.readFloatLE(i * 4);

  // Onset strength: positive change of log energy in 4 bands (simple IIR band split).
  const frames = Math.floor((n - win) / hop);
  const onset = new Float32Array(frames);
  const bands = 4;
  let prev = new Float32Array(bands);
  const lp = [0.08, 0.2, 0.45];    // one-pole low-pass coefficients for band edges
  for (let f = 0; f < frames; f++) {
    const e = new Float32Array(bands);
    const st = [0, 0, 0];
    const off = f * hop;
    for (let i = 0; i < win; i++) {
      const x = pcm[off + i];
      st[0] += lp[0] * (x - st[0]);
      st[1] += lp[1] * (x - st[1]);
      st[2] += lp[2] * (x - st[2]);
      const b0 = st[0], b1 = st[1] - st[0], b2 = st[2] - st[1], b3 = x - st[2];
      e[0] += b0 * b0; e[1] += b1 * b1; e[2] += b2 * b2; e[3] += b3 * b3;
    }
    let s = 0;
    for (let b = 0; b < bands; b++) {
      const v = Math.log(1e-9 + e[b]);
      const d = v - prev[b];
      if (f > 0 && d > 0) s += d * (b === 0 ? 1.4 : 1);   // weight lows a little (kicks)
      prev[b] = v;
    }
    onset[f] = s;
  }

  // Adaptive threshold and peak picking.
  const fps = sr / hop;
  const sens = Math.max(0.1, Math.min(1, a.sensitivity == null ? 0.5 : a.sensitivity));
  const minGap = Math.max(0.05, a.minGap || 0.18);
  const half = Math.round(fps * 0.5);
  const peaks = [];
  let last = -1e9;
  for (let f = 1; f < frames - 1; f++) {
    let sum = 0, cnt = 0, mx = 0;
    for (let k = Math.max(0, f - half); k < Math.min(frames, f + half); k++) { sum += onset[k]; cnt++; if (onset[k] > mx) mx = onset[k]; }
    const mean = sum / cnt;
    const thr = mean + (1.6 - sens * 1.2) * (mx - mean) * 0.5;
    if (onset[f] > thr && onset[f] >= onset[f - 1] && onset[f] > onset[f + 1]) {
      const t = f / fps;
      if (t - last >= minGap) { peaks.push({ t, s: onset[f] }); last = t; }
      else if (peaks.length && onset[f] > peaks[peaks.length - 1].s) { peaks[peaks.length - 1] = { t, s: onset[f] }; last = t; }
    }
  }

  // Tempo from the onset curve's autocorrelation (60-200 BPM), refined between lags.
  const lagScore = (lag) => {
    let acc = 0;
    for (let f = 0; f + lag < frames; f++) acc += onset[f] * onset[f + lag];
    return acc / (frames - lag);
  };
  let bestLag = 0, best = -1;
  const lo = Math.round(fps * 60 / 200), hi = Math.round(fps * 60 / 60);
  for (let lag = lo; peaks.length >= 3 && lag <= hi && lag < frames; lag++) {
    const bpmHere = 60 * fps / lag;
    const sc = lagScore(lag) * Math.exp(-0.5 * Math.pow(Math.log2(bpmHere / 120), 2));   // avoid half/double tempo
    if (sc > 0 && sc > best) { best = sc; bestLag = lag; }
  }
  // A regular pulse can fall between analysis hops (e.g. 120 BPM = 21.53 hops).
  // Its double period then scores better than the actual interval. For a
  // consistent pulse train use the observed spacing, including fractional hops.
  let period = bestLag / fps;
  if (peaks.length >= 4) {
    const gaps = peaks.slice(1).map((p, i) => p.t - peaks[i].t);
    const sorted = gaps.slice().sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const regular = gaps.filter(gap => Math.abs(gap - median) <= 1.25 / fps);
    if (regular.length >= 0.8 * gaps.length) {
      const spacing = regular.reduce((a, b) => a + b, 0) / regular.length;
      if (spacing >= 60 / 200 - 0.5 / fps && spacing <= 1 + 0.5 / fps) period = spacing;
    }
  }
  // Refine: fit a line through the onsets that sit on the beat (beat number -> time); the slope is the period.
  // Start near the strongest hit and widen, so a slightly wrong first guess cannot drift onto off-beats.
  if (period > 0 && peaks.length >= 4) {
    const t0 = peaks.reduce((q, p) => (p.s > q.s ? p : q), peaks[0]).t;   // strongest hit = a main beat
    [6, 16, 1e9].forEach((span) => {
      let sk = 0, st = 0, skk = 0, skt = 0, m = 0;
      for (const p of peaks) {
        const k = Math.round((p.t - t0) / period);
        if (Math.abs(k) > span || Math.abs(p.t - t0 - k * period) > period * 0.15) continue;   // off-beat hit
        sk += k; st += p.t; skk += k * k; skt += k * p.t; m++;
      }
      const den = m * skk - sk * sk;
      if (m >= 4 && den > 0) {
        const slope = (m * skt - sk * st) / den;
        if (Math.abs(slope - period) < period * 0.1) period = slope;
      }
    });
  }
  const bpm = period > 0 ? Math.round((60 / period) * 10) / 10 : null;

  // Beat grid: the phase that best lines up with the onsets.
  const grid = [];
  if (period > 0) {
    let bestPhase = 0, bestScore = -1;
    for (let ph = 0; ph < period; ph += 1 / fps) {
      let sc = 0;
      for (let t = ph; t * fps < frames; t += period) sc += onset[Math.round(t * fps)] || 0;
      if (sc > bestScore) { bestScore = sc; bestPhase = ph; }
    }
    for (let t = bestPhase; t * fps < frames; t += period) grid.push(t);
  }

  const lag0 = win / sr;    // an onset is detected when it reaches the end of the analysis window
  const r3 = (x) => Math.round((x + lag0 + start) * 1000) / 1000;
  const maxStrength = peaks.reduce((m, p) => Math.max(m, p.s), 0) || 1;
  const which = a.mode === 'grid' ? 'grid' : 'onsets';
  const times = which === 'grid' ? grid.map(r3) : peaks.map((p) => r3(p.t));
  return {
    file: path.basename(file),
    duration: Math.round((n / sr) * 1000) / 1000,
    bpm,
    mode: which,
    count: times.length,
    beats: times.slice(0, 2000),
    strength: which === 'onsets' ? peaks.slice(0, 2000).map((p) => Math.round((p.s / maxStrength) * 100) / 100) : undefined,
    note: 'Times are seconds in the audio file. Add the layer\'s start time to place them in a comp.'
  };
}

// ------------------------------------------------------------------ reference video

/** Probe a video, find its cuts, and pull evenly spaced frames (plus one per cut) as small JPEGs. */
async function analyzeReference(a) {
  const file = checkFile(a.path);
  const info = await probe(file);
  if (!info.video) throw new Error('This file has no video stream.');
  const dur = info.duration || 0;
  const start = Math.max(0, a.start || 0);
  const end = Math.min(dur || 1e9, a.end || dur);
  const count = Math.max(1, Math.min(24, a.frames || 12));
  const size = Math.max(160, Math.min(1024, a.maxSize || 512));

  // Scene cuts.
  let cuts = [];
  try {
    const r = await run(need(ffmpeg(), 'ffmpeg'), ['-v', 'info', '-ss', String(start), '-t', String(end - start), '-i', file,
      '-vf', 'select=gt(scene\\,' + (a.cutThreshold || 0.3) + '),showinfo', '-an', '-f', 'null', '-'], { timeout: 300000, allowFail: true });
    const re = /pts_time:([\d.]+)/g;
    let m;
    while ((m = re.exec(r.stderr))) cuts.push(Math.round((+m[1] + start) * 100) / 100);
  } catch (e) { cuts = []; }

  // Frame times: evenly spaced, plus just after each cut (up to the limit).
  let times = [];
  for (let i = 0; i < count; i++) times.push(start + (end - start) * (i + 0.5) / count);
  for (const c of cuts) if (times.length < count + 8) times.push(Math.min(end - 0.04, c + 0.08));
  times = times.sort((x, y) => x - y).filter((t, i, arr) => i === 0 || t - arr[i - 1] > 0.15).slice(0, 24);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-ref-'));
  const images = [];
  for (let i = 0; i < times.length; i++) {
    const out = path.join(dir, 'f' + i + '.jpg');
    await run(need(ffmpeg(), 'ffmpeg'), ['-v', 'error', '-ss', times[i].toFixed(3), '-i', file, '-frames:v', '1',
      '-vf', 'scale=' + size + ':' + size + ':force_original_aspect_ratio=decrease', '-q:v', '4', '-y', out]);
    if (fs.existsSync(out)) images.push({ time: Math.round(times[i] * 100) / 100, data: fs.readFileSync(out).toString('base64') });
  }
  try { fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))); fs.rmdirSync(dir); } catch (e) { /* temp */ }

  return {
    meta: {
      file: path.basename(file),
      duration: dur,
      size: [info.video.width, info.video.height],
      fps: info.video.fps,
      hasAudio: !!info.audio,
      cuts,
      frames: images.map((im) => im.time)
    },
    images
  };
}

// ------------------------------------------------------------------ voice

/** Speech to text with whisper.cpp. Input: any audio file; converted to 16 kHz mono WAV first. */
async function transcribe(file, lang) {
  const exe = whisper();
  if (!exe) throw new Error('Voice input needs whisper.cpp. Set the whisper-cli path and a model file in Settings.');
  const model = whisperModel();
  if (!model) throw new Error('No whisper model found. Put a ggml-*.bin model in ' + WHISPER_HOME + ' or choose one in Settings.');
  const wav = file.replace(/\.[^.]+$/, '') + '-16k.wav';
  await run(need(ffmpeg(), 'ffmpeg'), ['-v', 'error', '-i', file, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', '-y', wav]);
  const args = ['-m', model, '-f', wav, '-nt', '-np', '-l', lang || 'auto', '-t', String(Math.max(2, Math.min(8, os.cpus().length)))];
  let r;
  try { r = await run(exe, args, { timeout: 300000 }); } finally { try { fs.unlinkSync(wav); } catch (e) { /* temp */ } }
  return r.stdout.toString('utf8').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ skills

/** Skills are Markdown recipes: the built-in folder plus the user's own (Documents/Motion Agent/skills). */
function skillDirs(extDir) {
  return [
    { dir: path.join(extDir, 'skills'), source: 'built-in' },
    { dir: path.join(os.homedir(), 'Documents', 'Motion Agent', 'skills'), source: 'user' }
  ];
}
function readSkillFile(p) {
  const text = fs.readFileSync(p, 'utf8');
  const m = /^---\s*\n([\s\S]*?)\n---\s*\n?/.exec(text);
  const meta = {};
  if (m) m[1].split('\n').forEach((l) => { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
  return { meta, body: m ? text.slice(m[0].length) : text };
}
function listSkills(extDir) {
  const out = {};
  for (const s of skillDirs(extDir)) {
    let files = [];
    try { files = fs.readdirSync(s.dir).filter((f) => /\.md$/i.test(f)); } catch (e) { continue; }
    for (const f of files) {
      const id = f.replace(/\.md$/i, '');
      try {
        const k = readSkillFile(path.join(s.dir, f));
        out[id] = { id, name: k.meta.name || id, description: k.meta.description || k.body.split('\n').find((l) => l.trim()) || '', source: s.source, nameAr: k.meta.name_ar, descAr: k.meta.description_ar };
      } catch (e) { /* unreadable */ }
    }
  }
  return Object.keys(out).map((k) => out[k]);      // user skills override built-in ones with the same id
}
function readSkill(extDir, id) {
  if (!/^[\w\- ]+$/.test(id || '')) throw new Error('Bad skill id.');
  const dirs = skillDirs(extDir).reverse();
  for (const s of dirs) {
    const p = path.join(s.dir, id + '.md');
    if (fs.existsSync(p)) { const k = readSkillFile(p); return { id, name: k.meta.name || id, source: s.source, instructions: k.body.trim() }; }
  }
  throw new Error('No skill "' + id + '". Use list_skills.');
}

module.exports = { paths, which, ffmpeg, ffprobe, whisper, whisperModel, WHISPER_HOME, probe, detectBeats, analyzeReference, transcribe, listSkills, readSkill, skillDirs };
