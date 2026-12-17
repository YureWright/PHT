import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './icons.jsx';
import SlideRail from './components/SlideRail.jsx';
import Canvas from './components/Canvas.jsx';
import RightPanel from './components/RightPanel.jsx';
import AIPanel from './components/AIPanel.jsx';
import PresentOverlay from './present.jsx';
import {
  TemplateLibraryModal, WorkshopModal, ThemeModal, ExportModal, SettingsModal,
} from './components/Modals.jsx';
import {
  SkillsModal, MemoryModal, HistoryModal, ProjectHubModal, ShortcutsModal,
} from './components/MoreModals.jsx';
import HtmlImportModal from './components/HtmlImportModal.jsx';
import DocDeckModal from './components/DocDeckModal.jsx';
import { THEMES, resolveTheme } from './themes.js';
import {
  TEMPLATE_KINDS, sampleContent, makeSlide, buildBlankProject, buildDemoProject, generateDeckFromOutline,
} from './templates.js';
import {
  ensureSlidePids, appendElementHtml, deletePidFromHtml,
} from './slideDom.js';
import {
  sanitizeSlideHtml, extractPids, clone, uid, pad2, pruneOrphanAnimations, escapeHtml, escapeAttr, formatBytes,
} from './utils.js';
import * as api from './api.js';
import { runCloudAgent, runLocalAgent, getAllSkillMeta } from './agent.js';

const DEFAULT_SKILL_IDS = ['builtin:swiss-grid', 'builtin:editorial-ink'];
const QUICK_KINDS = ['threeCards', 'metrics', 'statement', 'twoCol', 'compare', 'process', 'bars', 'timeline', 'quote', 'table'];

function isTypingTarget(t) {
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}

function isConfiguredSettings(s) {
  if (!s) return false;
  const base = String(s.baseUrl || '');
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(base)) return true;
  return Boolean(s.hasKey || s.apiKey);
}

function normalizeProject(raw) {
  const p = clone(raw || {});
  p.id = String(p.id || uid('deck')).replace(/[^a-zA-Z0-9_-]/g, '');
  p.name = p.name || '未命名演示';
  const rawThemeId = p.theme?.id || p.themeId || 'swiss';
  const themeId = THEMES.some((t) => t.id === rawThemeId) ? rawThemeId : 'swiss';
  p.theme = { id: themeId, overrides: (p.theme && p.theme.overrides) || {} };
  delete p.themeId;
  const usedIds = new Set();
  const rawSlides = Array.isArray(p.slides) && p.slides.length ? p.slides : buildBlankProject({ name: p.name, themeId }).slides;
  p.slides = rawSlides.map((s, i) => {
    let sid = String(s.id || uid('slide')).replace(/[^a-zA-Z0-9_-]/g, '') || uid('slide');
    while (usedIds.has(sid)) sid = uid('slide');
    usedIds.add(sid);
    return {
      id: sid,
      kind: s.kind || 'statement',
      title: s.title || `第 ${i + 1} 页`,
      html: sanitizeSlideHtml(s.html || ''),
      raw: Boolean(s.raw || s.kind === 'imported'),
      notes: s.notes || '',
      transition: {
        type: s.transition?.type || 'fade',
        duration: Math.max(200, Math.min(2000, Number(s.transition?.duration) || 450)),
      },
      animations: Array.isArray(s.animations)
        ? s.animations.filter((a) => a && a.target && a.effect).map((a, j) => ({
          id: a.id || uid('anim'), target: a.target, effect: a.effect,
          trigger: ['click', 'with', 'after'].includes(a.trigger) ? a.trigger : 'after',
          duration: Math.max(100, Math.min(5000, Number(a.duration) || 600)),
          delay: Math.max(0, Math.min(5000, Number(a.delay) || 0)),
          easing: a.easing || 'easeOutCubic', order: j,
        }))
        : [],
    };
  });
  const mem = p.memory || {};
  p.memory = {
    facts: Array.isArray(mem.facts) ? mem.facts.map(String) : [],
    decisions: Array.isArray(mem.decisions) ? mem.decisions.map(String) : [],
    styleNotes: Array.isArray(mem.styleNotes) ? mem.styleNotes.map(String) : [],
    glossary: Array.isArray(mem.glossary) ? mem.glossary.filter((g) => g && g.term).map((g) => ({ term: String(g.term), meaning: String(g.meaning || '') })) : [],
  };
  p.chat = { messages: Array.isArray(p.chat?.messages) ? p.chat.messages : [] };
  p.enabledSkillIds = Array.isArray(p.enabledSkillIds) ? p.enabledSkillIds : [];
  p.assets = Array.isArray(p.assets) ? p.assets : [];
  p.importMeta = p.importMeta && typeof p.importMeta === 'object' ? p.importMeta : null;
  p.history = Array.isArray(p.history) ? p.history : [];
  p.future = Array.isArray(p.future) ? p.future : [];
  p.createdAt = p.createdAt || new Date().toISOString();
  p.updatedAt = p.updatedAt || p.createdAt;
  return p;
}

function docOf(p) {
  return clone({ name: p.name, theme: p.theme, slides: p.slides, memory: p.memory, enabledSkillIds: p.enabledSkillIds, importMeta: p.importMeta });
}

function summaryOf(p) {
  return {
    id: p.id, name: p.name, updatedAt: p.updatedAt, createdAt: p.createdAt,
    theme: { id: p.theme?.id || 'swiss' }, slideCount: p.slides?.length || 0,
  };
}

function describeError(err) {
  const code = err?.code || '';
  if (code === 'NO_API_KEY') {
    return '还没有配置模型 API Key，所以无法请求云端 Agent。\n\n请点击右上角「设置」填入任意 OpenAI 兼容接口（或使用本地 Ollama / LM Studio 地址，无需 Key）。在此之前，我仍可以离线执行模板生成、版式、主题与动画指令。';
  }
  if (code === 'NO_BASE_URL') {
    return '还没有填写模型接口地址（Base URL）。\n\n请点击右上角「设置」选择服务商预设或填入自定义地址。';
  }
  return `模型请求失败：${err?.message || '未知错误'}\n\n可以检查：① 设置中的 Base URL 与模型名是否正确；② API Key 是否有效、余额是否充足；③ 该模型是否支持工具调用（不支持时系统会自动尝试降级 JSON 协议）；④ 本机网络或代理是否可访问该地址。`;
}

function elementSnippet(kind, payload = {}) {
  const seed = (payload.seed || 0) % 5;
  const x = 128 + seed * 26, y = 136 + seed * 22;
  const id = uid('el').replace(/[^a-z0-9]/gi, '').slice(-6);
  switch (kind) {
    case 'title':
      return `<div class="ph-title sm" data-pid="text-${id}" style="position:absolute;left:${x}px;top:${y}px;z-index:30;width:560px;font-size:46px;">双击编辑标题</div>`;
    case 'text':
      return `<div class="ph-lead" data-pid="text-${id}" style="position:absolute;left:${x}px;top:${y}px;z-index:30;width:400px;font-size:22px;line-height:1.6;">双击编辑正文内容，或选中后在右侧属性面板调整样式。</div>`;
    case 'box':
      return `<div data-pid="shape-${id}" style="position:absolute;left:${x}px;top:${y}px;width:260px;height:150px;background:var(--accent);border-radius:var(--radius);z-index:30;"></div>`;
    case 'circle':
      return `<div data-pid="shape-${id}" style="position:absolute;left:${x}px;top:${y}px;width:170px;height:170px;background:var(--accent2);opacity:.9;border-radius:50%;z-index:30;"></div>`;
    case 'line':
      return `<div data-pid="line-${id}" style="position:absolute;left:${x}px;top:${y}px;width:380px;height:3px;background:var(--accent);z-index:30;"></div>`;
    case 'image': {
      const src = payload.dataUrl || '';
      const alt = escapeAttr(payload.name || '图片');
      return `<img data-pid="img-${id}" src="${src}" alt="${alt}" style="position:absolute;left:${x}px;top:${y}px;width:420px;height:auto;max-height:420px;object-fit:cover;border-radius:var(--radius);z-index:30;" />`;
    }
    default:
      return '';
  }
}

