import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import CodeEditor from './CodeEditor.jsx';
import { sanitizeSlideHtml, extractPids } from '../utils.js';

export default function CodeTab({ slide, onApplyHtml }) {
  const [draft, setDraft] = useState(slide?.html || '');
  const baseRef = useRef(slide?.html || '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    baseRef.current = slide?.html || '';
    setDraft(slide?.html || '');
  }, [slide?.id, slide?.html]);

  const dirty = draft !== (slide?.html || '');
  const stats = useMemo(() => {
    const clean = sanitizeSlideHtml(draft);
    return { chars: clean.length, pids: extractPids(clean).length };
  }, [draft]);

  const apply = () => {
    if (!dirty) return;
    onApplyHtml?.(draft, '手动编辑 HTML');
  };

  const reset = () => setDraft(slide?.html || '');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  };

  return (
    <div className="code-tab">
      <div className="code-info-bar">
        <div className="code-info-left">
          <span className={`dirty-dot ${dirty ? 'on' : ''}`} />
          <span>{dirty ? '有未应用的更改' : '与画布同步'}</span>
          <span className="code-stat">{stats.chars} 字符 · {stats.pids} 个 data-pid</span>
        </div>
        <div className="code-info-actions">
          <button type="button" className="icon-btn sm" onClick={copy} title="复制 HTML">
            <Icon name={copied ? 'check' : 'copy'} size={13} />
          </button>
        </div>
      </div>

      <div className="code-editor-host">
        <CodeEditor value={draft} onChange={setDraft} onApply={apply} placeholder="<div class='slide'>…</div>" />
      </div>

      <div className="code-actions">
        <button type="button" className="tool-btn" onClick={reset} disabled={!dirty}>
          <Icon name="rotateCcw" size={13} /> 还原
        </button>
        <button type="button" className="tool-btn primary grow" onClick={apply} disabled={!dirty} title="应用 HTML 到画布（Ctrl+Enter）">
          <Icon name="check" size={14} /> 应用到画布 <kbd>Ctrl+↵</kbd>
        </button>
      </div>
      <p className="panel-tip">
        直接修改当前页的 HTML。&lt;script&gt; 与内联事件会被自动移除；应用后缺少 <code>data-pid</code> 的元素会自动补标，已删除元素的孤儿动画会被自动清理。
      </p>
    </div>
  );
}