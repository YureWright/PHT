#!/usr/bin/env node
/* ============================================================
   Power HTML · Promo Film — audio synthesis, VO placement, mix & master
   Output:
     out/audio/mix.wav          (raw mix, 48k stereo 16-bit)
     out/audio/mix-master.wav   (loudness-normalized master, -14 LUFS)
     out/audio/cues.json        (sound cue sheet, same timeline as the picture)
   ============================================================ */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
const TL = JSON.parse(await fs.readFile(path.join(ROOT, 'src/timeline.json'), 'utf8'));
const SR = 48000;
const N = Math.ceil(TL.total * SR);
const T = TL.total;
const BEAT = 60 / 110; // 110 BPM
const BAR = BEAT * 4;

// ---------- deterministic PRNG ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const out = (p) => 1 - Math.pow(1 - p, 3);
const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

// ---------- buffers ----------
const mkBuf = () => ({ L: new Float32Array(N), R: new Float32Array(N) });
const bgm = mkBuf();
const sfx = mkBuf();

function panGains(pan) {
  const p = clamp(pan, -1, 1);
  return [Math.cos(((p + 1) * Math.PI) / 4), Math.sin(((p + 1) * Math.PI) / 4)];
}

/** additive oscillator with ADSR-ish envelope */
function addOsc(buf, t0, dur, freq, amp, opts = {}) {
  const {
    pan = 0,
    attack = 0.008,
    release = 0.04,
    decay = 0,
    harmonics = [[1, 1]],
    detune = 0,
    drive = 0,
  } = opts;
  const s0 = Math.round(t0 * SR);
  const n = Math.round(dur * SR);
  if (n <= 0) return;
  const [gl, gr] = panGains(pan);
  const f = freq * Math.pow(2, detune / 1200);
  const phases = harmonics.map(() => 0);
  const incs = harmonics.map(([mult]) => (2 * Math.PI * f * mult) / SR);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0) continue;
    if (idx >= N) break;
    const tt = i / SR;
    let env = Math.min(1, tt / attack) * Math.min(1, (dur - tt) / release);
    if (decay > 0) env *= Math.exp(-tt / decay);
    if (env <= 0) continue;
    let s = 0;
    for (let h = 0; h < harmonics.length; h++) {
      s += Math.sin(phases[h]) * harmonics[h][1];
      phases[h] += incs[h];
    }
    if (drive > 0) s = Math.tanh(s * drive) / Math.tanh(drive);
    s *= amp * env;
    buf.L[idx] += s * gl;
    buf.R[idx] += s * gr;
  }
}

/** noise burst (white), optional highpass (differentiator) */
function addNoise(buf, t0, dur, amp, opts = {}) {
  const {
    pan = 0,
    attack = 0.002,
    release = 0.02,
    decay = 0.05,
    highpass = true,
    seed = 12345,
    smooth = 0,
  } = opts;
  const s0 = Math.round(t0 * SR);
  const n = Math.round(dur * SR);
  if (n <= 0) return;
  const [gl, gr] = panGains(pan);
  const rnd = mulberry32(seed);
  let prev = 0;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0) continue;
    if (idx >= N) break;
    const tt = i / SR;
    let env = Math.min(1, tt / attack) * Math.min(1, (dur - tt) / release);
    if (decay > 0) env *= Math.exp(-tt / decay);
    let x = rnd() * 2 - 1;
    if (smooth > 0) {
      lp += (x - lp) * smooth;
      x = lp;
    } else if (highpass) {
      const hp = x - prev;
      prev = x;
      x = hp * 0.6;
    }
    const s = x * amp * env;
    buf.L[idx] += s * gl;
    buf.R[idx] += s * gr;
  }
}

