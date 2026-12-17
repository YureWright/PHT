#!/usr/bin/env node
/** 快速抽帧预览：node scripts/preview.mjs [xhs|github] [t1,t2,...] */
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require(path.join(ROOT, '..', 'node_modules', 'playwright-core'));

const fmt = process.argv[2] === 'github' ? 'github' : 'xhs';
const times = (process.argv[3] || '1.0,4.2,6.2').split(',').map(Number);
const vw = fmt === 'xhs' ? 1080 : 1920;
const vh = fmt === 'xhs' ? 1440 : 1080;
const outDir = path.join(ROOT, 'out', 'preview');
await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text()); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
const url = pathToFileURL(path.join(ROOT, 'src/index.html')).href + `?format=${fmt}&t=0&play=0`;
await page.goto(url, { waitUntil: 'load' });
await page.evaluate(() => window.__filmReady);
for (const t of times) {
  await page.evaluate((tt) => window.renderFrame(tt), t);
  await page.waitForTimeout(60);
  const name = `${fmt}-${String(t.toFixed(2)).replace('.', '_')}.png`;
  await page.screenshot({ path: path.join(outDir, name) });
  console.log('shot', name);
}
await browser.close();