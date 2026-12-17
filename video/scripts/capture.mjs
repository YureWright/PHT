#!/usr/bin/env node
/**
 * 为宣传片采集干净、高分辨率的真实产品截图（隔离数据目录，不污染桌面数据）
 * 输出：assets/screenshots/*.png
 */
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PHTML_ROOT = path.resolve(ROOT, '..');
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(PHTML_ROOT, 'node_modules', 'playwright-core'));
const { startServer } = await import(pathToFileURL(path.join(PHTML_ROOT, 'server', 'index.mjs')).href);

const PORT = Number(process.env.CAPTURE_PORT || 4389);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = path.join(ROOT, 'assets', 'screenshots');
const FIX = path.join(ROOT, 'assets', 'import-demo');
const BROWSER = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, desc, timeout = 12000, interval = 150) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { const v = await fn(); if (v) return v; } catch { /* retry */ }
    await sleep(interval);
  }
  throw new Error('等待超时：' + desc);
}

const DEMO_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>导入演示</title>
<style>
html,body{margin:0;height:100%;background:#0b0d10;color:#f4f6ee;font-family:Arial,"Microsoft YaHei",sans-serif}
.deck{width:100vw;height:100vh;overflow:hidden}
.deck>.slide{position:absolute;inset:0;box-sizing:border-box;padding:64px 88px;display:flex;flex-direction:column;justify-content:center;background:#0e1116}
.deck>.slide::before{content:"";position:absolute;left:0;top:0;width:16px;height:100%;background:#e7ff3f}
body.deck-dark .slide h1{font-size:78px;line-height:1.04;margin:0;color:#e7ff3f;font-weight:900}
.deck>.slide h2{font-size:54px;margin:0 0 18px;color:#f4f6ee}
.deck>.slide p{font-size:23px;margin:12px 0 0;color:#9aa4b2}
.kicker{font-size:14px;letter-spacing:.24em;color:#7ee787;font-weight:700}
.page-two{background:#131a2a !important}
.big{font-size:148px;font-weight:900;color:#7ee787;line-height:1}
.badge{display:inline-block;padding:8px 16px;border-radius:999px;background:#e7ff3f;color:#0a0a0b;font-weight:800;font-size:16px;width:max-content}
.local{color:#ff7b5c;font-weight:800}
.card{position:relative;margin-top:30px;padding:24px;border:1px solid #2b3445;border-radius:14px;background:#131a25;width:540px}
.card p{margin:0;color:#c9b8ff;font-size:22px}
</style></head>
<body class="deck-dark"><div class="deck" id="deck">
<div class="slide" data-title="开场封面"><div class="kicker">IMPORTED HTML · 01</div><h1 id="hero">导入的 HTML 封面</h1><p>按页切分 · 保留原样式 · 继续编辑</p><img src="assets/pixel.svg" alt="" style="width:78px;height:78px;position:absolute;right:80px;top:64px"></div>
<div class="slide page-two" data-title="第二页 · 数据"><style>.page-two .local{color:#ff7b5c}</style><h2>第二页 · 数据看板</h2><div class="big">42%</div><p>每一页都能双击改字、拖动、改属性</p><span class="badge local">页面级样式</span></div>
<div class="slide" data-title="第三页 · 卡片"><h2>第三页 · 卡片</h2><div class="card"><p id="nested">卡片里的文字，也能直接拖</p></div></div>
<div class="slide" data-title="第四页 · 结束"><h2>第四页 · 结束</h2><p>导出后仍然保持原貌</p></div>
</div></body></html>`;

const PIXEL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="14" fill="#e7ff3f"/><circle cx="32" cy="32" r="16" fill="#0a0a0b"/></svg>`;

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file });
  console.log('[capture]', name);
}

async function main() {
  await fs.mkdir(OUT, { recursive: true });
  await fs.mkdir(path.join(FIX, 'assets'), { recursive: true });
  await fs.writeFile(path.join(FIX, 'demo-deck.html'), DEMO_HTML, 'utf8');
  await fs.writeFile(path.join(FIX, 'assets', 'pixel.svg'), PIXEL_SVG, 'utf8');

  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'powerhtml-video-'));
  const handle = await startServer({ port: PORT, dataDir, staticDir: path.join(PHTML_ROOT, 'dist'), silent: true });
  const browser = await chromium.launch({ executablePath: BROWSER, headless: true, args: ['--disable-gpu', '--no-first-run'] });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.app-shell', { timeout: 15000 });
    await waitFor(async () => (await page.locator('.rail-item').count()) === 9, '示例项目 9 页', 15000);
    await waitFor(async () => page.evaluate(() => (document.querySelector('.canvas-host')?.shadowRoot?.textContent || '').includes('把每一页')), '画布渲染封面');
    await sleep(1200);

    // 1. 编辑器干净全貌
    await shot(page, 'editor.png');

    // 2. 选中标题：选择框 + 迷你工具条 + 属性面板
    const titleBox = await page.evaluate(() => {
      const sr = document.querySelector('.canvas-host').shadowRoot;
      const els = [...sr.querySelectorAll('[data-pid]')];
      const el = els.find((e) => (e.textContent || '').includes('把每一页') && e.children.length <= 2) || els.find((e) => (e.textContent || '').includes('把每一页'));
      if (!el) return null;
      const pid = el.getAttribute('data-pid');
      const r = el.getBoundingClientRect();
      return { pid, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (titleBox) {
      await page.mouse.click(titleBox.x, titleBox.y);
      await page.waitForSelector('.sel-box', { timeout: 4000 });
      await sleep(600);
      await shot(page, 'editor-selected.png');
    }

    // 3. 动画面板
    await page.locator('.right-tab', { hasText: '动画' }).click();
    await waitFor(async () => (await page.locator('.anim-card').count()) >= 3, '动画列表', 5000);
    await sleep(600);
    await shot(page, 'animation.png');

    // 4. 代码面板
    await page.locator('.right-tab', { hasText: '代码' }).click();
    await page.waitForSelector('.cm-editor', { timeout: 5000 });
    await sleep(700);
    await shot(page, 'code.png');

    // 5. 主题弹窗
    await page.locator('.right-tab', { hasText: '属性' }).click();
    await page.keyboard.press('Escape');
    await sleep(200);
    await page.locator('.top-btn', { hasText: '主题' }).click();
    await page.waitForSelector('.theme-card', { timeout: 5000 });
    await sleep(500);
    await shot(page, 'theme.png');
    await page.locator('.modal-head .icon-btn').first().click();
    await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 5000 });
    await sleep(500);

    // 6. AI 离线模板引擎：真实输入并等待回复
    const ta = page.locator('.ai-composer textarea');
    const before = await page.locator('.msg.assistant').count();
    await ta.fill('新增一页流程页');
    await ta.press('Enter');
    await waitFor(async () => (await page.locator('.msg.assistant').count()) > before, 'AI 回复出现', 12000);
    await waitFor(async () => !(await page.locator('.msg.assistant').last().innerText()).includes('正在'), 'AI 回复完成', 12000).catch(() => {});
    await sleep(3600);
    await shot(page, 'ai.png');

    // 7. 导出弹窗
    await page.locator('.top-btn', { hasText: '导出 HTML' }).click();
    await page.waitForSelector('.export-summary', { timeout: 5000 });
    await sleep(500);
    await shot(page, 'export.png');
    await page.locator('.modal-head .icon-btn').first().click();
    await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 5000 });
    await sleep(400);

    // 8. 编辑器内演示（第 2 页）
    await page.locator('.top-btn.primary', { hasText: '演示' }).click();
    const frame = await waitFor(() => page.frames().find((f) => f !== page.mainFrame()), '演示 iframe', 6000);
    await frame.waitForSelector('.ph-slide-host', { timeout: 6000 });
    await frame.evaluate(() => window.__phtml?.show?.(1));
    await sleep(500);
    // 跳过本页剩余入场动画，展示完整页面
    await frame.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true })));
    await sleep(1000);
    await shot(page, 'present.png');
    await page.locator('.present-exit-btn', { hasText: '退出演示' }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await sleep(700);
    // 如果仍在演示中，再按 Esc
    if (await page.locator('.present-exit-btn').count()) {
      await page.locator('.present-exit-btn').first().click();
      await sleep(500);
    }

    // 9. HTML 导入弹窗 + 导入后的编辑器
    await page.locator('.top-btn', { hasText: '导入 HTML' }).click();
    await page.waitForSelector('.html-import-modal', { timeout: 5000 });
    const fileInputs = page.locator('.html-import-modal input[type=file]');
    await fileInputs.first().setInputFiles(path.join(FIX, 'demo-deck.html'));
    await waitFor(async () => (await page.locator('.html-import-page').count()) === 4, '导入分页 4 页', 8000);
    await fileInputs.nth(1).setInputFiles(path.join(FIX, 'assets', 'pixel.svg'));
    await waitFor(async () => (await page.locator('.html-import-summary').innerText()).includes('已内联'), '素材内联', 6000);
    await sleep(700);
    await shot(page, 'import-modal.png');
    await page.locator('#html-import-name').fill('HTML 导入演示');
    await page.locator('.html-import-modal .modal-foot .tool-btn.primary').click();
    await page.waitForSelector('.html-import-modal', { state: 'detached', timeout: 12000 });
    await waitFor(async () => (await page.locator('.rail-item').count()) === 4, '导入项目 4 页', 10000);
    await waitFor(async () => page.evaluate(() => (document.querySelector('.canvas-host')?.shadowRoot?.textContent || '').includes('导入的 HTML 封面')), '导入封面渲染', 8000);
    await sleep(4200);
    await shot(page, 'imported.png');
    await page.locator('.rail-item').nth(1).click();
    await sleep(900);
    await shot(page, 'imported-page2.png');

    if (errors.length) console.warn('[capture] 页面错误：', errors.slice(0, 5));
    console.log('[capture] done ->', OUT);
  } finally {
    await browser.close().catch(() => {});
    handle.server.closeAllConnections?.();
    await new Promise((r) => handle.server.close(r)).catch(() => {});
    await fs.rm(dataDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((e) => { console.error(e); process.exit(1); });