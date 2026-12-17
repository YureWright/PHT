import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { Modal } from './Modals.jsx';
import SkillSamplePreview from './SkillSamplePreview.jsx';
import { mountSlide } from '../slideDom.js';
import { resolveTheme } from '../themes.js';
import { timeAgo, formatBytes } from '../utils.js';
import * as api from '../api.js';
import {
  STYLE_PRESETS, inferStyleFromText, resolveStylePlan, shortSkillName,
  recommendSkills, generateDocumentDeck, buildDocFromProject, extractStats,
} from '../docDeck.js';

const ACCEPT = '.docx,.pptx,.pdf,.md,.markdown,.txt,.html,.htm';
const MAX_BYTES = 30 * 1024 * 1024;
const KIND_LABEL = { docx: 'Word 文稿', pptx: 'PowerPoint 演示', pdf: 'PDF 论文 / 报告', markdown: 'Markdown', text: '纯文本', html: 'HTML 文章', slides: '当前演示项目' };
const SAMPLE_KIND_LABEL = {
  cover: '封面', statement: '观点', agenda: '目录', section: '章节', threeCards: '三卡并列', twoCol: '双栏要点',
  metrics: '数据指标', timeline: '时间线', compare: '对比', process: '流程', bars: '柱状图', quote: '引用',
  table: '表格', closing: '结尾', imageHero: '主视觉',
};
const QUICK_STYLE_WORDS = ['深蓝学术答辩风', '黑场发布会', '极简瑞士网格', '暖纸杂志编辑感', '珊瑚活力小红书', '极客终端风', '黑板课堂说课', '钴蓝设计提案', '衬线', '等宽字体', '圆角', '紧凑', '数据驱动'];
const FILTERS = [
  { id: 'all', label: '全部技能' },
  { id: 'builtin', label: '内置' },
  { id: 'installed', label: '已安装' },
  { id: 'market', label: 'Skill Market' },
];

function clipText(s = '', max = 100) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
function pad(n) { return String(n).padStart(2, '0'); }
function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
function utf8Base64(text) {
  return bytesToBase64(new TextEncoder().encode(String(text || '')));
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result || '');
      const idx = s.indexOf(',');
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    fr.onerror = () => reject(new Error('读取文件失败，请重试'));
    fr.readAsDataURL(file);
  });
}

/** 结果页幻灯片缩略预览：复用 mountSlide + 缩放，与模板库 / 技能样例一致的渲染方式 */
function DeckThumb({ slide, theme, big = false }) {
  const wrapRef = useRef(null);
  const hostRef = useRef(null);
  const [sc, setSc] = useState(0.2);
  const themeKey = useMemo(() => JSON.stringify([theme.id, theme.palette, theme.fonts, theme.radius, theme.density]), [theme]);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const measure = () => setSc((wrap.clientWidth || 240) / 1280);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !slide?.html) return;
    try { mountSlide(host, { html: slide.html }, theme, { annotate: false }); } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide?.id, slide?.html, themeKey]);
  return (
    <div className={`docdeck-thumb ${big ? 'big' : ''}`} ref={wrapRef}>
      <div className="docdeck-thumb-host" ref={hostRef} style={{ transform: `scale(${sc})` }} />
    </div>
  );
}

function ParsedCard({ doc, info, onClear }) {
  const stats = useMemo(() => extractStats(doc.text || '').slice(0, 8), [doc]);
  const outline = (doc.meta?.outline || doc.slides || []).slice(0, 12).map((o) => o.text || o.title).filter(Boolean);
  const wordCount = doc.meta?.wordCount || doc.meta?.charCount || (doc.text || '').length || 0;
  const headingCount = doc.meta?.headingCount || doc.meta?.slideCount || doc.slides?.length || 0;
  const tableCount = doc.meta?.tableCount || 0;
  return (
    <div className="docdeck-parsed">
      <div className="docdeck-parsed-head">
        <div className="skill-ico" style={{ background: 'rgba(231,255,63,.14)', color: 'var(--accent)' }}><Icon name="fileText" size={18} /></div>
        <div className="docdeck-parsed-title">
          <strong>{doc.title || '未命名文稿'}</strong>
          <p>{info?.name || doc.fileName || ''}{info?.size ? ` · ${formatBytes(info.size)}` : ''} · {KIND_LABEL[doc.kind] || doc.kind}{doc.meta?.pageCount ? ` · ${doc.meta.pageCount} 页` : ''}{doc.meta?.slideCount && doc.kind === 'pptx' ? ` · ${doc.meta.slideCount} 张幻灯片` : ''}</p>
        </div>
        <span className="skill-badge builtin"><Icon name="checkCircle" size={11} /> 已解析</span>
        {onClear && <button type="button" className="link-btn" onClick={onClear}><Icon name="x" size={12} /> 移除</button>}
      </div>
      <div className="docdeck-stats">
        <span><b>{wordCount.toLocaleString()}</b> 字</span>
        <span><b>{headingCount}</b> {doc.slides?.length ? '部分 / 页' : '个标题'}</span>
        <span><b>{tableCount}</b> 个表格</span>
        <span><b>{stats.length}</b> 个关键数字</span>
        {doc.notesCount ? <span><b>{doc.notesCount}</b> 条演讲备注</span> : null}
      </div>
      {outline.length > 0 && (
        <div className="docdeck-outline">
          <span className="docdeck-outline-label">结构预览</span>
          {outline.map((t, i) => <span key={`${t}-${i}`} className="docdeck-outline-chip">{i + 1}. {clipText(t, 22)}</span>)}
          {((doc.meta?.outline || doc.slides || []).length > 12) && <span className="docdeck-outline-more">…共 {(doc.meta?.outline || doc.slides || []).length} 项</span>}
        </div>
      )}
      {doc.text && <p className="docdeck-excerpt">{clipText(doc.text, 300)}</p>}
      {stats.length > 0 && (
        <div className="docdeck-num-row">
          <span className="docdeck-outline-label">检测到的数字</span>
          {stats.slice(0, 6).map((s, i) => <span key={i} className="docdeck-num-chip">{s.value}{s.unit}</span>)}
        </div>
      )}
    </div>
  );
}