export default function App() {
  const [projects, setProjects] = useState([]);
  const [project, setProject] = useState(null);
  const [currentSlideId, setCurrentSlideId] = useState('');
  const [selectedPids, setSelectedPids] = useState([]);
  const [selectedInfo, setSelectedInfo] = useState([]);
  const [rightTab, setRightTab] = useState('props');
  const [regionMode, setRegionMode] = useState(false);
  const [aiRegion, setAiRegion] = useState(null);
  const [aiHeight, setAiHeight] = useState(318);
  const [settings, setSettings] = useState(null);
  const [skillsData, setSkillsData] = useState({ catalog: [], installed: [] });
  const [modal, setModal] = useState('');
  const [present, setPresent] = useState({ open: false, startIndex: 0 });
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState('');
  const [savingState, setSavingState] = useState('saved');
  const [toast, setToast] = useState(null);
  const [previewSignal, setPreviewSignal] = useState(0);
  const [injectedPrompt, setInjectedPrompt] = useState(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [chatStatus, setChatStatus] = useState('');
  const [liveTools, setLiveTools] = useState([]);
  const [nameDraft, setNameDraft] = useState('');
  const [appInfo, setAppInfo] = useState({ isDesktop: false, version: '1.0.0' });

  const projectRef = useRef(null);
  const settingsRef = useRef(null);
  const skillsRef = useRef({ catalog: [], installed: [] });
  const currentSlideIdRef = useRef('');
  const selectedPidsRef = useRef([]);
  const selectedInfoRef = useRef([]);
  const aiRegionRef = useRef(null);
  const regionModeRef = useRef(false);
  const editingRef = useRef(false);
  const chatBusyRef = useRef(false);
  const chatAbortRef = useRef(null);
  const lastHistoryIdRef = useRef('');
  const saveTimerRef = useRef(0);
  const dirtyRef = useRef(false);
  const toastTimerRef = useRef(0);
  const aiHeightRef = useRef(aiHeight);
  const selectionKeyRef = useRef('');

  currentSlideIdRef.current = currentSlideId;
  selectedPidsRef.current = selectedPids;
  selectedInfoRef.current = selectedInfo;
  aiRegionRef.current = aiRegion;
  regionModeRef.current = regionMode;
  aiHeightRef.current = aiHeight;

  const showToast = useCallback((msg, type = 'info') => {
    setToast({ msg, type, id: Date.now() });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const scheduleSave = useCallback((p) => {
    if (!p) return;
    dirtyRef.current = true;
    setSavingState('saving');
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        const saved = await api.saveProject(p.id, p);
        dirtyRef.current = false;
        setSavingState('saved');
        setProjects((prev) => {
          const others = prev.filter((x) => x.id !== p.id);
          return [{ ...(prev.find((x) => x.id === p.id) || {}), ...summaryOf(saved || p) }, ...others];
        });
      } catch {
        setSavingState('error');
      }
    }, 420);
  }, []);

  const applyProject = useCallback((next) => {
    projectRef.current = next;
    setProject(next);
    scheduleSave(next);
  }, [scheduleSave]);

  const flushSave = useCallback(async () => {
    clearTimeout(saveTimerRef.current);
    const p = projectRef.current;
    if (!p || !dirtyRef.current) return;
    try {
      await api.saveProject(p.id, p);
      dirtyRef.current = false;
      setSavingState('saved');
    } catch { /* ignore */ }
  }, []);

  const openProjectState = useCallback((raw) => {
    const p = normalizeProject(raw);
    if (chatAbortRef.current) { try { chatAbortRef.current.abort(); } catch { /* ignore */ } chatAbortRef.current = null; }
    chatBusyRef.current = false;
    setChatBusy(false); setStreamingText(''); setChatStatus(''); setLiveTools([]);
    projectRef.current = p;
    setProject(p);
    setCurrentSlideId(p.slides[0]?.id || '');
    setSelectedPids([]); setSelectedInfo([]); selectionKeyRef.current = '[]';
    setAiRegion(null); setRegionMode(false);
    setRightTab('props');
    setNameDraft(p.name);
    setSavingState('saved');
  }, []);

  // ============================================================
  // 初始加载
  // ============================================================
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [projs, setts, sk] = await Promise.all([api.listProjects(), api.getSettings(), api.getSkills()]);
        if (!alive) return;
        settingsRef.current = setts;
        setSettings(setts);
        skillsRef.current = sk;
        setSkillsData(sk);
        let list = projs;
        let target = null;
        if (list.length) {
          const latest = [...list].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
          target = await api.getProject(latest.id);
        } else {
          const demo = normalizeProject(buildDemoProject());
          target = await api.createProject(demo);
          list = await api.listProjects();
        }
        if (!alive) return;
        setProjects(list);
        openProjectState(target);
        try {
          if (window.powerhtml?.isDesktop) {
            const info = await window.powerhtml.appInfo?.();
            setAppInfo({ isDesktop: true, version: info?.version || '1.0.0', dataDir: info?.dataDir || '' });
          }
        } catch { /* ignore */ }
      } catch (e) {
        if (alive) setFatal(e?.message || '无法连接本地服务，请确认 Power HTML 已正常启动。');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [openProjectState]);

  // 离开/隐藏时尽量落盘
  useEffect(() => {
    const onHide = () => { flushSave(); };
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
    return () => {
      window.removeEventListener('beforeunload', onHide);
      clearTimeout(saveTimerRef.current);
      clearTimeout(toastTimerRef.current);
    };
  }, [flushSave]);

  // ============================================================
  // 历史与时间旅行
  // ============================================================
  const mutate = useCallback((label, recipe) => {
    const p = projectRef.current;
    if (!p) return '';
    const before = docOf(p);
    const draft = clone(before);
    recipe(draft);
    const entry = { id: uid('hist'), label: label || '编辑操作', at: Date.now(), snapshot: before };
    const next = {
      ...p, ...draft,
      history: [...(p.history || []), entry].slice(-80),
      future: [],
      updatedAt: new Date().toISOString(),
    };
    lastHistoryIdRef.current = entry.id;
    applyProject(next);
    return entry.id;
  }, [applyProject]);

  const commitSilent = useCallback((updater) => {
    const p = projectRef.current;
    if (!p) return;
    const draft = clone(p);
    updater(draft);
    draft.updatedAt = new Date().toISOString();
    applyProject(draft);
  }, [applyProject]);

  const afterTimeTravel = useCallback((next) => {
    setSelectedPids([]); setSelectedInfo([]); selectionKeyRef.current = '[]';
    setAiRegion(null); setRegionMode(false);
    setNameDraft(next.name || '');
    setCurrentSlideId((prev) => (next.slides.some((s) => s.id === prev) ? prev : (next.slides[0]?.id || '')));
  }, []);

  const undo = useCallback(() => {
    const p = projectRef.current;
    const hist = p?.history || [];
    if (!hist.length) { showToast('没有可以撤销的操作', 'info'); return false; }
    const entry = hist[hist.length - 1];
    const curDoc = docOf(p);
    const next = {
      ...p, ...clone(entry.snapshot),
      history: hist.slice(0, -1),
      future: [{ id: uid('fut'), label: entry.label, at: Date.now(), snapshot: curDoc }, ...(p.future || [])].slice(0, 80),
      updatedAt: new Date().toISOString(),
    };
    applyProject(next);
    afterTimeTravel(next);
    showToast(`已撤销：${entry.label}`);
    return true;
  }, [applyProject, afterTimeTravel, showToast]);

  const redo = useCallback(() => {
    const p = projectRef.current;
    const fut = p?.future || [];
    if (!fut.length) { showToast('没有可以重做的操作', 'info'); return false; }
    const entry = fut[0];
    const curDoc = docOf(p);
    const histEntry = { id: uid('hist'), label: entry.label, at: Date.now(), snapshot: curDoc };
    const next = {
      ...p, ...clone(entry.snapshot),
      history: [...(p.history || []), histEntry].slice(-80),
      future: fut.slice(1),
      updatedAt: new Date().toISOString(),
    };
    lastHistoryIdRef.current = histEntry.id;
    applyProject(next);
    afterTimeTravel(next);
    showToast(`已重做：${entry.label}`);
    return true;
  }, [applyProject, afterTimeTravel, showToast]);

  const rollbackTo = useCallback((entryId) => {
    const p = projectRef.current;
    const hist = p?.history || [];
    const idx = hist.findIndex((h) => h.id === entryId);
    if (idx < 0) return false;
    const entry = hist[idx];
    const curDoc = docOf(p);
    const next = {
      ...p, ...clone(entry.snapshot),
      history: hist.slice(0, idx),
      future: [{ id: uid('fut'), label: `回滚到「${entry.label}」之前`, at: Date.now(), snapshot: curDoc }, ...(p.future || [])].slice(0, 80),
      updatedAt: new Date().toISOString(),
    };
    applyProject(next);
    afterTimeTravel(next);
    showToast(`已回滚到「${entry.label}」之前`);
    return true;
  }, [applyProject, afterTimeTravel, showToast]);

  const clearHistory = useCallback(() => {
    commitSilent((draft) => { draft.history = []; draft.future = []; });
    showToast('历史记录已清空（当前项目内容不受影响）');
  }, [commitSilent, showToast]);

  // ============================================================
  // 页面 & 元素操作
  // ============================================================
  const currentIndex = useMemo(() => {
    const slides = project?.slides || [];
    const idx = slides.findIndex((s) => s.id === currentSlideId);
    return idx < 0 ? 0 : idx;
  }, [project?.slides, currentSlideId]);
  const currentSlide = project?.slides?.[currentIndex] || null;
  const theme = useMemo(() => resolveTheme(project || { theme: { id: 'studio', overrides: {} } }), [project?.theme]);
  const themeKey = useMemo(() => JSON.stringify([theme.id, theme.palette, theme.fonts, theme.radius, theme.density, theme.overrides]), [theme]);

  const clearSelection = useCallback(() => {
    setSelectedPids([]); setSelectedInfo([]); selectionKeyRef.current = '[]';
    setAiRegion(null);
  }, []);

  const applySlideHtmlFor = useCallback((slideId, html, label) => {
    const p = projectRef.current;
    const s = p?.slides?.find((x) => x.id === slideId);
    if (!s) return;
    const clean = ensureSlidePids(sanitizeSlideHtml(html)).html;
    if (clean === s.html) return;
    mutate(label || '编辑页面 HTML', (draft) => {
      const t = draft.slides.find((x) => x.id === slideId);
      if (!t) return;
      t.html = clean;
      const pruned = pruneOrphanAnimations(t);
      t.animations = pruned.animations;
    });
  }, [mutate]);

  const applyCurrentHtml = useCallback((html, label) => {
    applySlideHtmlFor(currentSlideIdRef.current, html, label);
  }, [applySlideHtmlFor]);

  const normalizeHtmlFor = useCallback((slideId, html) => {
    const p = projectRef.current;
    const s = p?.slides?.find((x) => x.id === slideId);
    if (!s || s.html === html) return;
    commitSilent((draft) => {
      const t = draft.slides.find((x) => x.id === slideId);
      if (t) t.html = html;
    });
  }, [commitSilent]);

  const updateSlideFields = useCallback((patch, label) => {
    mutate(label || '修改页面设置', (draft) => {
      const t = draft.slides.find((x) => x.id === currentSlideIdRef.current);
      if (!t) return;
      if (typeof patch.title === 'string' && patch.title.trim()) t.title = patch.title.trim().slice(0, 60);
      if (typeof patch.notes === 'string') t.notes = patch.notes;
      if (patch.transition) t.transition = { type: patch.transition.type || 'fade', duration: Math.max(200, Math.min(2000, Number(patch.transition.duration) || 450)) };
    });
  }, [mutate]);

  const updateAnimations = useCallback((animations, label) => {
    mutate(label || '调整元素动画', (draft) => {
      const t = draft.slides.find((x) => x.id === currentSlideIdRef.current);
      if (t) t.animations = animations.map((a, i) => ({ ...a, order: i }));
    });
  }, [mutate]);

  const applyTheme = useCallback((themeObj, label) => {
    mutate(label || '切换主题', (draft) => {
      draft.theme = { id: themeObj.id, overrides: { ...(themeObj.overrides || {}) } };
    });
  }, [mutate]);

  const toggleSkill = useCallback((id) => {
    mutate('切换设计技能', (draft) => {
      const set = new Set(draft.enabledSkillIds || []);
      if (set.has(id)) set.delete(id); else set.add(id);
      draft.enabledSkillIds = [...set];
    });
  }, [mutate]);

  const insertSlideOfKind = useCallback((kind, opts = {}) => {
    const p = projectRef.current;
    if (!p) return;
    const slides = p.slides;
    const curIdx = Math.max(0, slides.findIndex((s) => s.id === currentSlideIdRef.current));
    const insertAt = opts.at !== undefined ? Math.max(0, Math.min(slides.length, opts.at)) : Math.min(slides.length, curIdx + 1);
    const base = sampleContent(kind);
    const content = { ...base, ...(opts.content || {}) };
    const made = makeSlide({
      kind, content, index: insertAt, total: slides.length + 1,
      meta: { brand: 'POWER HTML', issue: pad2(insertAt + 1) },
    });
    const newSlide = {
      id: uid('slide'), kind, title: made.title, html: made.html, notes: made.notes,
      transition: made.transition, animations: made.animations,
    };
    mutate(`新增页面「${newSlide.title}」`, (draft) => { draft.slides.splice(insertAt, 0, newSlide); });
    setCurrentSlideId(newSlide.id);
    currentSlideIdRef.current = newSlide.id;
    clearSelection();
    setRightTab('props');
    const info = TEMPLATE_KINDS.find((t) => t.kind === kind);
    showToast(`已在第 ${insertAt + 1} 页插入「${info?.name || kind}」版式`);
  }, [mutate, clearSelection, showToast]);

  const quickAddSlide = useCallback(() => {
    const slides = projectRef.current?.slides || [];
    const kind = QUICK_KINDS[(Math.max(1, slides.length) - 1) % QUICK_KINDS.length];
    insertSlideOfKind(kind);
  }, [insertSlideOfKind]);

  const selectSlide = useCallback((index) => {
    const p = projectRef.current;
    const s = p?.slides?.[index];
    if (!s) return;
    if (s.id === currentSlideIdRef.current) return;
    setCurrentSlideId(s.id);
    currentSlideIdRef.current = s.id;
    clearSelection();
    setRegionMode(false);
  }, [clearSelection]);

  const duplicateSlide = useCallback((index) => {
    const p = projectRef.current;
    const s = p?.slides?.[index];
    if (!s) return;
    const copy = clone(s);
    copy.id = uid('slide');
    copy.title = `${s.title || '页面'} · 副本`;
    copy.animations = (copy.animations || []).map((a) => ({ ...a, id: uid('anim') }));
    mutate(`复制页面「${s.title || ''}」`, (draft) => { draft.slides.splice(index + 1, 0, copy); });
    setCurrentSlideId(copy.id);
    currentSlideIdRef.current = copy.id;
    clearSelection();
    showToast(`已复制为第 ${index + 2} 页`);
  }, [mutate, clearSelection, showToast]);

  const deleteSlide = useCallback((index) => {
    const p = projectRef.current;
    const slides = p?.slides || [];
    if (!slides[index]) return;
    if (slides.length <= 1) { showToast('至少需要保留一页，不能删除最后一页', 'info'); return; }
    const remaining = slides.filter((_, i) => i !== index);
    const nextCur = remaining[Math.min(index, remaining.length - 1)];
    const removed = slides[index];
    mutate(`删除页面「${removed.title || ''}」`, (draft) => { draft.slides = draft.slides.filter((s) => s.id !== removed.id); });
    if (currentSlideIdRef.current === removed.id || !remaining.some((s) => s.id === currentSlideIdRef.current)) {
      setCurrentSlideId(nextCur.id);
      currentSlideIdRef.current = nextCur.id;
      clearSelection();
    }
    showToast(`已删除第 ${index + 1} 页 · 可撤销恢复`);
  }, [mutate, clearSelection, showToast]);

  const moveSlide = useCallback((index, dir) => {
    const j = index + dir;
    const slides = projectRef.current?.slides || [];
    if (j < 0 || j >= slides.length) return;
    mutate('调整页面顺序', (draft) => {
      const arr = draft.slides;
      [arr[index], arr[j]] = [arr[j], arr[index]];
    });
  }, [mutate]);

  const reorderSlides = useCallback((from, to) => {
    if (from === to) return;
    mutate('拖拽调整页面顺序', (draft) => {
      const [moved] = draft.slides.splice(from, 1);
      draft.slides.splice(to, 0, moved);
    });
  }, [mutate]);

  const insertElement = useCallback((kind, payload = {}) => {
    const p = projectRef.current;
    const s = p?.slides?.find((x) => x.id === currentSlideIdRef.current);
    if (!s) return;
    const snippet = elementSnippet(kind, { ...payload, seed: s.html.length });
    if (!snippet) return;
    const res = appendElementHtml(s.html, snippet);
    applySlideHtmlFor(s.id, res.html, kind === 'image' ? '插入图片' : '插入元素');
    if (res.pid) setSelectedPids([res.pid]);
    showToast(kind === 'image' ? '已插入图片，可拖动与缩放' : '已插入元素，可拖动、缩放或双击改字');
  }, [applySlideHtmlFor, showToast]);

  const deleteSelectedEls = useCallback((pidsArg) => {
    const pids = pidsArg || selectedPidsRef.current;
    const p = projectRef.current;
    const s = p?.slides?.find((x) => x.id === currentSlideIdRef.current);
    if (!s || !pids.length) return;
    let html = s.html;
    let count = 0;
    for (const pid of pids) {
      const res = deletePidFromHtml(html, pid);
      if (res.changed) { html = res.html; count += 1; }
    }
    if (!count) return;
    applySlideHtmlFor(s.id, html, count > 1 ? `删除 ${count} 个元素` : '删除元素');
    setSelectedPids([]); setSelectedInfo([]); selectionKeyRef.current = '[]';
    showToast(`已删除 ${count} 个元素 · Ctrl+Z 撤销`);
  }, [applySlideHtmlFor, showToast]);

  const duplicateSelectedEls = useCallback(() => {
    const infos = selectedInfoRef.current;
    const p = projectRef.current;
    const s = p?.slides?.find((x) => x.id === currentSlideIdRef.current);
    if (!s || !infos.length) return;
    let html = s.html;
    const newPids = [];
    for (const info of infos) {
      const outer = String(info.html || '').replace(/\sdata-pid\s*=\s*["'][^"']*["']/i, '');
      if (!outer) continue;
      const res = appendElementHtml(html, outer);
      if (res.pid) { html = res.html; newPids.push(res.pid); }
    }
    if (!newPids.length) return;
    applySlideHtmlFor(s.id, html, `复制 ${newPids.length} 个元素`);
    setSelectedPids(newPids);
    showToast('已复制选中元素并置于顶层末尾');
  }, [applySlideHtmlFor, showToast]);

  // ============================================================
  // 项目与设置
  // ============================================================
  const refreshProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
      return list;
    } catch { return projects; }
  }, [projects]);

  const refreshSkills = useCallback(async () => {
    const d = await api.getSkills();
    skillsRef.current = d;
    setSkillsData(d);
    return d;
  }, []);

  /** 仅下载并缓存技能（用于文稿转 PPT 向导中先安装再选用，不立即改动当前项目） */
  const installSkillForDeck = useCallback(async (payload) => {
    const skill = await api.installSkill(payload);
    await refreshSkills();
    showToast(`已从 GitHub 下载并缓存技能「${skill.name}」`);
    return skill;
  }, [refreshSkills, showToast]);

  /** Skill Market：立即从 GitHub 刷新目录并自动更新已安装技能 */
  const refreshMarketFlow = useCallback(async () => {
    const res = await api.refreshSkillMarket();
    await refreshSkills();
    const auto = res?.autoUpdated?.length || 0;
    showToast(auto ? `Skill Market 已刷新 · 自动更新 ${auto} 个已安装技能` : `Skill Market 已刷新 · 共 ${res?.catalog?.length || 0} 个技能`);
    return res;
  }, [refreshSkills, showToast]);

  /** 批量检查并更新已安装的 GitHub 技能 */
  const updateAllSkillsFlow = useCallback(async () => {
    const res = await api.updateAllSkills();
    await refreshSkills();
    const updated = res?.updated?.length || 0;
    const failed = res?.failed?.length || 0;
    showToast(`已检查 ${(res?.installed || []).length} 个已安装技能 · 更新 ${updated} 个${failed ? ` · 失败 ${failed} 个` : ''}`);
    return res;
  }, [refreshSkills, showToast]);

  const saveSettings = useCallback(async (patch) => {
    const saved = await api.saveSettings(patch);
    settingsRef.current = saved;
    setSettings(saved);
    return saved;
  }, []);

  const installSkillFlow = useCallback(async (payload) => {
    const skill = await api.installSkill(payload);
    const d = await refreshSkills();
    if (skill?.id) {
      const p = projectRef.current;
      if (p && !(p.enabledSkillIds || []).includes(skill.id)) {
        mutate(`安装并启用技能「${skill.name}」`, (draft) => {
          draft.enabledSkillIds = [...new Set([...(draft.enabledSkillIds || []), skill.id])];
        });
      }
    }
    showToast(`已安装并启用技能「${skill.name}」${d.installed.length ? '' : ''}`);
    return skill;
  }, [refreshSkills, mutate, showToast]);

  const removeSkillFlow = useCallback(async (id) => {
    await api.removeSkill(id);
    await refreshSkills();
    const p = projectRef.current;
    if (p && (p.enabledSkillIds || []).includes(id)) {
      mutate('移除技能并停用', (draft) => { draft.enabledSkillIds = (draft.enabledSkillIds || []).filter((x) => x !== id); });
    }
    showToast('已删除该技能并停用');
  }, [refreshSkills, mutate, showToast]);

  const openProjectById = useCallback(async (id) => {
    if (chatBusyRef.current) return;
    const cur = projectRef.current;
    if (cur && cur.id === id) { setModal(''); return; }
    clearTimeout(saveTimerRef.current);
    if (cur && dirtyRef.current) {
      try { await api.saveProject(cur.id, cur); dirtyRef.current = false; } catch { /* ignore */ }
    }
    try {
      const full = await api.getProject(id);
      openProjectState(full);
      setModal('');
      refreshProjects();
    } catch (e) {
      showToast(`打开项目失败：${e?.message || '未知错误'}`, 'error');
    }
  }, [openProjectState, refreshProjects, showToast]);

  const createBlankFlow = useCallback(async ({ name, themeId }) => {
    try {
      const p = buildBlankProject({ name, themeId });
      p.enabledSkillIds = [...DEFAULT_SKILL_IDS];
      const saved = await api.createProject(p);
      const norm = normalizeProject(saved);
      if (!norm.enabledSkillIds.length) norm.enabledSkillIds = [...DEFAULT_SKILL_IDS];
      openProjectState(norm);
      await refreshProjects();
      setModal('');
      showToast(`已创建项目「${norm.name}」`);
    } catch (e) {
      showToast(`创建失败：${e?.message || '未知错误'}`, 'error');
    }
  }, [openProjectState, refreshProjects, showToast]);

  const createDemoFlow = useCallback(async () => {
    try {
      const existing = projects.find((p) => p.id === 'demo-power-html');
      if (existing) { await openProjectById(existing.id); return; }
      const demo = normalizeProject(buildDemoProject());
      const saved = await api.createProject(demo);
      openProjectState(saved);
      await refreshProjects();
      setModal('');
      showToast('已打开 9 页示例项目，可直接体验或另存修改');
    } catch (e) {
      showToast(`打开示例失败：${e?.message || '未知错误'}`, 'error');
    }
  }, [projects, openProjectById, openProjectState, refreshProjects, showToast]);

  const importProjectFlow = useCallback(async (data) => {
    const saved = await api.createProject(data);
    openProjectState(saved);
    await refreshProjects();
    setModal('');
    showToast(`已导入项目「${saved.name || '未命名演示'}」`);
  }, [openProjectState, refreshProjects, showToast]);

  /** 导入 HTML 文件：新建项目或在当前项目末尾追加页面；导入页标记 raw 以保留原样式 */
  const importHtmlFlow = useCallback(async ({ mode, name, pages, meta }) => {
    const cleanPages = (pages || []).map((p, i) => ({
      id: String(p.id || uid('slide')).replace(/[^a-zA-Z0-9_-]/g, '') || uid('slide'),
      kind: 'imported',
      title: p.title || `第 ${i + 1} 页`,
      html: p.html || '',
      raw: true,
      notes: '',
      transition: { type: 'fade', duration: 420 },
      animations: [],
    }));
    if (!cleanPages.length) throw new Error('没有可导入的页面');
    if (mode === 'append') {
      const cur = projectRef.current;
      if (!cur) throw new Error('当前没有已打开的项目，无法追加');
      const firstAppendedIndex = (cur.slides || []).length;
      const fallbackFirstId = cleanPages[0].id;
      const label = `导入 HTML：追加 ${cleanPages.length} 页`;
      mutate(label, (draft) => {
        const exist = new Set((draft.slides || []).map((s) => s.id));
        const added = cleanPages.map((p) => {
          const copy = { ...p };
          if (exist.has(copy.id)) copy.id = uid('slide');
          exist.add(copy.id);
          return copy;
        });
        draft.slides = [...(draft.slides || []), ...added];
        draft.importMeta = { ...(draft.importMeta || {}), last: meta || null };
      });
      const actualFirst = projectRef.current?.slides?.[firstAppendedIndex]?.id || fallbackFirstId;
      setCurrentSlideId(actualFirst);
      currentSlideIdRef.current = actualFirst;
      clearSelection();
      setRightTab('props');
      setModal('');
      showToast(`已追加导入 ${cleanPages.length} 页 HTML · 可双击改字、拖动、编辑代码或让 AI 修改`);
      return;
    }
    const themeId = THEMES.some((t) => t.id === 'studio') ? 'studio' : THEMES[0].id;
    const payload = normalizeProject({
      id: uid('deck'),
      name: (name || 'HTML 导入项目').slice(0, 60),
      theme: { id: themeId, overrides: {} },
      slides: cleanPages,
      enabledSkillIds: [...DEFAULT_SKILL_IDS],
      importMeta: { last: meta || null },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    payload.importMeta = { last: meta || null };
    const saved = await api.createProject(payload);
    const norm = normalizeProject(saved);
    if (norm.importMeta?.last === undefined) norm.importMeta = payload.importMeta;
    openProjectState(norm);
    await refreshProjects();
    setModal('');
    showToast(`已导入 ${cleanPages.length} 页 HTML 为新项目「${norm.name}」· 可双击改字、拖动、编辑代码或让 AI 修改`);
  }, [mutate, clearSelection, openProjectState, refreshProjects, showToast]);

  /** 文稿转 PPT：生成新项目 / 可撤销重构当前项目 */
  const applyDocDeckFlow = useCallback(async ({ project: built, mode, label }) => {
    if (!built || !Array.isArray(built.slides) || !built.slides.length) throw new Error('生成结果为空，无法应用');
    if (mode === 'refactor') {
      const cur = projectRef.current;
      if (!cur) throw new Error('当前没有已打开的项目');
      const firstNewId = built.slides[0]?.id || '';
      mutate(label || '文稿重构演示', (draft) => {
        draft.name = built.name || draft.name;
        draft.theme = built.theme;
        draft.slides = built.slides;
        draft.enabledSkillIds = Array.isArray(built.enabledSkillIds) ? built.enabledSkillIds : draft.enabledSkillIds;
        draft.memory = built.memory || draft.memory;
        draft.generatedFrom = built.generatedFrom || draft.generatedFrom || null;
      });
      const live = projectRef.current;
      const firstId = live?.slides?.some((s) => s.id === firstNewId) ? firstNewId : (live?.slides?.[0]?.id || '');
      currentSlideIdRef.current = firstId;
      setCurrentSlideId(firstId);
      setSelectedPids([]); setSelectedInfo([]); selectionKeyRef.current = '[]';
      setAiRegion(null); setRegionMode(false);
      setRightTab('props');
      setNameDraft(live?.name || cur.name);
      setModal('');
      showToast(`${label || '文稿重构完成'} · 已写入 ${live?.slides?.length || 0} 页，可用撤销恢复重构前版本`);
      return;
    }
    const payload = normalizeProject(built);
    const saved = await api.createProject(payload);
    const norm = normalizeProject(saved || payload);
    if (!norm.enabledSkillIds.length && payload.enabledSkillIds?.length) norm.enabledSkillIds = payload.enabledSkillIds;
    openProjectState(norm);
    await refreshProjects();
    setModal('');
    setNameDraft(norm.name);
    showToast(`已生成 ${norm.slides.length} 页演示并打开新项目「${norm.name}」`);
  }, [mutate, openProjectState, refreshProjects, showToast]);

  const deleteProjectFlow = useCallback(async (id) => {
    try {
      await api.deleteProject(id);
      await refreshProjects();
      showToast('项目已删除');
    } catch (e) {
      showToast(`删除失败：${e?.message || '未知错误'}`, 'error');
    }
  }, [refreshProjects, showToast]);

  const saveNow = useCallback(async () => {
    clearTimeout(saveTimerRef.current);
    const p = projectRef.current;
    if (!p) return;
    setSavingState('saving');
    try {
      await api.saveProject(p.id, p);
      dirtyRef.current = false;
      setSavingState('saved');
      showToast('已保存到本机');
    } catch (e) {
      setSavingState('error');
      showToast(`保存失败：${e?.message || '未知错误'}`, 'error');
    }
  }, [showToast]);

  const commitProjectName = useCallback(() => {
    const p = projectRef.current;
    if (!p) return;
    const next = nameDraft.trim().slice(0, 60);
    if (!next) { setNameDraft(p.name); return; }
    if (next !== p.name) {
      mutate('重命名项目', (draft) => { draft.name = next; });
    }
  }, [nameDraft, mutate]);

  // ============================================================
  // 模板工坊
  // ============================================================
  const handleWorkshopGenerate = useCallback(({ slides, topic, themeId }) => {
    mutate(`模板工坊：生成 ${slides.length} 页演示`, (draft) => {
      draft.slides = slides;
      draft.name = String(topic || '未命名演示').slice(0, 60);
      draft.theme = { id: themeId, overrides: { density: draft.theme?.overrides?.density || 'normal' } };
    });
    setCurrentSlideId(slides[0]?.id || '');
    currentSlideIdRef.current = slides[0]?.id || '';
    clearSelection();
    setModal('');
    setNameDraft(String(topic || '未命名演示').slice(0, 60));
    setRightTab('props');
    showToast(`模板工坊已生成 ${slides.length} 页演示，可撤销或让 AI 继续修改`);
  }, [mutate, clearSelection, showToast]);

  const handleWorkshopDeep = useCallback((prompt) => {
    setModal('');
    setInjectedPrompt({ text: prompt, id: Date.now() });
    showToast('已把定制要求放入 AI 创作台，检查后按 Enter 发送');
  }, [showToast]);

  // ============================================================
  // AI Agent
  // ============================================================
  const handleSend = useCallback(async ({ text, assets = [] }) => {
    if (!text.trim() || chatBusyRef.current) return;
    const projBefore = projectRef.current;
    if (!projBefore) return;
    const curIdxAtSend = Math.max(0, projBefore.slides.findIndex((s) => s.id === currentSlideIdRef.current));
    const selectedAtSend = selectedInfoRef.current.map((i) => ({ ...i }));
    const regionAtSend = aiRegionRef.current ? { ...aiRegionRef.current } : null;
    const configured = isConfiguredSettings(settingsRef.current);

    chatBusyRef.current = true;
    setChatBusy(true);
    setStreamingText('');
    setLiveTools([]);
    setChatStatus('正在准备项目上下文…');

    const atts = assets.map((a) => ({ name: a.name, kind: a.kind }));
    commitSilent((draft) => {
      draft.chat = draft.chat || { messages: [] };
      draft.chat.messages.push({ id: uid('msg'), role: 'user', content: text.trim(), at: new Date().toISOString(), attachments: atts });
      if (assets.length) {
        const stored = assets.map((a) => ({
          id: a.id, name: a.name, kind: a.kind, mime: a.mime,
          dataUrl: a.kind === 'image' ? a.dataUrl : undefined,
          text: a.kind === 'text' ? String(a.text || '').slice(0, 3000) : undefined,
        }));
        draft.assets = [...(draft.assets || []), ...stored].slice(-10);
      }
    });

    const ctrl = new AbortController();
    chatAbortRef.current = ctrl;
    const ctx = {
      project: projBefore,
      installedSkills: skillsRef.current.installed || [],
      userText: text.trim(),
      assets,
      selectedInfo: selectedAtSend,
      region: regionAtSend,
      currentSlideIndex: curIdxAtSend,
      signal: ctrl.signal,
      onDelta: (d) => { if (d) setStreamingText((prev) => prev + d); },
      onStatus: (s) => setChatStatus(s || ''),
      onTool: (ev) => setLiveTools((prev) => [...prev, ev]),
      getProject: () => projectRef.current,
      mutate: (label, recipe) => mutate(label, recipe),
      lastHistoryId: () => lastHistoryIdRef.current,
      setCurrentSlideId: (id, index) => {
        let targetId = id || '';
        if (!targetId && Number.isInteger(index)) {
          const arr = projectRef.current?.slides || [];
          targetId = arr[Math.max(0, Math.min(arr.length - 1, index))]?.id || '';
        }
        if (targetId) {
          setCurrentSlideId(targetId);
          currentSlideIdRef.current = targetId;
        }
        setSelectedPids([]); setSelectedInfo([]); selectionKeyRef.current = '[]';
        setAiRegion(null); setRegionMode(false);
      },
      undo: () => undo(),
      redo: () => redo(),
    };

    let result = null;
    let errTmp = null;
    try {
      result = configured ? await runCloudAgent(ctx) : await runLocalAgent(ctx);
    } catch (err) {
      errTmp = err;
      if (err?.name === 'AbortError' || ctrl.signal.aborted) {
        result = {
          content: configured ? '已停止生成。已完成的页面修改仍会保留，可在消息记录或历史面板中回滚。' : '已停止。',
          actions: err.partialActions || [], local: !configured, stopped: true,
        };
      } else {
        result = {
          content: describeError(err),
          actions: err.partialActions || [], local: false, error: true,
        };
      }
    }

    const p2 = projectRef.current;
    if (p2) {
      const finalSource = configured && !result?.local ? 'ai' : 'local';
      const msg = {
        id: uid('msg'), role: 'assistant',
        content: result?.content || '',
        at: new Date().toISOString(),
        actions: result?.actions || [],
        source: finalSource,
        local: finalSource === 'local',
        model: finalSource === 'ai' ? (settingsRef.current?.model || '') : '',
        error: Boolean(result?.error),
        stopped: Boolean(result?.stopped),
      };
      commitSilent((draft) => {
        draft.chat = draft.chat || { messages: [] };
        draft.chat.messages.push(msg);
      });
    }
    chatAbortRef.current = null;
    chatBusyRef.current = false;
    setChatBusy(false);
    setStreamingText('');
    setChatStatus('');
    setLiveTools([]);
    if (errTmp && result?.error) {
      // 保留错误气泡，供用户点击「打开连接设置」
    }
  }, [commitSilent, mutate, undo, redo]);

  const handleStop = useCallback(() => {
    try { chatAbortRef.current?.abort(); } catch { /* ignore */ }
    setChatStatus('正在停止…');
  }, []);

  const handleClearChat = useCallback(() => {
    if (chatBusyRef.current) { showToast('AI 正在生成，请先停止再清空对话', 'info'); return; }
    commitSilent((draft) => { draft.chat = { messages: [] }; });
    showToast('对话记录已清空，项目级记忆不受影响');
  }, [commitSilent, showToast]);

  const handleRollbackMessage = useCallback((msg) => {
    if (chatBusyRef.current) { showToast('请先停止当前生成', 'info'); return; }
    const acts = msg.actions || [];
    const a = acts.find((x) => x.historyId);
    if (!a) { showToast('这条消息没有可回滚的修改', 'info'); return; }
    const ok = rollbackTo(a.historyId);
    if (!ok) showToast('对应的历史快照已不在队列中（可能已被撤销或清理）', 'info');
  }, [rollbackTo, showToast]);

  // ============================================================
  // 其他交互
  // ============================================================
  const handleSelectionInfo = useCallback((infos) => {
    const key = infos.map((i) => `${i.pid}:${Math.round(i.rect.x)}:${Math.round(i.rect.y)}:${Math.round(i.rect.w)}:${Math.round(i.rect.h)}:${i.styles.fontSize}:${i.styles.color}:${i.styles.backgroundColor}:${i.styles.borderRadius}:${i.styles.opacity}:${i.text}`).join('|');
    if (key === selectionKeyRef.current) return;
    selectionKeyRef.current = key;
    setSelectedInfo(infos);
  }, []);

  const selectPids = useCallback((pids) => {
    setSelectedPids(pids);
    if (!pids.length) { setSelectedInfo([]); selectionKeyRef.current = '[]'; }
  }, []);

  const handleRegionChange = useCallback((r) => {
    setRegionMode(false);
    setAiRegion(r);
    if (r) showToast(`已框选 AI 编辑区域 ${r.w}×${r.h}（舞台坐标）`);
  }, [showToast]);

  const toggleRegionMode = useCallback(() => {
    setRegionMode((v) => {
      const next = !v;
      if (next) showToast('在画布上拖拽，框选希望 AI 重点编辑的区域');
      return next;
    });
  }, [showToast]);

  const startAiResize = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = aiHeightRef.current;
    const move = (ev) => {
      const h = Math.max(168, Math.min(580, startH - (ev.clientY - startY)));
      aiHeightRef.current = h;
      setAiHeight(h);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const openSettings = useCallback(() => setModal('settings'), []);

  // ============================================================
  // 全局快捷键
  // ============================================================
  const gotoRelative = useCallback((delta) => {
    const slides = projectRef.current?.slides || [];
    if (!slides.length) return;
    const cur = Math.max(0, slides.findIndex((s) => s.id === currentSlideIdRef.current));
    const next = Math.max(0, Math.min(slides.length - 1, cur + delta));
    if (next !== cur) selectSlide(next);
  }, [selectSlide]);

  useEffect(() => {
    const onKey = (ev) => {
      if (present.open) return;
      const mod = ev.ctrlKey || ev.metaKey;
      if (mod && ev.key.toLowerCase() === 's') {
        ev.preventDefault();
        saveNow();
        return;
      }
      if (modal) return;
      if (editingRef.current) return;
      if (isTypingTarget(ev.target)) return;
      if (mod && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) redo(); else undo();
        return;
      }
      if (mod && ev.key.toLowerCase() === 'y') { ev.preventDefault(); redo(); return; }
      if (ev.key === 'F5') { ev.preventDefault(); setPresent({ open: true, startIndex: currentIndex }); return; }
      if (mod && ev.key === 'ArrowUp') { ev.preventDefault(); gotoRelative(-1); return; }
      if (mod && ev.key === 'ArrowDown') { ev.preventDefault(); gotoRelative(1); return; }
      if (mod && ev.key.toLowerCase() === 'd') { ev.preventDefault(); duplicateSelectedEls(); return; }
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        if (selectedPidsRef.current.length) { ev.preventDefault(); deleteSelectedEls(); }
        return;
      }
      if (ev.key === 'Escape') {
        if (regionModeRef.current) { setRegionMode(false); return; }
        if (selectedPidsRef.current.length) { clearSelection(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [present.open, modal, currentIndex, saveNow, redo, undo, gotoRelative, duplicateSelectedEls, deleteSelectedEls, clearSelection]);

  // ============================================================
  // 渲染
  // ============================================================
  if (loading) {
    return (
      <div className="boot-screen">
        <div className="boot-mark">P</div>
        <div className="boot-title">Power HTML</div>
        <div className="boot-sub"><span className="spinner" /> 正在加载工作台与项目数据…</div>
      </div>
    );
  }
  if (fatal || !project) {
    return (
      <div className="boot-screen error">
        <div className="boot-mark">!</div>
        <div className="boot-title">无法打开 Power HTML</div>
        <div className="boot-sub">{fatal || '项目数据为空'}</div>
        <p className="boot-hint">请确认本地服务已启动（浏览器版请运行 <code>npm run dev</code> 或启动脚本；桌面版请重新打开应用）。</p>
        <button type="button" className="tool-btn primary" onClick={() => window.location.reload()}>重新加载</button>
      </div>
    );
  }

  const savingLabel = savingState === 'saving' ? '保存中…' : savingState === 'error' ? '保存失败，点击重试' : '已保存';
  const installedSkills = skillsData.installed || [];
  const catalog = skillsData.catalog || [];
  const allSkills = getAllSkillMeta(installedSkills);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="brand" onClick={() => { setModal('hub'); refreshProjects(); }} title="打开项目中心">
            <span className="brand-mark">P</span>
            <span className="brand-name">Power <b>HTML</b></span>
            <em className="brand-ver">v1.0</em>
          </button>
          <span className="topbar-sep" />
          <button type="button" className="icon-btn" onClick={() => { setModal('hub'); refreshProjects(); }} title="项目中心 / 切换项目">
            <Icon name="folder" size={16} />
          </button>
          <input
            className="project-name-input"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={commitProjectName}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            spellCheck={false}
            aria-label="项目名称"
            title="点击修改项目名称"
          />
          <button
            type="button"
            className={`save-pill ${savingState}`}
            onClick={() => { if (savingState === 'error') saveNow(); }}
            title={savingState === 'error' ? '保存失败，点击重试保存' : `项目已自动保存到本机 · ${project.slides.length} 页`}
          >
            <span className="save-dot" /> <span className="save-label">{savingLabel}</span>
          </button>
        </div>

        <div className="topbar-right">
          <button type="button" className="top-btn accent hide-sm" onClick={() => setModal('docdeck')} title="上传文稿 / 论文 / 文章 / PPT，配置风格 Skill 或描述风格，一键生成或重构 HTML PPT">
            <Icon name="fileText" size={15} /> <span className="btn-label">文稿转 PPT</span>
          </button>
          <button type="button" className="top-btn hide-sm" onClick={() => setModal('import-html')} title="导入本地 HTML 文件，自动按页切分并继续编辑">
            <Icon name="upload" size={15} /> <span className="btn-label">导入 HTML</span>
          </button>
          <button type="button" className="top-btn hide-sm" onClick={() => setModal('templates')} title="模板库：15 种专业版式">
            <Icon name="grid" size={15} /> <span className="btn-label">模板库</span>
          </button>
          <button type="button" className="top-btn hide-sm" onClick={() => setModal('workshop')} title="模板工坊：一键生成整套演示">
            <Icon name="wand" size={15} /> <span className="btn-label">模板工坊</span>
          </button>
          <button type="button" className="top-btn hide-md" onClick={() => setModal('theme')} title="主题与风格参数">
            <Icon name="palette" size={15} /> <span className="btn-label">主题</span>
          </button>
          <button type="button" className="top-btn" onClick={() => setModal('skills')} title="设计技能中心（内置 + GitHub）">
            <Icon name="puzzle" size={15} /> <span className="btn-label hide-md">技能</span>
          </button>
          <button type="button" className="top-btn" onClick={() => setModal('memory')} title="项目级记忆（跨页面共享）">
            <Icon name="brain" size={15} /> <span className="btn-label hide-md">记忆</span>
            {(() => { const m = project.memory || {}; const n = (m.facts?.length || 0) + (m.decisions?.length || 0) + (m.styleNotes?.length || 0) + (m.glossary?.length || 0); return n ? <em className="top-count">{n}</em> : null; })()}
          </button>
          <button type="button" className="top-btn" onClick={() => setModal('history')} title="历史与回滚">
            <Icon name="history" size={15} /> <span className="btn-label hide-md">历史</span>
            {(project.history || []).length > 0 ? <em className="top-count soft">{(project.history || []).length}</em> : null}
          </button>
          <span className="topbar-sep" />
          <button type="button" className="icon-btn top" onClick={() => setModal('shortcuts')} title="快捷键与操作速查">
            <Icon name="keyboard" size={16} />
          </button>
          <button type="button" className="icon-btn top" onClick={openSettings} title="模型与连接设置">
            <Icon name="settings" size={16} />
            <span className={`conn-badge ${isConfiguredSettings(settings) ? 'on' : ''}`} />
          </button>
          <button type="button" className="top-btn primary-ghost" onClick={() => setModal('export')} title="导出独立 HTML 演示（单文件）">
            <Icon name="download" size={15} /> <span className="btn-label">导出 HTML</span>
          </button>
          <button type="button" className="top-btn primary" onClick={() => setPresent({ open: true, startIndex: currentIndex })} title="从当前页开始演示（F5）">
            <Icon name="monitorPlay" size={15} /> <span>演示</span>
          </button>
        </div>
      </header>

      <div className="workspace">
        <SlideRail
          slides={project.slides}
          currentIndex={currentIndex}
          theme={theme}
          themeKey={themeKey}
          onSelect={selectSlide}
          onQuickAdd={quickAddSlide}
          onOpenLibrary={() => setModal('templates')}
          onDuplicate={duplicateSlide}
          onDelete={deleteSlide}
          onMove={moveSlide}
          onReorder={reorderSlides}
          onPresentFrom={(i) => setPresent({ open: true, startIndex: i })}
        />

        <main className="center-col">
          <Canvas
            slide={currentSlide}
            slideIndex={currentIndex}
            slideCount={project.slides.length}
            theme={theme}
            selectedPids={selectedPids}
            onSelectPids={selectPids}
            onSelectionInfo={handleSelectionInfo}
            onHtmlCommit={applyCurrentHtml}
            onHtmlNormalized={(html) => normalizeHtmlFor(currentSlideIdRef.current, html)}
            onEditingChange={(b) => { editingRef.current = b; }}
            regionMode={regionMode}
            region={aiRegion}
            onRegionChange={handleRegionChange}
            onPresent={(i) => setPresent({ open: true, startIndex: typeof i === 'number' ? i : currentIndex })}
            onOpenAnimTab={() => setRightTab('anim')}
            previewSignal={previewSignal}
          />

          <div className="ai-resize-handle" onPointerDown={startAiResize} title="拖动调整 AI 创作台高度">
            <span />
          </div>

          <div className="ai-wrap" style={{ height: aiHeight }}>
            <AIPanel
              project={project}
              currentSlideIndex={currentIndex}
              settings={settings}
              installedSkills={installedSkills}
              selectedInfo={selectedInfo}
              region={aiRegion}
              regionMode={regionMode}
              chatBusy={chatBusy}
              streamingText={streamingText}
              chatStatus={chatStatus}
              liveTools={liveTools}
              onSend={handleSend}
              onStop={handleStop}
              onToggleRegionMode={toggleRegionMode}
              onClearRegion={() => setAiRegion(null)}
              onClearChat={handleClearChat}
              onRollbackMessage={handleRollbackMessage}
              onOpenSettings={openSettings}
              onOpenMemory={() => setModal('memory')}
              onOpenSkills={() => setModal('skills')}
              onSelectPids={selectPids}
              injectedPrompt={injectedPrompt}
            />
          </div>
        </main>

        <RightPanel
          slide={currentSlide}
          tab={rightTab}
          onTabChange={setRightTab}
          selectedInfo={selectedInfo}
          selectedPids={selectedPids}
          onApplyHtml={applyCurrentHtml}
          onUpdateSlideFields={updateSlideFields}
          onUpdateAnimations={updateAnimations}
          onPreviewAnimation={() => setPreviewSignal((v) => v + 1)}
          onSelectTarget={(pid) => setSelectedPids([pid])}
          onInsertElement={insertElement}
        />
      </div>

      {toast && !present.open ? (
        <div className={`toast ${toast.type || 'info'}`} key={toast.id}>
          <Icon name={toast.type === 'error' ? 'alertTriangle' : 'checkCircle'} size={14} />
          <span>{toast.msg}</span>
        </div>
      ) : null}

      {modal === 'templates' && (
        <TemplateLibraryModal
          project={project} theme={theme} themeKey={themeKey}
          onPick={(kind) => { setModal(''); insertSlideOfKind(kind); }}
          onOpenWorkshop={() => setModal('workshop')}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'workshop' && (
        <WorkshopModal
          project={project} theme={theme}
          onGenerate={handleWorkshopGenerate}
          onDeepCustomize={handleWorkshopDeep}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'theme' && (
        <ThemeModal project={project} theme={theme} onApplyTheme={applyTheme} onClose={() => setModal('')} />
      )}
      {modal === 'export' && (
        <ExportModal
          project={project}
          onClose={() => setModal('')}
          onPreview={() => { setModal(''); setPresent({ open: true, startIndex: currentIndex }); }}
        />
      )}
      {modal === 'settings' && (
        <SettingsModal settings={settings} onSave={saveSettings} onClose={() => setModal('')} />
      )}
      {modal === 'skills' && (
        <SkillsModal
          project={project} installedSkills={installedSkills} catalog={catalog} market={skillsData.market || null}
          onToggleSkill={toggleSkill}
          onInstallSkill={installSkillFlow}
          onRemoveSkill={removeSkillFlow}
          onRefreshMarket={refreshMarketFlow}
          onUpdateAll={updateAllSkillsFlow}
          onReload={() => refreshSkills().then(() => showToast('已刷新技能列表')).catch((e) => showToast(`刷新失败：${e.message}`, 'error'))}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'docdeck' && (
        <DocDeckModal
          project={project}
          skills={allSkills}
          catalog={catalog}
          market={skillsData.market || null}
          aiConfigured={isConfiguredSettings(settings)}
          onInstallSkill={installSkillForDeck}
          onRefreshMarket={refreshMarketFlow}
          onApply={applyDocDeckFlow}
          onOpenSettings={() => setModal('settings')}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'memory' && (
        <MemoryModal
          key={project.id}
          project={project}
          onSaveMemory={(memory, label) => { mutate(label || '手动更新项目记忆', (draft) => { draft.memory = memory; }); showToast('项目级记忆已保存'); }}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'history' && (
        <HistoryModal
          project={project}
          onUndo={undo}
          onRedo={redo}
          onRollback={(id) => { const ok = rollbackTo(id); if (!ok) showToast('该历史快照已不存在', 'info'); }}
          onClearHistory={clearHistory}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'hub' && (
        <ProjectHubModal
          projects={projects}
          currentProject={project}
          appInfo={appInfo}
          onOpenProject={openProjectById}
          onCreateBlank={createBlankFlow}
          onCreateDemo={createDemoFlow}
          onImportProject={importProjectFlow}
          onImportHtml={() => setModal('import-html')}
          onDeleteProject={deleteProjectFlow}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'import-html' && (
        <HtmlImportModal
          project={project}
          onImport={importHtmlFlow}
          onClose={() => setModal('')}
        />
      )}
      {modal === 'shortcuts' && <ShortcutsModal onClose={() => setModal('')} />}

      {present.open && (
        <PresentOverlay
          project={project}
          startIndex={present.startIndex}
          onClose={() => {
            setPresent((p) => ({ ...p, open: false }));
            // 演示运行时只会读取项目、不会修改；回到编辑器时同步一次最新 html（以防 silence 标注）
            const p = projectRef.current;
            if (p) setProject({ ...p });
          }}
        />
      )}
    </div>
  );
}