/** pitched-down kick drum */
function addKick(buf, t0, amp = 0.6) {
  const dur = 0.36;
  const s0 = Math.round(t0 * SR);
  const n = Math.round(dur * SR);
  const rnd = mulberry32(Math.floor(t0 * 1000) + 7);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0) continue;
    if (idx >= N) break;
    const tt = i / SR;
    const f = 44 + 118 * Math.exp(-tt / 0.032);
    ph += (2 * Math.PI * f) / SR;
    let env = Math.exp(-tt / 0.095) * Math.min(1, tt / 0.002);
    env *= Math.min(1, (dur - tt) / 0.05);
    let s = Math.sin(ph) * env;
    // click transient
    if (tt < 0.012) s += (rnd() * 2 - 1) * (1 - tt / 0.012) * 0.25;
    s = Math.tanh(s * 1.6) * 0.75;
    buf.L[idx] += s * amp;
    buf.R[idx] += s * amp;
  }
}

/** sub impact boom */
function addImpact(buf, t0, amp = 0.6, decay = 0.22) {
  const dur = 0.9;
  const s0 = Math.round(t0 * SR);
  const n = Math.round(dur * SR);
  const rnd = mulberry32(991 + Math.floor(t0 * 10));
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0) continue;
    if (idx >= N) break;
    const tt = i / SR;
    const f = 42 + 68 * Math.exp(-tt / 0.07);
    ph += (2 * Math.PI * f) / SR;
    const env = Math.exp(-tt / decay) * Math.min(1, tt / 0.004) * Math.min(1, (dur - tt) / 0.2);
    let s = Math.sin(ph) * env * 0.9;
    if (tt < 0.03) s += (rnd() * 2 - 1) * (1 - tt / 0.03) * 0.4 * Math.exp(-tt / 0.01);
    s = Math.tanh(s * 1.4);
    buf.L[idx] += s * amp;
    buf.R[idx] += s * amp;
  }
}

/** noise + tone crescendo whoosh ending at tPeak */
function addWhoosh(buf, tPeak, dur = 0.48, amp = 0.13, seed = 42) {
  const t0 = tPeak - dur;
  const s0 = Math.round(t0 * SR);
  const n = Math.round(dur * SR);
  const rnd = mulberry32(seed);
  let lp = 0;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0) continue;
    if (idx >= N) break;
    const p = i / n;
    const env = Math.pow(p, 2.6) * (1 - Math.pow(Math.max(0, (p - 0.93) / 0.07), 2));
    const x = rnd() * 2 - 1;
    lp += (x - lp) * (0.08 + p * 0.5);
    const f = 240 + 980 * p * p;
    ph += (2 * Math.PI * f) / SR;
    const s = (lp * 0.55 + Math.sin(ph) * 0.16) * env * amp;
    const pan = -0.5 + p; // sweeps left → right
    const [gl, gr] = panGains(pan);
    buf.L[idx] += s * gl;
    buf.R[idx] += s * gr;
  }
}

/** short UI click / tick */
function addTick(buf, t0, freq = 1200, amp = 0.1, dur = 0.05, pan = 0) {
  addOsc(buf, t0, dur, freq, amp, {
    pan, attack: 0.002, decay: 0.012, release: 0.01,
    harmonics: [[1, 1], [2, 0.3]],
  });
  addNoise(buf, t0, 0.018, amp * 0.5, { pan, attack: 0.001, decay: 0.006, release: 0.004, seed: Math.floor(t0 * 991) });
}

/** soft pop (page appears / bubble) */
function addPop(buf, t0, freq = 520, amp = 0.13, pan = 0) {
  const dur = 0.16;
  const s0 = Math.round(t0 * SR);
  const n = Math.round(dur * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0) continue;
    if (idx >= N) break;
    const tt = i / SR;
    const f = freq * (1 + 0.55 * Math.exp(-tt / 0.025));
    ph += (2 * Math.PI * f) / SR;
    const env = Math.min(1, tt / 0.003) * Math.exp(-tt / 0.04) * Math.min(1, (dur - tt) / 0.02);
    const s = Math.sin(ph) * env * amp * 0.9;
    buf.L[idx] += s;
    buf.R[idx] += s;
  }
}