export default function DocDeckModal({
  project, skills = [], catalog = [], market = null,
  aiConfigured = false, onInstallSkill, onRefreshMarket, onApply, onOpenSettings, onClose,
}) {
  const [step, setStep] = useState(0);
  const [sourceTab, setSourceTab] = useState('file');
  const mode = sourceTab === 'current' ? 'refactor' : 'new';

  // ---- Step 0: 原文件 / 粘贴 / 当前项目 ----
  const [uploadedDoc, setUploadedDoc] = useState(null);
  const [uploadInfo, setUploadInfo] = useState(null);
  const [pastedDoc, setPastedDoc] = useState(null);
  const [pasteText, setPasteText] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [parsingPaste, setParsingPaste] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const fileInputRef = useRef(null);

  const projectDoc = useMemo(() => (project?.slides?.length ? buildDocFromProject(project) : null), [project]);
  const workingDoc = sourceTab === 'current' ? projectDoc : sourceTab === 'paste' ? pastedDoc : uploadedDoc;

  // ---- Step 1: 风格 Skill 与自然语言 ----
  const [selectedSkillIds, setSelectedSkillIds] = useState(() => {
    const enabledIds = (project?.enabledSkillIds || []).filter((id) => skills.some((s) => s.id === id));
    return enabledIds.slice(0, 3);
  });
  const [styleText, setStyleText] = useState('');
  const [pickerFilter, setPickerFilter] = useState('all');
  const [skillQuery, setSkillQuery] = useState('');
  const [pickNotice, setPickNotice] = useState('');
  const [installingId, setInstallingId] = useState('');
  const [marketRefreshing, setMarketRefreshing] = useState(false);
  const [recLoading, setRecLoading] = useState(false);
  const [recResult, setRecResult] = useState(null);
  const [recError, setRecError] = useState('');

  // ---- Step 2: 选项 & 生成 ----
  const [nameDraft, setNameDraft] = useState(project?.name || '');
  const [pageMode, setPageMode] = useState('auto');
  const [withAnimations, setWithAnimations] = useState(true);
  const [authorNotes, setAuthorNotes] = useState(true);
  const [reLayout, setReLayout] = useState(true);
  const [useAI, setUseAI] = useState(Boolean(aiConfigured));
  const [extraInstruction, setExtraInstruction] = useState('');
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState([]);
  const [genError, setGenError] = useState('');
  const abortRef = useRef(null);

  // ---- Step 3: 结果预览与应用 ----
  const [result, setResult] = useState(null);
  const [resultIdx, setResultIdx] = useState(0);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');

  useEffect(() => {
    if (workingDoc?.title && !nameDraft.trim()) setNameDraft(workingDoc.title);
  }, [workingDoc?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (sourceTab === 'current' && project?.name) setNameDraft(project.name);
  }, [sourceTab, project?.name]);
  useEffect(() => {
    if (aiConfigured) setUseAI(true);
  }, [aiConfigured]);
  useEffect(() => () => { try { abortRef.current?.abort(); } catch { /* ignore */ } }, []);

  const handleClose = useCallback(() => {
    try { abortRef.current?.abort(); } catch { /* ignore */ }
    onClose?.();
  }, [onClose]);

  // ---------- Step 0 逻辑 ----------
  const resetSourceErrors = () => { setSourceError(''); setPickNotice(''); setRecResult(null); setRecError(''); setGenError(''); setResult(null); };

  const parseFile = useCallback(async (file) => {
    if (!file) return;
    setSourceError('');
    const lower = String(file.name || '').toLowerCase();
    if (/\.(doc|ppt)$/.test(lower)) {
      setSourceError('旧版 .doc / .ppt 二进制格式暂不支持，请在 Office / WPS 中另存为 .docx / .pptx 后再上传。');
      return;
    }
    if (!/\.(docx|pptx|pdf|md|markdown|txt|html|htm)$/.test(lower)) {
      setSourceError('暂不支持该文件格式：请上传 DOCX / PPTX / PDF / Markdown / TXT / HTML 文件。');
      return;
    }
    if (file.size > MAX_BYTES) {
      setSourceError(`文件过大（${formatBytes(file.size)}），单文件上限 30MB。可拆分文档后分次生成。`);
      return;
    }
    setUploading(true);
    setPickerFilter('all');
    setSelectedSkillIds([]); // 新文稿重新预选，稍后按推荐配置
    setNameDraft('');
    setStyleText('');
    setRecResult(null);
    try {
      const dataBase64 = await fileToBase64(file);
      const doc = await api.extractDocument({ fileName: file.name, mime: file.type || '', dataBase64 });
      setUploadedDoc(doc);
      setUploadInfo({ name: file.name, size: file.size });
      setNameDraft(doc.title || file.name.replace(/\.[a-z0-9]+$/i, ''));
      setResult(null);
    } catch (e) {
      setSourceError(e?.message || '解析文件失败，请检查文件是否损坏或加密。');
    } finally {
      setUploading(false);
    }
  }, []);

  const onFileInput = (e) => {
    const file = e.target.files?.[0];
    if (file) parseFile(file);
    e.target.value = '';
  };
  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) parseFile(file);
  };

  const parsePasted = async () => {
    const text = pasteText.trim();
    if (text.length < 20) { setSourceError('请至少粘贴 20 个字的内容，或直接上传原文件。'); return; }
    setSourceError('');
    setParsingPaste(true);
    try {
      const title = pasteTitle.trim() || text.split(/\n/)[0].replace(/^#+\s*/, '').replace(/[。.!！?？]+$/, '').slice(0, 30) || '粘贴文稿';
      const doc = await api.extractDocument({
        fileName: `${title}.md`, mime: 'text/markdown', dataBase64: utf8Base64(text),
      });
      if (pasteTitle.trim()) doc.title = pasteTitle.trim();
      setPastedDoc(doc);
      setNameDraft(doc.title || title);
      setSelectedSkillIds([]);
      setStyleText('');
      setRecResult(null);
      setResult(null);
    } catch (e) {
      setSourceError(e?.message || '解析粘贴内容失败');
    } finally {
      setParsingPaste(false);
    }
  };

  const switchSourceTab = (id) => {
    setSourceTab(id);
    setSourceError('');
    setRecResult(null);
    if (id === 'current' && project?.name) setNameDraft(project.name);
    else if (id === 'paste' && pastedDoc) setNameDraft(pastedDoc.title || '');
    else if (id === 'file' && uploadedDoc) setNameDraft(uploadedDoc.title || '');
  };

  const canContinueSource = Boolean(workingDoc) && !uploading && !parsingPaste;

  // ---------- Step 1 逻辑 ----------
  const selectedSkills = useMemo(
    () => selectedSkillIds.map((id) => skills.find((s) => s.id === id)).filter(Boolean),
    [selectedSkillIds, skills],
  );
  const stylePlan = useMemo(
    () => resolveStylePlan({ skills: selectedSkills, styleText }),
    [selectedSkills, styleText],
  );
  const previewTheme = useMemo(
    () => resolveTheme({ theme: { id: stylePlan.themeId, overrides: stylePlan.overrides } }),
    [stylePlan.themeId, JSON.stringify(stylePlan.overrides)], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const previewSkill = useMemo(() => {
    if (selectedSkills[0]) return selectedSkills[0];
    const titleWord = clipText(workingDoc?.title || '你的演示', 12);
    return {
      name: '自然语言风格',
      styleProfile: { themeId: stylePlan.themeId, overrides: stylePlan.overrides },
      sample: {
        kind: 'statement',
        content: {
          kicker: 'STYLE PREVIEW · 实时风格',
          quote: `${titleWord}\n*风格与版式预览*`,
          summary: styleText.trim() ? clipText(styleText.trim(), 84) : '选择风格 Skill，或在右侧用一句话描述风格（例如：深蓝学术答辩风、克制、数据清晰），这里会实时合成主题与版式偏好。',
          tags: [stylePlan.theme.name, ...stylePlan.skillNames].slice(0, 3),
        },
      },
    };
  }, [selectedSkills, workingDoc?.title, stylePlan, styleText]);

  const installedSkillsList = useMemo(() => skills.filter((s) => s.entryType !== 'builtin'), [skills]);
  const installedByEntry = useMemo(() => {
    const map = {};
    for (const s of installedSkillsList) {
      map[s.id] = s;
      if (s.repo) map[`repo:${String(s.repo).toLowerCase()}`] = s;
    }
    return map;
  }, [installedSkillsList]);

  const filterSkillText = (s, q) => !q || `${s.name} ${s.purpose || ''} ${s.description || ''} ${(s.tags || []).join(' ')} ${s.repo || ''}`.toLowerCase().includes(q);
  const pickerAvailable = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    let list = skills;
    if (pickerFilter === 'builtin') list = list.filter((s) => s.entryType === 'builtin');
    if (pickerFilter === 'installed') list = list.filter((s) => s.entryType !== 'builtin');
    return list.filter((s) => filterSkillText(s, q));
  }, [skills, pickerFilter, skillQuery]);
  const pickerMarket = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    return catalog.filter((c) => filterSkillText({ ...c, purpose: c.purpose || c.description, repo: c.repo }, q));
  }, [catalog, skillQuery]);

  const toggleSkill = (id) => {
    setPickNotice('');
    setSelectedSkillIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        const sk = skills.find((s) => s.id === id);
        setPickNotice(`最多搭配 3 个 Skill，已用「${shortSkillName(sk || { name: id })}」替换第 3 个；你也可以先把其他技能移除。`);
        return [...prev.slice(0, 2), id];
      }
      return [...prev, id];
    });
  };
  const makePrimary = (id) => {
    setSelectedSkillIds((prev) => (prev.includes(id) ? [id, ...prev.filter((x) => x !== id)] : prev));
  };

  const installFromMarket = async (entry) => {
    if (!onInstallSkill) { setPickNotice('当前环境不支持安装技能'); return; }
    setInstallingId(entry.id); setPickNotice('');
    try {
      const skill = await onInstallSkill({ marketId: entry.id });
      if (!skill?.id) throw new Error('下载失败：未返回技能信息');
      setSelectedSkillIds((prev) => {
        if (prev.includes(skill.id)) return prev;
        if (prev.length >= 3) return [...prev.slice(0, 2), skill.id];
        return [...prev, skill.id];
      });
      setPickNotice(`已从 GitHub 下载并选用「${skill.name}」（${(skill.files || []).length} 个文件），可离线使用。`);
    } catch (e) {
      setPickNotice(`下载失败：${e?.message || '请检查网络或仓库地址'}`);
    } finally {
      setInstallingId('');
    }
  };

  const refreshMarketInWizard = async () => {
    if (!onRefreshMarket) return;
    setMarketRefreshing(true); setPickNotice('');
    try {
      const res = await onRefreshMarket();
      const n = res?.catalog?.length || 0;
      setPickNotice(`Skill Market 已从 GitHub 刷新${n ? ` · 共 ${n} 个技能` : ''}${res?.autoUpdated?.length ? ` · 自动更新 ${res.autoUpdated.length} 个已安装技能` : ''}`);
    } catch (e) {
      setPickNotice(`刷新失败：${e?.message || '请检查网络'}`);
    } finally {
      setMarketRefreshing(false);
    }
  };

  const runRecommend = async () => {
    if (!workingDoc) return;
    setRecLoading(true); setRecError(''); setRecResult(null);
    try {
      const res = await recommendSkills({ doc: workingDoc, skills, styleText, mode, aiEnabled: Boolean(useAI || aiConfigured) });
      const ids = (res.ids || []).filter((id) => skills.some((s) => s.id === id)).slice(0, 3);
      if (ids.length) setSelectedSkillIds(ids);
      if (res.suggestedStyle && !styleText.trim()) setStyleText(res.suggestedStyle);
      setRecResult(res);
      if (res.warning) setRecError(res.warning);
    } catch (e) {
      setRecError(e?.message || '推荐失败，请手动挑选 Skill 或直接描述风格。');
    } finally {
      setRecLoading(false);
    }
  };

  const appendStyleWord = (w) => {
    setStyleText((prev) => {
      const cur = prev.trim();
      if (!cur) return w;
      if (cur.includes(w)) return cur;
      return `${cur.replace(/[，,。；;\s]+$/, '')}，${w}`;
    });
  };
  const applyPreset = (preset) => {
    setStyleText((prev) => (prev.trim() === preset.prompt ? '' : preset.prompt));
  };

  // ---------- Step 2 生成 ----------
  const startGenerate = async () => {
    if (!workingDoc || generating) return;
    setGenerating(true); setGenError(''); setResult(null); setProgress([]);
    setStep(2);
    const push = (p) => setProgress((prev) => [...prev.slice(-8), { id: `${Date.now()}-${Math.random()}`, ...p }]);
    const controller = new AbortController();
    abortRef.current = controller;
    push({ stage: 'start', message: mode === 'refactor' ? '准备重构当前项目…' : '准备生成演示…' });
    try {
      const res = await generateDocumentDeck({
        doc: workingDoc,
        mode,
        project: mode === 'refactor' ? project : null,
        skills,
        selectedSkillIds,
        styleText,
        aiEnabled: Boolean(useAI && aiConfigured && (mode !== 'refactor' || reLayout)),
        options: {
          name: nameDraft.trim() || workingDoc.title,
          rename: Boolean(nameDraft.trim() && nameDraft.trim() !== project?.name),
          pageMode,
          withAnimations,
          authorNotes,
          reLayout,
          extraInstruction: extraInstruction.trim(),
          brand: 'POWER HTML',
        },
        signal: controller.signal,
        onProgress: (p) => push(p),
      });
      push({ stage: 'done', message: `完成：共 ${res.project.slides.length} 页 · ${res.stats.engine}` });
      setResult(res);
      setResultIdx(0);
      setStep(3);
    } catch (e) {
      if (e?.name === 'AbortError' || controller.signal.aborted) {
        push({ stage: 'cancel', message: '已取消生成' });
        setGenerating(false);
        return;
      }
      setGenError(e?.message || '生成失败，请重试或改用离线引擎。');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
    }
  };
  const cancelGenerate = () => {
    try { abortRef.current?.abort(); } catch { /* ignore */ }
    setGenerating(false);
    setGenError('已取消本次生成，你可以调整选项后重试。');
  };

  const applyResult = async () => {
    if (!result || applying) return;
    setApplying(true); setApplyError('');
    try {
      const label = mode === 'refactor'
        ? (reLayout ? '文稿重构：重构当前项目' : '文稿重构：应用主题与风格')
        : '文稿转 PPT 一键生成';
      await onApply?.({ project: result.project, mode, label, stats: result.stats, source: result.source });
      setApplying(false);
    } catch (e) {
      setApplyError(e?.message || '应用到工作台失败');
      setApplying(false);
    }
  };

  const resultTheme = useMemo(() => {
    if (!result?.project?.theme) return previewTheme;
    try { return resolveTheme({ theme: result.project.theme }); } catch { return previewTheme; }
  }, [result, previewTheme]);

  const currentResultProject = result?.project;
  const resultSlides = currentResultProject?.slides || [];

  // ---------- Footer ----------
  const footer = (() => {
    if (step === 0) {
      return (
        <>
          <button type="button" className="tool-btn" onClick={handleClose}>取消</button>
          <button type="button" className="tool-btn primary" disabled={!canContinueSource} onClick={() => { setSourceError(''); setStep(1); }}>
            下一步：配置风格 <Icon name="arrowRight" size={14} />
          </button>
        </>
      );
    }
    if (step === 1) {
      return (
        <>
          <button type="button" className="tool-btn" onClick={() => setStep(0)}><Icon name="arrowLeft" size={14} /> 上一步</button>
          <button type="button" className="tool-btn primary" onClick={() => setStep(2)}>
            下一步：生成选项 <Icon name="arrowRight" size={14} />
          </button>
        </>
      );
    }
    if (step === 2) {
      return (
        <>
          <button type="button" className="tool-btn" disabled={generating} onClick={() => setStep(1)}><Icon name="arrowLeft" size={14} /> 上一步</button>
          <button type="button" className="tool-btn primary" disabled={generating || !workingDoc} onClick={startGenerate}>
            <Icon name={generating ? 'loader' : 'wand'} size={14} className={generating ? 'spin' : ''} />
            {generating ? '正在生成…' : mode === 'refactor' ? (reLayout ? '一键重构当前项目' : '应用主题与风格') : '一键生成 HTML PPT'}
          </button>
        </>
      );
    }
    return (
      <>
        <button type="button" className="tool-btn" disabled={applying} onClick={() => { setStep(2); setApplyError(''); }}>
          <Icon name="refresh" size={14} /> 返回调整 / 重新生成
        </button>
        <button type="button" className="tool-btn primary" disabled={applying || !result} onClick={applyResult}>
          <Icon name={applying ? 'loader' : 'checkCircle'} size={14} className={applying ? 'spin' : ''} />
          {applying ? '正在写入工作台…' : mode === 'refactor' ? '应用到当前项目（可撤销）' : '应用并打开新项目'} 
        </button>
      </>
    );
  })();

  // ---------- 渲染：Step 0 ----------
  const parsedCardFor = (doc, info, onClear) => doc ? <ParsedCard doc={doc} info={info} onClear={onClear} /> : null;

  return (
    <Modal
      title="文稿转 PPT"
      subtitle="上传文稿 / 论文 / 文章 / PPT，配置风格 Skill 或用一句话描述风格，一键生成或重构可编辑的 HTML 演示"
      icon="fileText"
      size="xl"
      className="docdeck-modal"
      onClose={handleClose}
      footer={footer}
    >
      <div className="docdeck-steps" aria-label="生成步骤">
        {[
          { n: 1, label: '选择内容', hint: '文件 / 粘贴 / 当前项目' },
          { n: 2, label: '配置风格', hint: 'Skill + 自然语言' },
          { n: 3, label: '生成选项', hint: '页数 / AI / 备注' },
          { n: 4, label: '预览并应用', hint: '逐页查看后写入' },
        ].map((s, i) => {
          const state = step === i ? 'active' : step > i ? 'done' : '';
          return (
            <div key={s.n} className={`docdeck-step ${state}`}>
              <span className="docdeck-step-num">{step > i ? <Icon name="check" size={12} /> : s.n}</span>
              <div>
                <strong>{s.label}</strong>
                <em>{s.hint}</em>
              </div>
            </div>
          );
        })}
      </div>

      {step === 0 && (
        <div className="docdeck-step-body">
          <div className="seg-tabs docdeck-source-tabs">
            <button type="button" className={sourceTab === 'file' ? 'on' : ''} onClick={() => switchSourceTab('file')}><Icon name="upload" size={14} /> 上传原文件</button>
            <button type="button" className={sourceTab === 'paste' ? 'on' : ''} onClick={() => switchSourceTab('paste')}><Icon name="fileText" size={14} /> 粘贴文稿</button>
            <button type="button" className={sourceTab === 'current' ? 'on' : ''} onClick={() => switchSourceTab('current')}><Icon name="layers" size={14} /> 重构当前项目</button>
          </div>

          {sourceTab === 'file' && (
            <div className="docdeck-pane">
              <label
                className={`docdeck-drop ${dragOver ? 'over' : ''} ${uploading ? 'busy' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
              >
                <input ref={fileInputRef} type="file" accept={ACCEPT} onChange={onFileInput} disabled={uploading} />
                <div className="docdeck-drop-ico"><Icon name={uploading ? 'loader' : 'upload'} size={28} className={uploading ? 'spin' : ''} /></div>
                <h3>{uploading ? '正在上传并解析原文件…' : '拖拽文件到这里，或点击选择文件'}</h3>
                <p>解析在本机服务完成，不上传第三方云端 · 单文件 ≤ 30MB</p>
                <div className="docdeck-format-row">
                  {['DOCX', 'PPTX', 'PDF', 'MD', 'TXT', 'HTML'].map((f) => <span key={f}>.{f.toLowerCase()}</span>)}
                </div>
              </label>
              {sourceError && <div className="docdeck-error"><Icon name="alertTriangle" size={14} /><span>{sourceError}</span></div>}
              {parsedCardFor(uploadedDoc, uploadInfo, () => { setUploadedDoc(null); setUploadInfo(null); setSourceError(''); })}
              {!uploadedDoc && (
                <div className="docdeck-tips">
                  <div><b>论文 / 报告</b>：自动识别摘要、章节标题、研究方法、图表与统计数字，映射成观点页、数据页、流程页与表格页。</div>
                  <div><b>PPTX</b>：逐页提取标题、正文、表格与演讲备注，可保留原页序重排，或仅更换风格主题。</div>
                  <div><b>Markdown / HTML 文章</b>：按标题层级与列表切分章节，长文自动分组并补足节奏页。</div>
                </div>
              )}
            </div>
          )}

          {sourceTab === 'paste' && (
            <div className="docdeck-pane">
              <div className="docdeck-paste-grid">
                <div className="docdeck-field">
                  <label>文档标题（可选）</label>
                  <input type="text" className="text-input" value={pasteTitle} onChange={(e) => setPasteTitle(e.target.value)} placeholder="例如：人工智能赋能教育的实践报告" spellCheck={false} />
                </div>
                <div className="docdeck-field">
                  <label>粘贴正文 / Markdown（至少 20 字）</label>
                  <textarea
                    className="text-input docdeck-textarea" rows={9} value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={'支持直接粘贴论文、报告、公众号文章或 Markdown 大纲。\n\n# 一、研究背景\n生成式人工智能正在进入课堂……\n\n## 二、关键发现\n- 要点一\n- 要点二'}
                    spellCheck={false}
                  />
                </div>
                <div className="docdeck-paste-actions">
                  <span className="panel-tip sm">已输入 {pasteText.trim().length} 字</span>
                  <button type="button" className="tool-btn primary" disabled={parsingPaste || pasteText.trim().length < 20} onClick={parsePasted}>
                    <Icon name={parsingPaste ? 'loader' : 'wand'} size={14} className={parsingPaste ? 'spin' : ''} /> {parsingPaste ? '正在解析…' : '解析粘贴内容'}
                  </button>
                </div>
              </div>
              {sourceError && <div className="docdeck-error"><Icon name="alertTriangle" size={14} /><span>{sourceError}</span></div>}
              {parsedCardFor(pastedDoc, { name: `${pastedDoc?.title || '粘贴文稿'}.md`, size: pasteText.length }, () => { setPastedDoc(null); setSourceError(''); })}
            </div>
          )}

          {sourceTab === 'current' && (
            <div className="docdeck-pane">
              {project?.slides?.length ? (
                <>
                  <div className="docdeck-current-card">
                    <div className="docdeck-current-head">
                      <div className="skill-ico" style={{ background: 'rgba(139,124,255,.16)', color: '#9b8cff' }}><Icon name="layers" size={18} /></div>
                      <div>
                        <strong>{project.name}</strong>
                        <p>{project.slides.length} 页 · 当前主题 {(previewTheme && project.theme?.id) || 'swiss'} · 将保留核心内容并由新风格重新组织页面</p>
                      </div>
                      <span className="skill-badge featured">可撤销重构</span>
                    </div>
                    <div className="docdeck-outline">
                      <span className="docdeck-outline-label">现有页面</span>
                      {project.slides.slice(0, 10).map((s, i) => <span key={s.id} className="docdeck-outline-chip">{i + 1}. {clipText(s.title || '未命名', 18)}</span>)}
                      {project.slides.length > 10 && <span className="docdeck-outline-more">…共 {project.slides.length} 页</span>}
                    </div>
                  </div>
                  <div className="docdeck-tips">
                    <div><b>重构模式</b>：引擎会从现有页面 HTML 反推文本要点，重新选择版式并套用新主题 / Skill；生成过程以可撤销步骤写入，随时可以撤销或回滚。</div>
                    <div><b>只换风格</b>：下一步「生成选项」中取消勾选「重新编排版式」，即可保留现有每页 HTML，只更新主题色、字体气质与圆角密度。</div>
                  </div>
                </>
              ) : (
                <div className="empty-block"><Icon name="layers" size={24} /><h4>当前项目还没有页面</h4><p>请先回到编辑器添加页面，或使用「上传原文件 / 粘贴文稿」生成新的演示。</p></div>
              )}
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="docdeck-step-body">
          <div className="docdeck-style-grid">
            <section className="docdeck-skill-pane">
              <div className="docdeck-pane-head">
                <div>
                  <h3><Icon name="puzzle" size={15} /> 风格 Skill 配置</h3>
                  <p>每个 Skill 都说明「作用」并附带效果样例；第 1 个为主风格，最多搭配 3 个。</p>
                </div>
                <button type="button" className="tool-btn primary-ghost sm" disabled={recLoading} onClick={runRecommend} title={aiConfigured ? '让 AI 根据文稿内容与风格描述挑选并搭配 Skill' : '未配置模型时使用本地启发式智能推荐'}>
                  <Icon name={recLoading ? 'loader' : 'sparkles'} size={14} className={recLoading ? 'spin' : ''} /> {recLoading ? '正在挑选搭配…' : 'AI 帮我挑和搭配'}
                </button>
              </div>

              {recResult && (
                <div className={`docdeck-reco ${recResult.source === 'ai' ? 'ai' : 'local'}`}>
                  <div className="docdeck-reco-head">
                    <span className="skill-badge featured"><Icon name="sparkles" size={11} /> {recResult.source === 'ai' ? 'AI 推荐搭配' : '本地智能推荐'}</span>
                    <span className="docdeck-reco-ids">{recResult.detail?.length ? recResult.detail.map((d) => shortSkillName(d)).join(' + ') : recResult.ids?.map((id) => shortSkillName(skills.find((s) => s.id === id) || { name: id })).join(' + ')}</span>
                  </div>
                  <p>{recResult.reason}</p>
                  {recResult.suggestedStyle && <p className="docdeck-reco-style"><b>建议风格描述：</b>{recResult.suggestedStyle}</p>}
                </div>
              )}
              {recError && <div className="docdeck-error sm"><Icon name="alertTriangle" size={13} /><span>{recError}</span></div>}

              <div className="docdeck-selected">
                {selectedSkills.length === 0 ? (
                  <span className="docdeck-selected-empty">尚未选择 Skill — 可只用右侧自然语言描述风格，或点「AI 帮我挑和搭配」。</span>
                ) : selectedSkills.map((s, i) => (
                  <div key={s.id} className={`selected-skill-chip ${i === 0 ? 'primary' : ''}`}>
                    <span className="chip-order">{i === 0 ? '主' : `#${i + 1}`}</span>
                    <strong>{shortSkillName(s)}</strong>
                    {i > 0 && <button type="button" onClick={() => makePrimary(s.id)} title="设为主风格">↑</button>}
                    <button type="button" onClick={() => toggleSkill(s.id)} title="移除该 Skill"><Icon name="x" size={11} /></button>
                  </div>
                ))}
                <span className="docdeck-selected-count">{selectedSkills.length} / 3</span>
              </div>
              {pickNotice && <div className="docdeck-notice"><Icon name="info" size={13} /><span>{pickNotice}</span></div>}

              <div className="docdeck-picker-bar">
                <div className="seg-tabs sm">
                  {FILTERS.map((f) => {
                    const count = f.id === 'all' ? skills.length : f.id === 'builtin' ? skills.filter((s) => s.entryType === 'builtin').length : f.id === 'installed' ? installedSkillsList.length : catalog.length;
                    return f.id === 'market'
                      ? <button key={f.id} type="button" className={pickerFilter === f.id ? 'on' : ''} onClick={() => setPickerFilter(f.id)}><Icon name="github" size={12} /> {f.label} <em>{count}</em></button>
                      : <button key={f.id} type="button" className={pickerFilter === f.id ? 'on' : ''} onClick={() => setPickerFilter(f.id)}>{f.label} <em>{count}</em></button>;
                  })}
                </div>
                <div className="market-search sm">
                  <Icon name="search" size={13} />
                  <input type="text" value={skillQuery} onChange={(e) => setSkillQuery(e.target.value)} placeholder="搜索 Skill / 用途 / 标签…" spellCheck={false} />
                  {skillQuery && <button type="button" className="icon-btn tiny" onClick={() => setSkillQuery('')} title="清空搜索"><Icon name="x" size={11} /></button>}
                </div>
              </div>

              {pickerFilter === 'market' ? (
                <>
                  <div className="docdeck-market-strip">
                    <span className={`market-dot ${market?.lastError ? 'warn' : market?.updatedAt ? 'ok' : ''}`} />
                    <span>GitHub Skill Market · {market?.updatedAt ? `更新于 ${timeAgo(market.updatedAt)}` : '精选基线目录'}{market?.lastError ? ' · 部分来源异常，已用缓存降级' : ''}</span>
                    <button type="button" className="mini-btn" disabled={marketRefreshing} onClick={refreshMarketInWizard}>
                      <Icon name={marketRefreshing ? 'loader' : 'refresh'} size={12} className={marketRefreshing ? 'spin' : ''} /> {marketRefreshing ? '刷新中…' : '刷新目录'}
                    </button>
                  </div>
                  {pickerMarket.length === 0 && (
                    <div className="empty-block sm"><Icon name="puzzle" size={22} /><h4>{catalog.length ? '没有匹配的 Skill' : '市场目录为空'}</h4><p>{catalog.length ? '换个关键词试试。' : '点击「刷新目录」从 GitHub 拉取精选技能与发现仓库。'}</p></div>
                  )}
                  <div className="skill-pick-grid">
                    {pickerMarket.map((entry) => {
                      const inst = installedByEntry[entry.id] || installedByEntry[`repo:${String(entry.repo || '').toLowerCase()}`];
                      const selIdx = inst ? selectedSkillIds.indexOf(inst.id) : -1;
                      const selected = selIdx >= 0;
                      const busy = installingId === entry.id;
                      return (
                        <div key={entry.id} className={`skill-pick-card market ${selected ? 'on' : ''}`}>
                          <div className="skill-pick-preview"><SkillSamplePreview skill={inst || entry} /></div>
                          <div className="skill-pick-body">
                            <div className="skill-pick-title">
                              <strong>{entry.name}</strong>
                              <span className={`skill-badge ${entry.entryType === 'curated' ? 'featured' : 'discovered'}`}>{entry.entryType === 'curated' ? '精选' : 'GitHub 发现'}</span>
                              {selected && <span className="pick-order">{selIdx === 0 ? '主风格' : `#${selIdx + 1}`}</span>}
                            </div>
                            <p className="skill-purpose"><b>作用</b>{clipText(entry.purpose || entry.description || '开源演示技能', 76)}</p>
                            <div className="skill-pick-foot">
                              <span className="skill-pick-sample">样例 · {SAMPLE_KIND_LABEL[entry.sample?.kind] || '版式预览'}</span>
                              <a className="skill-repo" href={entry.repoUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}><Icon name="link" size={10} /> {entry.repo}</a>
                            </div>
                            <div className="skill-pick-actions">
                              {inst ? (
                                <button type="button" className={`mini-btn ${selected ? 'accent' : ''}`} onClick={() => toggleSkill(inst.id)}>{selected ? '已选用（点击移除）' : '选用'}</button>
                              ) : (
                                <button type="button" className="mini-btn accent" disabled={busy} onClick={() => installFromMarket(entry)}>
                                  <Icon name={busy ? 'loader' : 'download'} size={12} className={busy ? 'spin' : ''} /> {busy ? '正在从 GitHub 下载…' : '下载并选用'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  {pickerAvailable.length === 0 && (
                    <div className="empty-block sm"><Icon name="puzzle" size={22} /><h4>没有匹配的技能</h4><p>清空搜索词，或切到「Skill Market」下载更多 GitHub 技能。</p></div>
                  )}
                  <div className="skill-pick-grid">
                    {pickerAvailable.map((s) => {
                      const selIdx = selectedSkillIds.indexOf(s.id);
                      const selected = selIdx >= 0;
                      return (
                        <div
                          key={s.id}
                          className={`skill-pick-card ${selected ? 'on' : ''}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => toggleSkill(s.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSkill(s.id); } }}
                        >
                          <div className="skill-pick-preview"><SkillSamplePreview skill={s} /></div>
                          <div className="skill-pick-body">
                            <div className="skill-pick-title">
                              <strong>{s.name}</strong>
                              <span className={`skill-badge ${s.entryType === 'builtin' ? 'builtin' : s.entryType === 'discovered' ? 'discovered' : 'featured'}`}>{s.entryType === 'builtin' ? '内置 · 离线' : s.entryType === 'discovered' ? 'GitHub 发现' : '已安装'}</span>
                              {selected && <span className="pick-order">{selIdx === 0 ? '主风格' : `#${selIdx + 1}`}</span>}
                            </div>
                            <p className="skill-purpose"><b>作用</b>{clipText(s.purpose || s.description || '设计风格技能', 76)}</p>
                            <div className="skill-pick-foot">
                              <span className="skill-pick-sample">样例 · {SAMPLE_KIND_LABEL[s.sample?.kind] || '版式预览'}</span>
                              <span className="skill-pick-tags">{(s.tags || []).filter((t) => !/^(内置|GitHub 发现|GitHub 自定义)$/.test(t)).slice(0, 2).join(' · ')}</span>
                            </div>
                            <div className="skill-pick-actions">
                              {selected && selIdx > 0 && <button type="button" className="link-btn" onClick={(e) => { e.stopPropagation(); makePrimary(s.id); }}>设为主风格</button>}
                              <span className="skill-pick-hint">{selected ? '点击卡片移除' : '点击卡片选用'}</span>
                            </div>
                          </div>
                          <span className="skill-pick-check">{selected ? <Icon name="check" size={13} /> : null}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            <aside className="docdeck-style-pane">
              <div className="docdeck-pane-head">
                <div>
                  <h3><Icon name="type" size={15} /> 自然语言风格</h3>
                  <p>描述你想要的视觉气质，或点选下方预设与风格词；与所选 Skill 实时合成。</p>
                </div>
              </div>
              <div className="docdeck-presets">
                {STYLE_PRESETS.map((p) => (
                  <button key={p.id} type="button" className={`style-preset ${styleText.trim() === p.prompt ? 'on' : ''}`} onClick={() => applyPreset(p)} title={p.prompt}>{p.label}</button>
                ))}
              </div>
              <textarea
                className="text-input docdeck-style-text" rows={3}
                value={styleText}
                onChange={(e) => setStyleText(e.target.value)}
                placeholder="例如：像苹果发布会一样黑场、超大标题、极简留白；或深蓝学术答辩风格，克制、数据清晰、衬线标题……"
                spellCheck={false}
              />
              <div className="docdeck-quick-words">
                <span>补充风格词</span>
                {QUICK_STYLE_WORDS.map((w) => <button key={w} type="button" className="quick-word" onClick={() => appendStyleWord(w)}>+ {w}</button>)}
              </div>
              <div className="docdeck-style-result">
                <div className="docdeck-style-result-head">
                  <span className="docdeck-swatch" style={{ background: previewTheme.palette?.accent || previewTheme.accent || '#e7ff3f' }} />
                  <strong>{previewTheme.name}</strong>
                  <span className="skill-badge">{stylePlan.themeId}</span>
                  {stylePlan.inferred?.themeExplicit && <span className="skill-badge featured">自然语言覆盖主题</span>}
                </div>
                <div className="docdeck-style-chips">
                  <span>主强调色 {stylePlan.overrides.accent || '主题默认'}</span>
                  {stylePlan.overrides.fontMood && <span>字体气质 {stylePlan.overrides.fontMood}</span>}
                  {stylePlan.overrides.radius && <span>圆角 {stylePlan.overrides.radius}</span>}
                  {stylePlan.overrides.density && <span>密度 {stylePlan.overrides.density}</span>}
                  <span>版式偏好 {stylePlan.preferLayouts.slice(0, 5).map((k) => SAMPLE_KIND_LABEL[k] || k).join(' / ')}</span>
                </div>
              </div>
              <div className="docdeck-live-preview">
                <div className="docdeck-live-label"><Icon name="eye" size={13} /> 合成风格实时预览</div>
                <SkillSamplePreview skill={previewSkill} overrideTheme={previewTheme} title="主题 + 覆盖参数 + Skill 版式合成后的 16:9 效果样例" />
              </div>
              <p className="panel-tip sm">也可以不选任何 Skill：仅凭自然语言描述，引擎会自动推断主题、强调色、字体气质与版式偏好。</p>
            </aside>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="docdeck-step-body">
          <div className="docdeck-options">
            <section className="docdeck-option-card">
              <h3><Icon name="sliders" size={15} /> 生成设置</h3>
              <div className="docdeck-field">
                <label>{mode === 'refactor' ? '项目名称（修改后会同步重命名当前项目）' : '新项目名称'}</label>
                <input type="text" className="text-input" value={nameDraft} maxLength={60} onChange={(e) => setNameDraft(e.target.value)} placeholder={workingDoc?.title || '未命名演示'} spellCheck={false} />
              </div>
              <div className="docdeck-option-row">
                <div className="docdeck-field">
                  <label>页数</label>
                  <select className="text-input" value={pageMode} onChange={(e) => setPageMode(e.target.value)} disabled={mode === 'refactor' && !reLayout}>
                    <option value="auto">自动（按内容结构）</option>
                    <option value="6">6 页 · 精简版</option>
                    <option value="8">8 页 · 标准版</option>
                    <option value="10">10 页 · 完整版</option>
                    <option value="12">12 页 · 详版</option>
                    <option value="16">16 页 · 超详版</option>
                  </select>
                </div>
                <div className="docdeck-field">
                  <label>风格方案</label>
                  <div className="docdeck-opt-summary">
                    <span className="docdeck-swatch sm" style={{ background: previewTheme.palette?.accent || '#e7ff3f' }} />
                    <span>{previewTheme.name}{stylePlan.skillNames.length ? ` · ${stylePlan.skillNames.join(' + ')}` : ' · 仅自然语言'}</span>
                  </div>
                </div>
              </div>
              <div className="docdeck-checks">
                {mode === 'refactor' && (
                  <label className="check-row">
                    <input type="checkbox" checked={reLayout} onChange={(e) => setReLayout(e.target.checked)} />
                    <span><b>重新编排版式</b>：反推现有页面要点，用新风格重新选版式与生成；取消勾选则仅更换主题与风格参数，保留每页 HTML 原样。</span>
                  </label>
                )}
                <label className="check-row">
                  <input type="checkbox" checked={withAnimations} onChange={(e) => setWithAnimations(e.target.checked)} />
                  <span><b>加入元素入场动画</b>：按版式自动生成错峰进入效果，可在「动画」面板继续微调。</span>
                </label>
                <label className="check-row">
                  <input type="checkbox" checked={authorNotes} onChange={(e) => setAuthorNotes(e.target.checked)} />
                  <span><b>生成演讲者备注</b>：每页附带讲解提示，演示时可用备注视图查看。</span>
                </label>
              </div>
            </section>

            <section className="docdeck-option-card">
              <h3><Icon name="bot" size={15} /> 生成引擎</h3>
              {aiConfigured ? (
                <>
                  <label className="check-row">
                    <input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} disabled={mode === 'refactor' && !reLayout} />
                    <span><b>AI 深度改写（推荐）</b>：模型会按 Skill 规范与风格描述重写页面文案、挑选版式并输出结构化 JSON；若调用失败或返回异常会自动降级到离线引擎，不中断生成。</span>
                  </label>
                  {useAI && mode !== 'refactor' || (useAI && reLayout) ? (
                    <div className="docdeck-field">
                      <label>额外要求（可选）</label>
                      <textarea className="text-input" rows={3} value={extraInstruction} onChange={(e) => setExtraInstruction(e.target.value)} placeholder="例如：面向答辩评委，突出研究方法与数据；每页文案更口语化；结论页加一句行动建议……" spellCheck={false} />
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="docdeck-ai-off">
                  <div className="docdeck-ai-off-head"><Icon name="info" size={15} /><strong>离线结构化引擎</strong><span className="skill-badge builtin">无需 API Key</span></div>
                  <p>当前尚未配置模型 API Key：引擎将离线分析标题层级、关键数字、列表、表格与步骤，自动映射 15 种版式并套用所选 Skill / 主题，生成完整可编辑演示。配置模型后可选「AI 深度改写」，离线与 AI 双引擎。</p>
                  {onOpenSettings && (
                    <button type="button" className="mini-btn" onClick={onOpenSettings}><Icon name="settings" size={12} /> 去配置模型</button>
                  )}
                </div>
              )}
              <div className="docdeck-engine-note">
                <div><b>原文件</b><span>{KIND_LABEL[workingDoc?.kind] || workingDoc?.kind || '—'} · {workingDoc?.title || '—'}</span></div>
                <div><b>风格</b><span>{stylePlan.summary}</span></div>
                <div><b>模式</b><span>{mode === 'refactor' ? (reLayout ? '重构当前项目（可撤销）' : '仅换主题与风格（可撤销）') : '生成新项目'}</span></div>
              </div>
            </section>
          </div>

          {generating && (
            <div className="docdeck-progress">
              <div className="docdeck-progress-head">
                <span className="spinner" />
                <div>
                  <strong>{mode === 'refactor' ? '正在重构当前项目…' : '正在生成演示…'}</strong>
                  <p>{progress[progress.length - 1]?.message || '正在分析内容…'}</p>
                </div>
                <button type="button" className="mini-btn" onClick={cancelGenerate}>取消生成</button>
              </div>
              <div className="docdeck-progress-log">
                {progress.map((p) => <div key={p.id} className={`progress-line ${p.stage}`}><span>{p.message}</span></div>)}
              </div>
            </div>
          )}
          {genError && <div className="docdeck-error"><Icon name="alertTriangle" size={14} /><span>{genError}</span><button type="button" className="link-btn" onClick={startGenerate}>重试</button></div>}
        </div>
      )}

      {step === 3 && result && (
        <div className="docdeck-step-body">
          {result.warning && <div className="export-status warn"><Icon name="alertTriangle" size={13} /> {result.warning}</div>}
          <div className="docdeck-result-head">
            <div className="docdeck-result-stats">
              <strong>{result.project.name}</strong>
              <span>{resultSlides.length} 页</span>
              <span>{result.stats.engine}</span>
              <span>{result.stats.profile}</span>
              <span>主题 {result.stylePlan.themeName}{result.stylePlan.skillNames.length ? ` · ${result.stylePlan.skillNames.join(' + ')}` : ''}</span>
            </div>
            <span className={`skill-badge ${result.source === 'ai' ? 'featured' : 'builtin'}`}>{result.source === 'ai' ? 'AI 深度改写' : '离线结构化引擎'}</span>
          </div>
          <div className="docdeck-result-body">
            <div className="docdeck-result-main">
              <div className="docdeck-big-wrap"><DeckThumb slide={resultSlides[resultIdx] || resultSlides[0]} theme={resultTheme} big /></div>
              <div className="docdeck-result-info">
                <div className="docdeck-result-title">
                  <span className="pick-order">第 {resultIdx + 1} / {resultSlides.length} 页</span>
                  <strong>{resultSlides[resultIdx]?.title || '未命名页面'}</strong>
                  <span className="skill-badge">{SAMPLE_KIND_LABEL[resultSlides[resultIdx]?.kind] || resultSlides[resultIdx]?.kind}</span>
                </div>
                {resultSlides[resultIdx]?.notes ? <p className="docdeck-result-notes"><b>演讲者备注：</b>{clipText(resultSlides[resultIdx].notes, 140)}</p> : <p className="docdeck-result-notes muted">此页没有备注</p>}
                <p className="panel-tip sm">预览使用最终主题渲染。应用到工作台后，页面可在编辑器中继续双击改字、拖动元素、调整动画，或交给 AI 助手继续修改{result.source === 'ai' ? '；生成结果由 AI 改写，请检查事实与数字是否准确' : ''}。</p>
              </div>
            </div>
            <div className="docdeck-result-list" role="listbox" aria-label="生成结果页面列表">
              {resultSlides.map((s, i) => (
                <button key={s.id || i} type="button" className={`result-thumb ${i === resultIdx ? 'on' : ''}`} onClick={() => setResultIdx(i)} title={`${s.title || ''}`}>
                  <span className="result-thumb-idx">{pad(i + 1)}</span>
                  <DeckThumb slide={s} theme={resultTheme} />
                  <span className="result-thumb-meta">
                    <strong>{clipText(s.title || `第 ${i + 1} 页`, 15)}</strong>
                    <em>{SAMPLE_KIND_LABEL[s.kind] || s.kind}</em>
                  </span>
                </button>
              ))}
            </div>
          </div>
          {applyError && <div className="docdeck-error"><Icon name="alertTriangle" size={14} /><span>{applyError}</span></div>}
        </div>
      )}
    </Modal>
  );
}