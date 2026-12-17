#!/usr/bin/env node
/**
 * Power HTML · 端到端自动化测试（Playwright + 本地 Edge + 隔离数据目录 + Mock LLM）
 *
 * 前置：已执行 npm run build（生成 dist/）
 * 运行：npm run test:e2e
 *
 * 测试覆盖：
 *   1. 首屏加载与示例项目（9 页）
 *   2. 页面切换（点击缩略图、Ctrl+↑/↓）
 *   3. 画布选择、双击行内改字、拖动与撤销
 *   4. 属性面板改字、代码页编辑 HTML 应用
 *   5. 动画面板：清空、自动编排、撤销
 *   6. 模板库插入、主题切换、模板工坊生成（含撤销恢复）
 *   7. 项目级记忆编辑与保存
 *   8. Mock LLM：流式工具调用（get_slide → update_slide + remember_fact → 总结），按消息回滚
 *   9. 错误提示气泡
 *  10. 编辑器内演示模式（iframe 运行时 / 翻页 / 键盘）
 *  11. 独立 HTML 导出下载并离线打开验证（翻页 / 总览 / 零外部请求）
 *  12. 设置、技能、快捷键、项目中心弹窗
 *  13. 离线模板 Agent（无 Key、非本地地址）与数据持久化
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startServer } from '../server/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ARTIFACTS = path.join(ROOT, 'test-artifacts');
const DIST = path.join(ROOT, 'dist');
const SERVER_PORT = Number(process.env.E2E_PORT || 4321);
const MOCK_PORT = Number(process.env.MOCK_LLM_PORT || 4180);
const BASE = `http://127.0.0.1:${SERVER_PORT}`;
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;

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
    try { return requireExists(p); } catch { /* next */ }
  }
  throw new Error('未找到可用的 Chromium 内核浏览器，请设置环境变量 BROWSER_PATH');
}
// 同步存在性检查（用 fs 同步版，避免顶层 await 之前引入复杂逻辑）
import fsSync from 'node:fs';
function requireExists(p) { if (!fsSync.existsSync(p)) throw new Error('missing'); return p; }

