#!/usr/bin/env node
/* ============================================================
   Power HTML · Promo Film — automated QA
   - ffprobe stream/format checks for both MP4s
   - faststart (moov before mdat) check
   - loudness check on the mastered WAV (EBU R128)
   - sample frame extraction + brightness sanity check
   Writes out/qa/report.json
   ============================================================ */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;
const ffprobe = require('@ffprobe-installer/ffprobe').path;
const TL = JSON.parse(await fs.readFile(path.join(ROOT, 'src/timeline.json'), 'utf8'));
const QA_DIR = path.join(ROOT, 'out/qa');
await fs.mkdir(QA_DIR, { recursive: true });

const FILES = [
  { key: 'xhs', file: 'out/power-html-promo-xhs-3x4.mp4', width: 1080, height: 1440, poster: 'out/cover-xhs-3x4.png', label: '小红书 3:4' },
  { key: 'github', file: 'out/power-html-promo-github-16x9.mp4', width: 1920, height: 1080, poster: 'out/poster-github-16x9.png', label: 'GitHub 16:9' },
];

function probe(file) {
  const r = spawnSync(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}
function parseFps(s) {
  if (!s) return 0;
  const [a, b] = s.split('/').map(Number);
  return b ? a / b : a;
}
function runFfmpegCaptureArgs(extra) {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-nostats', ...extra], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return r;
}
function yavgOf(file) {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-nostats', '-i', file, '-vf', 'signalstats,metadata=print', '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const out = (r.stderr || '') + (r.stdout || '');
  const m = out.match(/lavfi\.signalstats\.YAVG=([\d.]+)/);
  return m ? Number(m[1]) : null;
}
function faststart(file) {
  // read first 64 bytes metadata? We read first 1 MB; moov should appear early for faststart
  const fd = file;
  return fs.open(fd, 'r').then(async (fh) => {
    try {
      const buf = Buffer.alloc(1024 * 1024);
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
      const chunk = buf.subarray(0, bytesRead);
      const moov = chunk.indexOf(Buffer.from('moov'));
      const mdat = chunk.indexOf(Buffer.from('mdat'));
      return { moovOffset: moov, mdatOffset: mdat, faststart: moov !== -1 && (mdat === -1 || moov < mdat) };
    } finally { await fh.close(); }
  });
}

// scene midpoints for sampled frames
const scenes = TL.scenes || [];
const samples = scenes.map((s, i) => ({ idx: i + 1, name: s.id || s.name || `scene${i + 1}`, t: +(((s.start ?? s.t0) + (s.end ?? s.t1)) / 2).toFixed(3) }));
samples.push({ idx: samples.length + 1, name: 'final-card', t: +(TL.total - 0.5).toFixed(3) });

const report = { generatedAt: new Date().toISOString(), expected: { duration: TL.total, frames: TL.frames, fps: TL.fps }, files: {}, loudness: {}, samples: [], pass: true, issues: [] };
const fail = (msg) => { report.pass = false; report.issues.push(msg); };

for (const F of FILES) {
  const abs = path.join(ROOT, F.file);
  try {
    await fs.access(abs);
  } catch (_) {
    fail(`missing output ${F.file}`);
    continue;
  }
  const st = await fs.stat(abs);
  const p = probe(abs);
  const v = p.streams.find((s) => s.codec_type === 'video');
  const a = p.streams.find((s) => s.codec_type === 'audio');
  const info = {
    label: F.label, sizeMB: +(st.size / 1048576).toFixed(2), duration: +Number(p.format.duration).toFixed(3),
    bitrateMbps: +(Number(p.format.bit_rate) / 1e6).toFixed(2),
    video: { codec: v?.codec_name, width: v?.width, height: v?.height, pix_fmt: v?.pix_fmt, profile: v?.profile, level: v?.level, fps: +parseFps(v?.r_frame_rate).toFixed(3), frames: v?.nb_frames ? Number(v.nb_frames) : null },
    audio: { codec: a?.codec_name, sample_rate: Number(a?.sample_rate), channels: a?.channels, duration: a?.duration ? +Number(a.duration).toFixed(3) : null },
    faststart: await faststart(abs),
  };
  if (info.video.width !== F.width || info.video.height !== F.height) fail(`${F.key}: resolution ${info.video.width}x${info.video.height} != ${F.width}x${F.height}`);
  if (info.video.codec !== 'h264' || info.video.pix_fmt !== 'yuv420p') fail(`${F.key}: unexpected video codec/pix_fmt`);
  if (Math.abs(info.video.fps - 30) > 0.01) fail(`${F.key}: fps ${info.video.fps} != 30`);
  if (info.video.frames !== null && info.video.frames !== TL.frames) fail(`${F.key}: frames ${info.video.frames} != ${TL.frames}`);
  if (Math.abs(info.duration - TL.total) > 0.08) fail(`${F.key}: duration ${info.duration} deviates from timeline ${TL.total}`);
  if (!a || info.audio.codec !== 'aac' || info.audio.sample_rate !== 48000 || info.audio.channels !== 2) fail(`${F.key}: unexpected audio stream`);
  if (!info.faststart.faststart) fail(`${F.key}: moov atom is not before mdat (faststart)`);
  report.files[F.key] = info;

  // cover exists
  try {
    const pst = await fs.stat(path.join(ROOT, F.poster));
    info.poster = { file: F.poster, sizeKB: +(pst.size / 1024).toFixed(1) };
  } catch (_) { fail(`${F.key}: missing poster ${F.poster}`); }

  // sample frames from encoded mp4
  for (const s of samples) {
    const outPng = path.join(QA_DIR, `${F.key}-${String(s.idx).padStart(2, '0')}-${s.name}.png`);
    const r = runFfmpegCaptureArgs(['-y', '-ss', String(Math.min(s.t, TL.total - 0.05)), '-i', abs, '-frames:v', '1', outPng]);
    if (r.status !== 0) { fail(`${F.key}: failed to extract frame at ${s.t}s`); continue; }
    const y = yavgOf(outPng);
    const rec = { format: F.key, scene: s.name, t: s.t, file: path.relative(ROOT, outPng), yavg: y };
    if (y === null || y < 12 || y > 235) fail(`${F.key}@${s.t}s: suspicious brightness YAVG=${y}`);
    report.samples.push(rec);
  }
}

// loudness of mastered wav
const master = path.join(ROOT, 'out/audio/mix-master.wav');
try {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-nostats', '-i', master, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const txt = (r.stderr || '') + (r.stdout || '');
  const iMatches = [...txt.matchAll(/I:\s+(-?[\d.]+) LUFS/g)];
  const tpMatches = [...txt.matchAll(/Peak:\s+(-?[\d.]+) dBFS/g)];
  const I = iMatches.length ? Number(iMatches[iMatches.length - 1][1]) : null;
  const TP = tpMatches.length ? Number(tpMatches[tpMatches.length - 1][1]) : null;
  report.loudness = { integratedLUFS: I, truePeakDBFS: TP };
  if (I === null || I < -16 || I > -12.5) fail(`loudness out of target range: ${I} LUFS`);
  if (TP !== null && TP > -0.8) fail(`true peak too hot: ${TP} dBFS`);
} catch (e) { fail('loudness check failed: ' + e.message); }

await fs.writeFile(path.join(QA_DIR, 'report.json'), JSON.stringify(report, null, 2));

// pretty print
console.log('\n=== Power HTML Promo Film · QA ===');
for (const [k, f] of Object.entries(report.files)) {
  console.log(`${f.label}: ${f.video.width}x${f.video.height} ${f.video.codec}/${f.video.profile}@L${(f.video.level / 10).toFixed(1)} ${f.video.fps}fps · ${f.video.frames} frames · ${f.duration}s · ${f.sizeMB} MB · ${f.bitrateMbps} Mbps · audio ${f.audio.codec} ${f.audio.sample_rate}Hz/${f.audio.channels}ch · faststart=${f.faststart.faststart} · poster ${f.poster?.sizeKB ?? '—'} KB`);
}
console.log(`Loudness (master): ${report.loudness.integratedLUFS} LUFS · true peak ${report.loudness.truePeakDBFS} dBFS`);
console.log(`Sampled ${report.samples.length} frames → out/qa/`);
if (report.pass) console.log('RESULT: PASS ✅'); else { console.log('RESULT: FAIL ❌'); for (const s of report.issues) console.log(' - ' + s); }
process.exit(report.pass ? 0 : 1);