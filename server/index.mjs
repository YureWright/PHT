import express from 'express';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import { extractDocument } from './extract.mjs';
import { SKILL_CATALOG, guessMarketProfile } from './skill-catalog.mjs';
import { createMarketService } from './market.mjs';

export { SKILL_CATALOG };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_CONFIG = {
  provider: 'openai-compatible',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4.1-mini',
  temperature: 0.4,
  updatedAt: null,
};

function nowIso() {
  return new Date().toISOString();
}

function safeId(input) {
  const s = String(input || '').trim();
  return /^[a-zA-Z0-9_-]{2,80}$/.test(s) ? s : null;
}

function extractErrorMessage(raw, status) {
  try {
    const data = JSON.parse(raw);
    return data?.error?.message || data?.message || `上游模型返回错误（HTTP ${status}）`;
  } catch {
    return String(raw || '').slice(0, 400) || `上游模型返回错误（HTTP ${status}）`;
  }
}

function normalizeChatUrl(baseUrl) {
  let u = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (/\/chat\/completions$/i.test(u)) return u;
  try {
    const parsed = new URL(u);
    const p = parsed.pathname.replace(/\/+$/, '');
    if (!p || p === '/') return `${parsed.origin}/v1/chat/completions`;
    if (/\/v\d+(?:\.\d+)?$/i.test(p)) return `${u}/chat/completions`;
    return `${u}/chat/completions`;
  } catch {
    return `${u}/chat/completions`;
  }
}

