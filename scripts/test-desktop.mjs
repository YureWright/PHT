#!/usr/bin/env node
/**
 * Power HTML · Windows 桌面版冒烟测试
 * 启动打包后的 Power HTML.exe（开启远程调试端口），通过 CDP 验证：
 *   1. 桌面窗口成功加载本地服务页面
 *   2. preload 暴露 window.powerhtml.isDesktop / appInfo IPC
 *   3. 示例项目 9 页正常渲染、画布 Shadow DOM 正常
 *   4. HTML 导入弹窗可打开、识别本地 HTML 分页并实时预览（不落盘）
 *   5. 运行期无 console/page 报错
 */
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EXE = process.env.POWERHTML_EXE || path.join(ROOT, 'release', 'PowerHTML', 'Power HTML.exe');
const CDP_PORT = Number(process.env.POWERHTML_CDP_PORT || 9333);
const SHOT = path.join(ROOT, 'docs', 'screenshots', '19-desktop.png');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, desc, timeout = 15000, interval = 200) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { const v = await fn(); if (v) return v; } catch { /* retry */ }
    await sleep(interval);
  }
  throw new Error(`等待超时：${desc}`);
}

async function main() {
  if (!fsSync.existsSync(EXE)) throw new Error(`未找到桌面版主程序：${EXE}（请先执行 npm run package:win）`);
  console.log('[desktop] 启动：', EXE);
  // 使用隔离的临时数据目录，既保证每次都是干净的 9 页示例项目，也不污染用户真实 AppData
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'powerhtml-desktop-'));
  const child = spawn(EXE, [`--remote-debugging-port=${CDP_PORT}`], {
    detached: false,
    stdio: 'ignore',
    env: { ...process.env, POWERHTML_DATA_DIR: dataDir },
  });
  let browser = null;
  let ok = false;
  const pageErrors = [];
  const consoleErrors = [];
  try {
    await waitFor(async () => {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      return r.ok;
    }, 'Electron 远程调试端口就绪', 25000, 250);

    browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
    const context = browser.contexts()[0];
    const page = await waitFor(() => context.pages().find((p) => /^http:\/\/127\.0\.0\.1:\d+\//.test(p.url())), '应用主页面', 15000);
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

    await page.waitForSelector('.app-shell', { timeout: 15000 });
    await waitFor(async () => (await page.locator('.rail-item').count()) === 9, '示例项目 9 页缩略图', 15000);
    const canvasText = await page.evaluate(() => {
      const sr = document.querySelector('.canvas-host')?.shadowRoot;
      return sr ? sr.textContent : '';
    });
    if (!canvasText.includes('做成作品')) throw new Error('画布未渲染示例封面');

    const info = await page.evaluate(() => ({
      isDesktop: Boolean(window.powerhtml?.isDesktop),
      hasSaveFile: typeof window.powerhtml?.saveFile === 'function',
      hasOpenTextFile: typeof window.powerhtml?.openTextFile === 'function',
    }));
    if (!info.isDesktop || !info.hasSaveFile || !info.hasOpenTextFile) throw new Error(`preload 接口异常：${JSON.stringify(info)}`);
    const appInfo = await page.evaluate(() => window.powerhtml.appInfo());
    if (!appInfo?.version || !appInfo?.dataDir) throw new Error('appInfo 返回异常');
    const title = await page.title();
    const url = page.url();
    console.log(`[desktop] 页面：${title} · ${url}`);
    console.log(`[desktop] appInfo：v${appInfo.version} · electron ${appInfo.electron} · dataDir=${appInfo.dataDir}`);
    console.log(`[desktop] preload：${JSON.stringify(info)} · rail=9 · canvas=OK`);

    // HTML 导入功能（仅打开弹窗、识别与预览，不写入项目数据）
    const importBtn = page.locator('.topbar-right .top-btn', { hasText: '导入 HTML' });
    if ((await importBtn.count()) !== 1) throw new Error('桌面版顶栏缺少「导入 HTML」按钮');
    await importBtn.click();
    await page.waitForSelector('.html-import-modal', { timeout: 5000 });
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'powerhtml-desktop-import-'));
    const tmpHtml = path.join(tmpDir, 'smoke-deck.html');
    await fs.writeFile(tmpHtml, `<!doctype html><html><head><meta charset="utf-8"><style>.deck>div.slide{width:100vw;height:100vh;background:#101820;color:#ffd166;font:700 64px Arial;display:flex;align-items:center;justify-content:center}</style></head><body><div class="deck"><div class="slide"><h1>桌面导入一</h1></div><div class="slide"><h1>桌面导入二</h1></div></div></body></html>`, 'utf8');
    await page.locator('.html-import-modal input[type=file]').first().setInputFiles(tmpHtml);
    await waitFor(async () => (await page.locator('.html-import-page').count()) === 2, '桌面版导入识别 2 页', 6000, 100);
    await page.frameLocator('.html-import-preview iframe').locator('h1', { hasText: '桌面导入一' }).waitFor({ timeout: 5000 });
    await page.locator('.html-import-modal .modal-foot .tool-btn', { hasText: '取消' }).click();
    await page.waitForSelector('.html-import-modal', { state: 'detached', timeout: 5000 });
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    console.log('[desktop] HTML 导入：弹窗打开、自动分页 2 页、实时预览 OK（未保存）');

    await page.waitForTimeout(600);
    await fs.mkdir(path.dirname(SHOT), { recursive: true });
    await page.screenshot({ path: SHOT });
    console.log('[desktop] 截图：', SHOT);

    if (pageErrors.length) throw new Error(`页面报错：${pageErrors.join(' | ')}`);
    const realConsole = consoleErrors.filter((l) => !/favicon|Autofill/i.test(l));
    if (realConsole.length) throw new Error(`控制台报错：${realConsole.join(' | ')}`);
    ok = true;
  } finally {
    try { await browser?.close(); } catch { /* ignore */ }
    try {
      if (child.pid) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch { /* ignore */ }
    await sleep(500);
    await fs.rm(dataDir, { recursive: true, force: true }).catch(() => {});
  }
  if (!ok) process.exit(1);
  console.log('\n桌面版冒烟测试通过 ✓');
}

main().catch((err) => {
  console.error('[desktop] 冒烟测试失败：', err?.message || err);
  process.exit(1);
});