/** synth pluck with ping-pong echo */
function addPluck(buf, t0, freq, amp, pan = 0) {
  const play = (t, f, a, p) => addOsc(buf, t, 0.26, f, a, {
    pan: p, attack: 0.003, decay: 0.085, release: 0.05,
    harmonics: [[1, 1], [2, 0.34], [3, 0.12]],
  });
  play(t0, freq, amp, pan);
  play(t0 + BEAT * 0.5, freq, amp * 0.34, -pan);
  play(t0 + BEAT, freq, amp * 0.15, pan);
}

// ============================================================
// 1) HARMONY / PAD
// ============================================================
const CHORDS = [
  { root: 73.42, pad: [146.83, 174.61, 220.0, 261.63, 329.63], arp: [293.66, 349.23, 440.0, 523.25, 587.33, 698.46] }, // Dm9
  { root: 58.27, pad: [116.54, 146.83, 174.61, 220.0, 261.63], arp: [233.08, 293.66, 349.23, 440.0, 523.25, 587.33] }, // Bbmaj9
  { root: 87.31, pad: [174.61, 220.0, 261.63, 329.63, 392.0], arp: [349.23, 440.0, 523.25, 659.25, 783.99, 880.0] }, // Fmaj9
  { root: 65.41, pad: [130.81, 164.81, 196.0, 261.63, 293.66], arp: [261.63, 329.63, 392.0, 523.25, 587.33, 659.25] }, // Cadd9
];

function addPadChord(buf, t0, dur, chord, gain = 0.04) {
  chord.forEach((f, i) => {
    // two detuned voices, panned wide, slow attack/release
    const a = i === 0 ? gain * 1.15 : gain * 0.92;
    addOsc(buf, t0, dur, f, a, { pan: -0.5, attack: 0.42, release: 0.75, detune: -5, harmonics: [[1, 1], [2, 0.2], [3, 0.06]] });
    addOsc(buf, t0, dur, f, a, { pan: 0.5, attack: 0.42, release: 0.75, detune: 5, harmonics: [[1, 1], [2, 0.2], [3, 0.06]] });
  });
}

const BREAK_T = 53.12;      // GitHub CTA beat: groove drops out
const FINAL_T = 57.36;      // slogan + final chord
const GROOVE_END = 53.1;

// pads per bar
for (let bar = 0; bar * BAR < FINAL_T - 0.1; bar++) {
  const barStart = bar * BAR;
  const c = CHORDS[bar % 4];
  if (barStart < BREAK_T) {
    addPadChord(bgm, Math.max(0, barStart - 0.12), BAR + 0.5, c.pad, 0.036);
  } else {
    const dur = Math.min(BAR + 0.4, FINAL_T - barStart + 0.16);
    addPadChord(bgm, barStart - 0.08, dur, c.pad, 0.042);
  }
}
// final Dm9 pad (long release)
addPadChord(bgm, FINAL_T, T - FINAL_T + 0.4, CHORDS[0].pad, 0.05);

// ============================================================
// 2) DRUMS + BASS
// ============================================================
// intro boom at 0
addImpact(bgm, 0.0, 0.5, 0.28);

// kick 4-on-floor until groove end
let beatN = 0;
for (let t = 0; t < GROOVE_END; t = beatN * BEAT, beatN++) {
  addKick(bgm, t, 0.58);
}
// final hit kick
addKick(bgm, FINAL_T, 0.72);

// clap on 2 & 4 from bar 1
for (let n = 0; n * BEAT < GROOVE_END; n++) {
  const t = n * BEAT;
  if (t >= BAR && (n % 4 === 1 || n % 4 === 3)) {
    addNoise(bgm, t, 0.18, 0.11, { pan: -0.25, decay: 0.055, release: 0.04, seed: 300 + n });
    addNoise(bgm, t, 0.18, 0.11, { pan: 0.25, decay: 0.055, release: 0.04, seed: 900 + n });
    addOsc(bgm, t, 0.12, 185, 0.055, { decay: 0.035, release: 0.03 });
  }
}

