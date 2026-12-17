#!/usr/bin/env node
/* ============================================================
   Power HTML · Promo Film — frame renderer + encoder
   Usage:
     node scripts/render.mjs --format both
     node scripts/render.mjs --format xhs --reuse
     node scripts/render.mjs --format xhs --start 0 --end 30 --out-dir out/test-xhs --no-encode
   ============================================================ */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require(path.join(ROOT, '..', 'node_modules', 'playwright-core'));
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
const TL = JSON.parse(await fs.readFile(path.join(ROOT, 'src/timeline.json'), 'utf8'));
const FPS = TL.fps || 30;
const TOTAL_FRAMES = TL.frames || Math.round(TL.total * FPS);

const argv = process.argv.slice(2);
function arg(name, def = null) {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}
const FORMAT_ARG = arg('format', 'both');
const REUSE = argv.includes('--reuse');
const KEEP_FRAMES = argv.includes('--keep-frames');
const NO_ENCODE = argv.includes('--no-encode');
const TEST_START = arg('start', null);
const TEST_END = arg('end', null);
const TEST_DIR = arg('out-dir', null);
const CRF = arg('crf', '17');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const FORMATS = {
  xhs: {
    format: 'xhs', width: 1080, height: 1440, label: '小红书 3:4',
    framesDir: path.join(ROOT, 'out/frames-xhs'),
    outFile: path.join(ROOT, 'out/power-html-promo-xhs-3x4.mp4'),
    posterFile: path.join(ROOT, 'out/cover-xhs-3x4.png'),
  },
  github: {
    format: 'github', width: 1920, height: 1080, label: 'GitHub 16:9',
    framesDir: path.join(ROOT, 'out/frames-github'),
    outFile: path.join(ROOT, 'out/power-html-promo-github-16x9.mp4'),
    posterFile: path.join(ROOT, 'out/poster-github-16x9.png'),
  },
};
const selected = FORMAT_ARG === 'both' ? ['xhs', 'github'] : [FORMAT_ARG];
for (const f of selected) if (!FORMATS[f]) throw new Error(`unknown format ${f}`);

const AUDIO = path.join(ROOT, 'out/audio/mix-master.wav');

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m${String(s).padStart(2, '0')}s`;
}

async function openPage(browser, F) {
  const page = await browser.newPage({ viewport: { width: F.width, height: F.height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log(`[${F.format}] pageerror:`, e.message));
  const url = pathToFileURL(path.join(ROOT, 'src/index.html')).href + `?format=${F.format}&t=0&play=0`;
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => window.__filmReady);
  return page;
}

async function captureFrames(browser, F) {
  const start = TEST_START !== null ? Number(TEST_START) : 0;
  const end = TEST_END !== null ? Math.min(Number(TEST_END), TOTAL_FRAMES) : TOTAL_FRAMES;
  const dir = TEST_DIR ? path.resolve(ROOT, TEST_DIR) : F.framesDir;
  if (!REUSE) await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });

  const page = await openPage(browser, F);
  const t0 = Date.now();
  let captured = 0;
  for (let i = start; i < end; i++) {
    const file = path.join(dir, `${String(i).padStart(5, '0')}.png`);
    if (REUSE) {
      try {
        const st = await fs.stat(file);
        if (st.size > 1000) continue;
      } catch (_) { /* capture missing */ }
    }
    const t = Math.min(TL.total - 0.0005, i / FPS);
    await page.evaluate((tt) => new Promise((resolve) => {
      window.renderFrame(tt);
      requestAnimationFrame(() => resolve(true));
    }), t);
    const buf = await page.screenshot({ type: 'png' });
    await fs.writeFile(file, buf);
    captured++;
    const done = i - start + 1;
    if (done % 60 === 0 || i === end - 1) {
      const el = (Date.now() - t0) / 1000;
      const rate = done / Math.max(el, 0.001);
      const remain = (end - i - 1) / Math.max(rate, 0.001);
      console.log(`[${F.format}] ${i + 1}/${end} frames  ${rate.toFixed(2)} fps  elapsed ${fmtTime(el)}  eta ${fmtTime(remain)}`);
    }
  }
  // poster / cover from the clean final card
  if (!TEST_DIR) {
    await page.evaluate((tt) => new Promise((resolve) => {
      window.renderFrame(tt);
      requestAnimationFrame(() => resolve(true));
    }), TL.total - 0.45);
    await fs.writeFile(F.posterFile, await page.screenshot({ type: 'png' }));
    console.log(`[${F.format}] poster → ${path.relative(ROOT, F.posterFile)}`);
  }
  await page.close();
  return { dir, start, end, captured, format: F.format };
}

function encode(F, framesDir) {
  // verify frame count
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error', '-stats',
    '-framerate', String(FPS), '-start_number', '0',
    '-i', path.join(framesDir, '%05d.png'),
    '-i', AUDIO,
    '-vf', 'format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(CRF),
    '-profile:v', 'high', '-level', '4.1', '-r', String(FPS),
    '-g', '60', '-keyint_min', '30', '-sc_threshold', '0', '-tune', 'animation',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-shortest', '-movflags', '+faststart',
    '-metadata', 'title=Power HTML · 项目介绍',
    '-metadata', 'comment=HTML 原生演示工作台 v1.0 — github.com/YureWright/PHT',
    F.outFile,
  ];
  console.log(`[${F.format}] encoding → ${path.relative(ROOT, F.outFile)}`);
  const r = spawnSync(ffmpegPath, args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg encode failed for ${F.format}`);
}

async function main() {
  const t0 = Date.now();
  await fs.mkdir(path.join(ROOT, 'out'), { recursive: true });
  if (!NO_ENCODE) {
    try { await fs.access(AUDIO); } catch (_) { throw new Error('missing out/audio/mix-master.wav — run node scripts/build-audio.mjs first'); }
  }
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  try {
    // render formats sequentially: one headless tab at a time is faster and lighter than two in parallel
    for (const k of selected) {
      const F = FORMATS[k];
      const res = await captureFrames(browser, F);
      if (!NO_ENCODE && !TEST_DIR) {
        encode(F, res.dir);
        if (!KEEP_FRAMES) await fs.rm(res.dir, { recursive: true, force: true });
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`ALL DONE in ${fmtTime((Date.now() - t0) / 1000)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});