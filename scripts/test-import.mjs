#!/usr/bin/env node
/**
 * Power HTML · HTML 导入与按页切分 端到端测试
 *
 * 前置：npm run build
 * 运行：npm run test:import
 *
 * 覆盖：
 *   1. 打开导入弹窗，上传 .slide 结构 HTML + 本地素材，实时预览与样式还原（含 100vw/100vh 换算、局部 <style>、data URL 图片、脚本移除）
 *   2. 页面切换预览、自定义 CSS 选择器切分、无匹配与语法错误提示
 *   3. 新建导入项目，验证 raw 原貌渲染、可编辑 data-pid 标注、无脚本执行
 *   4. 导入后继续编辑：双击改字、撤销、卡片内嵌套元素拖动 + 撤销
 *   5. 追加导入 section 结构并撤销；reveal.js 纵向分页、<hr> 分页、自定义选择器识别
 *   6. 导出独立 HTML 并离线打开，验证导入页样式与资源保留、零外部请求
 *   7. 刷新后数据持久化（raw / html / importMeta）
 *   8. 运行期无页面报错
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startServer } from '../server/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ARTIFACTS = path.join(ROOT, 'test-artifacts');
const FIXTURES = path.join(ARTIFACTS, 'import-fixtures');
const DIST = path.join(ROOT, 'dist');
const SERVER_PORT = Number(process.env.E2E_IMPORT_PORT || 4323);
const BASE = `http://127.0.0.1:${SERVER_PORT}`;

const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findBrowser() {
  for (const p of BROWSER_CANDIDATES) {
    if (fsSync.existsSync(p)) return p;
  }
  throw new Error('未找到可用的 Chromium 内核浏览器，请设置环境变量 BROWSER_PATH');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, desc, timeout = 9000, interval = 120) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) { lastErr = e; }
    await sleep(interval);
  }
  throw new Error(`等待超时：${desc}${lastErr ? `（${lastErr.message}）` : ''}`);
}

async function apiJson(pathname, options = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`API ${pathname} → HTTP ${res.status}: ${text.slice(0, 200)}`);
  return data;
}

// ============================================================
// 测试夹具（自包含 HTML，不依赖网络）
// ============================================================
const FIXTURES_FILES = {
  'demo-deck.html': `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>导入测试演示</title>
<style>
html, body { margin:0; padding:0; height:100%; background:#0d1117; color:#f0f6fc; font-family:Arial, "Microsoft YaHei", sans-serif; }
.deck { position:relative; width:100vw; height:100vh; overflow:hidden; }
.deck > .slide { position:absolute; inset:0; box-sizing:border-box; padding:64px 88px; display:flex; flex-direction:column; justify-content:center; background:#101820; }
.deck > .slide::before { content:""; position:absolute; left:0; top:0; width:18px; height:100%; background:#ffd166; }
body.dark-deck .slide h1 { font-size:76px; line-height:1.05; margin:0; color:#ffd166; font-weight:800; }
.deck > .slide h2 { font-size:52px; margin:0 0 18px; color:#e6edf3; }
.deck > .slide p { font-size:22px; margin:12px 0 0; color:#9fb0c3; }
.kicker { font-size:14px; letter-spacing:.22em; color:#7ee787; font-weight:700; }
.page-two { background:#1c2541 !important; }
.big-number { font-size:150px; font-weight:900; color:#7ee787; line-height:1; }
.card { position:relative; margin-top:28px; padding:20px; border:1px solid #334; border-radius:12px; background:#151b26; width:460px; }
.card .nested-text { font-size:20px; margin:0; color:#d2a8ff; }
.badge { display:inline-block; padding:6px 14px; border-radius:999px; background:#238636; color:#fff; font-size:14px; }
</style>
</head>
<body class="dark-deck">
<script>window.__importedScriptRan = true; document.title = 'HACKED';</script>
<div class="deck" id="deck">
  <div class="slide cover" data-title="开场封面">
    <div class="kicker">IMPORT TEST · 01</div>
    <h1 id="hero-title">导入的 HTML 封面</h1>
    <p class="lead">按页切分并继续编辑</p>
    <img id="local-img" src="assets/pixel.svg" alt="本地图" style="width:64px;height:64px;position:absolute;right:70px;top:64px;">
  </div>
  <div class="slide page-two" data-title="第二页 · 数据">
    <style>.page-two .local-badge{color:rgb(255, 0, 128);font-weight:700;}</style>
    <h2>第二页 · 数据</h2>
    <div class="big-number">42%</div>
    <p>可继续编辑的说明文字</p>
    <span class="badge local-badge" id="local-badge">局部样式</span>
  </div>
  <div class="slide" data-title="第三页 · 卡片">
    <h2>第三页 · 卡片</h2>
    <div class="card"><p class="nested-text" id="nested-text">卡片内文字</p></div>
  </div>
  <div class="slide" data-title="第四页 · 结束">
    <h2>第四页 · 结束</h2>
    <p class="lead">Thanks for watching</p>
  </div>
</div>
</body>
</html>`,
  'pixel.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="14" fill="#e7ff3f"/><circle cx="32" cy="32" r="16" fill="#0a0a0b"/></svg>`,
  'section-deck.html': `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>Section Deck</title>
<style>
html, body { margin:0; height:100%; background:#fff; color:#111; font-family:Arial, sans-serif; }
.wrap { width:100%; height:100%; }
section.chapter { width:100vw; height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:40px; box-sizing:border-box; }
section.chapter h2 { font-size:64px; color:#0b4f6c; margin:0 0 16px; }
section.chapter p { font-size:24px; color:#555; }
</style></head>
<body><div class="wrap">
<section class="chapter" data-title="章节一"><h2>章节一 · 起点</h2><p>段落内容 A</p></section>
<section class="chapter" data-title="章节二"><h2>章节二 · 方法</h2><p>段落内容 B</p></section>
<section class="chapter" data-title="章节三"><h2>章节三 · 结论</h2><p>段落内容 C</p></section>
</div></body></html>`,
  'reveal-deck.html': `<!doctype html>
<html><head><meta charset="utf-8"><title>Reveal Deck</title>
<style>
.reveal { position:relative; width:100vw; height:100vh; overflow:hidden; background:#222; color:#fff; font-family:Arial, sans-serif; }
.reveal .slides { position:relative; width:100%; height:100%; }
.reveal .slides > section { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:72px; }
.reveal .slides > section h2 { margin:0; color:#e7ff3f; }
.reveal .slides > section > section { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; }
</style></head>
<body><div class="reveal"><div class="slides">
<section><h2>R1 · 封面</h2></section>
<section><section><h2>R2A · 竖排一</h2></section><section><h2>R2B · 竖排二</h2></section></section>
<section><h2>R3 · 结尾</h2></section>
</div></div></body></html>`,
  'hr-deck.html': `<!doctype html>
<html><head><meta charset="utf-8"><title>HR Deck</title>
<style>
body { margin:0; font-family:Arial, sans-serif; background:#fafafa; color:#222; }
.wrap { width:100vw; height:100vh; padding:60px; box-sizing:border-box; }
h1 { font-size:56px; margin:0 0 12px; color:#c1121f; }
p { font-size:22px; }
hr { border:0; border-top:3px solid #c1121f; margin:24px 0; }
</style></head>
<body><div class="wrap">
<h1>H1 第一段</h1><p>正文一</p><hr>
<h1>H1 第二段</h1><p>正文二</p><hr>
<h1>H1 第三段</h1><p>正文三</p>
</div></body></html>`,
  'custom-deck.html': `<!doctype html>
<html><head><meta charset="utf-8"><title>Custom Deck</title>
<style>
body { margin:0; font-family:Arial, sans-serif; }
.panel { width:1280px; height:720px; padding:60px; box-sizing:border-box; background:#fff8e7; }
.panel h1 { font-size:60px; color:#9a3412; }
.decoy { display:none; }
</style></head>
<body><div class="stage">
<div class="panel" data-title="面板 A"><h1>自定义面板 A</h1></div>
<div class="decoy"><h1>干扰项</h1></div>
<div class="panel" data-title="面板 B"><h1>自定义面板 B</h1></div>
</div></body></html>`,
};

async function ensureFixtures() {
  await fs.mkdir(path.join(FIXTURES, 'assets'), { recursive: true });
  for (const [name, content] of Object.entries(FIXTURES_FILES)) {
    const target = name === 'pixel.svg'
      ? path.join(FIXTURES, 'assets', name)
      : path.join(FIXTURES, name);
    await fs.writeFile(target, content, 'utf8');
  }
}

async function main() {
  if (!fsSync.existsSync(path.join(DIST, 'index.html'))) throw new Error('未找到 dist/index.html，请先执行 npm run build');
  await fs.mkdir(ARTIFACTS, { recursive: true });
  await ensureFixtures();
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'powerhtml-import-'));
  let serverHandle = null;
  let browser = null;
  const results = [];
  const pageErrors = [];
  const consoleErrors = [];
  const steps = [];
  const step = (name, fn) => steps.push({ name, fn });
  const fx = (name) => path.join(FIXTURES, name);

  try {
    serverHandle = await startServer({ port: SERVER_PORT, dataDir, staticDir: DIST, silent: true });
    const executablePath = findBrowser();
    console.log(`[import-e2e] 浏览器：${executablePath}`);
    console.log(`[import-e2e] 服务：${BASE} · 数据：${dataDir}`);
    browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-gpu', '--no-first-run'] });
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[console] ${m.text()}`); });

    const shot = async (name) => page.screenshot({ path: path.join(ARTIFACTS, name) });
    const canvasEval = (fn, arg) => page.evaluate(({ src, a }) => {
      const sr = document.querySelector('.canvas-host')?.shadowRoot;
      if (!sr) return null;
      // eslint-disable-next-line no-new-func
      return new Function('sr', 'arg', `return (${src})(sr, arg);`)(sr, a);
    }, { src: fn.toString(), a: arg });
    const canvasText = () => canvasEval((sr) => sr.textContent || '');
    const waitCanvas = (text, timeout = 9000) => waitFor(async () => (await canvasText()).includes(text), `画布出现「${text}」`, timeout);
    const waitCanvasGone = (text, timeout = 9000) => waitFor(async () => !(await canvasText()).includes(text), `画布移除「${text}」`, timeout);
    const railCount = () => page.locator('.rail-item').count();
    const modalTitle = () => page.locator('.modal-head h2').first().textContent().catch(() => '');
    const closeModal = async () => {
      await page.locator('.modal-head .icon-btn').first().click();
      await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 5000 });
    };
    const openImport = async () => {
      await page.locator('.topbar-right .top-btn', { hasText: '导入 HTML' }).click();
      await page.waitForSelector('.html-import-modal', { timeout: 5000 });
    };
    const uploadHtml = async (file) => {
      await page.locator('.html-import-modal input[type=file]').first().setInputFiles(fx(file));
    };
    const listCount = () => page.locator('.html-import-page').count();
    const waitListCount = (n, timeout = 9000) => waitFor(async () => (await listCount()) === n, `分页列表 ${n} 页`, timeout, 80);
    const previewFrame = () => page.frameLocator('.html-import-preview iframe');
    const waitPreviewText = (text, timeout = 9000) => waitFor(async () => {
      try { return (await previewFrame().locator('body').innerText()).includes(text); } catch { return false; }
    }, `预览出现「${text}」`, timeout, 100);
    const getCanvasPidRect = async (selector) => canvasEval((sr, sel) => {
      const el = sr.querySelector(sel);
      if (!el) return null;
      const pid = el.getAttribute('data-pid');
      if (!pid) return { pid: '', rect: null };
      const r = el.getBoundingClientRect();
      return { pid, rect: { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } };
    }, selector);
    const getPidRect = (pid) => canvasEval((sr, p) => {
      const el = sr.querySelector(`[data-pid="${p}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
    }, pid);

    step('1. 打开导入弹窗，加载 .slide 结构 HTML + 本地素材并实时预览', async () => {
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.app-shell', { timeout: 15000 });
      await waitFor(async () => (await railCount()) === 9, '示例项目 9 页', 12000);
      await openImport();
      assert.equal((await modalTitle()).trim(), '导入 HTML 并分页编辑');
      await uploadHtml('demo-deck.html');
      await waitListCount(4);
      const summary = await page.locator('.html-import-summary').innerText();
      assert.ok(summary.includes('识别到 4 页'), summary);
      assert.ok(summary.includes('幻灯片容器'), summary);
      assert.ok(summary.includes('已移除 1 个脚本'), summary);
      // 素材：内联相对路径 assets/pixel.svg
      const assetInput = page.locator('.html-import-modal input[type=file]').nth(1);
      await assetInput.setInputFiles(fx('assets/pixel.svg'));
      await waitFor(async () => (await page.locator('.html-import-summary').innerText()).includes('已内联 1 个资源'), '素材内联完成', 6000);
      const summary2 = await page.locator('.html-import-summary').innerText();
      assert.ok(!summary2.includes('未找到资源'), summary2);
      assert.equal(await page.locator('.html-import-page-title').first().innerText(), '开场封面');
      await waitPreviewText('导入的 HTML 封面');
      const previewInfo = await previewFrame().locator('#hero-title').evaluate((el) => {
        const cs = getComputedStyle(el);
        const img = document.querySelector('#local-img');
        const deck = document.querySelector('.deck');
        const slide = document.querySelector('.slide');
        return {
          color: cs.color, fontSize: cs.fontSize,
          imgSrc: img?.getAttribute('src') || '',
          deckW: deck?.offsetWidth, deckH: deck?.offsetHeight,
          pseudo: getComputedStyle(slide, '::before').content,
          scripts: document.querySelectorAll('script').length,
        };
      });
      assert.equal(previewInfo.color, 'rgb(255, 209, 102)');
      assert.ok(previewInfo.imgSrc.startsWith('data:image/svg+xml'), previewInfo.imgSrc.slice(0, 40));
      assert.equal(previewInfo.deckW, 1280, '100vw 应换算为 1280px');
      assert.equal(previewInfo.deckH, 720, '100vh 应换算为 720px');
      assert.notEqual(previewInfo.pseudo, 'none', '原始 ::before 装饰应保留');
      assert.equal(previewInfo.scripts, 0, '预览中不应有脚本');
    });

    step('2. 分页切换预览、局部样式与自定义选择器（含错误提示）', async () => {
      await page.locator('.html-import-page').nth(1).click();
      await waitPreviewText('第二页 · 数据');
      await page.locator('.html-import-page').nth(1).waitFor();
      const p2 = await previewFrame().locator('#local-badge').evaluate((el) => ({
        color: getComputedStyle(el).color,
        bg: getComputedStyle(el.closest('.slide')).backgroundColor,
      }));
      assert.equal(p2.color, 'rgb(255, 0, 128)', '页面级 <style> 应生效');
      assert.equal(p2.bg, 'rgb(28, 37, 65)', '原 .page-two 背景应保留');
      await page.locator('.html-import-page').nth(3).click();
      await waitPreviewText('第四页 · 结束');

      const sel = page.locator('#html-import-selector');
      await sel.fill('.no-such-class');
      await page.waitForSelector('.html-import-wrap .export-status.err', { timeout: 5000 });
      assert.ok((await page.locator('.html-import-wrap .export-status.err').innerText()).includes('没有匹配'));
      await sel.fill('#deck > .slide.page-two');
      await waitListCount(1);
      assert.ok((await page.locator('.html-import-summary').innerText()).includes('识别到 1 页'));
      await waitPreviewText('第二页 · 数据');
      await sel.fill('##bad[');
      await page.waitForSelector('.html-import-wrap .export-status.err', { timeout: 5000 });
      assert.ok((await page.locator('.html-import-wrap .export-status.err').innerText()).includes('语法有误'));
      await page.locator('.html-import-selector-row .tool-btn', { hasText: '自动识别' }).click();
      await waitListCount(4);
      await page.locator('.html-import-page').nth(0).click();
      await waitPreviewText('导入的 HTML 封面');
      await page.waitForTimeout(500);
      await shot('20-import-html.png');
    });

    step('3. 导入为新项目并验证原貌渲染', async () => {
      await page.locator('#html-import-name').fill('HTML 导入 · E2E');
      await page.locator('.html-import-modal .modal-foot .tool-btn.primary', { hasText: '导入并创建项目' }).click();
      await page.waitForSelector('.html-import-modal', { state: 'detached', timeout: 12000 });
      await waitFor(async () => (await railCount()) === 4, '导入项目 4 页', 10000);
      await waitCanvas('导入的 HTML 封面');
      assert.equal(await page.locator('.project-name-input').inputValue(), 'HTML 导入 · E2E');
      assert.equal((await page.locator('.rail-kind').first().innerText()).trim(), 'HTML 导入');
      const info = await canvasEval((sr) => {
        const stage = sr.querySelector('.phtml-stage');
        const root = sr.querySelector('.phtml-import-root');
        const deck = sr.querySelector('.deck');
        const slide = sr.querySelector('.slide');
        const title = sr.querySelector('#hero-title');
        const img = sr.querySelector('#local-img');
        const importedStyle = sr.querySelector('style[data-phtml-imported]');
        return {
          theme: stage?.getAttribute('data-theme'),
          rootW: root?.offsetWidth, rootH: root?.offsetHeight,
          deckW: deck?.offsetWidth, deckH: deck?.offsetHeight,
          titleColor: title ? getComputedStyle(title).color : '',
          titleFont: title ? getComputedStyle(title).fontSize : '',
          pseudo: slide ? getComputedStyle(slide, '::before').content : '',
          imgSrc: img?.getAttribute('src') || '',
          pids: sr.querySelectorAll('[data-pid]').length,
          scripts: sr.querySelectorAll('script').length,
          styleText: importedStyle?.textContent || '',
          bodyClassCarried: root?.classList.contains('dark-deck'),
        };
      });
      assert.equal(info.theme, 'raw');
      assert.equal(info.rootW, 1280);
      assert.equal(info.rootH, 720);
      assert.equal(info.deckW, 1280);
      assert.equal(info.deckH, 720);
      assert.equal(info.titleColor, 'rgb(255, 209, 102)');
      assert.equal(info.titleFont, '76px');
      assert.notEqual(info.pseudo, 'none');
      assert.ok(info.imgSrc.startsWith('data:image/svg+xml'));
      assert.ok(info.pids > 3, `应自动标注 data-pid，实际 ${info.pids}`);
      assert.equal(info.scripts, 0);
      assert.ok(!/100vw|100vh/.test(info.styleText), 'CSS 中不应残留视口单位');
      assert.equal(info.bodyClassCarried, true);
      assert.equal(await page.evaluate(() => window.__importedScriptRan), undefined, '原网页脚本不应执行');
      await page.waitForTimeout(400);
      await shot('21-imported-editor.png');
    });

    step('4. 导入后继续编辑：双击改字、撤销；卡片内嵌套元素拖动 + 撤销', async () => {
      const titleInfo = await getCanvasPidRect('#hero-title');
      assert.ok(titleInfo?.pid, '标题应有 data-pid');
      const r = titleInfo.rect;
      await page.mouse.dblclick(r.cx, r.cy);
      await waitFor(() => canvasEval((sr) => Boolean(sr.querySelector('[contenteditable="true"]'))), '进入行内编辑', 5000, 60);
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText('导入后改字成功');
      await page.keyboard.press('Control+Enter');
      await waitCanvas('导入后改字成功');
      await waitCanvasGone('导入的 HTML 封面');
      await page.keyboard.press('Control+z');
      await waitCanvas('导入的 HTML 封面');
      await waitCanvasGone('导入后改字成功');

      // 第三页：卡片 position:relative 内文字拖动，验证绝对定位相对最近定位祖先换算正确
      await page.locator('.rail-item').nth(2).click();
      await waitCanvas('卡片内文字');
      const nested = await getCanvasPidRect('#nested-text');
      assert.ok(nested?.pid, '嵌套文字应有 data-pid');
      const before = nested.rect;
      await page.mouse.click(before.cx, before.cy);
      await page.waitForSelector('.sel-box.single', { timeout: 4000 });
      assert.equal((await page.locator('.sel-tag').innerText()).trim(), nested.pid);
      await page.mouse.move(before.cx, before.cy);
      await page.mouse.down();
      await page.mouse.move(before.cx + 20, before.cy + 12, { steps: 5 });
      await page.mouse.move(before.cx + 40, before.cy + 24, { steps: 5 });
      await page.mouse.up();
      await waitFor(async () => {
        const cur = await getPidRect(nested.pid);
        return cur && Math.abs(cur.x - before.x) > 12 && Math.abs(cur.y - before.y) > 8;
      }, '卡片内文字被拖动', 4000);
      const moved = await getPidRect(nested.pid);
      assert.ok(Math.abs((moved.x - before.x) - (moved.y - before.y) * (40 / 24)) < 30, '拖动方向应与鼠标一致');
      await page.keyboard.press('Control+z');
      await waitFor(async () => {
        const cur = await getPidRect(nested.pid);
        return cur && Math.abs(cur.x - before.x) < 3 && Math.abs(cur.y - before.y) < 3;
      }, '撤销后卡片内文字回到原位', 5000);
      await page.keyboard.press('Escape');

      // 第二页局部样式在画布中仍然生效
      await page.locator('.rail-item').nth(1).click();
      await waitCanvas('第二页 · 数据');
      const badgeColor = await canvasEval((sr) => {
        const el = sr.querySelector('#local-badge');
        return el ? getComputedStyle(el).color : '';
      });
      assert.equal(badgeColor, 'rgb(255, 0, 128)');
      await page.locator('.rail-item').nth(0).click();
      await waitCanvas('导入的 HTML 封面');
    });

    step('5. 追加导入 section 结构并撤销；其他 HTML 分页结构识别', async () => {
      await page.locator('.topbar .icon-btn[title="项目中心 / 切换项目"]').click();
      await page.waitForSelector('.hub-new', { timeout: 5000 });
      await page.locator('.hub-new-actions .tool-btn', { hasText: '导入 HTML 文件' }).click();
      await page.waitForSelector('.html-import-modal', { timeout: 5000 });
      await uploadHtml('section-deck.html');
      await waitListCount(3);
      const s1 = await page.locator('.html-import-summary').innerText();
      assert.ok(s1.includes('<section> 分页'), s1);
      await page.locator('.html-import-options .seg-tabs button', { hasText: '追加到当前项目' }).click();
      await page.locator('.html-import-modal .modal-foot .tool-btn.primary', { hasText: '追加 3 页到当前项目' }).click();
      await page.waitForSelector('.html-import-modal', { state: 'detached', timeout: 12000 });
      await waitFor(async () => (await railCount()) === 7, '追加后 7 页', 8000);
      await waitCanvas('章节一 · 起点');
      const secInfo = await canvasEval((sr) => {
        const sec = sr.querySelector('section.chapter');
        const h2 = sec?.querySelector('h2');
        return {
          w: sec?.offsetWidth, h: sec?.offsetHeight,
          color: h2 ? getComputedStyle(h2).color : '',
          hasSectionRoot: Boolean(sr.querySelector('.phtml-import-root')),
        };
      });
      assert.equal(secInfo.w, 1280);
      assert.equal(secInfo.h, 720);
      assert.equal(secInfo.color, 'rgb(11, 79, 108)');
      assert.equal(secInfo.hasSectionRoot, true);
      // 撤销追加
      await page.keyboard.press('Control+z');
      await waitFor(async () => (await railCount()) === 4, '撤销追加恢复 4 页', 6000);
      await page.locator('.rail-item').first().click();
      await waitCanvas('导入的 HTML 封面');

      // 连续识别其他结构
      await openImport();
      await uploadHtml('reveal-deck.html');
      await waitListCount(4);
      const s2 = await page.locator('.html-import-summary').innerText();
      assert.ok(s2.includes('reveal.js'), s2);
      const revealTitles = await page.locator('.html-import-page-title').allInnerTexts();
      assert.deepEqual(revealTitles, ['R1 · 封面', 'R2A · 竖排一', 'R2B · 竖排二', 'R3 · 结尾']);
      await waitPreviewText('R1 · 封面');

      await uploadHtml('hr-deck.html');
      await waitListCount(3);
      const s3 = await page.locator('.html-import-summary').innerText();
      assert.ok(s3.includes('<hr> 分隔线'), s3);
      await page.locator('.html-import-page').nth(1).click();
      await waitPreviewText('H1 第二段');
      const hrColor = await previewFrame().locator('h1').evaluate((el) => getComputedStyle(el).color);
      assert.equal(hrColor, 'rgb(193, 18, 31)', '每页应保留外层 .wrap 样式');
      assert.equal(await page.locator('.html-import-page-title').count(), 3);

      await uploadHtml('custom-deck.html');
      await waitListCount(1);
      const s4 = await page.locator('.html-import-summary').innerText();
      assert.ok(s4.includes('整页导入'), s4);
      await page.locator('#html-import-selector').fill('.panel');
      await waitListCount(2);
      const customTitles = await page.locator('.html-import-page-title').allInnerTexts();
      assert.deepEqual(customTitles, ['面板 A', '面板 B']);
      assert.ok((await page.locator('.html-import-summary').innerText()).includes('自定义选择器'));
      await waitPreviewText('自定义面板 A');
      await closeModal();
    });

    step('6. 导出独立 HTML 并离线打开，验证导入页原貌与零外链', async () => {
      await page.locator('.top-btn', { hasText: '导出 HTML' }).click();
      await page.waitForSelector('.export-summary', { timeout: 5000 });
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('.modal-foot .tool-btn.primary', { hasText: '下载 HTML' }).click(),
      ]);
      const outFile = path.join(ARTIFACTS, 'import-export.html');
      await download.saveAs(outFile);
      const html = await fs.readFile(outFile, 'utf8');
      assert.ok(html.includes('导入的 HTML 封面'));
      assert.ok(html.includes('phtml-import-root'));
      assert.ok(html.includes('"raw":true'), '导出数据应包含 raw 标记');
      assert.ok(html.includes('rawThemeCss'), '导出数据应包含 raw 主题样式');
      assert.ok(!/<script[^>]+\ssrc=/i.test(html), '导出不应含外链脚本');
      assert.ok(!/<link[^>]+rel=["']stylesheet/i.test(html), '本夹具不应含外链样式');
      await closeModal();

      const p2 = await context.newPage();
      const p2Errors = [];
      const p2Requests = [];
      p2.on('pageerror', (e) => p2Errors.push(e.message));
      p2.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) p2Requests.push(r.url()); });
      const fileUrl = 'file:///' + outFile.replace(/\\/g, '/');
      await p2.goto(fileUrl, { waitUntil: 'load' });
      await p2.waitForFunction(() => window.__phtml && window.__phtml.total === 4, null, { timeout: 8000 });
      await p2.evaluate(() => window.__phtml.show(1));
      await p2.waitForFunction(() => window.__phtml.index === 1, null, { timeout: 4000 });
      await p2.waitForTimeout(400);
      const activeInfo = await p2.evaluate(() => {
        const hosts = [...document.querySelectorAll('.ph-slide-host')];
        for (const h of hosts) {
          const sr = h.shadowRoot;
          if (sr && (sr.textContent || '').includes('第二页 · 数据')) {
            const stage = sr.querySelector('.phtml-stage');
            const badge = sr.querySelector('#local-badge');
            const deck = sr.querySelector('.deck');
            return {
              theme: stage?.getAttribute('data-theme'),
              badgeColor: badge ? getComputedStyle(badge).color : '',
              deckW: deck?.offsetWidth,
              visible: h.classList.contains('active') || getComputedStyle(h).visibility !== 'hidden',
            };
          }
        }
        return null;
      });
      assert.ok(activeInfo, '离线 HTML 应渲染第二页');
      assert.equal(activeInfo.theme, 'raw');
      assert.equal(activeInfo.badgeColor, 'rgb(255, 0, 128)');
      assert.equal(activeInfo.deckW, 1280);
      await p2.screenshot({ path: path.join(ARTIFACTS, '22-import-export.png') });
      assert.equal(p2Requests.length, 0, `离线导出不应发出外部请求：${p2Requests.join(', ')}`);
      assert.equal(p2Errors.length, 0, `离线导出运行时报错：${p2Errors.join('; ')}`);
      await p2.close();
    });

    step('7. 刷新后数据持久化（raw / 原貌 HTML / importMeta）', async () => {
      const list = (await apiJson('/api/projects')).projects;
      const target = list.find((p) => p.name === 'HTML 导入 · E2E');
      assert.ok(target, '应存在导入项目');
      const full = (await apiJson(`/api/projects/${target.id}`)).project;
      assert.equal(full.slides.length, 4);
      assert.ok(full.slides.every((s) => s.raw === true && s.kind === 'imported'));
      assert.ok(full.slides.every((s) => s.html.includes('phtml-import-root') && s.html.includes('data-pid')));
      assert.ok(full.slides[0].html.includes('data:image/svg+xml'), '内联图片应写入持久化数据');
      assert.ok(!full.slides[0].html.includes('<script'), '持久化数据不应含脚本');
      assert.ok(full.importMeta?.last?.fileName === 'demo-deck.html', 'importMeta 应保存来源信息');
      assert.equal(full.importMeta.last.pageCount, 4);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.app-shell', { timeout: 15000 });
      // 刷新后默认打开最近更新的导入项目
      await waitFor(async () => (await page.locator('.project-name-input').inputValue()) === 'HTML 导入 · E2E', '刷新后打开导入项目', 10000);
      await waitFor(async () => (await railCount()) === 4, '刷新后 4 页', 8000);
      await waitCanvas('导入的 HTML 封面');
    });

    step('8. 运行时无页面报错', async () => {
      assert.equal(pageErrors.length, 0, `页面异常：\n${pageErrors.join('\n')}`);
      const realErrors = consoleErrors.filter((l) => !/favicon|ERR_ABORTED|net::ERR_FILE_NOT_FOUND/i.test(l));
      assert.equal(realErrors.length, 0, `控制台错误：\n${realErrors.join('\n')}`);
    });

    console.log(`\nPower HTML HTML 导入 E2E · ${steps.length} 个步骤\n`);
    for (const s of steps) {
      const t0 = Date.now();
      try {
        await s.fn();
        const ms = Date.now() - t0;
        results.push({ name: s.name, ok: true, ms });
        console.log(`  ✓ ${s.name} (${ms}ms)`);
      } catch (e) {
        const ms = Date.now() - t0;
        results.push({ name: s.name, ok: false, ms, error: e?.stack || String(e) });
        console.error(`  ✗ ${s.name} (${ms}ms)\n${e?.stack || e}`);
        await shot('FAILED-import.png').catch(() => {});
        try {
          const body = await page.evaluate(() => document.body.innerText.slice(0, 3000));
          await fs.writeFile(path.join(ARTIFACTS, 'FAILED-import-body.txt'), body, 'utf8');
        } catch { /* ignore */ }
        break;
      }
    }
  } finally {
    try { await browser?.close(); } catch { /* ignore */ }
    try {
      if (serverHandle?.server) {
        serverHandle.server.closeAllConnections?.();
        await new Promise((resolve) => serverHandle.server.close(() => resolve()));
      }
    } catch { /* ignore */ }
  }

  const passed = results.filter((r) => r.ok).length;
  await fs.writeFile(path.join(ARTIFACTS, 'import-report.json'), JSON.stringify({
    at: new Date().toISOString(), total: results.length, passed, results, pageErrors, consoleErrors,
  }, null, 2), 'utf8');
  console.log(`\n结果：${passed}/${results.length} 通过${passed === results.length && results.length ? ' ✓' : ''}\n`);
  if (passed !== results.length) process.exit(1);
}

main().catch((e) => {
  console.error('[import-e2e] 运行失败：', e);
  process.exit(1);
});