// offbeat hats + 16th shakers
for (let n = 0; n * BEAT < GROOVE_END; n++) {
  const t = n * BEAT;
  // offbeat open-ish hat
  addNoise(bgm, t + BEAT * 0.5, 0.09, 0.062, { pan: 0.2, decay: 0.028, release: 0.02, seed: 1200 + n });
  // quarter hats bright
  addNoise(bgm, t + BEAT * 0.25, 0.04, 0.022, { pan: -0.35, decay: 0.01, release: 0.01, seed: 1400 + n });
  addNoise(bgm, t + BEAT * 0.75, 0.04, 0.022, { pan: 0.35, decay: 0.01, release: 0.01, seed: 1600 + n });
  // 16th shaker in main sections
  if (t >= 13.5 && t < 49.0) {
    for (let s = 0; s < 4; s++) {
      addNoise(bgm, t + (BEAT * s) / 4, 0.045, s === 0 ? 0.018 : 0.026, {
        pan: s % 2 ? -0.45 : 0.45, decay: 0.012, release: 0.012, seed: 1800 + n * 4 + s,
      });
    }
  }
}

// bass: eighth-note groove until groove end
const BASS_PATTERN = [0, 0, 0, 12, 0, 0, 7, 12];
for (let bar = 0; bar * BAR < GROOVE_END; bar++) {
  const barStart = bar * BAR;
  const root = CHORDS[bar % 4].root;
  for (let e = 0; e < 8; e++) {
    const t = barStart + e * (BEAT / 2);
    if (t >= GROOVE_END) break;
    if (bar < 1 && e % 2 === 1) continue; // lighter first bar
    const semi = BASS_PATTERN[e];
    const f = root * Math.pow(2, semi / 12);
    addOsc(bgm, t, 0.24, f, 0.25, {
      attack: 0.006, decay: 0.17, release: 0.05, drive: 1.7,
      harmonics: [[1, 1], [2, 0.28], [3, 0.09]],
    });
  }
}
// breakdown bass: half notes
for (let bar = 0; bar * BAR < FINAL_T; bar++) {
  const barStart = bar * BAR;
  if (barStart < BREAK_T) continue;
  const root = CHORDS[bar % 4].root;
  const dur = Math.min(BAR, FINAL_T - barStart);
  if (dur <= 0.1) continue;
  addOsc(bgm, barStart, dur * 0.92, root, 0.16, {
    attack: 0.03, decay: 0.9, release: 0.15, drive: 1.4,
    harmonics: [[1, 1], [2, 0.22]],
  });
}
// final sub bass
addOsc(bgm, FINAL_T, T - FINAL_T, 73.42, 0.24, {
  attack: 0.01, decay: 1.6, release: 1.4, drive: 1.4, harmonics: [[1, 1], [2, 0.2]],
});

// ============================================================
// 3) ARP + MELODY SPARKLES
// ============================================================
const ARP_A = [0, 1, 2, 3, 2, 3, 4, 3, 1, 2, 3, 4, 3, 2, 1, 0];
const ARP_B = [0, 2, 1, 3, 2, 4, 3, 5, 4, 3, 2, 4, 3, 2, 1, 0];
for (let bar = 1; bar * BAR < GROOVE_END; bar++) {
  const barStart = bar * BAR;
  const c = CHORDS[bar % 4];
  const pat = bar % 2 === 0 ? ARP_A : ARP_B;
  for (let s = 0; s < 16; s++) {
    const t = barStart + s * (BEAT / 4);
    if (t < 2.1 || t >= GROOVE_END) continue;
    if (t >= 13.5 && t < 49.0 && s % 4 === 3) continue; // breathe
    const note = c.arp[pat[s] % c.arp.length];
    const amp = 0.046 * (s % 4 === 0 ? 1.15 : 0.9);
    addPluck(bgm, t, note, amp, s % 2 ? 0.32 : -0.32);
  }
}
// breakdown arp: quarter notes, soft
for (let bar = 0; bar * BAR < FINAL_T; bar++) {
  const barStart = bar * BAR;
  if (barStart < BREAK_T) continue;
  const c = CHORDS[bar % 4];
  for (let q = 0; q < 4; q++) {
    const t = barStart + q * BEAT;
    if (t >= FINAL_T - 0.05) break;
    addPluck(bgm, t, c.arp[(q * 2) % c.arp.length], 0.042, q % 2 ? 0.3 : -0.3);
  }
}
// final ascending sparkle arpeggio
[293.66, 349.23, 440.0, 523.25, 587.33, 698.46, 880.0].forEach((f, i) => {
  addPluck(bgm, FINAL_T + 0.06 + i * 0.085, f, 0.075 - i * 0.004, i % 2 ? 0.4 : -0.4);
});

