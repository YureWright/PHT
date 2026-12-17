import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import {
  mountSlide, getClickPid, getElementInfo, ensureDeepPid, serializeShadowHtml,
  makeAbsoluteFromCurrent, findPidEl, deletePidFromHtml, appendElementHtml,
  CANVAS_W, CANVAS_H,
} from '../slideDom.js';
import { SlideAnimator } from '../engine.js';
import { uid } from '../utils.js';

const MIN_SIZE = 16;
const INLINE_TAGS = new Set(['SPAN', 'STRONG', 'EM', 'B', 'I', 'U', 'S', 'CODE', 'MARK', 'SMALL', 'SUP', 'SUB', 'BR', 'A', 'WBR', 'TIME', 'ABBR', 'Q', 'CITE']);
const SKIP_TAGS = new Set(['STYLE', 'SCRIPT', 'LINK', 'META', 'TITLE', 'NOSCRIPT', 'TEMPLATE', 'SOURCE', 'TRACK']);
const MEDIA_TAGS = new Set(['IMG', 'SVG', 'VIDEO', 'CANVAS', 'HR', 'IFRAME', 'AUDIO']);

function findEditableLeaf(shadow, target) {
  const stage = shadow?.querySelector('.phtml-stage');
  let node = target?.nodeType === 3 ? target.parentElement : target;
  while (node && node !== stage && node.nodeType === 1) {
    const tag = node.tagName;
    if (!SKIP_TAGS.has(tag) && !MEDIA_TAGS.has(tag)) {
      const hasBlock = [...node.children].some((c) => !INLINE_TAGS.has(c.tagName) && !SKIP_TAGS.has(c.tagName));
      const text = (node.textContent || '').trim();
      if (text && !hasBlock) return node;
    }
    node = node.parentElement;
  }
  return null;
}
const SNAP = 7;
const HANDLES = [
  ['nw', 'northwest'], ['n', 'north'], ['ne', 'northeast'], ['e', 'east'],
  ['se', 'southeast'], ['s', 'south'], ['sw', 'southwest'], ['w', 'west'],
];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function isTypingTarget(t) {
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}
function rectsIntersect(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export default function Canvas({
  slide, theme, slideIndex, slideCount,
  selectedPids, onSelectPids, onHtmlCommit, onHtmlNormalized,
  onSelectionInfo, regionMode = false, region = null, onRegionChange,
  onPresent, onOpenAnimTab, previewSignal = 0, onEditingChange, assets = [],
}) {
  const viewportRef = useRef(null);
  const areaRef = useRef(null);
  const wrapRef = useRef(null);
  const hostRef = useRef(null);
  const shadowRef = useRef(null);
  const stageRef = useRef(null);
  const animatorRef = useRef(null);
  const editingRef = useRef(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef(0);
  const selectedPidsRef = useRef(selectedPids);
  const onSelectPidsRef = useRef(onSelectPids);
  const onHtmlCommitRef = useRef(onHtmlCommit);
  const onHtmlNormalizedRef = useRef(onHtmlNormalized);
  const onSelectionInfoRef = useRef(onSelectionInfo);
  const onRegionChangeRef = useRef(onRegionChange);
  const onEditingChangeRef = useRef(onEditingChange);
  onEditingChangeRef.current = onEditingChange;
  const regionModeRef = useRef(regionMode);
  const scaleRef = useRef(0.6);
  const previewingRef = useRef(false);
  const cleanupDragRef = useRef(null);

  const [fitScale, setFitScale] = useState(0.6);
  const [zoom, setZoom] = useState(null);
  const [overlayBoxes, setOverlayBoxes] = useState([]);
  const [previewing, setPreviewing] = useState(false);
  const [guides, setGuides] = useState({ v: [], h: [] });
  const [marquee, setMarquee] = useState(null);
  const [tempRegion, setTempRegion] = useState(null);
  const [editingPid, setEditingPid] = useState('');
  const [canvasFlash, setCanvasFlash] = useState('');
  const flashTimerRef = useRef(0);

  selectedPidsRef.current = selectedPids;
  onSelectPidsRef.current = onSelectPids;
  onHtmlCommitRef.current = onHtmlCommit;
  onHtmlNormalizedRef.current = onHtmlNormalized;
  onSelectionInfoRef.current = onSelectionInfo;
  onRegionChangeRef.current = onRegionChange;
  regionModeRef.current = regionMode;
  previewingRef.current = previewing;

  const scale = zoom ?? fitScale;
  scaleRef.current = scale;
  const themeKey = useMemo(() => {
    if (!theme) return '';
    return JSON.stringify([theme.id, theme.palette, theme.fonts, theme.radius, theme.density, theme.overrides]);
  }, [theme]);

  const flash = (msg) => {
    setCanvasFlash(msg);
    clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setCanvasFlash(''), 1600);
  };

  const syncOverlay = useCallback((pids) => {
    const shadow = shadowRef.current;
    if (!shadow) {
      setOverlayBoxes([]);
      return;
    }
    const s = scaleRef.current || 1;
    const infos = (pids || []).map((pid) => getElementInfo(shadow, pid)).filter(Boolean);
    setOverlayBoxes((prev) => {
      const next = infos.map((i) => ({ pid: i.pid, x: i.rect.x * s, y: i.rect.y * s, w: i.rect.w * s, h: i.rect.h * s }));
      const key = (arr) => arr.map((b) => `${b.pid}:${Math.round(b.x)}:${Math.round(b.y)}:${Math.round(b.w)}:${Math.round(b.h)}`).join('|');
      return key(prev) === key(next) ? prev : next;
    });
    onSelectionInfoRef.current?.(infos);
  }, []);

  // ---------- 自适应缩放 ----------
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;
    const measure = () => {
      const w = vp.clientWidth - 48;
      const h = vp.clientHeight - 48;
      const s = clamp(Math.min(w / CANVAS_W, h / CANVAS_H), 0.2, 2);
      if (Number.isFinite(s) && s > 0.1) setFitScale(s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => {
    clearTimeout(suppressTimerRef.current);
    clearTimeout(flashTimerRef.current);
    cleanupDragRef.current?.();
  }, []);

  // ---------- 工具：阻止/恢复点击 ----------
  const suppressNextClick = () => {
    suppressClickRef.current = true;
    clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => { suppressClickRef.current = false; }, 160);
  };

  // ---------- 结束行内编辑 ----------
  const finishEditing = useCallback((commit = true) => {
    const ed = editingRef.current;
    if (!ed) return;
    editingRef.current = null;
    setEditingPid('');
    onEditingChangeRef.current?.(false);
    const { el, baseFull, original } = ed;
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
    el.style.outline = '';
    el.style.outlineOffset = '';
    el.style.cursor = '';
    el.style.userSelect = '';
    try { window.getSelection?.()?.removeAllRanges?.(); } catch { /* ignore */ }
    if (!commit) el.innerHTML = original;
    const shadow = shadowRef.current;
    if (!shadow) return;
    const html = serializeShadowHtml(shadow);
    if (html && html !== baseFull) {
      onHtmlCommitRef.current?.(html, '手动编辑文字');
    }
  }, []);

  // ---------- 进入行内编辑 ----------
  const enterEdit = useCallback((pid) => {
    const shadow = shadowRef.current;
    const el = findPidEl(shadow, pid);
    if (!el) return;
    const info = getElementInfo(shadow, pid);
    if (!info?.isTextEditable) {
      flash('这是一个容器/媒体元素，请选择右侧 HTML 或让 AI 修改');
      return;
    }
    try { animatorRef.current?.reset(); setPreviewing(false); } catch { /* ignore */ }
    // 清除之前可能的编辑
    if (editingRef.current) finishEditing(true);
    const baseFull = serializeShadowHtml(shadow);
    editingRef.current = { pid, el, baseFull, original: el.innerHTML };
    setEditingPid(pid);
    onEditingChangeRef.current?.(true);
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'false');
    el.style.outline = '2px solid #E7FF3F';
    el.style.outlineOffset = '3px';
    el.style.cursor = 'text';
    el.style.userSelect = 'text';
    el.focus({ preventScroll: true });
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch { /* ignore */ }
    const onKey = (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        ev.preventDefault();
        finishEditing(false);
      } else if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) {
        ev.preventDefault();
        finishEditing(true);
      }
    };
    const onBlur = () => {
      el.removeEventListener('blur', onBlur);
      el.removeEventListener('keydown', onKey);
      // 延迟一拍，避免双击/点击引发重挂载时丢失
      setTimeout(() => { if (editingRef.current?.el === el) finishEditing(true); }, 0);
    };
    el.addEventListener('blur', onBlur);
    el.addEventListener('keydown', onKey);
  }, [finishEditing]);

  // ---------- 挂载 Shadow DOM 幻灯片 ----------
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !slide) return;
    suppressNextClick();
    finishEditing(false);
    const res = mountSlide(host, slide, theme, { annotate: true });
    shadowRef.current = res.shadow;
    stageRef.current = res.stage;
    if (res.changed && res.annotatedHtml && res.annotatedHtml !== slide.html) {
      onHtmlNormalizedRef.current?.(res.annotatedHtml);
    }
    const raf = requestAnimationFrame(() => syncOverlay(selectedPidsRef.current));
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide?.id, slide?.html, themeKey]);

  // ---------- 动画器：随动画列表/主题重建 ----------
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !slide) { animatorRef.current = null; return undefined; }
    let anim = null;
    try {
      anim = new SlideAnimator(stage, slide.animations || [], { accent: theme?.palette?.accent || '#E7FF3F' });
      anim.reset();
    } catch { anim = null; }
    animatorRef.current = anim;
    setPreviewing(false);
    return () => { try { anim?.destroy(); } catch { /* ignore */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide?.id, slide?.animations, themeKey]);

  // ---------- 选择 / 缩放变化时刷新浮层 ----------
  useEffect(() => {
    const raf = requestAnimationFrame(() => syncOverlay(selectedPids));
    return () => cancelAnimationFrame(raf);
  }, [selectedPids, slide?.id, slide?.html, themeKey, scale, syncOverlay]);

  // ---------- 换页时重置交互状态 ----------
  const prevSlideIdRef = useRef(slide?.id);
  useEffect(() => {
    if (prevSlideIdRef.current !== slide?.id) {
      prevSlideIdRef.current = slide?.id;
      setZoom(null);
      setGuides({ v: [], h: [] });
      setMarquee(null);
      setTempRegion(null);
      setEditingPid('');
    }
  }, [slide?.id]);

  // ---------- 预览动画 ----------
  const togglePreview = () => {
    if (editingRef.current) finishEditing(true);
    const anim = animatorRef.current;
    if (!anim) return;
    if (!(slide?.animations || []).length) {
      flash('本页还没有动画，去右侧「动画」面板添加');
      return;
    }
    if (previewing) {
      anim.reset();
      setPreviewing(false);
    } else {
      anim.playAll({
        onDone: () => setPreviewing(false),
      });
      setPreviewing(true);
    }
  };

  // ---------- 外部触发预览（动画面板的「预览动画」按钮） ----------
  useEffect(() => {
    if (!previewSignal) return;
    if (editingRef.current) finishEditing(true);
    const anim = animatorRef.current;
    if (!anim || !(slide?.animations || []).length) return;
    anim.reset();
    anim.playAll({ onDone: () => setPreviewing(false) });
    setPreviewing(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewSignal]);

  // ---------- 复制 / 删除 ----------
  const duplicateSelected = useCallback((pid) => {
    const shadow = shadowRef.current;
    if (!shadow || !slide) return;
    const info = getElementInfo(shadow, pid);
    if (!info) return;
    const stripped = info.html.replace(/\sdata-pid\s*=\s*["'][^"']*["']/i, '');
    // 用完整 DOM 序列化，拿到比 info.html 更完整的 outerHTML
    const el = findPidEl(shadow, pid);
    let outer = el ? el.outerHTML : stripped;
    outer = outer.replace(/\sdata-pid\s*=\s*["'][^"']*["']/i, '').replace(/\scontenteditable\s*=\s*["']?true["']?/i, '');
    const res = appendElementHtml(slide.html, outer + '\n');
    if (!res.pid) return;
    onHtmlCommitRef.current?.(res.html, '复制元素');
    onSelectPidsRef.current?.([res.pid]);
    flash('已复制元素（可用右侧属性面板拖动/对齐）');
  }, [slide]);

  const deleteSelected = useCallback((pid) => {
    if (!slide) return;
    const res = deletePidFromHtml(slide.html, pid);
    if (!res.changed) return;
    onHtmlCommitRef.current?.(res.html, '删除元素');
    onSelectPidsRef.current?.(selectedPidsRef.current.filter((x) => x !== pid));
    flash('已删除元素 · 可按 Ctrl+Z 撤销');
  }, [slide]);

  // ---------- 宿主事件（点击 / 双击 / 拖拽 / 框选） ----------
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const onClick = (ev) => {
      if (editingRef.current) return;
      if (suppressClickRef.current) { suppressClickRef.current = false; return; }
      const inner = ev.composedPath?.()[0];
      const pid = getClickPid(shadowRef.current, inner);
      if (previewingRef.current) {
        try { animatorRef.current?.reset(); } catch { /* ignore */ }
        setPreviewing(false);
      }
      if (pid) {
        const cur = selectedPidsRef.current;
        if (ev.shiftKey) {
          onSelectPidsRef.current?.(cur.includes(pid) ? cur.filter((x) => x !== pid) : [...cur, pid]);
        } else {
          onSelectPidsRef.current?.([pid]);
        }
      } else if (!ev.shiftKey) {
        onSelectPidsRef.current?.([]);
      }
    };

    const onDblClick = (ev) => {
      if (editingRef.current) return;
      const inner = ev.composedPath?.()[0];
      const shadow = shadowRef.current;
      if (!shadow) return;
      ev.preventDefault();
      // 双击下钻：优先直接定位到点击位置下方的叶子文字元素（即使它在有 pid 的卡片容器内）
      const leaf = findEditableLeaf(shadow, inner);
      if (leaf) {
        let pid = leaf.getAttribute('data-pid') || '';
        let addedPid = false;
        if (!pid) {
          pid = `t-${uid('p').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`;
          let candidate = pid;
          let n = 1;
          while (shadow.querySelector(`[data-pid="${candidate}"]`)) { n += 1; candidate = `${pid}-${n}`; }
          pid = candidate;
          leaf.setAttribute('data-pid', pid);
          addedPid = true;
        }
        onSelectPidsRef.current?.([pid]);
        if (addedPid) {
          const html = serializeShadowHtml(shadow);
          onHtmlNormalizedRef.current?.(html);
          requestAnimationFrame(() => requestAnimationFrame(() => enterEdit(pid)));
        } else {
          enterEdit(pid);
        }
        return;
      }
      const res = ensureDeepPid(shadow, inner);
      if (!res.pid) return;
      onSelectPidsRef.current?.([res.pid]);
      if (res.html) onHtmlNormalizedRef.current?.(res.html);
    };

    const onPointerDown = (ev) => {
      if (ev.button !== 0) return;
      if (editingRef.current) return;
      const shadow = shadowRef.current;
      const stage = stageRef.current;
      if (!shadow || !stage) return;
      const stageRect = stage.getBoundingClientRect();
      const sc = stageRect.width / CANVAS_W || 1;
      const toStage = (cx, cy) => ({
        x: clamp((cx - stageRect.left) / sc, 0, CANVAS_W),
        y: clamp((cy - stageRect.top) / sc, 0, CANVAS_H),
      });
      const startClientX = ev.clientX;
      const startClientY = ev.clientY;

      // ———— AI 框选区域模式 ————
      if (regionModeRef.current) {
        ev.preventDefault();
        let last = { x: 0, y: 0, w: 0, h: 0 };
        const p0 = toStage(startClientX, startClientY);
        const move = (e2) => {
          const p1 = toStage(e2.clientX, e2.clientY);
          const x = Math.min(p0.x, p1.x), y = Math.min(p0.y, p1.y);
          const w = Math.abs(p1.x - p0.x), h = Math.abs(p1.y - p0.y);
          last = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
          setTempRegion(last);
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          cleanupDragRef.current = null;
          setTempRegion(null);
          if (last.w > 16 && last.h > 16) onRegionChangeRef.current?.(last);
          else onRegionChangeRef.current?.(null);
        };
        cleanupDragRef.current = up;
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        setTempRegion({ x: last.x, y: last.y, w: last.w, h: last.h });
        return;
      }

      const target = ev.composedPath?.()[0];
      const pid = getClickPid(shadow, target) || '';
      const pidSelected = pid && selectedPidsRef.current.includes(pid);

      if (pid) {
        if (previewingRef.current) {
          try { animatorRef.current?.reset(); } catch { /* ignore */ }
          setPreviewing(false);
        }
        // 选择逻辑（点击未选中的元素时先选中；Shift 多选）
        let dragPids;
        if (ev.shiftKey) {
          dragPids = selectedPidsRef.current.includes(pid)
            ? selectedPidsRef.current.filter((x) => x !== pid)
            : [...selectedPidsRef.current, pid];
          onSelectPidsRef.current?.(dragPids);
        } else if (!pidSelected) {
          dragPids = [pid];
          onSelectPidsRef.current?.([pid]);
        } else {
          dragPids = selectedPidsRef.current;
        }
        if (!dragPids.includes(pid)) return; // Shift 取消选中，不启动拖动

        // 准备拖拽（超过阈值后才真正变成移动）
        const drag = {
          pids: dragPids, started: false, moved: false,
          startClientX, startClientY, sc,
          items: [], primaryIndex: 0, targetLines: null,
        };
        const move = (e2) => {
          const dxRaw = (e2.clientX - drag.startClientX) / drag.sc;
          const dyRaw = (e2.clientY - drag.startClientY) / drag.sc;
          if (!drag.started) {
            if (Math.hypot(e2.clientX - drag.startClientX, e2.clientY - drag.startClientY) < 3) return;
            drag.started = true;
            ev.preventDefault();
            for (const p of drag.pids) {
              const el = findPidEl(shadow, p);
              if (!el) continue;
              const rect = makeAbsoluteFromCurrent(shadow, p);
              if (!rect) continue;
              el.style.position = 'absolute';
              el.style.left = `${rect.parentLeft}px`;
              el.style.top = `${rect.parentTop}px`;
              el.style.width = `${rect.width}px`;
              el.style.height = `${rect.height}px`;
              el.style.margin = '0';
              el.style.right = 'auto';
              el.style.bottom = 'auto';
              el.style.flex = 'none';
              el.style.zIndex = el.style.zIndex && el.style.zIndex !== 'auto' ? el.style.zIndex : '30';
              drag.items.push({ pid: p, el, left: rect.left, top: rect.top, parentLeft: rect.parentLeft, parentTop: rect.parentTop, w: rect.width, h: rect.height });
            }
            // 吸附参考线：舞台边缘/中心 + 其它元素
            const xs = [0, CANVAS_W / 2, CANVAS_W];
            const ys = [0, CANVAS_H / 2, CANVAS_H];
            shadow.querySelectorAll('[data-pid]').forEach((node) => {
              const np = node.getAttribute('data-pid');
              if (!np || drag.pids.includes(np)) return;
              const info = getElementInfo(shadow, np);
              if (!info) return;
              const r = info.rect;
              if (r.w < 4 || r.h < 4) return;
              if (r.w > CANVAS_W * 0.92 && r.h > CANVAS_H * 0.92) return;
              xs.push(r.x, r.x + r.w / 2, r.x + r.w);
              ys.push(r.y, r.y + r.h / 2, r.y + r.h);
            });
            drag.targetLines = { xs, ys };
          }
          drag.moved = true;
          let dx = dxRaw, dy = dyRaw;
          let gv = null, gh = null;
          const prim = drag.items[0];
          if (prim && drag.targetLines) {
            const edgesX = [prim.left + dx, prim.left + dx + prim.w / 2, prim.left + dx + prim.w];
            const edgesY = [prim.top + dy, prim.top + dy + prim.h / 2, prim.top + dy + prim.h];
            let bestX = null, bestY = null;
            for (const e of edgesX) {
              for (const t of drag.targetLines.xs) {
                const d = t - e;
                if (Math.abs(d) <= SNAP && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d, line: t };
              }
            }
            for (const e of edgesY) {
              for (const t of drag.targetLines.ys) {
                const d = t - e;
                if (Math.abs(d) <= SNAP && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d, line: t };
              }
            }
            if (bestX) { dx += bestX.d; gv = bestX.line; }
            if (bestY) { dy += bestY.d; gh = bestY.line; }
          }
          drag.items.forEach((it) => {
            it.el.style.left = `${Math.round((it.parentLeft + dx) * 10) / 10}px`;
            it.el.style.top = `${Math.round((it.parentTop + dy) * 10) / 10}px`;
          });
          setGuides({ v: gv !== null ? [gv] : [], h: gh !== null ? [gh] : [] });
          syncOverlay(drag.pids);
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          cleanupDragRef.current = null;
          setGuides({ v: [], h: [] });
          if (drag.moved) {
            suppressNextClick();
            const html = serializeShadowHtml(shadow);
            onHtmlCommitRef.current?.(html, drag.pids.length > 1 ? `移动 ${drag.pids.length} 个元素` : '移动元素');
            flash('已移动元素 · 按住 Shift 拖动可 8px 吸附对齐');
          }
        };
        cleanupDragRef.current = up;
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        return;
      }

      // ———— 空白处拖拽：框选 ————
      const area = wrapRef.current;
      if (!area) return;
      const areaRect = area.getBoundingClientRect();
      const sx = startClientX - areaRect.left, sy = startClientY - areaRect.top;
      let last = null;
      let started = false;
      const move = (e2) => {
        const cx = e2.clientX - areaRect.left, cy = e2.clientY - areaRect.top;
        if (!started && Math.hypot(e2.clientX - startClientX, e2.clientY - startClientY) < 4) return;
        started = true;
        const x = Math.max(0, Math.min(sx, cx)), y = Math.max(0, Math.min(sy, cy));
        const w = Math.min(areaRect.width, Math.abs(cx - sx) - Math.max(0, Math.min(sx, cx) - 0) + Math.max(0, Math.min(sx, cx)) - Math.min(sx, cx));
        const w2 = Math.min(areaRect.width - x, Math.abs(cx - sx));
        const h2 = Math.min(areaRect.height - y, Math.abs(cy - sy));
        last = { x, y, w: w2, h: h2 };
        setMarquee(last);
      };
      const up = (e2) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        cleanupDragRef.current = null;
        setMarquee(null);
        if (!started || !last || last.w < 5 || last.h < 5) return;
        suppressNextClick();
        const rStage = { x: last.x / sc, y: last.y / sc, w: last.w / sc, h: last.h / sc };
        const picked = [];
        shadow.querySelectorAll('[data-pid]').forEach((node) => {
          const p = node.getAttribute('data-pid');
          if (!p || picked.includes(p)) return;
          const info = getElementInfo(shadow, p);
          if (!info) return;
          const r = info.rect;
          if (r.w > CANVAS_W * 0.9 && r.h > CANVAS_H * 0.9) return; // 忽略整页大容器
          if (rectsIntersect(r, rStage)) picked.push(p);
        });
        if (e2.shiftKey) {
          const merged = [...new Set([...selectedPidsRef.current, ...picked])];
          onSelectPidsRef.current?.(merged);
        } else {
          onSelectPidsRef.current?.(picked);
        }
        if (picked.length) flash(`框选了 ${picked.length} 个元素`);
      };
      cleanupDragRef.current = up;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    };

    const noDrag = (e) => e.preventDefault();
    host.addEventListener('click', onClick);
    host.addEventListener('dblclick', onDblClick);
    host.addEventListener('pointerdown', onPointerDown);
    host.addEventListener('dragstart', noDrag);
    return () => {
      host.removeEventListener('click', onClick);
      host.removeEventListener('dblclick', onDblClick);
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('dragstart', noDrag);
    };
  }, [enterEdit, finishEditing, syncOverlay]);

  // ---------- 拖拽缩放手柄 ----------
  const startResize = (ev, pid, dir) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (editingRef.current) finishEditing(true);
    const shadow = shadowRef.current;
    const el = findPidEl(shadow, pid);
    if (!el || !shadow) return;
    const sc = stageRef.current.getBoundingClientRect().width / CANVAS_W || 1;
    const rect = makeAbsoluteFromCurrent(shadow, pid);
    if (!rect) return;
    el.style.position = 'absolute';
    el.style.left = `${rect.parentLeft}px`;
    el.style.top = `${rect.parentTop}px`;
    el.style.width = `${rect.width}px`;
    el.style.height = `${rect.height}px`;
    el.style.margin = '0';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.flex = 'none';
    if (!el.style.zIndex || el.style.zIndex === 'auto') el.style.zIndex = '30';
    const start = { ...rect };
    const sx = ev.clientX, sy = ev.clientY;
    let changed = false;
    const move = (e2) => {
      const dx = (e2.clientX - sx) / sc;
      const dy = (e2.clientY - sy) / sc;
      let { parentLeft: left, parentTop: top, width, height } = start;
      if (dir.includes('e')) width = Math.max(MIN_SIZE, start.width + dx);
      if (dir.includes('s')) height = Math.max(MIN_SIZE, start.height + dy);
      if (dir.includes('w')) {
        const nw = Math.max(MIN_SIZE, start.width - dx);
        width = nw;
        left = start.parentLeft + (start.width - nw);
      }
      if (dir.includes('n')) {
        const nh = Math.max(MIN_SIZE, start.height - dy);
        height = nh;
        top = start.parentTop + (start.height - nh);
      }
      el.style.left = `${Math.round(left * 10) / 10}px`;
      el.style.top = `${Math.round(top * 10) / 10}px`;
      el.style.width = `${Math.round(width * 10) / 10}px`;
      el.style.height = `${Math.round(height * 10) / 10}px`;
      changed = true;
      syncOverlay(selectedPidsRef.current);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      cleanupDragRef.current = null;
      if (changed) {
        suppressNextClick();
        onHtmlCommitRef.current?.(serializeShadowHtml(shadow), '调整元素尺寸');
      }
    };
    cleanupDragRef.current = up;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // ---------- 键盘微调 ----------
  useEffect(() => {
    const onKey = (ev) => {
      if (!selectedPidsRef.current.length) return;
      if (editingRef.current) return;
      if (isTypingTarget(ev.target)) return;
      const shadow = shadowRef.current;
      if (!shadow) return;
      const step = ev.shiftKey ? 10 : 1;
      let dx = 0, dy = 0;
      if (ev.key === 'ArrowLeft') dx = -step;
      else if (ev.key === 'ArrowRight') dx = step;
      else if (ev.key === 'ArrowUp') dy = -step;
      else if (ev.key === 'ArrowDown') dy = step;
      else return;
      if (document.activeElement && document.activeElement !== document.body && !document.activeElement.classList?.contains('canvas-host')) {
        // 输入框/对话框内不拦截
        if (isTypingTarget(document.activeElement)) return;
      }
      ev.preventDefault();
      const s = scaleRef.current || 1;
      let any = false;
      for (const pid of selectedPidsRef.current) {
        const el = findPidEl(shadow, pid);
        if (!el) continue;
        const rect = makeAbsoluteFromCurrent(shadow, pid);
        if (!rect) continue;
        const newLeft = clamp(rect.left + dx, -rect.width + 8, CANVAS_W - 8);
        const newTop = clamp(rect.top + dy, -rect.height + 8, CANVAS_H - 8);
        el.style.position = 'absolute';
        el.style.left = `${rect.parentLeft + (newLeft - rect.left)}px`;
        el.style.top = `${rect.parentTop + (newTop - rect.top)}px`;
        el.style.width = `${rect.width}px`;
        el.style.height = `${rect.height}px`;
        el.style.margin = '0';
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.flex = 'none';
        if (!el.style.zIndex || el.style.zIndex === 'auto') el.style.zIndex = '30';
        any = true;
      }
      if (!any) return;
      syncOverlay(selectedPidsRef.current);
      clearTimeout(onKey._t);
      onKey._t = setTimeout(() => {
        onHtmlCommitRef.current?.(serializeShadowHtml(shadow), '微调元素位置');
      }, 450);
      void s;
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(onKey._t);
    };
  }, [syncOverlay]);

  // 选中元素被删除时清理
  const singlePid = selectedPids.length === 1 ? selectedPids[0] : '';
  const primaryBox = overlayBoxes.length ? overlayBoxes[overlayBoxes.length - 1] : null;
  const activeRegion = tempRegion || region;

  const zoomBy = (delta) => {
    const cur = zoom ?? fitScale;
    setZoom(clamp(Math.round((cur + delta) * 100) / 100, 0.2, 2));
  };

  return (
    <section className="canvas-card">
      <div className="canvas-toolbar">
        <div className="canvas-toolbar-left">
          <span className="slide-badge">第 {slideIndex + 1} / {slideCount} 页</span>
          <span className="canvas-title" title={slide?.title}>{slide?.title || '未命名页面'}</span>
          {(slide?.animations || []).length > 0 && (
            <button type="button" className="chip-btn" onClick={onOpenAnimTab} title="打开动画面板">
              <Icon name="zap" size={12} /> {slide.animations.length} 个动画
            </button>
          )}
          {slide?.notes ? <span className="canvas-notes-dot" title="本页有演讲备注">备注</span> : null}
        </div>
        <div className="canvas-toolbar-right">
          <div className="zoom-group">
            <button type="button" className="icon-btn sm" onClick={() => zoomBy(-0.1)} title="缩小"><Icon name="zoomOut" size={15} /></button>
            <button type="button" className="zoom-value" onClick={() => setZoom(null)} title="点击适应窗口">
              {Math.round(scale * 100)}%
            </button>
            <button type="button" className="icon-btn sm" onClick={() => zoomBy(0.1)} title="放大"><Icon name="zoomIn" size={15} /></button>
            <button type="button" className={`icon-btn sm ${zoom === null ? 'active' : ''}`} onClick={() => setZoom(null)} title="适应窗口">
              <Icon name="maximize" size={14} />
            </button>
          </div>
          <button
            type="button"
            className={`tool-btn ${previewing ? 'danger' : ''}`}
            onClick={togglePreview}
            title="播放/停止本页元素动画"
          >
            <Icon name={previewing ? 'stop' : 'play'} size={14} /> {previewing ? '停止预览' : '预览动画'}
          </button>
          <button type="button" className="tool-btn primary" onClick={() => onPresent?.(slideIndex)} title="从当前页开始演示（F5）">
            <Icon name="monitorPlay" size={15} /> 演示
          </button>
        </div>
      </div>

      <div
        className={`canvas-viewport ${regionMode ? 'region-mode' : ''}`}
        ref={viewportRef}
        onPointerDown={(e) => {
          // 点击画布空白（非宿主、非手柄）取消选择
          if (e.target === viewportRef.current && !e.shiftKey) onSelectPids?.([]);
        }}
      >
        <div className="canvas-stage-area" ref={areaRef}>
          <div
            className="canvas-stage-wrap"
            ref={wrapRef}
            style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}
          >
            <div
              className="canvas-host"
              ref={hostRef}
              style={{ transform: `scale(${scale})` }}
            />

            {/* 选中框 */}
            {overlayBoxes.map((b) => (
              <div
                key={b.pid}
                className={`sel-box ${singlePid === b.pid ? 'single' : 'multi'}`}
                style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
              >
                <span className="sel-tag">{b.pid}</span>
              </div>
            ))}

            {/* 八向手柄（仅单选） */}
            {singlePid && primaryBox && !previewing && HANDLES.map(([dir]) => (
              <button
                key={dir}
                type="button"
                tabIndex={-1}
                aria-label={`resize-${dir}`}
                className={`sel-handle h-${dir}`}
                style={{
                  left: primaryBox.x + (dir.includes('w') ? 0 : dir.includes('e') ? primaryBox.w : primaryBox.w / 2),
                  top: primaryBox.y + (dir.includes('n') ? 0 : dir.includes('s') ? primaryBox.h : primaryBox.h / 2),
                }}
                onPointerDown={(e) => startResize(e, singlePid, dir)}
              />
            ))}

            {/* 选中迷你工具条 */}
            {singlePid && primaryBox && !previewing && !editingPid && (
              <div
                className="sel-mini-bar"
                style={{
                  left: clamp(primaryBox.x + primaryBox.w / 2 - 108, 8, CANVAS_W * scale - 224),
                  top: Math.max(6, primaryBox.y - 40),
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button type="button" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onClick={() => enterEdit(singlePid)} title="编辑文字（或双击元素）">
                  <Icon name="type" size={12} /> 改字
                </button>
                <button type="button" onClick={() => duplicateSelected(singlePid)} title="复制元素">
                  <Icon name="copy" size={12} /> 复制
                </button>
                <button type="button" onClick={() => onSelectPids?.([])} title="取消选中">
                  <Icon name="circleDot" size={12} /> 取消
                </button>
                <button type="button" className="danger" onClick={() => deleteSelected(singlePid)} title="删除元素（Delete）">
                  <Icon name="trash" size={12} /> 删除
                </button>
              </div>
            )}

            {/* 框选 / AI 区域 */}
            {marquee && (
              <div className="marquee-box" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />
            )}
            {activeRegion && (
              <div
                className="region-box"
                style={{
                  left: activeRegion.x * scale, top: activeRegion.y * scale,
                  width: activeRegion.w * scale, height: activeRegion.h * scale,
                }}
              >
                <span>AI 编辑区域 · {activeRegion.w}×{activeRegion.h}</span>
              </div>
            )}

            {/* 吸附参考线 */}
            {guides.v.map((x, i) => (
              <span key={`v${i}`} className="snap-guide v" style={{ left: x * scale }} />
            ))}
            {guides.h.map((y, i) => (
              <span key={`h${i}`} className="snap-guide h" style={{ top: y * scale }} />
            ))}

            {canvasFlash && <div className="canvas-flash">{canvasFlash}</div>}
            {regionMode && <div className="region-mode-banner">在画布上拖拽，框选希望 AI 重点编辑的区域</div>}
          </div>
        </div>
      </div>

      <div className="canvas-statusbar">
        <span className="hint">
          <Icon name="mousePointer" size={12} /> 单击选中 · Shift 多选 · 双击改字 · 拖动移动 · 空白拖拽框选 · 方向键微调
        </span>
        <span className="status-right">
          {selectedPids.length > 1 ? `已选 ${selectedPids.length} 个元素` : editingPid ? `正在编辑文字 · Esc 取消 · Ctrl+Enter 完成` : '1280 × 720 · 16:9'}
        </span>
      </div>
    </section>
  );
}