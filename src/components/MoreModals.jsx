import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { Modal } from './Modals.jsx';
import { BUILTIN_SKILLS } from '../agent.js';
import { THEMES } from '../themes.js';
import { formatClock, timeAgo, formatBytes } from '../utils.js';

// ============================================================
// 技能中心
// ============================================================
function LegacySkillsModal({
  project, installedSkills = [], catalog = [], onToggleSkill, onInstallSkill, onRemoveSkill, onReload, onClose,
}) {
  const [tab, setTab] = useState('builtin');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [previewId, setPreviewId] = useState('');
  const enabled = new Set(project.enabledSkillIds || []);
  const installedById = useMemo(() => Object.fromEntries(installedSkills.map((s) => [s.id, s])), [installedSkills]);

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

  const previewSkill = (id) => setPreviewId(previewId === id ? '' : id);

  return (
    <Modal
      title="设计技能中心"
      subtitle="内置设计规范 + 从 GitHub 下载并缓存的开源 PPT / HTML Skill；启用后会注入 AI 的系统提示"
      icon="puzzle"
      size="lg"
      onClose={onClose}
    >
      <div className="skills-top">
        <div className="seg-tabs">
          <button type="button" className={tab === 'builtin' ? 'on' : ''} onClick={() => setTab('builtin')}>内置技能 <em>{BUILTIN_SKILLS.length}</em></button>
          <button type="button" className={tab === 'installed' ? 'on' : ''} onClick={() => setTab('installed')}>已安装 GitHub <em>{installedSkills.length}</em></button>
          <button type="button" className={tab === 'discover' ? 'on' : ''} onClick={() => setTab('discover')}>可安装目录 <em>{catalog.length}</em></button>
        </div>
        <button type="button" className="mini-btn" onClick={() => onReload?.()} title="重新读取本机已安装技能"><Icon name="refresh" size={13} /> 刷新</button>
      </div>

      {error && <div className="export-status err"><Icon name="alertTriangle" size={13} /> {error}</div>}

      {tab === 'builtin' && (
        <div className="skill-list">
          {BUILTIN_SKILLS.map((s) => {
            const on = enabled.has(s.id);
            const open = previewId === s.id;
            return (
              <div key={s.id} className={`skill-card ${on ? 'on' : ''}`}>
                <div className="skill-ico" style={{ background: `${s.accent}22`, color: s.accent }}><Icon name="bookMarked" size={17} /></div>
                <div className="skill-main">
                  <div className="skill-title-row">
                    <strong>{s.name}</strong>
                    <span className="skill-badge builtin">内置 · 离线</span>
                    {s.tags.map((t) => <span key={t} className="skill-tag soft">{t}</span>)}
                  </div>
                  <p>{s.description}</p>
                  <button type="button" className="link-btn" onClick={() => previewSkill(s.id)}><Icon name="bookOpen" size={12} /> {open ? '收起规范全文' : '查看规范全文'}</button>
                  {open && <pre className="skill-content">{s.files[0].content}</pre>}
                </div>
                <label className="switch" title={on ? '点击停用' : '点击启用'}>
                  <input type="checkbox" checked={on} onChange={() => onToggleSkill?.(s.id)} />
                  <span />
                </label>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'installed' && (
        <div className="skill-list">
          {installedSkills.length === 0 && (
            <div className="empty-block">
              <Icon name="puzzle" size={24} />
              <h4>还没有从 GitHub 安装技能</h4>
              <p>切到「可安装目录」一键下载，或在下方粘贴任意 GitHub 仓库 / 子目录链接。下载内容保存在本机，断网后仍可使用。</p>
            </div>
          )}
          {installedSkills.map((s) => {
            const on = enabled.has(s.id);
            const open = previewId === s.id;
            const main = (s.files || []).find((f) => f.path === s.mainFile) || s.files?.[0];
            return (
              <div key={s.id} className={`skill-card ${on ? 'on' : ''}`}>
                <div className="skill-ico" style={{ background: `${s.accent || '#8B7CFF'}22`, color: s.accent || '#8B7CFF' }}><Icon name="github" size={17} /></div>
                <div className="skill-main">
                  <div className="skill-title-row">
                    <strong>{s.name}</strong>
                    <a className="skill-repo" href={s.sourceUrl || s.repoUrl} target="_blank" rel="noreferrer"><Icon name="link" size={11} /> {s.repo}{s.path ? `/${s.path}` : ''}</a>
                    {s.license && <span className="skill-badge">{s.license}</span>}
                    {s.stars ? <span className="skill-badge star"><Icon name="star" size={10} /> {s.stars}</span> : null}
                  </div>
                  <p>{s.description}</p>
                  <div className="skill-meta-row">
                    <span>{(s.files || []).length} 个文件</span>
                    {main && <span>主文件 {main.path} · {formatBytes(main.size || (main.content || '').length)}</span>}
                    <span>更新于 {timeAgo(s.updatedAt || s.installedAt)}</span>
                  </div>
                  <div className="skill-actions">
                    <button type="button" className="link-btn" onClick={() => previewSkill(s.id)}><Icon name="bookOpen" size={12} /> {open ? '收起内容' : '查看已下载内容'}</button>
                    <button type="button" className="link-btn" disabled={busy === s.id} onClick={() => doInstall({ repoUrl: s.sourceUrl || s.repoUrl }, s.id)}>
                      <Icon name={busy === s.id ? 'loader' : 'refresh'} size={12} className={busy === s.id ? 'spin' : ''} /> 重新下载
                    </button>
                    <button type="button" className="link-btn danger" onClick={() => onRemoveSkill?.(s.id)}><Icon name="trash" size={12} /> 删除</button>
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
                <label className="switch" title={on ? '点击停用' : '点击启用'}>
                  <input type="checkbox" checked={on} onChange={() => onToggleSkill?.(s.id)} />
                  <span />
                </label>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'discover' && (
        <div className="skill-list">
          {catalog.length === 0 && <div className="empty-block"><Icon name="loader" size={22} /><p>未获取到技能目录，请确认本地服务正常运行。</p></div>}
          {catalog.map((c) => {
            const inst = installedById[c.id];
            const on = inst ? enabled.has(c.id) : false;
            return (
              <div key={c.id} className={`skill-card ${on ? 'on' : ''}`}>
                <div className="skill-ico" style={{ background: `${c.accent || '#8B7CFF'}22`, color: c.accent || '#8B7CFF' }}><Icon name="github" size={17} /></div>
                <div className="skill-main">
                  <div className="skill-title-row">
                    <strong>{c.name}</strong>
                    <a className="skill-repo" href={c.repoUrl} target="_blank" rel="noreferrer"><Icon name="link" size={11} /> {c.repo}</a>
                    {c.license && c.license !== '见仓库' && <span className="skill-badge">{c.license}</span>}
                    {(c.tags || []).map((t) => <span key={t} className="skill-tag soft">{t}</span>)}
                  </div>
                  <p>{c.description}</p>
                  <div className="skill-meta-row">
                    <span>下载 {c.files?.length || 0} 个文档文件（SKILL.md 等）</span>
                    <span>安装后可随时查看全文与 ON / OFF</span>
                  </div>
                  {inst && <div className="skill-meta-row ok"><Icon name="checkCircle" size={12} /> 已安装到本机 · {timeAgo(inst.updatedAt || inst.installedAt)}</div>}
                </div>
                <div className="skill-discover-actions">
                  {inst ? (
                    <>
                      <button type="button" className="mini-btn" disabled={busy === c.id} onClick={() => doInstall({ id: c.id }, c.id)}>
                        <Icon name={busy === c.id ? 'loader' : 'refresh'} size={12} className={busy === c.id ? 'spin' : ''} /> 更新
                      </button>
                      <button type="button" className={`mini-btn ${on ? 'accent' : ''}`} onClick={() => onToggleSkill?.(c.id)}>{on ? '已启用' : '启用'}</button>
                    </>
                  ) : (
                    <button type="button" className="tool-btn primary sm" disabled={busy === c.id} onClick={() => doInstall({ id: c.id }, c.id)}>
                      <Icon name={busy === c.id ? 'loader' : 'download'} size={13} className={busy === c.id ? 'spin' : ''} /> {busy === c.id ? '下载中…' : '下载安装'}
                    </button>
                  )}
                </div>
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

// ============================================================
// 项目级记忆
// ============================================================
const MEM_SECTIONS = [
  { key: 'facts', title: '项目事实', icon: 'lightbulb', desc: '关于主题、受众、品牌、数据口径等稳定事实' },
  { key: 'decisions', title: '已拍板决策', icon: 'checkCircle', desc: '已经确定的方向、取舍与不可违反的约束' },
  { key: 'styleNotes', title: '风格约定', icon: 'palette', desc: '配色、字体、版式节奏、措辞语气等视觉与写作偏好' },
];

export function MemoryModal({ project, onSaveMemory, onClose }) {
  const original = useMemo(() => ({
    facts: [...(project.memory?.facts || [])],
    decisions: [...(project.memory?.decisions || [])],
    styleNotes: [...(project.memory?.styleNotes || [])],
    glossary: (project.memory?.glossary || []).map((g) => ({ ...g })),
  }), [project.memory]);
  const [draft, setDraft] = useState(original);
  const [newText, setNewText] = useState({ facts: '', decisions: '', styleNotes: '' });
  const [newTerm, setNewTerm] = useState({ term: '', meaning: '' });
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(original), [draft, original]);
  const total = draft.facts.length + draft.decisions.length + draft.styleNotes.length + draft.glossary.length;

  const addItem = (key) => {
    const t = (newText[key] || '').trim();
    if (!t) return;
    setDraft((d) => ({ ...d, [key]: [...d[key], t] }));
    setNewText((s) => ({ ...s, [key]: '' }));
  };
  const removeItem = (key, idx) => setDraft((d) => ({ ...d, [key]: d[key].filter((_, i) => i !== idx) }));
  const editItem = (key, idx, val) => setDraft((d) => ({ ...d, [key]: d[key].map((x, i) => (i === idx ? val : x)) }));
  const addGlossary = () => {
    const term = newTerm.term.trim(), meaning = newTerm.meaning.trim();
    if (!term || !meaning) return;
    setDraft((d) => ({ ...d, glossary: [...d.glossary, { term, meaning }] }));
    setNewTerm({ term: '', meaning: '' });
  };
  const removeGlossary = (idx) => setDraft((d) => ({ ...d, glossary: d.glossary.filter((_, i) => i !== idx) }));
  const editGlossary = (idx, patch) => setDraft((d) => ({ ...d, glossary: d.glossary.map((g, i) => (i === idx ? { ...g, ...patch } : g)) }));

  const save = () => {
    onSaveMemory?.({ ...draft, glossary: draft.glossary.filter((g) => g.term.trim() && g.meaning.trim()) }, '手动更新项目记忆');
    onClose?.();
  };

  return (
    <Modal
      title="项目级记忆"
      subtitle="不属于某一页，而属于整个项目：每次 AI 请求都会完整注入，跨页面、跨对话持续生效"
      icon="brain"
      size="lg"
      onClose={onClose}
      footer={(
        <div className="modal-foot-row">
          <span className="muted sm">共 {total} 条记忆 · 当前项目：{project.name}</span>
          <div className="grow" />
          <button type="button" className="tool-btn" onClick={() => setDraft(original)} disabled={!dirty}>还原更改</button>
          <button type="button" className="tool-btn primary" onClick={save} disabled={!dirty}><Icon name="save" size={14} /> 保存项目记忆</button>
        </div>
      )}
    >
      <div className="memory-intro">
        <div className="memory-brain"><Icon name="brain" size={22} /></div>
        <div>
          <p>AI 在每一轮对话里都会看到这里的内容。你可以在聊天中说「记住：…」让 Agent 自动写入，也可以在这里手动整理。记忆随项目 JSON 保存，<strong>回滚历史时也会一并恢复</strong>。</p>
          <p className="muted sm">页面级的临时修改不会写进这里；只有长期有效的事实、决策、风格约定和术语才适合放进来。</p>
        </div>
      </div>

      <div className="memory-grid">
        {MEM_SECTIONS.map((sec) => (
          <div key={sec.key} className="memory-section">
            <div className="memory-sec-head">
              <span className="memory-sec-title"><Icon name={sec.icon} size={14} /> {sec.title}<em>{draft[sec.key].length}</em></span>
              <span className="muted sm">{sec.desc}</span>
            </div>
            <div className="memory-items">
              {draft[sec.key].length === 0 && <div className="memory-empty">还没有记录。在下方输入，或在聊天里对 AI 说「记住：…」</div>}
              {draft[sec.key].map((item, idx) => (
                <div key={idx} className="memory-item">
                  <textarea
                    rows={Math.max(1, Math.min(4, Math.ceil(item.length / 38)))}
                    value={item}
                    onChange={(e) => editItem(sec.key, idx, e.target.value)}
                    onBlur={(e) => { if (!e.target.value.trim()) removeItem(sec.key, idx); }}
                  />
                  <button type="button" className="icon-btn xs danger" onClick={() => removeItem(sec.key, idx)} title="删除这条记忆"><Icon name="trash" size={12} /></button>
                </div>
              ))}
            </div>
            <div className="memory-add">
              <input
                type="text"
                value={newText[sec.key]}
                onChange={(e) => setNewText((s) => ({ ...s, [sec.key]: e.target.value }))}
                onKeyDown={(e) => { if (e.key === 'Enter') addItem(sec.key); }}
                placeholder={`添加一条${sec.title}…`}
              />
              <button type="button" className="mini-btn accent" onClick={() => addItem(sec.key)}><Icon name="plus" size={12} /> 添加</button>
            </div>
          </div>
        ))}
      </div>

      <div className="memory-section glossary">
        <div className="memory-sec-head">
          <span className="memory-sec-title"><Icon name="bookOpen" size={14} /> 术语表<em>{draft.glossary.length}</em></span>
          <span className="muted sm">统一专有名词的写法与含义，避免 AI 在不同页面用词不一致</span>
        </div>
        <div className="glossary-list">
          {draft.glossary.length === 0 && <div className="memory-empty">还没有术语。例如：PHA → Power HTML 内置演示设计 Agent</div>}
          {draft.glossary.map((g, idx) => (
            <div key={idx} className="glossary-row">
              <input type="text" value={g.term} onChange={(e) => editGlossary(idx, { term: e.target.value })} placeholder="术语" />
              <span className="glossary-arrow">→</span>
              <input type="text" value={g.meaning} onChange={(e) => editGlossary(idx, { meaning: e.target.value })} placeholder="含义 / 固定写法" />
              <button type="button" className="icon-btn xs danger" onClick={() => removeGlossary(idx)} title="删除术语"><Icon name="trash" size={12} /></button>
            </div>
          ))}
        </div>
        <div className="glossary-add">
          <input type="text" value={newTerm.term} onChange={(e) => setNewTerm((s) => ({ ...s, term: e.target.value }))} placeholder="术语，例如：PHA" />
          <span className="glossary-arrow">→</span>
          <input type="text" value={newTerm.meaning} onChange={(e) => setNewTerm((s) => ({ ...s, meaning: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') addGlossary(); }} placeholder="含义，例如：Power HTML 内置演示设计 Agent" />
          <button type="button" className="mini-btn accent" onClick={addGlossary}><Icon name="plus" size={12} /> 添加术语</button>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// 历史与回滚
// ============================================================
export function HistoryModal({ project, onUndo, onRedo, onRollback, onClearHistory, onClose }) {
  const history = project.history || [];
  const future = project.future || [];
  const themeName = (snap) => THEMES.find((t) => t.id === snap?.theme?.id)?.name || snap?.theme?.id || '—';
  return (
    <Modal
      title="历史与回滚"
      subtitle="每次手动编辑与每次 AI 工具调用前都会自动生成快照（含页面、主题、项目记忆）"
      icon="history"
      size="md"
      onClose={onClose}
      footer={(
        <div className="modal-foot-row">
          <button type="button" className="tool-btn" onClick={onUndo} disabled={!history.length}><Icon name="undo" size={14} /> 撤销</button>
          <button type="button" className="tool-btn" onClick={onRedo} disabled={!future.length}><Icon name="redo" size={14} /> 重做</button>
          <div className="grow" />
          <button type="button" className="tool-btn danger-ghost" onClick={onClearHistory} disabled={!history.length}><Icon name="trash" size={13} /> 清空历史</button>
          <button type="button" className="tool-btn primary" onClick={onClose}>关闭</button>
        </div>
      )}
    >
      <div className="history-current">
        <div className="history-now-dot" />
        <div>
          <strong>当前状态</strong>
          <p>{project.slides?.length || 0} 页 · 主题「{themeName(project)}」 · {project.chat?.messages?.length || 0} 条对话 · 更新于 {formatClock(project.updatedAt) || '刚刚'}</p>
        </div>
      </div>
      {future.length > 0 && (
        <div className="history-future">
          <Icon name="redo" size={13} /> 已撤销 {future.length} 步，可点击底部「重做」或 Ctrl+Shift+Z 逐步恢复。
        </div>
      )}
      <div className="history-list">
        {history.length === 0 && (
          <div className="empty-block">
            <Icon name="history" size={26} />
            <h4>还没有历史记录</h4>
            <p>开始编辑画布、修改属性或让 AI 改写页面后，这里会按时间倒序出现可回滚的快照。</p>
          </div>
        )}
        {[...history].reverse().map((h, i) => {
          const snap = h.snapshot || {};
          const isLatest = i === 0;
          return (
            <div key={h.id} className={`history-item ${isLatest ? 'latest' : ''}`}>
              <div className="history-dot" />
              <div className="history-body">
                <div className="history-label">{h.label || '编辑操作'}{isLatest && future.length === 0 ? <span className="history-tag">最新</span> : null}</div>
                <div className="history-meta">
                  <span>{formatClock(h.at)} · {timeAgo(h.at)}</span>
                  <span>{sna(p.slideCount ?? p.slides?.length ?? 0)} 页 · 主题「{themeName(snap)}」</span>
                </div>
              </div>
              <button type="button" className="mini-btn" onClick={() => onRollback?.(h.id)} title="把项目恢复到这次操作之前的状态">
                <Icon name="rotateCcw" size={12} /> 回到这之前
              </button>
            </div>
          );
        })}
      </div>
      <p className="panel-tip">「回到这之前」会恢复该操作发生前的页面、主题与项目记忆；当前状态会存入重做队列。最多保留最近 80 条快照。AI 消息气泡上的「回滚到此消息前」也是基于同一套快照。</p>
    </Modal>
  );
}

// ============================================================
// 项目中心
// ============================================================
export function ProjectHubModal({
  projects = [], currentProject, appInfo, onOpenProject, onCreateBlank, onCreateDemo, onImportProject, onImportHtml, onDeleteProject, onClose,
}) {
  const [name, setName] = useState('');
  const [themeId, setThemeId] = useState('studio');
  const [err, setErr] = useState('');
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const create = () => {
    onCreateBlank?.({ name: name.trim() || '未命名演示', themeId });
  };

  const handleImport = async (file) => {
    if (!file) return;
    setImporting(true);
    setErr('');
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.slides) || !data.slides.length) throw new Error('不是有效的 Power HTML 项目文件（缺少 slides）');
      await onImportProject?.(data);
    } catch (e) {
      setErr(`导入失败：${e?.message || '文件格式不正确'}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal title="项目中心" subtitle="每个项目独立保存页面、对话、项目级记忆与历史快照" icon="folder" size="lg" onClose={onClose}>
      {err && <div className="export-status err"><Icon name="alertTriangle" size={13} /> {err}</div>}
      <div className="hub-new">
        <div className="hub-new-left">
          <h3><Icon name="filePlus" size={15} /> 新建演示</h3>
          <input type="text" className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="演示名称，例如：2027 高考数学趋势解读" onKeyDown={(e) => { if (e.key === 'Enter') create(); }} />
          <div className="hub-themes">
            {THEMES.map((t) => (
              <button key={t.id} type="button" className={`hub-theme-dot ${themeId === t.id ? 'on' : ''}`} title={`${t.name} · ${t.tag}`} onClick={() => setThemeId(t.id)} style={{ background: `linear-gradient(135deg, ${t.palette.bg} 0 48%, ${t.palette.accent} 48% 100%)` }} />
            ))}
            <span className="muted sm">主题：{THEMES.find((t) => t.id === themeId)?.name}</span>
          </div>
        </div>
        <div className="hub-new-actions">
          <button type="button" className="tool-btn primary" onClick={create}><Icon name="plus" size={14} /> 空白开始</button>
          <button type="button" className="tool-btn hub-import-html" onClick={onImportHtml} title="导入本地 HTML 文件，自动按页切分并继续编辑"><Icon name="fileText" size={14} /> 导入 HTML 文件</button>
          <button type="button" className="tool-btn" onClick={onCreateDemo}><Icon name="sparkles" size={14} /> 打开示例项目</button>
          <button type="button" className="tool-btn" onClick={() => fileRef.current?.click()} disabled={importing}><Icon name="upload" size={14} /> {importing ? '导入中…' : '导入项目 JSON'}</button>
          <input ref={fileRef} type="file" hidden accept=".json,.phtml,application/json" onChange={(e) => { handleImport(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>

      <div className="hub-list-head">
        <h3><Icon name="layers" size={15} /> 我的项目 <em>{projects.length}</em></h3>
        {appInfo ? <span className="muted sm">{appInfo.isDesktop ? '桌面版' : '浏览器版'} · v{appInfo.version || '1.0.0'}{appInfo.dataDir ? ` · 数据目录 ${appInfo.dataDir}` : ''}</span> : null}
      </div>
      <div className="hub-list">
        {projects.length === 0 && <div className="empty-block"><Icon name="fileText" size={24} /><p>还没有保存过的项目，点击「空白开始」或「打开示例项目」。</p></div>}
        {[...projects].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).map((p) => {
          const isCur = currentProject && p.id === currentProject.id;
          const t = THEMES.find((x) => x.id === (p.theme?.id || p.themeId)) || THEMES[0];
          return (
            <div key={p.id} className={`hub-item ${isCur ? 'current' : ''}`}>
              <div className="hub-item-swatch" style={{ background: t.palette.bg, color: t.palette.ink }}>
                <span style={{ background: t.palette.accent }} />
                <em>{(p.slideCount ?? p.slides?.length ?? 0)}</em>
              </div>
              <div className="hub-item-main">
                <strong>{p.name || '未命名演示'}</strong>
                <div className="hub-item-meta">
                  <span>{(p.slideCount ?? p.slides?.length ?? 0)} 页</span>
                  <span>主题 {t.name}</span>
                  <span>更新于 {timeAgo(p.updatedAt) || '刚刚'}</span>
                  {isCur ? <span className="hub-cur-tag">当前打开</span> : null}
                </div>
              </div>
              <div className="hub-item-actions">
                <button type="button" className="mini-btn accent" onClick={() => onOpenProject?.(p.id)}>{isCur ? '返回编辑' : '打开'}</button>
                {!isCur && (
                  <button type="button" className="icon-btn sm danger" title="删除项目" onClick={() => { if (window.confirm(`确定删除项目「${p.name || '未命名'}」吗？该操作不可恢复。`)) onDeleteProject?.(p.id); }}>
                    <Icon name="trash" size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="panel-tip">项目数据保存在本机：浏览器版位于项目目录的 <code>data/projects/</code>；桌面版位于系统用户数据目录。删除项目前请确认已导出需要的独立 HTML。</p>
    </Modal>
  );
}

// ============================================================
// 快捷键
// ============================================================
const SHORTCUT_GROUPS = [
  ['全局', [
    ['保存项目', 'Ctrl + S'], ['撤销', 'Ctrl + Z'], ['重做', 'Ctrl + Shift + Z / Ctrl + Y'],
    ['从当前页开始演示', 'F5'], ['关闭弹窗 / 取消选中 / 退出演示', 'Esc'],
  ]],
  ['画布编辑', [
    ['选中元素', '单击'], ['多选 / 反选元素', 'Shift + 单击'], ['框选多个元素', '空白处拖拽'],
    ['编辑文字（下钻）', '双击元素'], ['完成改字 / 取消改字', 'Ctrl + Enter / Esc'],
    ['移动选中元素', '方向键（Shift 10px）'], ['复制选中元素', 'Ctrl + D'], ['删除选中元素', 'Delete / Backspace'],
  ]],
  ['页面与动画', [
    ['切换上一页 / 下一页', 'Ctrl + ↑ / Ctrl + ↓'], ['新增一页（模板库）', 'Ctrl + Enter 于代码编辑器应用 HTML'],
    ['预览本页动画', '画布工具栏「预览动画」'], ['框选 AI 编辑区域', 'AI 面板「框选区域」'],
  ]],
  ['演示模式', [
    ['下一页 / 下一组动画', '→ · 空格 · Enter · 点击'], ['上一页', '← · PageUp'],
    ['总览缩略图', 'O'], ['演讲备注', 'N'], ['激光笔', 'P / L'], ['黑屏', 'B / .'], ['全屏', 'F'], ['重播本页动画', 'R'],
  ]],
];

export function ShortcutsModal({ onClose }) {
  return (
    <Modal title="快捷键与操作速查" subtitle="像 PPT 一样高效：键盘、鼠标与 AI 协作" icon="keyboard" size="lg" onClose={onClose}>
      <div className="shortcut-grid">
        {SHORTCUT_GROUPS.map(([group, rows]) => (
          <div key={group} className="shortcut-group">
            <h4>{group}</h4>
            {rows.map(([label, keys]) => (
              <div key={label} className="shortcut-row"><span>{label}</span><kbd>{keys}</kbd></div>
            ))}
          </div>
        ))}
      </div>
      <p className="panel-tip">演示模式（编辑器内与独立 HTML 导出）共享同一套运行时与快捷键；导出文件中按 <kbd>?</kbd> 也会显示快捷键帮助。</p>
    </Modal>
  );
}

// Skill Market 升级版（含作用说明、效果样例预览、GitHub 定时刷新与自动更新）
export { SkillsModal } from './SkillsModal.jsx';