// ============================================================
// 4) SOUND DESIGN / SFX (same cue sheet as picture)
// ============================================================
const cues = [];
const addCue = (t, kind, note = '') => cues.push({ t: +t.toFixed(3), kind, note });

// scene cuts: whoosh + impact
const cuts = TL.scenes.slice(1).map((s) => s.t0);
cuts.forEach((b, i) => {
  addWhoosh(sfx, b, 0.52, 0.15, 100 + i);
  addImpact(sfx, b, 0.48, 0.2);
  addCue(b, 'scene-cut', `whoosh + impact @${b.toFixed(2)}s`);
});

// title / opening accent
addWhoosh(sfx, 0.04, 0.36, 0.12, 7);

// edit clicks (aligned with renderEdit clicks: 2.55, 3.18, 3.82 after scene start)
const editS = TL.scenes.find((s) => s.id === 'edit');
[2.55, 3.18, 3.82].forEach((dt, i) => {
  addTick(sfx, editS.t0 + dt, 980 + i * 80, 0.12, 0.05, 0.1);
  addCue(editS.t0 + dt, 'ui-click', 'click ring');
});

// motion stat ticks + F5 key press
const motionS = TL.scenes.find((s) => s.id === 'motion');
[0.18, 1.6, 2.97, 4.6].forEach((dt, i) => {
  addTick(sfx, motionS.t0 + dt, 720 + i * 90, 0.09, 0.05, -0.1);
  addCue(motionS.t0 + dt, 'ui-switch', 'stat / shot change');
});
const f5t = motionS.t0 + 4.6 + 0.58;
addTick(sfx, f5t, 520, 0.18, 0.09, 0);
addImpact(sfx, f5t, 0.22, 0.08);
addCue(f5t, 'f5-key', 'F5 press');

// AI call chips
const aiS = TL.scenes.find((s) => s.id === 'ai');
[1.02, 1.46, 1.9].forEach((dt, i) => {
  addTick(sfx, aiS.t0 + dt + 0.26, 880 + i * 180, 0.075, 0.06, 0.25);
  addCue(aiS.t0 + dt + 0.26, 'ai-tool', 'tool call chip');
});

// import page split pops
const impS = TL.scenes.find((s) => s.id === 'import');
for (let k = 0; k < 4; k++) {
  const t = impS.t0 + 3.425 + 0.2 + k * 0.15 + 0.1;
  addPop(sfx, t, 520 + k * 85, 0.11, -0.25 + k * 0.16);
  addCue(t, 'page-split', `page ${k + 1} card`);
}

// outro: offline bubble pop + GitHub CTA hit + final hit
const outroS = TL.scenes.find((s) => s.id === 'outro');
addPop(sfx, outroS.t0 + 2.78, 620, 0.13, 0.1);
addCue(outroS.t0 + 2.78, 'offline-pop', 'offline badge');
// CTA warm hit
addImpact(sfx, 53.12, 0.44, 0.3);
addWhoosh(sfx, 53.12, 0.5, 0.14, 55);
addCue(53.12, 'cta', 'GitHub open-source card');
// final hit + shimmer
addImpact(sfx, FINAL_T, 0.68, 0.34);
addWhoosh(sfx, FINAL_T, 0.55, 0.16, 77);
for (let i = 0; i < 6; i++) {
  addNoise(sfx, FINAL_T + 0.05 + i * 0.07, 0.6, 0.03, {
    pan: -0.6 + i * 0.24, decay: 0.18, release: 0.25, highpass: true, seed: 500 + i,
  });
}
addCue(FINAL_T, 'final-hit', 'slogan hit + shimmer');