async function waitFor(fn, desc, timeout = 9000, interval = 120) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) { lastErr = e; }
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error(`等待超时：${desc}${lastErr ? `（${lastErr.message}）` : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function main() {
  if (!fsSync.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('未找到 dist/index.html，请先执行 npm run build');
  }
  await fs.mkdir(ARTIFACTS, { recursive: true });
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'powerhtml-e2e-'));
  const mockProc = spawn(process.execPath, [path.join(ROOT, 'scripts', 'mock-llm.mjs'), String(MOCK_PORT)], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let mockLog = '';
  mockProc.stdout.on('data', (d) => { mockLog += d.toString(); });
  mockProc.stderr.on('data', (d) => { mockLog += d.toString(); });

  let serverHandle = null;
  let browser = null;
  const results = [];
  const pageErrors = [];
  const consoleErrors = [];

  const steps = [];
  const step = (name, fn) => steps.push({ name, fn });

  try {
    // 等待 mock 就绪
    await waitFor(async () => {
      try { const r = await fetch(`${MOCK_BASE}/__stats`); return r.ok; } catch { return false; }
    }, 'Mock LLM 启动', 6000);
    serverHandle = await startServer({ port: SERVER_PORT, dataDir, staticDir: DIST, silent: true, enableMarketTimers: false, enableSkillMarketTimers: false });
    await apiJson('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ baseUrl: `${MOCK_BASE}/v1`, model: 'mock-pha', temperature: 0.3, clearKey: true }),
    });

    const executablePath = findBrowser();
    console.log(`[e2e] 浏览器：${executablePath}`);
    console.log(`[e2e] 服务：${BASE} · Mock：${MOCK_BASE} · 数据：${dataDir}`);
    browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-gpu', '--no-first-run'] });
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[console] ${m.text()}`); });

    // ---------- DOM helpers ----------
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
    const getMainTitleEl = () => canvasEval((sr) => {
      const els = [...sr.querySelectorAll('[data-pid]')].filter((el) => (el.textContent || '').trim().length > 1 && el.getBoundingClientRect().width > 30);
      els.sort((a, b) => parseFloat(getComputedStyle(b).fontSize) - parseFloat(getComputedStyle(a).fontSize));
      const el = els[0];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { pid: el.dataset.pid, text: (el.textContent || '').trim(), x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, fontSize: parseFloat(getComputedStyle(el).fontSize) };
    });
    const getPidRect = (pid) => canvasEval((sr, p) => {
      const el = sr.querySelector(`[data-pid="${p}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
    }, pid);
    const clickCanvasPid = async (pid) => {
      const r = await getPidRect(pid);
      assert.ok(r, `找不到元素 ${pid}`);
      await page.mouse.click(r.x + Math.min(24, r.w / 2), r.y + Math.min(12, r.h / 2));
    };
    let mainEl = null;

    // ============================================================
    step('1. 首屏加载与示例项目', async () => {
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.app-shell', { timeout: 15000 });
      await waitFor(async () => (await railCount()) === 9, '示例项目 9 页缩略图', 12000);
      await waitCanvas('做成作品');
      assert.equal(await page.locator('.project-name-input').inputValue(), 'Power HTML · 产品发布');
      assert.match(await page.locator('.ai-sub').textContent(), /已连接 · mock-pha/);
      assert.equal(await page.locator('.right-tab').count(), 3);
      assert.equal(await page.locator('.insp-section').count(), 2);
      mainEl = await getMainTitleEl();
      assert.ok(mainEl && mainEl.pid, '应找到主标题元素');
      assert.ok(mainEl.text.includes('做成'), `主标题文字异常：${mainEl.text}`);
      await shot('01-editor.png');
    });

    step('2. 页面切换（缩略图 + 快捷键）', async () => {
      await page.locator('.rail-item').nth(2).click();
      await waitFor(async () => (await page.locator('.rail-item.active .rail-name').textContent()).includes('四个关键时刻'), '点击切换第 3 页');
      await waitCanvas('关键时刻');
      await page.keyboard.press('Control+ArrowDown');
      await waitFor(async () => (await page.locator('.rail-item.active .rail-name').textContent()).includes('三层能力'), 'Ctrl+↓ 切到第 4 页');
      await page.keyboard.press('Control+ArrowUp');
      await waitFor(async () => (await page.locator('.rail-item.active .rail-name').textContent()).includes('四个关键时刻'), 'Ctrl+↑ 回到第 3 页');
      await page.locator('.rail-item').nth(0).click();
      await waitCanvas('做成作品');
      await page.waitForTimeout(200);
      mainEl = await getMainTitleEl();
      assert.ok(mainEl.text.includes('做成'));
    });

    step('3. 画布选择 + 双击行内改字 + 撤销', async () => {
      await clickCanvasPid(mainEl.pid);
      await page.waitForSelector('.sel-box.single', { timeout: 4000 });
      assert.equal((await page.locator('.sel-tag').textContent()).trim(), mainEl.pid);
      assert.ok((await page.locator('.inspector').textContent()).includes('选中元素'));
      await shot('02-selection.png');
      const r = await getPidRect(mainEl.pid);
      await page.mouse.dblclick(r.cx, r.cy);
      await waitFor(() => canvasEval((sr) => Boolean(sr.querySelector('[contenteditable="true"]'))), '进入行内编辑', 5000, 60);
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText('行内改字 E2E');
      await page.keyboard.press('Control+Enter');
      await waitCanvas('行内改字 E2E');
      assert.equal(await canvasEval((sr) => Boolean(sr.querySelector('[contenteditable="true"]'))), false);
      await page.keyboard.press('Control+z');
      await waitCanvas('做成作品');
      await waitCanvasGone('行内改字 E2E');
    });

    step('4. 画布拖动 + 撤销', async () => {
      const kicker = await canvasEval((sr) => {
        const el = [...sr.querySelectorAll('[data-pid]')].find((n) => (n.textContent || '').includes('POWER HTML · V1.0 PRODUCT LAUNCH'));
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { pid: el.dataset.pid, x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
      });
      assert.ok(kicker, '找不到封面 kicker 元素');
      await page.mouse.click(kicker.cx, kicker.cy);
      await page.waitForSelector('.sel-box.single', { timeout: 4000 });
      assert.equal((await page.locator('.sel-tag').textContent()).trim(), kicker.pid);
      const before = await getPidRect(kicker.pid);
      await page.mouse.move(kicker.cx, kicker.cy);
      await page.mouse.down();
      await page.mouse.move(kicker.cx + 30, kicker.cy + 18, { steps: 6 });
      await page.mouse.move(kicker.cx + 46, kicker.cy + 28, { steps: 4 });
      await page.mouse.up();
      await waitFor(async () => {
        const cur = await getPidRect(kicker.pid);
        return cur && Math.abs(cur.x - before.x) > 12 && Math.abs(cur.y - before.y) > 8;
      }, '元素被拖动位移', 4000);
      await shot('03-drag.png');
      await page.keyboard.press('Control+z');
      await waitFor(async () => {
        const cur = await getPidRect(kicker.pid);
        return cur && Math.abs(cur.x - before.x) < 3 && Math.abs(cur.y - before.y) < 3;
      }, '撤销后元素回到原位', 5000);
      await page.keyboard.press('Escape');
      mainEl = await getMainTitleEl();
    });

    step('5. 属性面板改字 + 撤销', async () => {
      mainEl = await getMainTitleEl();
      await clickCanvasPid(mainEl.pid);
      await page.waitForSelector('.sel-box.single', { timeout: 4000 });
      const ta = page.locator('.inspector textarea').first();
      await ta.waitFor({ timeout: 3000 });
      await ta.fill('属性面板改字 E2E');
      await page.locator('.inspector .insp-title').first().click();
      await waitCanvas('属性面板改字 E2E');
      await page.keyboard.press('Control+z');
      await waitCanvas('做成作品');
      await waitCanvasGone('属性面板改字 E2E');
    });

    step('5B. 插入元素、删除与撤销', async () => {
      await page.keyboard.press('Escape');
      await page.locator('.right-tab', { hasText: '属性' }).click();
      await page.locator('.insert-btn', { hasText: '标题' }).click();
      await waitCanvas('双击编辑标题');
      await page.waitForSelector('.sel-box.single', { timeout: 4000 });
      assert.equal(await page.locator('.inspector textarea').first().inputValue(), '双击编辑标题');
      await page.keyboard.press('Delete');
      await waitCanvasGone('双击编辑标题');
      await page.keyboard.press('Control+z');
      await waitCanvas('双击编辑标题');
      await page.keyboard.press('Control+z');
      await waitCanvasGone('双击编辑标题');
    });

    step('5C. AI 框选区域模式', async () => {
      await page.locator('.ctx-region-btn').click();
      assert.ok((await page.locator('.ctx-region-btn').textContent()).includes('正在框选'));
      const stage = await canvasEval((sr) => {
        const r = sr.querySelector('.phtml-stage').getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      });
      await page.mouse.move(stage.x + stage.w * 0.56, stage.y + stage.h * 0.58);
      await page.mouse.down();
      await page.mouse.move(stage.x + stage.w * 0.72, stage.y + stage.h * 0.72, { steps: 5 });
      await page.mouse.up();
      await page.waitForSelector('.ctx-chip.region', { timeout: 4000 });
      assert.match(await page.locator('.ctx-chip.region').textContent(), /区域\s*\d+×\d+/);
      await shot('02b-region.png');
      await page.locator('.ctx-chip.region button').click();
      await page.waitForSelector('.ctx-chip.region', { state: 'detached', timeout: 3000 });
    });

    step('6. 代码页：CodeMirror 编辑并应用到画布', async () => {
      await page.locator('.right-tab', { hasText: '代码' }).click();
      await page.waitForSelector('.code-editor-host .cm-content', { timeout: 5000 });
      await page.locator('.code-editor-host .cm-content').click();
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText('<div class="slide statement"><div class="ph-title sm" data-pid="e2e-title">代码测试标题</div></div>');
      await waitFor(async () => (await page.locator('.code-info-bar').textContent()).includes('有未应用的更改'), '代码页进入 dirty 状态');
      await page.locator('.code-actions .tool-btn.primary').click();
      await waitCanvas('代码测试标题');
      await shot('04-code.png');
      await page.locator('.canvas-title').click();
      await page.keyboard.press('Control+z');
      await waitCanvas('做成作品');
      await page.locator('.right-tab', { hasText: '属性' }).click();
      await page.locator('.canvas-toolbar').click({ position: { x: 300, y: 20 } });
      await page.keyboard.press('Escape');
    });

    step('7. 动画面板：清空、自动编排与撤销', async () => {
      await page.locator('.right-tab', { hasText: '动画' }).click();
      await waitFor(async () => (await page.locator('.anim-card').count()) >= 3, '动画面板列出动画', 4000);
      const beforeCount = await page.locator('.anim-card').count();
      await shot('05-animation.png');
      await page.locator('.anim-bottom .tool-btn', { hasText: '清空' }).click();
      await page.waitForSelector('.anim-empty', { timeout: 4000 });
      assert.equal(await page.locator('.anim-card').count(), 0);
      await page.locator('.anim-empty .tool-btn.primary', { hasText: '一键自动编排' }).click();
      await waitFor(async () => (await page.locator('.anim-card').count()) > 0, '自动编排生成动画', 4000);
      await page.keyboard.press('Control+z');
      await page.waitForSelector('.anim-empty', { timeout: 4000 });
      await page.keyboard.press('Control+z');
      await waitFor(async () => (await page.locator('.anim-card').count()) === beforeCount, '二次撤销后动画数量恢复', 5000);
      await page.locator('.right-tab', { hasText: '属性' }).click();
    });

    step('8. 模板库：15 种版式并插入当前页之后', async () => {
      await page.locator('.top-btn', { hasText: '模板库' }).click();
      await page.waitForSelector('.tpl-grid .tpl-card', { timeout: 5000 });
      assert.equal(await page.locator('.tpl-grid .tpl-card').count(), 15);
      await page.waitForTimeout(350);
      await shot('06-templates.png');
      await page.locator('.tpl-card').first().click();
      await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 5000 });
      await waitFor(async () => (await railCount()) === 10, '模板插入后变为 10 页', 5000);
      await page.keyboard.press('Control+z');
      await waitFor(async () => (await railCount()) === 9, '撤销模板插入回到 9 页', 5000);
    });

    step('9. 主题弹窗：切换主题参数并撤销', async () => {
      const accentBefore = await canvasEval((sr) => getComputedStyle(sr.querySelector('.phtml-stage')).getPropertyValue('--accent').trim());
      await page.locator('.top-btn', { hasText: '主题' }).click();
      await page.waitForSelector('.theme-grid .theme-card', { timeout: 5000 });
      assert.equal(await page.locator('.theme-card').count(), 8);
      await page.waitForTimeout(300);
      await shot('07-themes.png');
      await page.locator('.theme-card', { hasText: '墨刊' }).click();
      await waitFor(async () => (await page.locator('.theme-card.on').textContent()).includes('墨刊'), '墨刊主题选中');
      await waitFor(async () => {
        const v = await canvasEval((sr) => getComputedStyle(sr.querySelector('.phtml-stage')).getPropertyValue('--accent').trim());
        return v && v !== accentBefore;
      }, '画布主题变量变化', 4000);
      await closeModal();
      await page.locator('.canvas-toolbar').click({ position: { x: 300, y: 20 } });
      await page.keyboard.press('Control+z');
      await waitFor(async () => {
        const v = await canvasEval((sr) => getComputedStyle(sr.querySelector('.phtml-stage')).getPropertyValue('--accent').trim());
        return v === accentBefore;
      }, '撤销后主题强调色恢复', 5000);
    });

    step('10. 模板工坊：生成整套演示并撤销恢复', async () => {
      await page.locator('.top-btn', { hasText: '模板工坊' }).click();
      await page.waitForSelector('.workshop-grid', { timeout: 5000 });
      await page.locator('.workshop-col .text-input').first().fill('E2E 自动化测试演示');
      await page.waitForTimeout(300);
      await shot('08-workshop.png');
      await page.locator('.modal-foot .tool-btn.primary', { hasText: '一键生成' }).click();
      await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 6000 });
      await waitFor(async () => (await railCount()) >= 5 && (await railCount()) !== 9, '工坊生成新页数', 5000);
      assert.equal(await page.locator('.project-name-input').inputValue(), 'E2E 自动化测试演示');
      await waitCanvas('自动化测试演示');
      await page.keyboard.press('Control+z');
      await waitFor(async () => (await railCount()) === 9, '撤销工坊生成恢复 9 页', 6000);
      assert.equal(await page.locator('.project-name-input').inputValue(), 'Power HTML · 产品发布');
    });

    step('11. 项目级记忆：手动添加并保存', async () => {
      const pillBefore = Number(await page.locator('.ai-pill.memory b').textContent());
      await page.locator('.top-btn', { hasText: '记忆' }).click();
      await page.waitForSelector('.memory-grid', { timeout: 5000 });
      const itemsBefore = await page.locator('.memory-item').count();
      await page.waitForTimeout(300);
      await shot('09-memory.png');
      await page.locator('.memory-add input').first().fill('E2E 记忆：目标受众为高中数学教师');
      await page.locator('.memory-add .mini-btn.accent').first().click();
      await waitFor(async () => (await page.locator('.memory-item').count()) === itemsBefore + 1, '记忆条目增加', 3000);
      await page.locator('.modal-foot .tool-btn.primary', { hasText: '保存项目记忆' }).click();
      await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 5000 });
      await waitFor(async () => Number(await page.locator('.ai-pill.memory b').textContent()) === pillBefore + 1, 'AI 面板记忆计数 +1', 4000);
    });

    step('12. Mock LLM 多轮工具调用、项目记忆与按消息回滚', async () => {
      const pillBefore = Number(await page.locator('.ai-pill.memory b').textContent());
      const textarea = page.locator('.ai-composer textarea');
      await textarea.fill('给当前页加一个 MOCK 标记，并记住风格约定');
      await textarea.press('Enter');
      await page.waitForSelector('.msg.assistant.streaming', { timeout: 4000 });
      await waitFor(async () => (await page.locator('.msg.assistant').last().textContent()).includes('已完成两处项目级修改'), 'Mock Agent 返回最终总结', 25000);
      await waitCanvas('MOCK AGENT 已编辑');
      const badge = await canvasEval((sr) => sr.querySelector('[data-pid="mock-badge"]')?.textContent || '');
      assert.equal(badge, 'MOCK AGENT 已编辑');
      const lastMsg = page.locator('.msg.assistant').last();
      const okChips = await lastMsg.locator('.action-chip.ok').count();
      assert.ok(okChips >= 3, `应有 ≥3 个成功动作（读取/改写/记忆），实际 ${okChips}`);
      await waitFor(async () => Number(await page.locator('.ai-pill.memory b').textContent()) === pillBefore + 1, '记忆计数 +1（AI 写入）', 5000);
      await shot('10-agent.png');
      const stats = await (await fetch(`${MOCK_BASE}/__stats`)).json();
      assert.ok(stats.toolCalls >= 3, `Mock 应记录 ≥3 次工具调用，实际 ${stats.toolCalls}`);
      assert.equal(stats.lastMode, 'final');

      // 打开记忆确认写入
      await page.locator('.ai-pill.memory').click();
      await page.waitForSelector('.memory-grid', { timeout: 4000 });
      assert.ok((await page.locator('.memory-grid').textContent()).includes('MOCK 测试约定'));
      await closeModal();

      // 按消息回滚
      await lastMsg.locator('.msg-foot-btn', { hasText: '回滚到此消息前' }).click();
      await waitCanvasGone('MOCK AGENT 已编辑');
      await waitFor(async () => Number(await page.locator('.ai-pill.memory b').textContent()) === pillBefore, '回滚后记忆计数恢复', 5000);
      await shot('11-rollback.png');
      await sleep(700);
      const proj = (await apiJson('/api/projects')).projects[0];
      const full = (await apiJson(`/api/projects/${proj.id}`)).project;
      assert.ok(!JSON.stringify(full.memory).includes('MOCK 测试约定'), '回滚后项目 JSON 中不应保留 MOCK 记忆');
      assert.ok(JSON.stringify(full.memory).includes('目标受众为高中数学教师'), '回滚不应影响更早的手动记忆');
    });

    step('13. 模型错误提示气泡', async () => {
      const textarea = page.locator('.ai-composer textarea');
      await textarea.fill('触发错误');
      await textarea.press('Enter');
      await page.waitForSelector('.msg.assistant.is-error', { timeout: 12000 });
      const errText = await page.locator('.msg.assistant.is-error').last().textContent();
      assert.ok(errText.includes('MOCK 上游模拟错误'), `错误信息应透传：${errText.slice(0, 120)}`);
      assert.ok(await page.locator('.msg.assistant.is-error .msg-foot-btn', { hasText: '打开连接设置' }).count());
      await page.locator('.msg.assistant.is-error .msg-foot-btn', { hasText: '打开连接设置' }).click();
      await page.waitForSelector('.preset-grid .preset-btn', { timeout: 4000 });
      assert.equal(await modalTitle(), '模型与连接设置');
      await closeModal();
    });

    step('14. 编辑器内演示模式（iframe 运行时）', async () => {
      await page.locator('.top-btn.primary', { hasText: '演示' }).click();
      await page.waitForSelector('.present-overlay .present-frame', { timeout: 5000 });
      const frame = await waitFor(() => page.frames().find((f) => f !== page.mainFrame()), '演示 iframe 创建', 5000);
      await frame.waitForFunction(() => window.__phtml && window.__phtml.total === 9, null, { timeout: 8000 });
      assert.equal(await frame.evaluate(() => window.__phtml.index), 0);
      // 第 1 页带入场动画：方向键先逐步完成动画，全部完成后才翻到下一页（与 Office 播放逻辑一致）
      for (let i = 0; i < 8; i += 1) {
        if (await frame.evaluate(() => window.__phtml.index) === 1) break;
        await frame.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
        await page.waitForTimeout(160);
      }
      assert.equal(await frame.evaluate(() => window.__phtml.index), 1, '连续方向键后应翻到第 2 页');
      await frame.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true })));
      await waitFor(async () => (await frame.locator('.ov-item').count()) === 9, '演示总览显示 9 页', 4000);
      await frame.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true })));
      // 跳过本页剩余入场动画，便于截图展示完整页面
      await frame.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true })));
      await page.waitForTimeout(600);
      await shot('12-present.png');
      await page.locator('.present-exit-btn', { hasText: '退出演示' }).click();
      await page.waitForSelector('.present-overlay', { state: 'detached', timeout: 5000 });
    });

    step('15. 导出独立 HTML 并离线打开验证', async () => {
      await page.locator('.top-btn', { hasText: '导出 HTML' }).click();
      await page.waitForSelector('.export-summary', { timeout: 5000 });
      await page.waitForTimeout(300);
      await shot('13-export.png');
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('.modal-foot .tool-btn.primary', { hasText: '下载 HTML' }).click(),
      ]);
      const outFile = path.join(ARTIFACTS, 'export-standalone.html');
      await download.saveAs(outFile);
      const html = await fs.readFile(outFile, 'utf8');
      assert.ok(html.length > 60000, `导出文件过小：${html.length}`);
      assert.ok(html.includes('phtml-data'), '应内联 slides 数据');
      assert.ok(html.includes('做成作品'), '应包含页面内容');
      assert.ok(!/<script[^>]+\ssrc=/i.test(html), '导出文件不应有外链脚本');
      assert.ok(!/<link[^>]+rel=["']stylesheet/i.test(html), '导出文件不应有外链样式');
      assert.ok(!/https?:\/\/(cdn|fonts|unpkg|cdnjs)/i.test(html), '导出文件不应引用 CDN');
      await closeModal();

      const page2 = await context.newPage();
      const p2Errors = [];
      const p2Requests = [];
      page2.on('pageerror', (e) => p2Errors.push(e.message));
      page2.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) p2Requests.push(r.url()); });
      const fileUrl = 'file:///' + outFile.replace(/\\/g, '/');
      await page2.goto(fileUrl, { waitUntil: 'load' });
      await page2.waitForFunction(() => window.__phtml && window.__phtml.total === 9, null, { timeout: 8000 });
      assert.equal(await page2.evaluate(() => window.__phtml.index), 0);
      for (let i = 0; i < 8; i += 1) {
        if (await page2.evaluate(() => window.__phtml.index) === 1) break;
        await page2.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
        await page2.waitForTimeout(160);
      }
      assert.equal(await page2.evaluate(() => window.__phtml.index), 1, '独立 HTML 方向键应翻到第 2 页');
      await page2.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true })));
      await waitFor(async () => (await page2.locator('.ov-item').count()) === 9, '独立 HTML 总览 9 页', 4000);
      await page2.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true })));
      await page2.evaluate(() => window.__phtml.show(3));
      await page2.waitForFunction(() => window.__phtml.index === 3, null, { timeout: 3000 });
      await page2.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true })));
      await page2.waitForTimeout(600);
      await page2.screenshot({ path: path.join(ARTIFACTS, '14-standalone.png') });
      assert.equal(p2Requests.length, 0, `独立 HTML 发出了外部请求：${p2Requests.join(', ')}`);
      assert.equal(p2Errors.length, 0, `独立 HTML 运行时报错：${p2Errors.join('; ')}`);
      await page2.close();
    });

    step('16. 设置、技能、快捷键、项目中心弹窗', async () => {
      await page.locator('.topbar .icon-btn[title="模型与连接设置"]').click();
      await page.waitForSelector('.preset-grid .preset-btn', { timeout: 4000 });
      assert.equal(await page.locator('.preset-btn').count(), 6);
      await page.waitForTimeout(300);
      await shot('15-settings.png');
      await closeModal();

      await page.locator('.top-btn', { hasText: '技能' }).click();
      await page.waitForSelector('.modal-xl .market-list .skill-card', { timeout: 4000 });
      assert.ok(await page.locator('.market-list .skill-card').count() >= 4, 'Skill Market 至少应有 4 个精选 Skill');
      assert.ok(await page.locator('.market-list .skill-purpose').count() >= 4, 'Skill Market 卡片应说明「作用」');
      assert.ok(await page.locator('.market-list .skill-sample').count() >= 4, 'Skill Market 卡片应有 16:9 效果样例预览');
      assert.ok((await page.locator('.market-bar').textContent()).includes('GitHub Skill Market'), '应显示市场刷新状态条');
      await page.waitForTimeout(500);
      await shot('16-skill-market.png');
      await page.locator('.seg-tabs button', { hasText: '内置技能' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.market-list .skill-card').length === 8, null, { timeout: 4000 });
      assert.ok(await page.locator('.market-list .skill-sample').count() >= 8, '8 个内置技能都应带效果样例');
      await page.waitForTimeout(400);
      await shot('16-skills.png');
      await closeModal();

      await page.locator('.topbar .icon-btn[title="快捷键与操作速查"]').click();
      await page.waitForSelector('.shortcut-grid', { timeout: 4000 });
      assert.ok((await page.locator('.shortcut-row').count()) >= 10);
      await closeModal();

      await page.locator('.topbar .icon-btn[title="项目中心 / 切换项目"]').click();
      await page.waitForSelector('.hub-new, .hub-list', { timeout: 4000 });
      assert.equal(await page.locator('.hub-item').count(), 1);
      await page.waitForTimeout(300);
      await shot('17-hub.png');
      await closeModal();
    });

    step('17. 离线模板 Agent 与数据持久化', async () => {
      await apiJson('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', clearKey: true }),
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.app-shell', { timeout: 12000 });
      await waitFor(async () => (await railCount()) === 9, '刷新后恢复 9 页项目', 10000);
      await waitFor(async () => (await page.locator('.ai-sub').textContent()).includes('离线模板模式'), '未配置 Key 时进入离线模式', 5000);
      const before = await railCount();
      const textarea = page.locator('.ai-composer textarea');
      await textarea.fill('新增一页流程页');
      await textarea.press('Enter');
      await page.waitForSelector('.msg.assistant .src-badge.local', { timeout: 12000 });
      await waitFor(async () => (await railCount()) === before + 1, '离线模板 Agent 新增 1 页', 8000);
      const reply = await page.locator('.msg.assistant').last().textContent();
      assert.ok(reply.includes('离线模板引擎'));
      await shot('18-offline-agent.png');
      await page.locator('.canvas-toolbar').click({ position: { x: 300, y: 20 } });
      await page.keyboard.press('Control+z');
      await waitFor(async () => (await railCount()) === 9, '撤销离线新增页', 5000);
      await sleep(800);
      const list = (await apiJson('/api/projects')).projects;
      assert.equal(list.length, 1);
      const full = (await apiJson(`/api/projects/${list[0].id}`)).project;
      assert.equal(full.slides.length, 9);
      assert.ok(full.slides[0].html.includes('data-pid'), '保存的页面含 data-pid');
      assert.ok(JSON.stringify(full.memory).includes('目标受众为高中数学教师'), '项目级记忆已持久化');
      assert.ok(Array.isArray(full.history) && full.history.length > 0, '历史快照已持久化');
      assert.ok(full.chat.messages.length >= 4, '对话记录已持久化');
    });

    step('18. 文稿转 PPT：粘贴 Markdown → Skill 配置 → 离线生成 → 应用新项目 & 可撤销重构', async () => {
      // 此时设置为非本地地址且无 Key，向导走离线结构化引擎 + 本地智能推荐
      await page.locator('.top-btn', { hasText: '文稿转 PPT' }).click();
      await page.waitForSelector('.docdeck-modal', { timeout: 5000 });
      assert.ok((await page.locator('.docdeck-step.active').textContent()).includes('选择内容'));
      await page.locator('.docdeck-source-tabs button', { hasText: '粘贴文稿' }).click();
      await page.locator('.docdeck-pane input.text-input').fill('E2E 人工智能赋能教育研究报告');
      const md = [
        '# 人工智能赋能教育研究报告',
        '',
        '## 一、研究背景',
        '',
        '生成式人工智能正在进入课堂。调查显示 68% 的教师愿意尝试 AI 工具，其中 42% 已经使用过至少一种工具。',
        '',
        '## 二、研究方法',
        '',
        '- 收集 12 所学校的问卷',
        '- 访谈 24 位教师',
        '- 课堂观察 30 节课',
        '',
        '## 三、关键数据',
        '',
        '调查显示 68% 的教师愿意使用 AI 工具，42% 每周至少使用 3 次，平均每周节省 2 小时备课时间。',
        '',
        '## 四、实施流程',
        '',
        '首先收集学校需求，其次开展教师培训，然后课堂试点，最后迭代优化。',
        '',
        '| 维度 | 传统方式 | AI 辅助 |',
        '| --- | --- | --- |',
        '| 备课时间 | 6 小时 | 4 小时 |',
        '| 反馈周期 | 3 天 | 当天 |',
      ].join('\n');
      await page.locator('.docdeck-textarea').fill(md);
      await page.locator('.docdeck-pane button', { hasText: '解析粘贴内容' }).click();
      await page.waitForSelector('.docdeck-parsed', { timeout: 8000 });
      const parsedText = await page.locator('.docdeck-parsed').textContent();
      assert.ok(parsedText.includes('已解析') && parsedText.includes('E2E 人工智能赋能教育研究报告'));
      await page.locator('.modal-foot button', { hasText: '下一步：配置风格' }).click();
      await page.waitForSelector('.docdeck-style-grid', { timeout: 5000 });
      assert.ok(await page.locator('.skill-pick-card').count() >= 8, '技能选择器应至少列出 8 个内置 Skill');
      assert.ok(await page.locator('.skill-pick-card .skill-purpose').count() >= 8, '每个 Skill 卡片应说明作用');
      assert.ok(await page.locator('.skill-pick-card .skill-sample').count() >= 8, '每个 Skill 卡片应有效果样例预览');
      await page.waitForTimeout(450);

      // AI 帮挑和搭配（未配置模型时自动走本地启发式）
      await page.locator('.docdeck-skill-pane button', { hasText: 'AI 帮我挑和搭配' }).click();
      await page.waitForSelector('.docdeck-reco', { timeout: 8000 });
      assert.ok((await page.locator('.docdeck-reco').textContent()).length > 12, '推荐结果应包含理由');
      const pickedCount = await page.locator('.selected-skill-chip').count();
      assert.ok(pickedCount >= 1 && pickedCount <= 3, `推荐后应选中 1–3 个 Skill，实际 ${pickedCount}`);
      assert.ok((await page.locator('.docdeck-style-text').inputValue()).trim().length > 0, '空风格描述时推荐应自动补全建议');
      // 手动点选一个未选中的 Skill，验证最多 3 个的搭配约束
      await page.locator('.skill-pick-card:not(.on)').first().click();
      await page.waitForTimeout(120);
      assert.ok((await page.locator('.selected-skill-chip').count()) <= 3, '最多搭配 3 个 Skill');
      // 预设 + 实时合成预览
      await page.locator('.style-preset', { hasText: '学术论文答辩' }).click();
      await page.waitForTimeout(250);
      assert.ok(await page.locator('.docdeck-live-preview .skill-sample').count() === 1, '应显示合成风格实时预览');
      assert.ok((await page.locator('.docdeck-style-result').textContent()).includes('版式偏好'));
      await shot('19-docdeck-style.png');
      await page.locator('.modal-foot button', { hasText: '下一步：生成选项' }).click();
      await page.waitForSelector('.docdeck-options', { timeout: 5000 });
      assert.ok(await page.locator('.docdeck-ai-off').count() === 1, '未配置模型时应提示离线结构化引擎');
      await page.locator('.docdeck-option-card input.text-input').first().fill('E2E 文稿转 PPT 演示');
      await page.locator('.modal-foot button', { hasText: '一键生成 HTML PPT' }).click();
      await page.waitForSelector('.docdeck-result-body', { timeout: 10000 });
      const resultCount = await page.locator('.result-thumb').count();
      assert.ok(resultCount >= 6, `文稿生成的页面数应 >= 6，实际 ${resultCount}`);
      assert.ok((await page.locator('.docdeck-result-stats').textContent()).includes('离线结构化引擎'));
      await page.locator('.result-thumb').nth(2).click();
      await page.waitForTimeout(250);
      await shot('20-docdeck-result.png');

      await page.locator('.modal-foot button', { hasText: '应用并打开新项目' }).click();
      await waitFor(async () => (await page.locator('.docdeck-modal').count()) === 0, '向导应用后关闭', 6000);
      await waitFor(async () => (await page.locator('.project-name-input').inputValue()) === 'E2E 文稿转 PPT 演示', '切换到新项目', 6000);
      await waitFor(async () => (await railCount()) === resultCount, `新项目应有 ${resultCount} 页`, 6000);
      await sleep(800);
      let projects = (await apiJson('/api/projects')).projects;
      const created = projects.find((p) => p.name === 'E2E 文稿转 PPT 演示');
      assert.ok(created, '应创建新项目');
      let fullNew = (await apiJson(`/api/projects/${created.id}`)).project;
      assert.equal(fullNew.slides.length, resultCount);
      assert.equal(fullNew.generatedFrom?.kind, 'markdown');
      assert.ok(fullNew.enabledSkillIds.length >= 1, '生成时选用的内置 Skill 应写入项目启用列表');
      assert.ok(fullNew.slides.every((s) => s.html && s.html.includes('data-pid')), '每页应为可编辑的模板 HTML');
      await shot('21-docdeck-applied.png');

      // 重构当前项目（可撤销）
      await page.locator('.top-btn', { hasText: '文稿转 PPT' }).click();
      await page.waitForSelector('.docdeck-modal', { timeout: 5000 });
      await page.locator('.docdeck-source-tabs button', { hasText: '重构当前项目' }).click();
      await page.waitForSelector('.docdeck-current-card', { timeout: 4000 });
      assert.ok((await page.locator('.docdeck-current-card').textContent()).includes('E2E 文稿转 PPT 演示'));
      await page.locator('.modal-foot button', { hasText: '下一步：配置风格' }).click();
      await page.waitForSelector('.docdeck-style-grid', { timeout: 5000 });
      assert.ok(await page.locator('.selected-skill-chip').count() >= 1, '重构应默认继承当前项目已启用的 Skill');
      await page.locator('.style-preset', { hasText: '小红书知识科普' }).click();
      await page.waitForTimeout(200);
      await page.locator('.modal-foot button', { hasText: '下一步：生成选项' }).click();
      await page.waitForSelector('.docdeck-options', { timeout: 5000 });
      assert.ok(await page.locator('.check-row', { hasText: '重新编排版式' }).count() === 1, '重构模式应提供「重新编排版式」选项');
      await page.locator('.modal-foot button', { hasText: '一键重构当前项目' }).click();
      await page.waitForSelector('.docdeck-result-body', { timeout: 10000 });
      const refactorCount = await page.locator('.result-thumb').count();
      assert.ok(refactorCount >= 4, '重构结果应保留多页结构');
      await page.locator('.modal-foot button', { hasText: '应用到当前项目' }).click();
      await waitFor(async () => (await page.locator('.docdeck-modal').count()) === 0, '重构向导关闭', 6000);
      await waitFor(async () => (await railCount()) === refactorCount, '重构结果写入当前项目', 6000);
      await sleep(900);
      fullNew = (await apiJson(`/api/projects/${created.id}`)).project;
      assert.equal(fullNew.slides.length, refactorCount);
      assert.ok(fullNew.history.some((h) => String(h.label).includes('文稿重构')), '重构应写入一条可撤销历史');
      assert.ok((await page.locator('.toast').textContent()).includes('撤销'), '应用后应提示可撤销');
      await shot('22-docdeck-refactored.png');
      // 撤销重构，恢复到上面的新项目页数
      await page.locator('.canvas-toolbar').click({ position: { x: 300, y: 20 } });
      await page.keyboard.press('Control+z');
      await waitFor(async () => (await railCount()) === resultCount, '撤销重构后恢复原页数', 6000);
      await sleep(700);
      fullNew = (await apiJson(`/api/projects/${created.id}`)).project;
      assert.equal(fullNew.slides.length, resultCount);
    });

    step('19. 运行时无页面报错', async () => {
      assert.equal(pageErrors.length, 0, `页面异常：\n${pageErrors.join('\n')}`);
      const realErrors = consoleErrors.filter((l) => !/favicon|ERR_ABORTED|net::ERR_FILE_NOT_FOUND/i.test(l)
        // 步骤 13 故意让 Mock 上游返回 500，浏览器会记录一条资源加载失败，这是预期行为
        && !/Failed to load resource: the server responded with a status of 500/i.test(l));
      assert.equal(realErrors.length, 0, `控制台错误：\n${realErrors.join('\n')}`);
    });

    // ---------- 执行 ----------
    console.log(`\nPower HTML E2E · ${steps.length} 个步骤\n`);
    for (const s of steps) {
      const t0 = Date.now();
      try {
        await s.fn();
        const ms = Date.now() - t0;
        results.push({ name: s.name, ok: true, ms });
        console.log(`  ✓ ${s.name}  (${ms}ms)`);
      } catch (err) {
        const ms = Date.now() - t0;
        results.push({ name: s.name, ok: false, ms, error: err.message });
        console.error(`  ✗ ${s.name}  (${ms}ms)\n    ${err.message}`);
        try { await page.screenshot({ path: path.join(ARTIFACTS, 'FAILED.png') }); } catch { /* ignore */ }
        try {
          const body = await page.evaluate(() => document.body.innerText.slice(0, 2500));
          await fs.writeFile(path.join(ARTIFACTS, 'FAILED-body.txt'), body, 'utf8');
        } catch { /* ignore */ }
        throw err;
      }
    }
    console.log(`\n全部通过：${results.filter((r) => r.ok).length}/${results.length}`);
  } finally {
    const report = {
      at: new Date().toISOString(),
      base: BASE,
      mock: MOCK_BASE,
      results,
      pageErrors,
      consoleErrors,
      passed: results.length > 0 && results.every((r) => r.ok),
    };
    try {
      await fs.mkdir(ARTIFACTS, { recursive: true });
      await fs.writeFile(path.join(ARTIFACTS, 'e2e-report.json'), JSON.stringify(report, null, 2), 'utf8');
    } catch { /* ignore */ }
    try { await browser?.close(); } catch { /* ignore */ }
    try { serverHandle?.server?.close(); } catch { /* ignore */ }
    try { mockProc.kill(); } catch { /* ignore */ }
    try { await fs.rm(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((err) => {
  console.error('\nE2E 失败：' + (err?.stack || err));
  process.exit(1);
});