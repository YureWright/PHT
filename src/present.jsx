import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildStandaloneHtml } from './export.js';
import Icon from './icons.jsx';

/**
 * 编辑器内的「演示模式」：直接使用与独立导出完全相同的运行时（iframe srcdoc），
 * 因此编辑器预览、全屏演示与交付的单文件 HTML 行为逐帧一致。
 */
export default function PresentOverlay({ project, startIndex = 0, onClose }) {
  const html = useMemo(() => buildStandaloneHtml({ project, includeNotes: true, startIndex }), [project, startIndex]);
  const wrapRef = useRef(null);
  const [hint, setHint] = useState('点击画面开始 · → 翻页 · Esc 退出');

  useEffect(() => {
    const onMsg = (ev) => {
      if (ev?.data?.type === 'phtml-exit') onClose?.();
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [onClose]);

  useEffect(() => {
    const onKey = (ev) => {
      if (ev.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => setHint(''), 4200);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [onClose]);

  const goFullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (!document.fullscreenElement) el.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  };

  return (
    <div className="present-overlay" ref={wrapRef}>
      <iframe
        title="Power HTML 演示"
        className="present-frame"
        srcDoc={html}
        allow="fullscreen"
        allowFullScreen
      />
      <div className="present-topbar">
        {hint && <span className="present-hint">{hint}</span>}
        <button type="button" className="present-exit-btn" onClick={goFullscreen} title="在演示中切换全屏（F）">
          <Icon name="maximize" size={14} /> 全屏
        </button>
        <button type="button" className="present-exit-btn" onClick={onClose}>
          <Icon name="x" size={14} /> 退出演示（Esc）
        </button>
      </div>
    </div>
  );
}