// soft tick at each subtitle beat change (subtle)
TL.scenes.forEach((s) => {
  s.beats.forEach((b, i) => {
    if (i === 0) return;
    addTick(sfx, b.t0, 1320, 0.035, 0.035, 0);
  });
});

// ============================================================
// 5) VOICED OVER + DUCKING + MASTER
// ============================================================
const meta = JSON.parse(await fs.readFile(path.join(ROOT, 'assets/audio/vo/meta.json'), 'utf8'));
const vo = new Float32Array(N);
const voRegions = [];
for (const sc of TL.scenes) {
  const mp3 = path.join(ROOT, 'assets/audio/vo', `${sc.id}.mp3`);
  const r = spawnSync(ffmpegPath, ['-v', 'error', '-i', mp3, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], {
    maxBuffer: 1024 * 1024 * 64,
  });
  if (r.status !== 0) throw new Error(`decode failed ${mp3}: ${r.stderr?.toString()}`);
  const pcm = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.byteLength / 4));
  const start = Math.round(sc.voStart * SR);
  let peak = 0;
  for (let i = 0; i < pcm.length && start + i < N; i++) {
    vo[start + i] += pcm[i];
    peak = Math.max(peak, Math.abs(pcm[i]));
  }
  const dur = pcm.length / SR;
  voRegions.push({ id: sc.id, start: sc.voStart, dur: +dur.toFixed(3), peak: +peak.toFixed(3) });
  console.log(`VO ${sc.id.padEnd(7)} @${sc.voStart.toFixed(2)}s  dur ${dur.toFixed(2)}s  peak ${peak.toFixed(2)}`);
}

// VO level normalize (RMS)
let voSq = 0;
let voCount = 0;
for (let i = 0; i < N; i++) {
  if (vo[i] !== 0) {
    voSq += vo[i] * vo[i];
    voCount++;
  }
}
const voRms = Math.sqrt(voSq / Math.max(1, voCount));
const voGain = clamp(0.105 / Math.max(voRms, 1e-6), 0.6, 2.2);
console.log('VO rms', voRms.toFixed(4), '→ gain', voGain.toFixed(2));

// duplicate VO for stereo (center)
// compute smooth ducking envelope from VO energy (40ms RMS windows, quick attack, slower release)
const win = Math.round(0.04 * SR);
const hop = Math.round(0.01 * SR);
const steps = Math.ceil(N / hop) + 2;
const envSteps = new Float32Array(steps);
for (let s = 0; s < steps; s++) {
  const a = s * hop - win / 2;
  const b = a + win;
  let e = 0;
  const ia = Math.max(0, Math.floor(a));
  const ib = Math.min(N, Math.floor(b));
  for (let i = ia; i < ib; i += 4) e += vo[i] * vo[i];
  envSteps[s] = Math.sqrt(e / Math.max(1, (ib - ia) / 4));
}
// smooth + release hold
let envCur = 0;
for (let s = 0; s < steps; s++) {
  const target = envSteps[s] * voGain;
  if (target > envCur) envCur = envCur + (target - envCur) * 0.55;
  else envCur = envCur * 0.965 + target * 0.035;
  envSteps[s] = envCur;
}
function envAt(sample) {
  const f = sample / hop;
  const i = Math.floor(f);
  const frac = f - i;
  return envSteps[i] * (1 - frac) + envSteps[Math.min(steps - 1, i + 1)] * frac;
}

