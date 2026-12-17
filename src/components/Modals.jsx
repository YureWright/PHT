import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { mountSlide } from '../slideDom.js';
import { THEMES, resolveTheme, FONT_MOODS, RADIUS_OPTIONS, DENSITY_OPTIONS } from '../themes.js';
import {
  TEMPLATE_CATEGORIES, TEMPLATE_KINDS, TRANSITIONS, sampleContent, makeSlide, generateDeckFromOutline,
} from '../templates.js';
import { buildStandaloneHtml, standaloneFileName, openHtmlPreview } from '../export.js';
import { saveTextFile, formatBytes, slugifyName, uid } from '../utils.js';
import { streamAIChat } from '../api.js';
import { BUILTIN_SKILLS } from '../agent.js';

export function Modal({ title, subtitle, icon = 'sparkles', size = 'md', onClose, children, footer, className = '' }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`modal modal-${size} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div className="modal-head-left">
            <div className="modal-ico"><Icon name={icon} size={17} /></div>
            <div>
              <h2>{title}</h2>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} title="关闭（Esc）"><Icon name="x" size={16} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

// ============================================================
// 模板库
// ============================================================
function TemplatePreview({ kind, theme, themeKey }) {
  const wrapRef = useRef(null);
  const hostRef = useRef(null);
  const [sc, setSc] = useState(0.18);
  const html = useMemo(() => {
    try {
      return makeSlide({ kind, content: sampleContent(kind), index: 0, total: 1, meta: { brand: 'POWER HTML', issue: '01' } }).html;
    } catch { return ''; }
  }, [kind]);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const measure = () => setSc((wrap.clientWidth || 220) / 1280);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    try { mountSlide(host, { html }, theme, { annotate: false }); } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, themeKey]);
  return (
    <div className="tpl-preview" ref={wrapRef}>
      <div className="tpl-host" ref={hostRef} style={{ transform: `scale(${sc})` }} />
    </div>
  );
}

export function TemplateLibraryModal({ project, theme, themeKey, onPick, onOpenWorkshop, onClose }) {
  const [cat, setCat] = useState('all');
  const list = TEMPLATE_KINDS.filter((t) => cat === 'all' || t.category === cat);
  return (
    <Modal
      title="模板库"
      subtitle={`15 种专业版式 · 自动套用当前主题「${theme.name}」与设计系统类`}
      icon="grid"
      size="lg"
      onClose={onClose}
    >
      <div className="tpl-toolbar">
        <div className="seg-tabs">
          {TEMPLATE_CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={cat === c.id ? 'on' : ''} onClick={() => setCat(c.id)}>{c.label}</button>
          ))}
        </div>
        <button type="button" className="tool-btn" onClick={onOpenWorkshop}><Icon name="wand" size={14} /> 用模板工坊定制整套</button>
      </div>
      <div className="tpl-grid">
        {list.map((t) => (
          <button key={t.kind} type="button" className="tpl-card" onClick={() => onPick(t.kind)} title={`点击插入到当前页之后`}>
            <TemplatePreview kind={t.kind} theme={theme} themeKey={themeKey} />
            <div className="tpl-card-meta">
              <div className="tpl-name">{t.name} <em>{t.kind}</em></div>
              <p>{t.desc}</p>
            </div>
            <span className="tpl-add-badge"><Icon name="plus" size={13} /> 插入</span>
          </button>
        ))}
      </div>
      <p className="panel-tip">点击任意版式会把它插入到当前页之后，并按照该版式结构自动配置入场动画；可在右侧「代码 / 属性 / 动画」继续精修。</p>
    </Modal>
  );
}

// ============================================================
// 模板工坊
// ============================================================
export function WorkshopModal({ project, theme, onGenerate, onDeepCustomize, onClose }) {
  const [topic, setTopic] = useState('');
  const [outline, setOutline] = useState('');
  const [pageCount, setPageCount] = useState(8);
  const [themeId, setThemeId] = useState(theme.id);
  const [brand, setBrand] = useState('POWER HTML');
  const [withAnimations, setWithAnimations] = useState(true);
  const [authorNotes, setAuthorNotes] = useState(true);
  const [keepTitle, setKeepTitle] = useState(false);

  const enabledNames = useMemo(() => {
    const ids = new Set(project.enabledSkillIds || []);
    return [...BUILTIN_SKILLS.filter((s) => ids.has(s.id)).map((s) => s.name.split(' · ')[0])];
  }, [project.enabledSkillIds]);

  const outlineFormat = `封面｜把每一页，做成作品
为什么是 HTML｜一次编写，到处放映；每个像素都可控
三个支柱｜自由布局；时间轴动画；AI 协作
关键数据｜8 套主题、26 个动画、7 种转场、1 个项目级大脑
工作流程｜框选区域 → 描述需求 → Agent 改写 → 回放动画
结尾｜现在，开始你的下一份演示`;

  const generate = () => {
    if (pageCount < 3) return;
    const built = generateDeckFromOutline({
      topic: topic.trim() || '未命名演示',
      outline: outline.trim(),
      pageCount,
      brand: brand.trim() || 'POWER HTML',
      withAnimations,
      authorNotes,
    });
    onGenerate?.({ slides: built, topic: topic.trim() || '未命名演示', themeId });
  };

  const deep = () => {
    const prompt = `请用模板工坊的设定，为整套演示做深度定制并逐页替换：\n主题：${topic.trim() || '未命名演示'}\n页数：${pageCount} 页\n品牌落款：${brand}\n风格主题：${themeId}\n${outline.trim() ? `大纲：\n${outline.trim()}\n` : ''}${enabledNames.length ? `启用技能：${enabledNames.join('、')}\n` : ''}要求：先把这次创作的关键设定写入项目级记忆，再按大纲逐页设计，保持统一的版式节奏与配色，使用设计系统类并配置合理动画。`;
    onDeepCustomize?.(prompt);
  };

  return (
    <Modal
      title="模板工坊"
      subtitle="配置风格参数与大纲，一键生成整套演示；或交给内置 Agent 深度定制"
      icon="wand"
      size="lg"
      onClose={onClose}
      footer={(
        <div className="modal-foot-row">
          <button type="button" className="tool-btn" onClick={onClose}>取消</button>
          <div className="grow" />
          <button type="button" className="tool-btn" onClick={deep}><Icon name="sparkles" size={14} /> 交给 AI 深度定制</button>
          <button type="button" className="tool-btn primary" onClick={generate}><Icon name="rocket" size={14} /> 一键生成 {pageCount} 页</button>
        </div>
      )}
    >
      <div className="workshop-grid">
        <div className="workshop-col">
          <label className="field-label">演示主题 / 标题</label>
          <input type="text" className="text-input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="例如：AI 如何重塑高中数学教培" />
          <label className="field-label">大纲 <em>每行一页，可写「版式｜标题｜要点1；要点2」或「标题｜要点1｜要点2」，留空则自动生成</em></label>
          <textarea
            className="text-area mono"
            rows={8}
            value={outline}
            onChange={(e) => setOutline(e.target.value)}
            placeholder={outlineFormat}
          />
          <div className="prop-row">
            <label>页数</label>
            <input type="range" min="3" max="16" value={pageCount} onChange={(e) => setPageCount(Number(e.target.value))} className="range" />
            <span className="range-val">{pageCount} 页</span>
          </div>
          <div className="prop-row">
            <label>品牌落款</label>
            <input type="text" className="text-input sm" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="页脚左侧文字" />
          </div>
          <div className="check-row">
            <label className="check"><input type="checkbox" checked={withAnimations} onChange={(e) => setWithAnimations(e.target.checked)} /> 自动编排动画</label>
            <label className="check"><input type="checkbox" checked={authorNotes} onChange={(e) => setAuthorNotes(e.target.checked)} /> 生成演讲备注</label>
          </div>
        </div>
        <div className="workshop-col">
          <label className="field-label">风格主题 <em>{THEMES.find((t) => t.id === themeId)?.name}</em></label>
          <div className="theme-pick-grid">
            {THEMES.map((t) => (
              <button key={t.id} type="button" className={`theme-pick ${themeId === t.id ? 'on' : ''}`} onClick={() => setThemeId(t.id)}>
                <span className="swatches">
                  {[t.palette.bg, t.palette.ink, t.palette.accent, t.palette.accent2].map((c, i) => <i key={i} style={{ background: c }} />)}
                </span>
                <strong>{t.name}</strong>
                <em>{t.en}</em>
              </button>
            ))}
          </div>
          <div className="workshop-skills">
            <div className="field-label">将注入的设计技能</div>
            <div className="skill-tags">
              {enabledNames.length ? enabledNames.map((n) => <span key={n} className="skill-tag">{n}</span>) : <span className="muted sm">未启用额外技能，可在右上角「技能」中开启</span>}
            </div>
            <p className="panel-tip sm">模板工坊在本地生成，不消耗 token；每页均使用主题设计系统类，可继续在画布中修改文字、位置与动画。生成会替换当前项目的全部页面（可撤销）。</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// 主题与风格参数
// ============================================================
export function ThemeModal({ project, theme, onApplyTheme, onClose }) {
  const overrides = project.theme?.overrides || {};
  const apply = (themeId, ov, label) => onApplyTheme?.({ id: themeId, overrides: ov }, label);
  const setOv = (patch, label) => apply(theme.id, { ...overrides, ...patch }, label || '调整风格参数');
  const resetOv = () => apply(theme.id, {}, '重置风格参数');
  const hasOv = Object.keys(overrides).length > 0;
  return (
    <Modal
      title="主题与风格"
      subtitle="8 套设计系统随主题注入 CSS 变量与设计类；可叠加项目级参数覆盖"
      icon="palette"
      size="lg"
      onClose={onClose}
      footer={(
        <div className="modal-foot-row">
          <span className="muted sm">当前：{theme.name} · {theme.en} · {theme.tag}</span>
          <div className="grow" />
          {hasOv && <button type="button" className="tool-btn" onClick={resetOv}><Icon name="rotateCcw" size={13} /> 重置参数</button>}
          <button type="button" className="tool-btn primary" onClick={onClose}>完成</button>
        </div>
      )}
    >
      <div className="theme-grid">
        {THEMES.map((t) => {
          const active = t.id === theme.id;
          return (
            <button key={t.id} type="button" className={`theme-card ${active ? 'on' : ''}`} onClick={() => apply(t.id, {}, `切换主题：${t.name}`)}>
              <div className="theme-card-preview" style={{ background: t.palette.bg, color: t.palette.ink }}>
                <span className="tc-kicker" style={{ color: t.palette.accent }}>{t.id.toUpperCase()}</span>
                <span className="tc-title" style={{ fontFamily: t.fonts.display, fontWeight: t.displayWeight, letterSpacing: t.tracking }}>Aa 标题</span>
                <span className="tc-bar" style={{ background: t.palette.accent }} />
                <span className="tc-sub" style={{ color: t.palette.muted }}>设计系统 · {t.tag}</span>
              </div>
              <div className="theme-card-meta">
                <div><strong>{t.name}</strong><em>{t.en}</em></div>
                <span className="swatches">{[t.palette.bg, t.palette.ink, t.palette.accent, t.palette.accent2].map((c, i) => <i key={i} style={{ background: c }} />)}</span>
              </div>
              {active && <span className="theme-active-tag"><Icon name="check" size={11} /> 使用中</span>}
            </button>
          );
        })}
      </div>

      <div className="theme-overrides">
        <h3><Icon name="sliders" size={14} /> 风格参数覆盖 <em>只影响当前项目，不改主题本身</em></h3>
        <div className="ov-grid">
          <div className="ov-item">
            <label>强调色</label>
            <span className="color-field">
              <input
                type="color" className="color-swatch"
                value={overrides.accent || theme.palette.accent}
                onChange={(e) => setOv({ accent: e.target.value.toUpperCase() }, '覆盖强调色')}
              />
              <span className="ov-hex">{overrides.accent || theme.palette.accent}</span>
              {overrides.accent && <button type="button" className="icon-btn xs" onClick={() => { const n = { ...overrides }; delete n.accent; apply(theme.id, n, '恢复默认强调色'); }}><Icon name="x" size={11} /></button>}
            </span>
          </div>
          <div className="ov-item">
            <label>背景色</label>
            <span className="color-field">
              <input type="color" className="color-swatch" value={overrides.bg || theme.palette.bg} onChange={(e) => setOv({ bg: e.target.value.toUpperCase() }, '覆盖背景色')} />
              <span className="ov-hex">{overrides.bg || theme.palette.bg}</span>
              {overrides.bg && <button type="button" className="icon-btn xs" onClick={() => { const n = { ...overrides }; delete n.bg; apply(theme.id, n, '恢复默认背景色'); }}><Icon name="x" size={11} /></button>}
            </span>
          </div>
          <div className="ov-item">
            <label>正文色</label>
            <span className="color-field">
              <input type="color" className="color-swatch" value={overrides.ink || theme.palette.ink} onChange={(e) => setOv({ ink: e.target.value.toUpperCase() }, '覆盖正文色')} />
              <span className="ov-hex">{overrides.ink || theme.palette.ink}</span>
              {overrides.ink && <button type="button" className="icon-btn xs" onClick={() => { const n = { ...overrides }; delete n.ink; apply(theme.id, n, '恢复默认正文色'); }}><Icon name="x" size={11} /></button>}
            </span>
          </div>
          <div className="ov-item">
            <label>字体气质</label>
            <div className="seg wide">
              {FONT_MOODS.map((m) => (
                <button key={m.id} type="button" className={(overrides.fontMood || 'default') === m.id ? 'on' : ''} onClick={() => setOv({ fontMood: m.id }, `字体气质：${m.label}`)}>{m.label}</button>
              ))}
            </div>
          </div>
          <div className="ov-item">
            <label>圆角</label>
            <div className="seg wide">
              {RADIUS_OPTIONS.map((r) => (
                <button key={r.id} type="button" className={(overrides.radius || 'default') === r.id ? 'on' : ''} onClick={() => setOv({ radius: r.id }, `圆角：${r.label}`)}>{r.label}</button>
              ))}
            </div>
          </div>
          <div className="ov-item">
            <label>内容密度</label>
            <div className="seg wide">
              {DENSITY_OPTIONS.map((d) => (
                <button key={d.id} type="button" className={(overrides.density || 'normal') === d.id ? 'on' : ''} onClick={() => setOv({ density: d.id }, `密度：${d.label}`)}>{d.label}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// 导出
// ============================================================
export function ExportModal({ project, onClose, onPreview }) {
  const [includeNotes, setIncludeNotes] = useState(true);
  const [filename, setFilename] = useState(() => standaloneFileName(project));
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const html = useMemo(() => buildStandaloneHtml({ project, includeNotes }), [project, includeNotes]);
  const size = useMemo(() => new Blob([html]).size, [html]);
  const slideCount = project.slides?.length || 0;
  const animCount = (project.slides || []).reduce((n, s) => n + (s.animations?.length || 0), 0);
  const noteCount = (project.slides || []).filter((s) => s.notes).length;

  const finalName = () => {
    const n = filename.trim() || standaloneFileName(project);
    const safe = slugifyName(n.replace(/\.html?$/i, ''), 'power-html');
    return `${safe}.html`;
  };

  const download = async () => {
    setBusy(true);
    setStatus('');
    try {
      const res = await saveTextFile(finalName(), html, { mime: 'text/html;charset=utf-8' });
      if (res?.canceled) setStatus('已取消保存');
      else if (res?.ok) setStatus(res.path && res.path !== finalName() ? `已保存到：${res.path}` : `已导出 ${finalName()}（${formatBytes(size)}）`);
      else setStatus(`导出失败：${res?.error || '未知错误'}`);
    } catch (e) {
      setStatus(`导出失败：${e?.message || '未知错误'}`);
    } finally {
      setBusy(false);
    }
  };

  const preview = () => {
    const ok = openHtmlPreview(html);
    if (!ok) setStatus('浏览器拦截了新窗口，请允许弹窗后重试，或直接下载后打开。');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(html);
      setStatus(`已复制完整 HTML（${formatBytes(size)}）到剪贴板`);
    } catch {
      setStatus('复制失败：浏览器限制了剪贴板访问，请改用下载。');
    }
  };

  return (
    <Modal
      title="导出独立 HTML 演示"
      subtitle="单文件交付：样式、全部页面、动画引擎与演示运行时全部内联，零依赖、离线可用"
      icon="download"
      size="md"
      onClose={onClose}
      footer={(
        <div className="modal-foot-row">
          {onPreview && <button type="button" className="tool-btn" onClick={onPreview}><Icon name="play" size={14} /> 编辑器内演示</button>}
          <div className="grow" />
          <button type="button" className="tool-btn" onClick={copy}><Icon name="copy" size={13} /> 复制 HTML</button>
          <button type="button" className="tool-btn" onClick={preview}><Icon name="externalLink" size={13} /> 新窗口预览</button>
          <button type="button" className="tool-btn primary" onClick={download} disabled={busy}><Icon name="download" size={14} /> {busy ? '导出中…' : '下载 HTML'}</button>
        </div>
      )}
    >
      <div className="export-summary">
        <div className="export-stat"><strong>{slideCount}</strong><span>页幻灯片</span></div>
        <div className="export-stat"><strong>{animCount}</strong><span>个元素动画</span></div>
        <div className="export-stat"><strong>{noteCount}</strong><span>页演讲备注</span></div>
        <div className="export-stat"><strong>{formatBytes(size)}</strong><span>单文件大小</span></div>
      </div>

      <label className="field-label">文件名</label>
      <input type="text" className="text-input" value={filename} onChange={(e) => setFilename(e.target.value)} placeholder="my-deck.html" />

      <div className="export-options">
        <label className="check big">
          <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} />
          <span><strong>包含演讲备注</strong><em>演示时按 N 可随时打开备注浮层；取消后备注不会写入导出文件，文件更小更干净。</em></span>
        </label>
      </div>

      <div className="export-feature-list">
        <div className="export-feature"><Icon name="checkCircle" size={14} /><span><strong>演示运行时</strong>：全屏、键盘 / 点击 / 滑动翻页、动画按点击分组播放、7 种页面切换、总览（O）、计时器、黑屏（B）、激光笔（P）、重播（R）与快捷键帮助（?）</span></div>
        <div className="export-feature"><Icon name="checkCircle" size={14} /><span><strong>逐帧一致</strong>：导出内联的动画引擎与编辑器同源，均为纯 JS 时间轴驱动，不依赖 CSS 动画，任意浏览器可复现</span></div>
        <div className="export-feature"><Icon name="checkCircle" size={14} /><span><strong>零外部依赖</strong>：无 CDN、无字体链接、无脚本引用；图片若为 Data URL 也随文件内联；断网双击即可放映</span></div>
        <div className="export-feature"><Icon name="checkCircle" size={14} /><span><strong>v1 范围</strong>：专注独立 HTML 与演示模式，不包含 PDF / PNG / PPTX 导出</span></div>
      </div>

      {status && <div className={`export-status ${/失败|拦截/.test(status) ? 'err' : 'ok'}`}><Icon name={/失败|拦截/.test(status) ? 'alertTriangle' : 'checkCircle'} size={13} /> {status}</div>}
      <p className="panel-tip">导出文件使用当前主题与项目级记忆之外的全部页面内容；主题参数覆盖已固化进文件。后续在编辑器修改项目不会自动同步到已导出的 HTML。</p>
    </Modal>
  );
}

// ============================================================
// 设置（AI 连接）
// ============================================================
const PROVIDER_PRESETS = [
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', hint: '需要 API Key' },
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hint: '需要 API Key' },
  { name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', hint: '需要 DashScope Key' },
  { name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-plus', hint: '需要 API Key' },
  { name: 'Ollama 本地', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b', hint: '本地地址无需 Key' },
  { name: 'LM Studio 本地', baseUrl: 'http://127.0.0.1:1234/v1', model: 'local-model', hint: '本地地址无需 Key' },
];

export function SettingsModal({ settings, onSave, onClose }) {
  const [baseUrl, setBaseUrl] = useState(settings?.baseUrl || '');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(settings?.model || '');
  const [temperature, setTemperature] = useState(Number(settings?.temperature ?? 0.4));
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState('');
  const [stErr, setStErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const isLocalBase = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(baseUrl);

  const save = async (silent = false) => {
    setBusy(true);
    if (!silent) { setStatus(''); setStErr(false); }
    try {
      const patch = { provider: 'openai-compatible', baseUrl: baseUrl.trim(), model: model.trim(), temperature };
      if (apiKey.trim()) patch.apiKey = apiKey.trim();
      const saved = await onSave?.(patch);
      if (!silent) setStatus('设置已保存到本机。');
      if (apiKey.trim()) setApiKey('');
      return saved;
    } catch (e) {
      setStatus(`保存失败：${e?.message || '未知错误'}`);
      setStErr(true);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setStatus('正在保存并测试连接…');
    setStErr(false);
    try {
      const saved = await save(true);
      if (!saved) { setTesting(false); return; }
      if (!saved.hasKey && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(saved.baseUrl || '')) {
        setStatus('连接失败：尚未填写 API Key（远程服务需要 Key）。');
        setStErr(true);
        return;
      }
      const res = await streamAIChat({
        messages: [
          { role: 'system', content: '你是连接测试助手，只回复四个字：连接成功' },
          { role: 'user', content: '测试连接' },
        ],
        temperature: 0,
        max_tokens: 32,
      });
      const text = (res.content || '').trim();
      setStatus(text ? `连接成功 · ${saved.model} 回复：${text.slice(0, 40)}` : '已连通，但模型没有返回文本，请检查模型名。');
      setStErr(!text);
    } catch (e) {
      setStatus(`连接失败：${e?.message || '未知错误'}`);
      setStErr(true);
    } finally {
      setTesting(false);
    }
  };

  return (
    <Modal
      title="模型与连接设置"
      subtitle="内置 Agent 通过兼容 OpenAI Chat Completions 的任意接口工作；配置保存在本机，不会上传到其他服务"
      icon="settings"
      size="md"
      onClose={onClose}
      footer={(
        <div className="modal-foot-row">
          <button type="button" className="tool-btn" onClick={onClose}>关闭</button>
          <div className="grow" />
          <button type="button" className="tool-btn" onClick={test} disabled={testing || busy}><Icon name={testing ? 'loader' : 'zap'} size={14} className={testing ? 'spin' : ''} /> {testing ? '测试中…' : '保存并测试连接'}</button>
          <button type="button" className="tool-btn primary" onClick={() => save(false)} disabled={busy}><Icon name="save" size={14} /> {busy ? '保存中…' : '保存设置'}</button>
        </div>
      )}
    >
      <div className="settings-current">
        <span className={`conn-dot ${settings?.hasKey || isLocalBase ? 'on' : ''}`} />
        <span>{settings?.hasKey ? `已保存 API Key（${settings.keyHint || '••••'}）` : isLocalBase ? '本地服务地址，无需 API Key' : '未配置 API Key · 当前使用离线模板模式'}</span>
      </div>

      <label className="field-label">服务商预设 <em>点击快速填入地址与模型名</em></label>
      <div className="preset-grid">
        {PROVIDER_PRESETS.map((p) => (
          <button key={p.name} type="button" className="preset-btn" title={p.hint} onClick={() => { setBaseUrl(p.baseUrl); setModel(p.model); }}>
            <strong>{p.name}</strong><em>{p.hint}</em>
          </button>
        ))}
      </div>

      <label className="field-label">Base URL</label>
      <input type="text" className="text-input mono" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" spellCheck={false} />
      <p className="panel-tip sm">填到 <code>/v1</code> 即可，服务端会自动补全 <code>/chat/completions</code>。本地 Ollama / LM Studio 的 127.0.0.1 或 localhost 地址可不填 Key。</p>

      <label className="field-label">API Key {settings?.hasKey ? <em>已保存 {settings.keyHint}；留空表示保持不变</em> : <em>仅保存在本机 data/config.json</em>}</label>
      <div className="key-row">
        <input
          type={showKey ? 'text' : 'password'}
          className="text-input mono grow"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={settings?.hasKey ? '••••••••••••••••（留空不修改）' : 'sk-…'}
          autoComplete="off"
          spellCheck={false}
        />
        <button type="button" className="icon-btn" onClick={() => setShowKey((v) => !v)} title={showKey ? '隐藏' : '显示'}><Icon name={showKey ? 'eyeOff' : 'eye'} size={15} /></button>
        {settings?.hasKey && (
          <button type="button" className="mini-btn ghost" onClick={async () => { await onSave?.({ clearKey: true }); setApiKey(''); setStatus('已清除本机保存的 API Key，回到离线模板模式。'); }} title="清除已保存的 Key">
            清除
          </button>
        )}
      </div>

      <div className="prop-row two">
        <div>
          <label className="field-label">模型名称</label>
          <input type="text" className="text-input mono" value={model} onChange={(e) => setModel(e.target.value)} placeholder="gpt-4.1-mini / deepseek-chat / qwen-plus" spellCheck={false} />
        </div>
        <div>
          <label className="field-label">创造性 temperature <em>{temperature.toFixed(2)}</em></label>
          <input type="range" className="range" min="0" max="1" step="0.05" value={temperature} onChange={(e) => setTemperature(Number(e.target.value))} />
        </div>
      </div>

      <div className="settings-note">
        <h4><Icon name="info" size={13} /> 内置 Agent 如何工作</h4>
        <ul>
          <li>采用多轮工具调用循环（参考开源 Pi 的 minimal agent harness 思路）：模型通过 11 个工具读取与改写页面、设置动画与主题、切换页面切换，所有修改都走历史快照，可撤销与按消息回滚。</li>
          <li>每次请求都会注入 <strong>项目级记忆</strong>（事实 / 决策 / 风格约定 / 术语表）、全部页面摘要、当前页完整 HTML、选中元素或框选区域，以及已启用的设计技能。</li>
          <li>如果所填模型不支持 function calling，会自动降级为 <code>phtml-actions</code> JSON 行动计划协议，同样能完成页面改写。</li>
          <li>未配置 Key 时使用离线模板引擎：生成初稿、插入版式、切换主题、自动编排动画、写入项目记忆等结构化指令仍可离线执行。</li>
        </ul>
      </div>

      {status && <div className={`export-status ${stErr ? 'err' : 'ok'}`}><Icon name={stErr ? 'alertTriangle' : 'checkCircle'} size={13} /> {status}</div>}
    </Modal>
  );
}