function parseFrontmatter(text) {
  const m = String(text || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
    if (kv) out[kv[1]] = kv[2].replace(/^['"]|['"]$/g, '').trim();
  }
  return out;
}

function parseGithubUrl(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  let m = s.match(/github\.com\/([^/\s]+)\/([^/\s#?]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/\s#?]+)(?:\/([^#?]*))?)?\/?$/i);
  if (!m) return null;
  return {
    owner: m[1],
    repo: m[2].replace(/\.git$/, ''),
    branch: m[3] || '',
    path: (m[4] || '').replace(/\/+$/, ''),
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000, fetchImpl = fetch) {
  // AbortSignal.timeout 在响应体读取阶段仍然生效（旧实现只覆盖响应头，慢速连接会一直挂起）
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    try {
      return await fetchImpl(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new Error(`请求超时（${Math.round(timeoutMs / 1000)}s）`);
      throw e;
    }
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readTextLimited(res, maxBytes = 420000) {
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) return buf.subarray(0, maxBytes).toString('utf8') + '\n\n…（内容过长，已截断）';
  return buf.toString('utf8');
}

/**
 * 读取 GitHub 仓库中的单个文件。
 * 优先走 api.github.com/repos/:owner/:repo/contents（国内网络通常比 raw.githubusercontent.com 可达），
 * API 被限流 / 超时后再降级到 raw.githubusercontent.com。
 */
async function fetchGithubFile(owner, repo, branch, relPath, fetchImpl = fetch) {
  const encodedPath = relPath.split('/').map(encodeURIComponent).join('/');
  const token = process.env.POWERHTML_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '';
  const apiHeaders = { 'User-Agent': 'PowerHTML/1.0', Accept: 'application/vnd.github.raw+json' };
  if (token) apiHeaders.Authorization = `Bearer ${token}`;
  let apiError = '';
  try {
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
    const res = await fetchWithTimeout(apiUrl, { headers: apiHeaders }, 12000, fetchImpl);
    if (res.ok) {
      const content = await readTextLimited(res, 360000);
      if (content && content.trim()) return { ok: true, content, via: 'api' };
      apiError = '空文件';
    } else if (res.status === 404) {
      return { ok: false, status: 404, error: 'HTTP 404' };
    } else {
      apiError = res.status === 403 ? 'HTTP 403（API 可能已限流）' : `HTTP ${res.status}`;
    }
  } catch (e) {
    apiError = e?.message || 'API 请求失败';
  }
  try {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${encodedPath}`;
    const res = await fetchWithTimeout(rawUrl, { headers: { 'User-Agent': 'PowerHTML/1.0' } }, 9000, fetchImpl);
    if (res.ok) {
      const content = await readTextLimited(res, 360000);
      if (content && content.trim()) return { ok: true, content, via: 'raw' };
      return { ok: false, error: '空文件' };
    }
    return { ok: false, status: res.status, error: `HTTP ${res.status}（API：${apiError}）` };
  } catch (e) {
    return { ok: false, error: `${e?.message || 'raw 请求失败'}（API：${apiError}）` };
  }
}

export async function startServer(options = {}) {
  const port = Number.isFinite(options.port) ? options.port : Number(process.env.PORT || 4173);
  const dataDir = options.dataDir || process.env.POWERHTML_DATA_DIR || path.join(process.cwd(), 'data');
  const staticDir = options.staticDir || process.env.POWERHTML_STATIC_DIR || path.join(process.cwd(), 'dist');
  const projectsDir = path.join(dataDir, 'projects');
  const skillsDir = path.join(dataDir, 'skills');
  const configPath = path.join(dataDir, 'config.json');
  await fs.mkdir(projectsDir, { recursive: true });
  await fs.mkdir(skillsDir, { recursive: true });

  // 测试 / 特殊网络环境可注入 GitHub 请求实现；默认使用全局 fetch
  const githubFetch = options.githubFetch || fetch;

  const market = createMarketService({
    dataDir,
    installSkill: (body) => installGithubSkill(body),
    listInstalled: () => listInstalledSkills(),
    enableTimers: options.enableMarketTimers !== false && process.env.POWERHTML_SKILL_MARKET_AUTO !== '0',
    fetchImpl: options.marketFetch || fetch,
    intervalMs: options.marketIntervalMs || Number(process.env.POWERHTML_SKILL_MARKET_INTERVAL_MS) || undefined,
    initialDelayMs: options.marketInitialDelayMs ?? 4000,
  });

  async function readConfig() {
    try {
      const raw = await fs.readFile(configPath, 'utf8');
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  async function writeConfig(patch) {
    const current = await readConfig();
    const next = { ...current, ...patch };
    if (patch.clearKey) next.apiKey = '';
    delete next.clearKey;
    next.updatedAt = nowIso();
    await fs.writeFile(configPath, JSON.stringify(next, null, 2), 'utf8');
    return next;
  }

  function publicConfig(cfg) {
    return {
      provider: cfg.provider,
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      temperature: cfg.temperature,
      hasKey: Boolean(cfg.apiKey),
      keyHint: cfg.apiKey ? `••••${cfg.apiKey.slice(-4)}` : '',
      updatedAt: cfg.updatedAt,
    };
  }

  function projectPath(id) {
    return path.join(projectsDir, `${id}.json`);
  }

  async function readProject(id) {
    try {
      const raw = await fs.readFile(projectPath(id), 'utf8');
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async function writeProject(project) {
    const tmp = projectPath(project.id) + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(project), 'utf8');
    await fs.rename(tmp, projectPath(project.id));
  }

  async function listProjects() {
    const entries = await fs.readdir(projectsDir).catch(() => []);
    const items = [];
    for (const name of entries) {
      if (!name.endsWith('.json')) continue;
      const p = await readProject(name.slice(0, -5));
      if (!p) continue;
      items.push({
        id: p.id,
        name: p.name || '未命名演示',
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        slideCount: Array.isArray(p.slides) ? p.slides.length : 0,
        themeId: p.theme?.id || p.themeId || 'swiss',
        cover: p.slides?.[0]?.title || '',
        accent: p.theme?.overrides?.accent || null,
        tags: p.tags || [],
      });
    }
    items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return items;
  }

  async function listInstalledSkills() {
    const entries = await fs.readdir(skillsDir).catch(() => []);
    const out = [];
    for (const name of entries) {
      if (!name.endsWith('.json')) continue;
      try {
        const rec = JSON.parse(await fs.readFile(path.join(skillsDir, name), 'utf8'));
        out.push(rec);
      } catch {
        /* ignore corrupted skill cache */
      }
    }
    out.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    return out;
  }

  async function installGithubSkill(body) {
    let spec;
    let custom = false;
    let fromMarket = false;
    if (body?.id) {
      const found = SKILL_CATALOG.find((s) => s.id === body.id);
      if (!found) throw Object.assign(new Error('未找到该技能'), { status: 404 });
      spec = { ...found };
    } else if (body?.marketId) {
      const found = (body._entry && body._entry.id === body.marketId)
        ? body._entry
        : await market.resolveEntry(body.marketId);
      if (!found) throw Object.assign(new Error('技能市场中没有找到该技能，请刷新市场后重试'), { status: 404 });
      spec = { ...found };
      fromMarket = true;
    } else {
      const parsed = parseGithubUrl(body?.repoUrl);
      if (!parsed) throw Object.assign(new Error('请输入有效的 GitHub 仓库链接，例如 https://github.com/owner/repo'), { status: 400 });
      custom = true;
      spec = {
        id: `${parsed.owner}-${parsed.repo}`.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 70),
        name: parsed.repo,
        repo: `${parsed.owner}/${parsed.repo}`,
        repoUrl: `https://github.com/${parsed.owner}/${parsed.repo}`,
        branch: parsed.branch || body?.branch || '',
        path: parsed.path || '',
        files: null,
        license: '见仓库',
        description: '',
        tags: ['GitHub 自定义'],
        accent: '#8B7CFF',
      };
    }
    const [owner, repo] = spec.repo.split('/');
    let repoInfo = null;
    try {
      const metaRes = await fetchWithTimeout(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: { 'User-Agent': 'PowerHTML/1.0', Accept: 'application/vnd.github+json' },
      }, 12000, githubFetch);
      if (metaRes.ok) repoInfo = await metaRes.json();
    } catch {
      /* GitHub API 限流或离线时，回退到 raw 拉取 */
    }
    const branches = [...new Set([spec.branch, repoInfo?.default_branch, 'main', 'master'].filter(Boolean))];
    let files = spec.files;
    if (!files) {
      const p = spec.path ? `${spec.path}/` : '';
      files = [`${p}SKILL.md`, `${p}README.md`];
      if (spec.path) files.push('SKILL.md');
    }
    let resolvedBranch = branches[0];
    let resolvedPathPrefix = spec.path ? `${spec.path}/` : '';
    let fetched = [];
    let lastError = null;
    for (const branch of branches) {
      // 同一分支下并行拉取 SKILL.md / README.md，单个文件超时不影响其它文件
      const results = await Promise.all(files.map(async (rel) => {
        const r = await fetchGithubFile(owner, repo, branch, rel, githubFetch);
        if (r.ok) return { path: rel, content: r.content, size: r.content.length };
        lastError = `${r.error || '下载失败'} · ${rel}`;
        return null;
      }));
      const attempt = results.filter(Boolean);
      if (attempt.length) {
        // 保持 SKILL.md 在前，其余按原顺序
        attempt.sort((a, b) => (/SKILL\.md$/i.test(b.path) ? 1 : 0) - (/SKILL\.md$/i.test(a.path) ? 1 : 0));
        fetched = attempt;
        resolvedBranch = branch;
        break;
      }
    }
    if (!fetched.length) {
      throw Object.assign(new Error(`无法从 GitHub 下载技能文件（${lastError || '仓库可能不存在或文件路径不符'}）`), { status: 502 });
    }
    const mainFile = fetched.find((f) => /SKILL\.md$/i.test(f.path)) || fetched.find((f) => /README\.md$/i.test(f.path)) || fetched[0];
    const fm = parseFrontmatter(mainFile.content);
    const cleanRepoDesc = String(repoInfo?.description || '').trim();
    const firstHeading = mainFile.content.match(/^#\s+(.+)$/m)?.[1]?.trim();
    const useSpecName = Boolean(body?.id || body?.marketId || fromMarket);
    const displayName = (useSpecName ? (spec.name || '') : (fm.name || (firstHeading && firstHeading.length < 32 ? firstHeading : spec.name))) || spec.name || 'GitHub 技能';
    const rawDesc = spec.description || cleanRepoDesc || fm.description || '来自 GitHub 的开源设计 / 演示技能。';
    const guessed = guessMarketProfile({ name: displayName, description: rawDesc, topics: spec.topics || [], id: spec.repo });
    const styleProfile = spec.styleProfile
      ? { themeId: spec.styleProfile.themeId, overrides: spec.styleProfile.overrides || {}, preferLayouts: spec.styleProfile.preferLayouts || guessed.preferLayouts }
      : { themeId: guessed.themeId, overrides: guessed.overrides || {}, preferLayouts: guessed.preferLayouts };
    let old = null;
    try { old = JSON.parse(await fs.readFile(path.join(skillsDir, `${body?.id || body?.marketId || spec.id}.json`), 'utf8')); } catch { /* new install */ }
    const record = {
      id: body?.id || body?.marketId || spec.id,
      name: String(displayName).slice(0, 60),
      repo: spec.repo,
      repoUrl: spec.repoUrl,
      sourceUrl: custom ? `${spec.repoUrl}${spec.path ? `/tree/${resolvedBranch}/${spec.path}` : ''}` : spec.repoUrl,
      branch: resolvedBranch,
      path: spec.path || '',
      description: rawDesc,
      purpose: spec.purpose || `开源设计 / 演示技能：${rawDesc}`,
      tags: spec.tags || ['GitHub 自定义'],
      category: spec.category || (custom ? '自定义 GitHub' : 'GitHub 技能'),
      license: repoInfo?.license?.spdx_id && repoInfo.license.spdx_id !== 'NOASSERTION' ? repoInfo.license.spdx_id : spec.license,
      stars: repoInfo?.stargazers_count ?? spec.stars ?? old?.stars ?? null,
      accent: spec.accent || old?.accent || guessed.accent || '#8B7CFF',
      kind: 'github',
      source: custom ? 'custom' : 'market',
      entryType: spec.entryType || (custom ? 'custom' : 'curated'),
      discovered: Boolean(spec.discovered),
      featured: Boolean(spec.featured),
      styleProfile,
      sample: spec.sample || old?.sample || guessed.sample || null,
      upstreamPushedAt: spec.pushedAt || repoInfo?.pushed_at || old?.upstreamPushedAt || null,
      autoUpdate: old?.autoUpdate !== false,
      files: fetched,
      mainFile: mainFile.path,
      installedAt: old?.installedAt || nowIso(),
      updatedAt: nowIso(),
    };
    await fs.writeFile(path.join(skillsDir, `${record.id}.json`), JSON.stringify(record), 'utf8');
    return record;
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '80mb' }));

  // ---------- 健康检查 ----------
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, name: 'Power HTML', version: '1.0.0', dataDir, mode: process.env.POWERHTML_DESKTOP === '1' ? 'desktop' : 'browser' });
  });

  // ---------- 项目存储 ----------
  app.get('/api/projects', async (_req, res) => {
    try {
      res.json({ projects: await listProjects() });
    } catch (e) {
      res.status(500).json({ error: { message: e.message } });
    }
  });

  app.post('/api/projects', async (req, res) => {
    try {
      const project = req.body?.project || req.body;
      if (!project || typeof project !== 'object') return res.status(400).json({ error: { message: '缺少项目数据' } });
      let id = safeId(project.id) || `deck-${crypto.randomBytes(4).toString('hex')}`;
      if (existsSync(projectPath(id))) id = `${id}-${crypto.randomBytes(2).toString('hex')}`;
      const now = nowIso();
      const saved = { ...project, id, name: project.name || '未命名演示', createdAt: project.createdAt || now, updatedAt: now };
      await writeProject(saved);
      res.status(201).json({ project: saved });
    } catch (e) {
      res.status(500).json({ error: { message: e.message } });
    }
  });

  app.get('/api/projects/:id', async (req, res) => {
    const id = safeId(req.params.id);
    if (!id) return res.status(400).json({ error: { message: '无效的项目 ID' } });
    const project = await readProject(id);
    if (!project) return res.status(404).json({ error: { message: '项目不存在' } });
    res.json({ project });
  });

  app.put('/api/projects/:id', async (req, res) => {
    const id = safeId(req.params.id);
    if (!id) return res.status(400).json({ error: { message: '无效的项目 ID' } });
    try {
      const project = req.body?.project || req.body;
      if (!project || typeof project !== 'object') return res.status(400).json({ error: { message: '缺少项目数据' } });
      const saved = { ...project, id, name: project.name || '未命名演示', updatedAt: nowIso() };
      await writeProject(saved);
      res.json({ project: saved });
    } catch (e) {
      res.status(500).json({ error: { message: e.message } });
    }
  });

  app.delete('/api/projects/:id', async (req, res) => {
    const id = safeId(req.params.id);
    if (!id) return res.status(400).json({ error: { message: '无效的项目 ID' } });
    try {
      await fs.unlink(projectPath(id));
      res.json({ ok: true });
    } catch (e) {
      if (e.code === 'ENOENT') return res.status(404).json({ error: { message: '项目不存在' } });
      res.status(500).json({ error: { message: e.message } });
    }
  });

  // ---------- 设置 ----------
  app.get('/api/settings', async (_req, res) => {
    const cfg = await readConfig();
    res.json({ settings: publicConfig(cfg), dataDir });
  });

  app.put('/api/settings', async (req, res) => {
    try {
      const b = req.body || {};
      const patch = {};
      if (typeof b.provider === 'string') patch.provider = b.provider;
      if (typeof b.baseUrl === 'string') patch.baseUrl = b.baseUrl.trim();
      if (typeof b.model === 'string') patch.model = b.model.trim();
      if (typeof b.temperature === 'number' && Number.isFinite(b.temperature)) patch.temperature = Math.max(0, Math.min(2, b.temperature));
      if (typeof b.apiKey === 'string' && b.apiKey.trim()) patch.apiKey = b.apiKey.trim();
      if (b.clearKey) patch.clearKey = true;
      const next = await writeConfig(patch);
      res.json({ settings: publicConfig(next) });
    } catch (e) {
      res.status(500).json({ error: { message: e.message } });
    }
  });

  // ---------- AI 代理（OpenAI 兼容，流式透传） ----------
  app.post('/api/ai/chat', async (req, res) => {
    const cfg = await readConfig();
    const body = req.body || {};
    const baseUrl = (body.baseUrl && typeof body.baseUrl === 'string' ? body.baseUrl : cfg.baseUrl || '').trim();
    const url = normalizeChatUrl(baseUrl);
    if (!url) return res.status(400).json({ error: { code: 'NO_BASE_URL', message: '请先在设置中填写模型接口地址（Base URL）。' } });
    const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(baseUrl);
    if (!cfg.apiKey && !isLocal) {
      return res.status(400).json({ error: { code: 'NO_API_KEY', message: '尚未配置 API Key。请点击右上角「设置」填入你的 OpenAI 兼容接口信息。' } });
    }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return res.status(400).json({ error: { message: 'messages 不能为空' } });
    const payload = {
      model: cfg.model || 'gpt-4.1-mini',
      messages,
      temperature: typeof body.temperature === 'number' ? body.temperature : cfg.temperature ?? 0.4,
      stream: true,
    };
    if (Array.isArray(body.tools) && body.tools.length) payload.tools = body.tools;
    if (body.tool_choice) payload.tool_choice = body.tool_choice;
    if (body.max_tokens) payload.max_tokens = body.max_tokens;
    if (body.parallel_tool_calls !== undefined) payload.parallel_tool_calls = body.parallel_tool_calls;

    const ac = new AbortController();
    let finished = false;
    req.on('close', () => {
      if (!finished) ac.abort();
    });
    try {
      const headers = { 'Content-Type': 'application/json', Accept: 'text/event-stream' };
      if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
      const upstream = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload), signal: ac.signal });
      if (!upstream.ok) {
        const raw = await upstream.text().catch(() => '');
        return res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          error: { message: extractErrorMessage(raw, upstream.status), upstreamStatus: upstream.status, code: 'UPSTREAM_ERROR' },
        });
      }
      res.status(200);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      if (!upstream.body) {
        res.end();
        finished = true;
        return;
      }
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (res.writableEnded) break;
          res.write(Buffer.from(value));
        }
      } catch (streamErr) {
        if (streamErr?.name !== 'AbortError') {
          try {
            res.write(`data: ${JSON.stringify({ error: { message: streamErr.message || '流式传输中断' } })}\n\n`);
          } catch {
            /* noop */
          }
        }
      } finally {
        finished = true;
        res.end();
      }
    } catch (e) {
      finished = true;
      if (e?.name === 'AbortError') return;
      if (!res.headersSent) {
        const hint = /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(e?.message || '')
          ? '无法连接到模型接口，请检查 Base URL、网络或本地模型服务是否已启动。'
          : e?.message || 'AI 请求失败';
        res.status(502).json({ error: { message: hint, code: 'NETWORK_ERROR' } });
      } else {
        res.end();
      }
    }
  });

  // ---------- 原文件解析（文稿 / 论文 / 文章 / PPT） ----------
  app.post('/api/extract', async (req, res) => {
    try {
      const { fileName, dataBase64, mime } = req.body || {};
      if (!fileName || !dataBase64) return res.status(400).json({ error: { message: '缺少文件内容' } });
      const b64 = String(dataBase64).replace(/^data:[^,]*,/, '');
      const buffer = Buffer.from(b64, 'base64');
      const doc = await extractDocument({ fileName, buffer, mime });
      res.json({ ok: true, document: doc });
    } catch (e) {
      res.status(422).json({ error: { message: e?.message || '文件解析失败' } });
    }
  });

  // ---------- Skill Market（精选 GitHub 技能 + 定期刷新 / 自动更新） ----------
  async function skillsPayload(extra = {}) {
    const installed = await listInstalledSkills();
    const pkg = await market.getPackage();
    const { entries, ...rest } = pkg;
    return {
      catalog: entries,
      installed,
      market: {
        ...(pkg.status || {}),
        updatedAt: pkg.updatedAt || null,
        lastCheckedAt: pkg.lastCheckedAt || null,
        lastError: pkg.lastError || null,
        sources: pkg.sources || null,
        intervalMs: pkg.status?.intervalMs || market.intervalMs,
      },
      ...extra,
    };
  }

  app.get('/api/skills', async (_req, res) => {
    try {
      res.json(await skillsPayload());
    } catch (e) {
      res.status(500).json({ error: { message: e.message } });
    }
  });

  app.post('/api/skills/market/refresh', async (req, res) => {
    try {
      const pkg = await market.refresh({ trigger: req.body?.trigger === 'schedule' ? 'schedule' : 'manual', skipAutoUpdate: req.body?.skipAutoUpdate === true });
      const installed = await listInstalledSkills();
      const status = market.statusOf(pkg);
      res.json({
        catalog: pkg.entries,
        installed,
        market: { ...status, updatedAt: pkg.updatedAt || nowIso(), lastCheckedAt: pkg.lastCheckedAt || nowIso(), lastError: pkg.lastError || null, sources: pkg.sources || null },
        autoUpdated: pkg.autoUpdated || [],
        lastError: pkg.lastError || null,
      });
    } catch (e) {
      res.status(502).json({ error: { message: e.message || '刷新技能市场失败' } });
    }
  });

  app.post('/api/skills/update-all', async (_req, res) => {
    try {
      const installed = await listInstalledSkills();
      const updated = [];
      const failed = [];
      for (const rec of installed) {
        if (!rec?.repo) continue;
        try {
          const body = rec.source === 'custom' ? { repoUrl: rec.sourceUrl || rec.repoUrl } : { marketId: rec.id };
          const next = await installGithubSkill(body);
          updated.push({ id: next.id, name: next.name, updatedAt: next.updatedAt });
        } catch (e) {
          failed.push({ id: rec.id, name: rec.name, message: e?.message || '更新失败' });
        }
      }
      res.json({ updated, failed, installed: await listInstalledSkills() });
    } catch (e) {
      res.status(500).json({ error: { message: e.message || '更新已安装技能失败' } });
    }
  });

  app.post('/api/skills/install', async (req, res) => {
    try {
      const record = await installGithubSkill(req.body || {});
      res.json({ skill: record });
    } catch (e) {
      res.status(e.status || 500).json({ error: { message: e.message || '下载技能失败' } });
    }
  });

  app.delete('/api/skills/:id', async (req, res) => {
    const id = safeId(req.params.id);
    if (!id) return res.status(400).json({ error: { message: '无效的技能 ID' } });
    try {
      await fs.unlink(path.join(skillsDir, `${id}.json`));
      res.json({ ok: true });
    } catch (e) {
      if (e.code === 'ENOENT') return res.status(404).json({ error: { message: '技能未安装' } });
      res.status(500).json({ error: { message: e.message } });
    }
  });

  // ---------- 静态站点 ----------
  app.use('/api', (_req, res) => res.status(404).json({ error: { message: 'API 不存在' } }));
  if (existsSync(staticDir)) {
    app.use(express.static(staticDir, { index: false, maxAge: 0 }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  } else {
    app.get('*', (_req, res) => {
      res.status(200).type('text/plain; charset=utf-8').send('Power HTML 服务已启动。开发模式请访问 Vite 地址（默认 http://127.0.0.1:5173）；生产模式请先执行 npm run build。');
    });
  }

  const server = await new Promise((resolve, reject) => {
    const s = app.listen(port, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  const actualPort = server.address().port;
  const url = `http://127.0.0.1:${actualPort}`;
  const stopMarket = market.startSchedule();
  server.on('close', () => { try { stopMarket(); } catch { /* ignore */ } });
  if (!options.silent && !process.env.POWERHTML_DESKTOP) {
    console.log(`\n  Power HTML server · ${url}`);
    console.log(`  data: ${dataDir}`);
    if (process.env.POWERHTML_OPEN === '1') {
      const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
      exec(cmd, () => {});
    } else if (existsSync(staticDir)) {
      console.log('  在浏览器打开上面的地址即可使用（本地浏览器版）。');
    } else {
      console.log('  开发模式：另开终端执行 npm run dev:client，然后访问 http://127.0.0.1:5173');
    }
  }
  return { server, app, port: actualPort, url, dataDir, market };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  startServer().catch((err) => {
    console.error('Power HTML server failed to start:', err);
    process.exit(1);
  });
}