// mix
const outL = new Float32Array(N);
const outR = new Float32Array(N);
const BGM_GAIN = 0.60;
const SFX_GAIN = 0.58;
let peakL = 0, peakR = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const e = envAt(i);
  // smooth duck: 0.42 reduction when VO is loud
  const duck = 1 - 0.42 * clamp(e / 0.075, 0, 1);
  const bg = bgm.L[i] * BGM_GAIN * duck;
  const bgR = bgm.R[i] * BGM_GAIN * duck;
  const sx = sfx.L[i] * SFX_GAIN;
  const sxR = sfx.R[i] * SFX_GAIN;
  const v = vo[i] * voGain;
  // global fades
  let g = 1;
  if (t < 0.04) g *= t / 0.04;
  if (t > T - 1.35) g *= Math.max(0, (T - t) / 1.35);
  let l = (v + bg + sx) * g;
  let r = (v + bgR + sxR) * g;
  // gentle soft clip
  l = Math.tanh(l * 1.05) / Math.tanh(1.05);
  r = Math.tanh(r * 1.05) / Math.tanh(1.05);
  outL[i] = l;
  outR[i] = r;
  peakL = Math.max(peakL, Math.abs(l));
  peakR = Math.max(peakR, Math.abs(r));
}
const peak = Math.max(peakL, peakR);
const preNorm = 0.94 / peak; // headroom before ffmpeg loudnorm
console.log('raw mix peak', peak.toFixed(3), '→ scale', preNorm.toFixed(3));

// ---------- WAV writer (16-bit PCM stereo) ----------
async function writeWav(file, L, R, scale = 1) {
  const dataBytes = N * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  let off = 44;
  for (let i = 0; i < N; i++) {
    const l = Math.round(clamp(L[i] * scale, -1, 1) * 32767);
    const r = Math.round(clamp(R[i] * scale, -1, 1) * 32767);
    buf.writeInt16LE(l, off);
    buf.writeInt16LE(r, off + 2);
    off += 4;
  }
  await fs.writeFile(file, buf);
}

const audioDir = path.join(ROOT, 'out/audio');
await fs.mkdir(audioDir, { recursive: true });
const rawPath = path.join(audioDir, 'mix.wav');
const masterPath = path.join(audioDir, 'mix-master.wav');
await writeWav(rawPath, outL, outR, preNorm);

// loudnorm two-pass → -14 LUFS, TP -1.5
function runFfmpeg(args) {
  return spawnSync(ffmpegPath, args, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 32 });
}
let mastered = false;
const pass1 = runFfmpeg(['-hide_banner', '-nostats', '-i', rawPath, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-']);
try {
  const stderr = pass1.stderr || '';
  const m = stderr.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  if (m) {
    const stats = JSON.parse(m[0]);
    console.log('loudnorm pass1:', { I: stats.input_i, TP: stats.input_tp, LRA: stats.input_lra });
    const filter = `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${stats.input_i}:measured_TP=${stats.input_tp}:measured_LRA=${stats.input_lra}:measured_thresh=${stats.input_thresh}:offset=${stats.target_offset}:linear=true:print_format=summary`;
    const pass2 = runFfmpeg(['-y', '-hide_banner', '-nostats', '-i', rawPath, '-af', filter, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', masterPath]);
    if (pass2.status === 0) {
      mastered = true;
      console.log('loudnorm pass2 → mix-master.wav');
    } else {
      console.log('loudnorm pass2 failed:', (pass2.stderr || '').slice(-400));
    }
  }
} catch (e) {
  console.log('loudnorm parse failed', e.message);
}
if (!mastered) {
  await new Promise((r) => setTimeout(r, 10));
  // fallback: copy raw normalized mix
  await fs.copyFile(rawPath, masterPath);
  console.log('fallback master = raw mix');
}

await fs.writeFile(
  path.join(audioDir, 'cues.json'),
  JSON.stringify({ fps: TL.fps, total: TL.total, bpm: 110, beat: +BEAT.toFixed(4), voRegions, cues }, null, 2),
  'utf8',
);
console.log('DONE audio:', path.relative(ROOT, masterPath));
void meta;