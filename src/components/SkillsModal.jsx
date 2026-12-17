import React, { useMemo, useState } from 'react';
import Icon from '../icons.jsx';
import { Modal } from './Modals.jsx';
import SkillSamplePreview from './SkillSamplePreview.jsx';
import { BUILTIN_SKILLS } from '../agent.js';
import { timeAgo, formatBytes } from '../utils.js';

const SAMPLE_KIND_LABEL = {
  cover: '封面', statement: '观点', agenda: '目录', section: '章节', threeCards: '三卡并列', twoCol: '双栏要点',
  metrics: '数据指标', timeline: '时间线', compare: '对比', process: '流程', bars: '柱状图', quote: '引用',
  table: '表格', closing: '结尾', imageHero: '主视觉',
};

function clipText(s = '', max = 100) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function entrySampleOf(entryOrInstalled) {
  if (entryOrInstalled?.sample) return entryOrInstalled;
  return {
    name: entryOrInstalled?.name || 'Skill',
    purpose: entryOrInstalled?.purpose || entryOrInstalled?.description || '',
    styleProfile: entryOrInstalled?.styleProfile,
    sample: {
      kind: 'statement',
      content: {
        kicker: 'SKILL SAMPLE · 风格样例',
        quote: clipText(entryOrInstalled?.purpose || entryOrInstalled?.name || 'Skill 风格', 34),
        summary: clipText(entryOrInstalled?.description || '', 80),
        tags: (entryOrInstalled?.tags || []).slice(0, 3),
      },
    },
  };
}

function SkillTags({ skill, max = 4 }) {
  const tags = (skill.tags || []).filter((t) => !/^(内置|GitHub 发现|GitHub 自定义)$/.test(t)).slice(0, max);
  if (!tags.length) return null;
  return <>{tags.map((t) => <span key={t} className="skill-tag soft">{t}</span>)}</>;
}

