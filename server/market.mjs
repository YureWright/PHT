/**
 * Power HTML · Skill Market 服务
 *  - 合并「精选 GitHub 技能」与「GitHub 搜索发现」为统一市场目录
 *  - 定期（默认 6 小时）从 GitHub 刷新 stars / 分支 / 最近提交 / 许可证，并自动更新已安装技能
 *  - 离线或 GitHub 限流时平滑降级到本地缓存 / 精选基线，不影响编辑器使用
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { SKILL_CATALOG, MARKET_QUERIES, guessMarketProfile } from './skill-catalog.mjs';

const DEFAULT_INTERVAL = 6 * 60 * 60 * 1000;
const MAX_DISCOVERED = 12;

function nowIso() { return new Date().toISOString(); }
function shortDesc(s = '', max = 120) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
function mapLicense(info, fallback = '见仓库') {
  const spdx = info?.license?.spdx_id;
  if (spdx && spdx !== 'NOASSERTION') return spdx;
  const name = info?.license?.name;
  return name || fallback;
}

export function createMarketService({
  dataDir,
  catalog = SKILL_CATALOG,
  installSkill,
  listInstalled,
  intervalMs = Number(process.env.POWERHTML_SKILL_MARKET_INTERVAL_MS) || DEFAULT_INTERVAL,
  fetchImpl = fetch,
  enableTimers = true,
  initialDelayMs = 4000,
  githubToken = process.env.GITHUB_TOKEN || process.env.POWERHTML_GITHUB_TOKEN || '',
} = {}) {
  const cacheFile = path.join(dataDir, 'skill-market.json');
  const interval = Math.max(30 * 1000, Number(intervalMs) || DEFAULT_INTERVAL);
  let refreshing = false;
  let refreshingPromise = null;
  let timerHandles = [];

  const curatedBase = () => catalog.map((spec) => ({
    ...spec,
    entryType: 'curated',
    discovered: false,
    sourceUrl: spec.repoUrl,
    stars: null,
    pushedAt: null,
    language: null,
    topics: [],
  }));

  async function readCache() {
    try {
      const raw = await fs.readFile(cacheFile, 'utf8');
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.entries)) return null;
      return data;
    } catch {
      return null;
    }
  }

  function fallbackPackage(prev = null) {
    const prevById = new Map((prev?.entries || []).map((e) => [e.id, e]));
    const curated = curatedBase().map((e) => {
      const old = prevById.get(e.id);
      return old ? { ...e, stars: old.stars ?? null, pushedAt: old.pushedAt ?? null, license: old.license || e.license, githubDescription: old.githubDescription || '' } : e;
    });
    const discovered = (prev?.entries || []).filter((e) => e.entryType === 'discovered');
    return {
      entries: [...curated, ...discovered],
      updatedAt: prev?.updatedAt || null,
      lastCheckedAt: prev?.lastCheckedAt || null,
      lastError: prev?.lastError || null,
      sources: prev?.sources || { meta: 'pending', search: 'pending' },
    };
  }

  function statusOf(pkg) {
    const nextCheckAt = pkg?.lastCheckedAt ? new Date(Math.min(Date.now() + interval, Date.parse(pkg.lastCheckedAt) + interval)).toISOString() : new Date(Date.now() + 5000).toISOString();
    return {
      updatedAt: pkg?.updatedAt || null,
      lastCheckedAt: pkg?.lastCheckedAt || null,
      lastError: pkg?.lastError || null,
      sources: pkg?.sources || null,
      nextCheckAt,
      intervalMs: interval,
      refreshing,
      autoUpdate: true,
      discoveredCount: (pkg?.entries || []).filter((e) => e.entryType === 'discovered').length,
      catalogCount: (pkg?.entries || []).length,
    };
  }

  async function ghJson(url) {
    const headers = { 'User-Agent': 'PowerHTML/1.0', Accept: 'application/vnd.github+json' };
    if (githubToken) headers.Authorization = `Bearer ${githubToken}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetchImpl(url, { headers, signal: ctrl.signal });
      if (!res.ok) {
        let msg = `HTTP ${res.status}`;
        try {
          const data = await res.json();
          if (data?.message) msg += ` ${String(data.message).slice(0, 80)}`;
        } catch { /* ignore */ }
        throw new Error(msg);
      }
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function discoveredId(fullName) {
    return `gh-${String(fullName).toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}`.slice(0, 70);
  }
  function isRelevantRepo(item) {
    if (!item || item.archived || item.disabled) return false;
    if (!item.full_name || item.full_name.includes('/') === false) return false;
    if ((item.stargazers_count || 0) < 8) return false;
    const text = `${item.name || ''} ${item.description || ''} ${(item.topics || []).join(' ')}`;
    return /(ppt|slides?|deck|presentation|keynote|powerpoint|幻灯片|演示)/i.test(text);
  }
  function mapDiscovered(item) {
    const profile = guessMarketProfile({
      name: item.name || item.full_name,
      description: item.description || '',
      topics: item.topics || [],
      id: item.full_name,
    });
    const desc = shortDesc(item.description || `GitHub 上发现的演示 / 幻灯片相关开源技能仓库（${item.full_name}）`, 120);
    const label = String(item.name || item.full_name.split('/')[1] || 'GitHub Skill').replace(/[-_]+/g, ' ').slice(0, 28);
    const sample = profile.sample || guessMarketProfile({ name: label, description: desc, id: item.full_name }).sample;
    return {
      id: discoveredId(item.full_name),
      name: label,
      repo: item.full_name,
      repoUrl: item.html_url || `https://github.com/${item.full_name}`,
      branch: item.default_branch || 'main',
      path: '',
      files: null,
      license: mapLicense(item, '见仓库'),
      description: desc,
      purpose: `GitHub 发现：${desc}`,
      tags: ['GitHub 发现', profile.themeId === 'signal' ? '研究/商务' : profile.themeId === 'ink' ? '编辑/叙事' : profile.themeId === 'terminal' ? '技术/极客' : profile.themeId === 'coral' ? '品牌/发布' : profile.themeId === 'chalk' ? '教学/课程' : '演示设计'],
      category: 'GitHub 发现',
      accent: profile.accent,
      featured: false,
      version: (item.pushed_at || '').slice(0, 10) || 'latest',
      styleProfile: { themeId: profile.themeId, overrides: profile.overrides, preferLayouts: profile.preferLayouts },
      sample,
      entryType: 'discovered',
      discovered: true,
      stars: item.stargazers_count || 0,
      pushedAt: item.pushed_at || null,
      language: item.language || null,
      topics: (item.topics || []).slice(0, 8),
      sourceUrl: item.html_url || `https://github.com/${item.full_name}`,
    };
  }

  async function doRefresh({ trigger = 'manual', skipAutoUpdate = false } = {}) {
    const prev = await readCache();
    const prevEntries = prev?.entries || [];
    const prevById = new Map(prevEntries.map((e) => [e.id, e]));
    const errors = [];
    const sources = { meta: 'failed', search: 'failed' };

    // 1) 精选目录元数据
    const metaResults = await Promise.allSettled(catalog.map(async (spec) => {
      const info = await ghJson(`https://api.github.com/repos/${spec.repo}`);
      return { spec, info };
    }));
    const metaById = new Map();
    metaResults.forEach((r, i) => {
      const spec = catalog[i];
      if (r.status === 'fulfilled') metaById.set(spec.id, r.value.info);
      else errors.push(`repo ${spec.repo}: ${r.reason?.message || 'failed'}`);
    });
    if (metaResults.some((r) => r.status === 'fulfilled')) sources.meta = 'ok';

    const curated = catalog.map((spec) => {
      const info = metaById.get(spec.id);
      const old = prevById.get(spec.id) || {};
      return {
        ...spec,
        entryType: 'curated',
        discovered: false,
        sourceUrl: spec.repoUrl,
        branch: info?.default_branch || old.branch || spec.branch,
        description: spec.description || shortDesc(info?.description || '', 120),
        purpose: spec.purpose || spec.description,
        githubDescription: shortDesc(info?.description || old.githubDescription || '', 160),
        license: info ? mapLicense(info, spec.license) : (old.license || spec.license),
        stars: info ? (info.stargazers_count ?? old.stars ?? null) : (old.stars ?? null),
        pushedAt: info?.pushed_at || old.pushedAt || null,
        language: info?.language || old.language || null,
        topics: info?.topics || old.topics || [],
        version: (info?.pushed_at || old.pushedAt || '').slice(0, 10) || spec.version || '1.0',
        featured: spec.featured !== false && spec.id !== 'pptist',
      };
    });

    // 2) GitHub 搜索发现（相关演示技能仓库）
    const searchResults = await Promise.allSettled(MARKET_QUERIES.map((q) =>
      ghJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=8`)
    ));
    const knowRepos = new Set(catalog.map((s) => String(s.repo).toLowerCase()));
    const discoveredMap = new Map();
    let searchOk = 0;
    searchResults.forEach((r, i) => {
      if (r.status !== 'fulfilled') {
        errors.push(`search[${i}]: ${r.reason?.message || 'failed'}`);
        return;
      }
      searchOk += 1;
      for (const item of (r.value?.items || [])) {
        if (!isRelevantRepo(item)) continue;
        const key = String(item.full_name).toLowerCase();
        if (knowRepos.has(key)) continue;
        const id = discoveredId(item.full_name);
        const old = prevById.get(id);
        const mapped = mapDiscovered(item);
        if (old) {
          // 保留此前推断的 styleProfile / sample，避免每次刷新样式跳动
          mapped.styleProfile = old.styleProfile || mapped.styleProfile;
          mapped.sample = old.sample || mapped.sample;
          mapped.accent = old.accent || mapped.accent;
        }
        discoveredMap.set(id, mapped);
      }
    });
    if (searchOk > 0) sources.search = 'ok';
    let discovered;
    if (searchOk > 0) {
      discovered = [...discoveredMap.values()].sort((a, b) => (b.stars || 0) - (a.stars || 0)).slice(0, MAX_DISCOVERED);
      // 如果本次搜索为空但旧缓存有内容（可能被限流返回空），保留旧发现
      if (!discovered.length) discovered = prevEntries.filter((e) => e.entryType === 'discovered');
    } else {
      discovered = prevEntries.filter((e) => e.entryType === 'discovered');
    }

    const entries = [...curated, ...discovered];
    const lastError = errors.length ? shortDesc(errors.slice(0, 3).join(' · '), 260) : null;
    const cache = {
      updatedAt: nowIso(),
      lastCheckedAt: nowIso(),
      lastError,
      sources,
      entries,
      trigger,
    };

    // 3) 自动更新已安装且上游有更新的技能
    const autoUpdated = [];
    if (!skipAutoUpdate && typeof installSkill === 'function' && typeof listInstalled === 'function') {
      try {
        const installed = await listInstalled();
        const byRepo = new Map(entries.map((e) => [String(e.repo).toLowerCase(), e]));
        for (const rec of installed) {
          if (!rec?.repo) continue;
          if (rec.autoUpdate === false) continue;
          const entry = byRepo.get(String(rec.repo).toLowerCase());
          if (!entry) continue;
          if (!entry.pushedAt || rec.upstreamPushedAt === entry.pushedAt) continue;
          try {
            const next = await installSkill({ marketId: entry.id, _entry: entry, autoUpdate: true });
            autoUpdated.push({ id: next.id, name: next.name, upstreamPushedAt: entry.pushedAt });
          } catch (e) {
            errors.push(`auto-update ${rec.name || rec.id}: ${e?.message || 'failed'}`);
          }
        }
      } catch (e) {
        errors.push(`auto-update: ${e?.message || 'failed'}`);
      }
    }
    cache.lastError = errors.length ? shortDesc(errors.slice(0, 3).join(' · '), 260) : null;
    cache.autoUpdated = autoUpdated;
    const tmp = cacheFile + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(cache, null, 2), 'utf8');
    await fs.rename(tmp, cacheFile);
    return { ...cache, autoUpdated };
  }

  function refresh(opts = {}) {
    if (refreshingPromise) return refreshingPromise;
    refreshing = true;
    refreshingPromise = doRefresh(opts)
      .catch((e) => {
        // 刷新失败也要保留可用基线
        return { ...fallbackPackage(null), lastError: e?.message || '刷新失败', autoUpdated: [] };
      })
      .finally(() => {
        refreshing = false;
        refreshingPromise = null;
      });
    return refreshingPromise;
  }

  async function getPackage() {
    const cache = await readCache();
    if (cache) return { entries: cache.entries, updatedAt: cache.updatedAt, lastCheckedAt: cache.lastCheckedAt, lastError: cache.lastError, sources: cache.sources, status: statusOf(cache) };
    const base = fallbackPackage(null);
    return { ...base, status: statusOf(base) };
  }

  async function getMarket() {
    return getPackage();
  }

  async function resolveEntry(idOrRepo) {
    const key = String(idOrRepo || '').trim();
    if (!key) return null;
    const cache = await readCache();
    const entries = cache?.entries?.length ? cache.entries : fallbackPackage(null).entries;
    return entries.find((e) => e.id === key || e.repo?.toLowerCase() === key.toLowerCase()) || catalog.find((s) => s.id === key) || null;
  }

  function startSchedule() {
    if (!enableTimers) return () => {};
    const check = async () => {
      try {
        const cache = await readCache();
        const last = cache?.lastCheckedAt ? Date.parse(cache.lastCheckedAt) : 0;
        if (!cache || !last || Date.now() - last >= interval) refresh({ trigger: 'schedule' }).catch(() => {});
      } catch { /* ignore */ }
    };
    const init = setTimeout(check, Math.max(1000, initialDelayMs));
    init.unref?.();
    const tick = setInterval(() => { refresh({ trigger: 'schedule' }).catch(() => {}); }, interval);
    tick.unref?.();
    timerHandles = [init, tick];
    return () => { for (const h of timerHandles) { clearTimeout(h); clearInterval(h); } timerHandles = []; };
  }

  return { getMarket, getPackage, refresh, resolveEntry, startSchedule, statusOf, intervalMs: interval, cacheFile };
}