import React, { useEffect, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { mountSlide } from '../slideDom.js';
import { TEMPLATE_KINDS } from '../templates.js';
import { pad2 } from '../utils.js';

function kindLabel(kind) {
  if (kind === 'imported') return 'HTML 导入';
  return TEMPLATE_KINDS.find((t) => t.kind === kind)?.name || '自定义';
}

function SlideThumb({ slide, theme, themeKey }) {
  const wrapRef = useRef(null);
  const hostRef = useRef(null);
  const [sc, setSc] = useState(0.16);

  useEffect(() => {
    const wrap = wrapRef.current;
    const host = hostRef.current;
    if (!wrap || !host) return;
    const measure = () => {
      const w = wrap.clientWidth || 200;
      setSc(w / 1280);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !slide) return;
    try {
      mountSlide(host, slide, theme, { annotate: false });
    } catch { /* ignore thumbnail errors */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide?.id, slide?.html, themeKey]);

  return (
    <div className="thumb-wrap" ref={wrapRef}>
      <div className="thumb-host" ref={hostRef} style={{ transform: `scale(${sc})` }} />
    </div>
  );
}

export default function SlideRail({
  slides, currentIndex, theme, themeKey, onSelect, onQuickAdd, onOpenLibrary,
  onDuplicate, onDelete, onMove, onReorder, onPresentFrom,
}) {
  const [dragIdx, setDragIdx] = useState(-1);
  const [overIdx, setOverIdx] = useState(-1);
  const [menuIdx, setMenuIdx] = useState(-1);

  useEffect(() => {
    if (menuIdx < 0) return undefined;
    const close = () => setMenuIdx(-1);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuIdx]);

  return (
    <aside className="slide-rail">
      <div className="rail-head">
        <div className="rail-title">
          <Icon name="layers" size={14} />
          <span>页面</span>
          <em>{slides.length}</em>
        </div>
        <div className="rail-head-actions">
          <button type="button" className="icon-btn sm" title="从模板库选择版式" onClick={onOpenLibrary}>
            <Icon name="grid" size={14} />
          </button>
          <button type="button" className="icon-btn sm accent" title="快速新增一页（自动选择合适版式）" onClick={onQuickAdd}>
            <Icon name="plus" size={15} />
          </button>
        </div>
      </div>

      <div className="rail-list" role="listbox" aria-label="页面列表">
        {slides.map((s, i) => (
          <div
            key={s.id}
            role="option"
            aria-selected={i === currentIndex}
            className={`rail-item ${i === currentIndex ? 'active' : ''} ${dragIdx === i ? 'dragging' : ''} ${overIdx === i && dragIdx !== i ? 'dragover' : ''}`}
            draggable
            onDragStart={(e) => {
              setDragIdx(i);
              e.dataTransfer.effectAllowed = 'move';
              try { e.dataTransfer.setData('text/plain', String(i)); } catch { /* ignore */ }
            }}
            onDragEnd={() => { setDragIdx(-1); setOverIdx(-1); }}
            onDragOver={(e) => { e.preventDefault(); if (overIdx !== i) setOverIdx(i); }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIdx >= 0 && dragIdx !== i) onReorder?.(dragIdx, i);
              setDragIdx(-1); setOverIdx(-1);
            }}
            onClick={() => onSelect(i)}
            onDoubleClick={() => onPresentFrom?.(i)}
          >
            <div className="rail-num">{pad2(i + 1)}</div>
            <div className="rail-thumb-box">
              <SlideThumb slide={s} theme={theme} themeKey={themeKey} />
              {(s.animations || []).length > 0 && (
                <span className="thumb-badge anim" title={`${s.animations.length} 个元素动画`}>
                  <Icon name="zap" size={9} /> {s.animations.length}
                </span>
              )}
              {s.notes ? <span className="thumb-badge note" title="有演讲备注">备</span> : null}
            </div>
            <div className="rail-meta">
              <span className="rail-name" title={s.title}>{s.title || '未命名页面'}</span>
              <span className="rail-kind">{kindLabel(s.kind)}</span>
            </div>
            <button
              type="button"
              className="rail-more"
              title="页面操作"
              onClick={(e) => { e.stopPropagation(); setMenuIdx(menuIdx === i ? -1 : i); }}
            >
              <Icon name="moreHorizontal" size={15} />
            </button>
            {menuIdx === i && (
              <div className="rail-menu" onClick={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => { onDuplicate(i); setMenuIdx(-1); }}><Icon name="copy" size={13} /> 复制页面</button>
                <button type="button" disabled={i === 0} onClick={() => { onMove(i, -1); setMenuIdx(-1); }}><Icon name="arrowUp" size={13} /> 上移</button>
                <button type="button" disabled={i === slides.length - 1} onClick={() => { onMove(i, 1); setMenuIdx(-1); }}><Icon name="arrowDown" size={13} /> 下移</button>
                <button type="button" onClick={() => { onPresentFrom?.(i); setMenuIdx(-1); }}><Icon name="monitorPlay" size={13} /> 从这页演示</button>
                <div className="menu-sep" />
                <button type="button" className="danger" disabled={slides.length <= 1} onClick={() => { onDelete(i); setMenuIdx(-1); }}><Icon name="trash" size={13} /> 删除页面</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="rail-foot">
        <button type="button" className="rail-add-btn" onClick={onQuickAdd}>
          <Icon name="plus" size={14} /> 新增页面
        </button>
        <p className="rail-tip">拖拽缩略图可调整顺序 · 双击从该页演示</p>
      </div>
    </aside>
  );
}