export function SkillsModal({
  project, installedSkills = [], catalog = [], market = null,
  onToggleSkill, onInstallSkill, onRemoveSkill, onRefreshMarket, onUpdateAll, onReload, onClose,
}) {
  const [tab, setTab] = useState('market');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [updatingAll, setUpdatingAll] = useState(false);
  const [previewId, setPreviewId] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const enabled = new Set(project?.enabledSkillIds || []);
  const installedById = useMemo(() => Object.fromEntries(installedSkills.map((s) => [s.id, s])), [installedSkills]);
  const installedByRepo = useMemo(() => Object.fromEntries(installedSkills.map((s) => [String(s.repo || '').toLowerCase(), s])), [installedSkills]);

  const doInstall = async (payload, key) => {
    setBusy(key);
    setError('');
    try {
      await onInstallSkill?.(payload);
      setUrl('');
    } catch (e) {
      setError(e?.message || '安装失败');
    } finally {
      setBusy('');
    }
  };
  const installFromUrl = () => {
    const v = url.trim();
    if (!v) { setError('请输入 GitHub 仓库链接'); return; }
    doInstall({ repoUrl: v }, 'url');
  };
  const reinstallInstalled = (s) => {
    const payload = s.source === 'custom' || !s.source ? { repoUrl: s.sourceUrl || s.repoUrl } : { marketId: s.id };
    return doInstall(payload, s.id);
  };
  const doRefreshMarket = async () => {
    setRefreshing(true); setError(''); setNotice('');
    try {
      const res = await onRefreshMarket?.();
      const count = res?.catalog?.length ?? res?.market?.catalogCount;
      const auto = res?.autoUpdated?.length || res?.updatedCount || 0;
      setNotice(`市场已刷新${count ? ` · 共 ${count} 个技能` : ''}${auto ? ` · 自动更新 ${auto} 个已安装技能` : ''}`);
    } catch (e) {
      setError(e?.message || '刷新市场失败，请检查网络后重试');
    } finally {
      setRefreshing(false);
    }
  };
  const doUpdateAll = async () => {
    setUpdatingAll(true); setError(''); setNotice('');
    try {
      const res = await onUpdateAll?.();
      const updated = Array.isArray(res?.updated) ? res.updated.length : (res?.updatedCount ?? 0);
      const failed = res?.failed?.length || 0;
      const checked = res?.installed?.length ?? res?.checked ?? installedSkills.length;
      setNotice(`已检查 ${checked} 个已安装技能，更新 ${updated} 个${failed ? `，失败 ${failed} 个（可能网络或仓库不可用）` : ''}`);
    } catch (e) {
      setError(e?.message || '批量更新失败');
    } finally {
      setUpdatingAll(false);
    }
  };
  const previewSkill = (id) => setPreviewId(previewId === id ? '' : id);

  const marketFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((c) => {
      if (filter === 'curated' && c.entryType !== 'curated') return false;
      if (filter === 'discovered' && c.entryType !== 'discovered') return false;
      if (!q) return true;
      return `${c.name} ${c.repo} ${c.description || ''} ${c.purpose || ''} ${(c.tags || []).join(' ')}`.toLowerCase().includes(q);
    });
  }, [catalog, filter, query]);

  const intervalHours = Math.max(1, Math.round((Number(market?.intervalMs) || 21600000) / 3600000));
  const curatedCount = catalog.filter((c) => c.entryType === 'curated').length;
  const discoveredCount = catalog.filter((c) => c.entryType === 'discovered').length;

  return (
    <Modal
      title="Skill Market · 设计技能市场"
      subtitle="每个 Skill 都说明「作用」并附带 16:9 效果样例；市场定期从 GitHub 刷新目录并自动更新已安装技能"
      icon="puzzle"
      size="xl"
      onClose={onClose}
    >
      <div className="skills-top">
        <div className="seg-tabs">
          <button type="button" className={tab === 'market' ? 'on' : ''} onClick={() => setTab('market')}>Skill Market <em>{catalog.length}</em></button>
          <button type="button" className={tab === 'builtin' ? 'on' : ''} onClick={() => setTab('builtin')}>内置技能 <em>{BUILTIN_SKILLS.length}</em></button>
          <button type="button" className={tab === 'installed' ? 'on' : ''} onClick={() => setTab('installed')}>已安装 GitHub <em>{installedSkills.length}</em></button>
        </div>
        <div className="skills-top-actions">
          <button type="button" className="mini-btn" onClick={() => onReload?.()} title="重新读取本机已安装技能"><Icon name="refresh" size={13} /> 重新加载</button>
        </div>
      </div>

      {error && <div className="export-status err"><Icon name="alertTriangle" size={13} /> {error}</div>}
      {notice && <div className="export-status ok"><Icon name="checkCircle" size={13} /> {notice}</div>}

      {tab === 'market' && (
        <>
          <div className="market-bar">
            <div className="market-status">
              <span className={`market-dot ${market?.lastError ? 'warn' : market?.updatedAt ? 'ok' : ''}`} />
              <div>
                <strong>GitHub Skill Market</strong>
                <p>
                  {market?.updatedAt ? `最近刷新：${timeAgo(market.updatedAt)}` : '尚未完成首次刷新，当前显示精选目录基线'}
                  {' · '}自动每 {intervalHours} 小时检查 GitHub 更新
                  {curatedCount ? ` · 精选 ${curatedCount}` : ''}{discoveredCount ? ` · 发现 ${discoveredCount}` : ''}
                  {market?.lastError ? ` · 部分来源异常：${clipText(market.lastError, 72)}` : ''}
                </p>
              </div>
            </div>
            <div className="market-actions">
              <button type="button" className="mini-btn" disabled={refreshing} onClick={doRefreshMarket} title="立即从 GitHub 刷新技能目录与已安装技能的上游变更">
                <Icon name={refreshing ? 'loader' : 'refresh'} size={13} className={refreshing ? 'spin' : ''} /> {refreshing ? '正在刷新…' : '刷新市场'}
              </button>
              <button type="button" className="mini-btn" disabled={updatingAll || !installedSkills.length} onClick={doUpdateAll} title="检查并更新所有已安装的 GitHub 技能">
                <Icon name={updatingAll ? 'loader' : 'download'} size={13} className={updatingAll ? 'spin' : ''} /> {updatingAll ? '更新中…' : '更新已安装'}
              </button>
            </div>
          </div>
          <div className="market-toolbar">
            <div className="seg-tabs sm">
              <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>全部 <em>{catalog.length}</em></button>
              <button type="button" className={filter === 'curated' ? 'on' : ''} onClick={() => setFilter('curated')}>精选 <em>{curatedCount}</em></button>
              <button type="button" className={filter === 'discovered' ? 'on' : ''} onClick={() => setFilter('discovered')}>GitHub 发现 <em>{discoveredCount}</em></button>
            </div>
            <div className="market-search">
              <Icon name="search" size={14} />
              <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索 Skill 名称、仓库、用途或标签…" spellCheck={false} />
              {query && <button type="button" className="icon-btn tiny" onClick={() => setQuery('')} title="清空搜索"><Icon name="x" size={12} /></button>}
            </div>
          </div>
          <div className="skill-list market-list">
            {marketFiltered.length === 0 && (
              <div className="empty-block">
                <Icon name="puzzle" size={24} />
                <h4>{catalog.length === 0 ? '市场目录为空' : '没有匹配的 Skill'}</h4>
                <p>{catalog.length === 0 ? '点击右上角「刷新市场」从 GitHub 拉取精选技能与发现仓库。' : '换一个关键词，或切换上方的分类筛选。'}</p>
              </div>
            )}
            {marketFiltered.map((c) => {
              const inst = installedById[c.id] || installedByRepo[String(c.repo || '').toLowerCase()];
              const on = inst ? enabled.has(inst.id) : false;
              const open = previewId === c.id;
              const sampleSkill = entrySampleOf(inst || c);
              return (
                <div key={c.id} className={`skill-card market-card ${on ? 'on' : ''}`}>
                  <div className="skill-head">
                    <div className="skill-ico" style={{ background: `${c.accent || '#8B7CFF'}22`, color: c.accent || '#8B7CFF' }}><Icon name={c.entryType === 'curated' ? 'bookMarked' : 'github'} size={17} /></div>
                    <div className="skill-head-main">
                      <div className="skill-title-row">
                        <strong>{c.name}</strong>
                        <span className={`skill-badge ${c.entryType === 'curated' ? 'featured' : 'discovered'}`}>{c.entryType === 'curated' ? '精选' : 'GitHub 发现'}</span>
                        {c.license && c.license !== '见仓库' && <span className="skill-badge">{c.license}</span>}
                        {typeof c.stars === 'number' && c.stars > 0 && <span className="skill-badge star"><Icon name="star" size={10} /> {c.stars}</span>}
                        {c.pushedAt && <span className="skill-meta-inline">上游更新 {timeAgo(c.pushedAt)}</span>}
                      </div>
                      <a className="skill-repo" href={c.repoUrl} target="_blank" rel="noreferrer"><Icon name="link" size={11} /> {c.repo}</a>
                    </div>
                    <div className="skill-card-right">
                      {inst ? (
                        <>
                          <button type="button" className="mini-btn" disabled={busy === c.id} onClick={() => doInstall({ marketId: c.id }, c.id)}>
                            <Icon name={busy === c.id ? 'loader' : 'refresh'} size={12} className={busy === c.id ? 'spin' : ''} /> 更新
                          </button>
                          <button type="button" className={`mini-btn ${on ? 'accent' : ''}`} onClick={() => onToggleSkill?.(inst.id)}>{on ? '已启用' : '启用'}</button>
                        </>
                      ) : (
                        <button type="button" className="tool-btn primary sm" disabled={busy === c.id} onClick={() => doInstall({ marketId: c.id }, c.id)}>
                          <Icon name={busy === c.id ? 'loader' : 'download'} size={13} className={busy === c.id ? 'spin' : ''} /> {busy === c.id ? '下载中…' : '下载安装'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="skill-body">
                    <SkillSamplePreview skill={sampleSkill} className="sm" />
                    <div className="skill-info">
                      <p className="skill-purpose"><b>作用</b>{clipText(c.purpose || c.description || '开源演示 / 设计技能', 120)}</p>
                      <p className="skill-desc">{clipText(c.description || c.githubDescription || '', 120)}</p>
                      <div className="skill-tags-row">
                        <SkillTags skill={c} />
                      </div>
                      <div className="skill-meta-row">
                        <span>效果样例：{SAMPLE_KIND_LABEL[c.sample?.kind] || '版式预览'}</span>
                        {inst ? <span className="ok-text"><Icon name="checkCircle" size={12} /> 已安装 · {timeAgo(inst.updatedAt || inst.installedAt)}</span> : <span>安装后缓存到本机，可离线使用</span>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === 'builtin' && (
        <div className="skill-list market-list">
          {BUILTIN_SKILLS.map((s) => {
            const on = enabled.has(s.id);
            const open = previewId === s.id;
            return (
              <div key={s.id} className={`skill-card market-card ${on ? 'on' : ''}`}>
                <div className="skill-head">
                  <div className="skill-ico" style={{ background: `${s.accent}22`, color: s.accent }}><Icon name="bookMarked" size={17} /></div>
                  <div className="skill-head-main">
                    <div className="skill-title-row">
                      <strong>{s.name}</strong>
                      <span className="skill-badge builtin">内置 · 离线</span>
                      <SkillTags skill={s} />
                    </div>
                    <span className="skill-meta-inline">版本 {s.version || '1.0'} · {s.category || '设计风格'}</span>
                  </div>
                  <div className="skill-card-right">
                    <label className="switch" title={on ? '点击停用' : '点击启用'}>
                      <input type="checkbox" checked={on} onChange={() => onToggleSkill?.(s.id)} />
                      <span />
                    </label>
                  </div>
                </div>
                <div className="skill-body">
                  <SkillSamplePreview skill={s} className="sm" />
                  <div className="skill-info">
                    <p className="skill-purpose"><b>作用</b>{clipText(s.purpose || s.description, 120)}</p>
                    <p className="skill-desc">{clipText(s.description || '', 120)}</p>
                    <div className="skill-meta-row">
                      <span>效果样例：{SAMPLE_KIND_LABEL[s.sample?.kind] || '版式预览'}</span>
                      <span>可离线使用 · 启用后注入生成与 AI 提示</span>
                    </div>
                    <div className="skill-actions">
                      <button type="button" className="link-btn" onClick={() => previewSkill(s.id)}><Icon name="bookOpen" size={12} /> {open ? '收起规范全文' : '查看规范全文'}</button>
                    </div>
                  </div>
                </div>
                {open && <pre className="skill-content">{s.files?.[0]?.content || ''}</pre>}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'installed' && (
        <div className="skill-list market-list">
          {installedSkills.length === 0 && (
            <div className="empty-block">
              <Icon name="puzzle" size={24} />
              <h4>还没有从 GitHub 安装技能</h4>
              <p>切到「Skill Market」一键下载，或在下方粘贴任意 GitHub 仓库 / 子目录链接。下载内容保存在本机，断网后仍可使用。</p>
            </div>
          )}
          {installedSkills.map((s) => {
            const on = enabled.has(s.id);
            const open = previewId === s.id;
            const main = (s.files || []).find((f) => f.path === s.mainFile) || s.files?.[0];
            return (
              <div key={s.id} className={`skill-card market-card ${on ? 'on' : ''}`}>
                <div className="skill-head">
                  <div className="skill-ico" style={{ background: `${s.accent || '#8B7CFF'}22`, color: s.accent || '#8B7CFF' }}><Icon name="github" size={17} /></div>
                  <div className="skill-head-main">
                    <div className="skill-title-row">
                      <strong>{s.name}</strong>
                      <span className={`skill-badge ${s.entryType === 'discovered' ? 'discovered' : s.entryType === 'custom' ? '' : 'featured'}`}>{s.entryType === 'discovered' ? 'GitHub 发现' : s.entryType === 'custom' ? '自定义 GitHub' : '市场精选'}</span>
                      {s.license && <span className="skill-badge">{s.license}</span>}
                      {s.stars ? <span className="skill-badge star"><Icon name="star" size={10} /> {s.stars}</span> : null}
                      {s.autoUpdate !== false && <span className="skill-badge soft-badge">自动更新</span>}
                    </div>
                    <a className="skill-repo" href={s.sourceUrl || s.repoUrl} target="_blank" rel="noreferrer"><Icon name="link" size={11} /> {s.repo}{s.path ? `/${s.path}` : ''}</a>
                  </div>
                  <div className="skill-card-right">
                    <label className="switch" title={on ? '点击停用' : '点击启用'}>
                      <input type="checkbox" checked={on} onChange={() => onToggleSkill?.(s.id)} />
                      <span />
                    </label>
                  </div>
                </div>
                <div className="skill-body">
                  <SkillSamplePreview skill={entrySampleOf(s)} className="sm" />
                  <div className="skill-info">
                    <p className="skill-purpose"><b>作用</b>{clipText(s.purpose || s.description || '开源设计 / 演示技能', 120)}</p>
                    <p className="skill-desc">{clipText(s.description || '', 120)}</p>
                    <div className="skill-meta-row">
                      <span>{(s.files || []).length} 个文件</span>
                      {main && <span>主文件 {main.path} · {formatBytes(main.size || (main.content || '').length)}</span>}
                      <span>更新于 {timeAgo(s.updatedAt || s.installedAt)}</span>
                      {s.upstreamPushedAt ? <span>上游提交 {timeAgo(s.upstreamPushedAt)}</span> : null}
                    </div>
                    <div className="skill-actions">
                      <button type="button" className="link-btn" onClick={() => previewSkill(s.id)}><Icon name="bookOpen" size={12} /> {open ? '收起内容' : '查看已下载内容'}</button>
                      <button type="button" className="link-btn" disabled={busy === s.id} onClick={() => reinstallInstalled(s)}>
                        <Icon name={busy === s.id ? 'loader' : 'refresh'} size={12} className={busy === s.id ? 'spin' : ''} /> 重新下载
                      </button>
                      <button type="button" className="link-btn danger" onClick={() => onRemoveSkill?.(s.id)}><Icon name="trash" size={12} /> 删除</button>
                    </div>
                  </div>
                </div>
                {open && (
                  <div className="skill-files">
                    {(s.files || []).map((f) => (
                      <details key={f.path} open={f.path === s.mainFile}>
                        <summary>{f.path} <em>{formatBytes(f.size || (f.content || '').length)}</em></summary>
                        <pre className="skill-content">{f.content}</pre>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="skill-install-box">
        <div>
          <h4><Icon name="github" size={14} /> 从 GitHub 地址安装自定义技能</h4>
          <p>支持仓库主页、<code>/tree/分支/子目录</code> 路径。服务端会抓取 README / SKILL.md 等文档并缓存到本机 <code>data/skills/</code>，无需在浏览器跨域。</p>
        </div>
        <div className="skill-url-row">
          <input
            type="text" className="text-input mono grow"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') installFromUrl(); }}
            placeholder="https://github.com/owner/repo/tree/main/path"
            spellCheck={false}
          />
          <button type="button" className="tool-btn primary" onClick={installFromUrl} disabled={busy === 'url'}>
            <Icon name={busy === 'url' ? 'loader' : 'download'} size={14} className={busy === 'url' ? 'spin' : ''} /> {busy === 'url' ? '下载中…' : '安装'}
          </button>
        </div>
        <p className="panel-tip sm">请仅安装你信任的公开仓库；技能内容作为设计指导注入提示词，不会执行仓库中的任何代码。当前项目已启用 {enabled.size} 个技能。</p>
      </div>
    </Modal>
  );
}