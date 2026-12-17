import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { patchSlideHtml, CANVAS_W, CANVAS_H } from '../slideDom.js';
import { TRANSITIONS, TEMPLATE_KINDS } from '../templates.js';
import { normalizeHex, readFileAsDataUrl, formatBytes } from '../utils.js';

const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
const ALIGN_ACTIONS = [
  ['left', 'alignLeft', '左对齐'], ['cx', 'alignCenter', '水平居中'], ['right', 'alignRight', '右对齐'],
  ['top', 'arrowUp', '顶对齐'], ['cy', 'move', '垂直居中'], ['bottom', 'arrowDown', '底对齐'],
];

function ColorField({ value, onLocal, onCommit, allowEmpty = false }) {
  const nativeRef = useRef(null);
  const [text, setText] = useState(value || '');
  const currentRef = useRef(value || '');
  useEffect(() => {
    setText(value || '');
    currentRef.current = value || '';
    if (nativeRef.current) nativeRef.current.value = value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#ffffff';
  }, [value]);
  useEffect(() => {
    const el = nativeRef.current;
    if (!el) return undefined;
    const onInput = () => {
      currentRef.current = el.value.toUpperCase();
      setText(el.value.toUpperCase());
      onLocal?.(el.value.toUpperCase());
    };
    const onChange = () => onCommit?.(el.value.toUpperCase());
    el.addEventListener('input', onInput);
    el.addEventListener('change', onChange);
    return () => { el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); };
  }, [onCommit, onLocal]);
  const commitText = () => {
    const n = normalizeHex(text, '');
    if (n && n !== value) onCommit?.(n);
    else if (!n) setText(value || '');
  };
  return (
    <div className="color-field">
      <input ref={nativeRef} type="color" className="color-swatch" defaultValue={value || '#ffffff'} aria-label="选择颜色" />
      <input
        type="text"
        className="color-hex"
        value={text}
        placeholder="#000000"
        onChange={(e) => { setText(e.target.value); onLocal?.(e.target.value); }}
        onBlur={commitText}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
        spellCheck={false}
      />
      {allowEmpty && value ? (
        <button type="button" className="icon-btn xs" title="清除背景色" onClick={() => onCommit?.('')}>
          <Icon name="x" size={11} />
        </button>
      ) : null}
    </div>
  );
}

function NumInput({ value, onCommit, min, max, step = 1, suffix, width = 58, className = '' }) {
  const [v, setV] = useState(String(value ?? ''));
  useEffect(() => { setV(String(value ?? '')); }, [value]);
  const commit = () => {
    let n = Number(v);
    if (!Number.isFinite(n)) { setV(String(value ?? '')); return; }
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    if (n !== value) onCommit?.(n);
    else setV(String(value));
  };
  return (
    <span className={`num-field ${className}`}>
      <input
        type="number"
        value={v}
        step={step}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
        style={{ width }}
      />
      {suffix ? <em>{suffix}</em> : null}
    </span>
  );
}

export default function Inspector({
  slide, selectedInfo = [], selectedPids = [], onApplyHtml, onUpdateSlideFields, onInsertElement,
}) {
  const single = selectedInfo.length === 1 ? selectedInfo[0] : null;
  const primary = selectedInfo.length ? selectedInfo[selectedInfo.length - 1] : null;
  const [titleDraft, setTitleDraft] = useState(slide?.title || '');
  const [notesDraft, setNotesDraft] = useState(slide?.notes || '');
  const [textDraft, setTextDraft] = useState('');
  const [pos, setPos] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const [fontSizeDraft, setFontSizeDraft] = useState(16);
  const [radiusDraft, setRadiusDraft] = useState(0);
  const [opacityDraft, setOpacityDraft] = useState(1);
  const [lineHeightDraft, setLineHeightDraft] = useState('1.5');
  const [colorLocal, setColorLocal] = useState('');
  const [bgLocal, setBgLocal] = useState('');
  const imgInputRef = useRef(null);

  useEffect(() => {
    setTitleDraft(slide?.title || '');
    setNotesDraft(slide?.notes || '');
  }, [slide?.id, slide?.title, slide?.notes]);

  useEffect(() => {
    const p = primary;
    if (!p) return;
    setTextDraft(p.text || '');
    setPos({ x: Math.round(p.rect.x), y: Math.round(p.rect.y), w: Math.round(p.rect.w), h: Math.round(p.rect.h) });
    setFontSizeDraft(p.styles.fontSize);
    setRadiusDraft(p.styles.borderRadius);
    setOpacityDraft(p.styles.opacity);
    setLineHeightDraft(String(parseFloat(p.styles.lineHeight) || 1.5));
    setColorLocal(p.styles.color || '');
    setBgLocal(p.styles.backgroundColor || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primary?.pid, primary?.rect.x, primary?.rect.y, primary?.rect.w, primary?.rect.h, primary?.styles.fontSize, primary?.styles.borderRadius, primary?.styles.opacity, primary?.styles.color, primary?.styles.backgroundColor, primary?.styles.lineHeight, primary?.text, slide?.id]);

  const kindName = TEMPLATE_KINDS.find((t) => t.kind === slide?.kind)?.name || '自定义';
  const transition = slide?.transition || { type: 'fade', duration: 450 };

  const applyPatch = (pid, patch, label) => {
    if (!slide) return;
    const res = patchSlideHtml(slide.html, pid, patch);
    if (res.changed) onApplyHtml?.(res.html, label || '修改元素属性');
  };

  const applyStyles = (styles, label) => {
    if (!slide || !selectedInfo.length) return;
    let html = slide.html;
    for (const info of selectedInfo) {
      html = patchSlideHtml(html, info.pid, { styles }).html;
    }
    if (html !== slide.html) onApplyHtml?.(html, label || '修改元素样式');
  };

  const applyRect = (next) => {
    if (!primary) return;
    const styles = {
      position: 'absolute', left: `${next.x}px`, top: `${next.y}px`,
      width: `${next.w}px`, height: `${next.h}px`,
      margin: '0', right: 'auto', bottom: 'auto', flex: 'none',
    };
    if (Number(primary.styles.zIndex) < 2) styles.zIndex = '30';
    applyPatch(primary.pid, { styles }, '调整元素位置与尺寸');
  };

  const commitPos = (patch) => {
    const next = { ...pos, ...patch };
    setPos(next);
    if (Number.isFinite(next.x) && Number.isFinite(next.y) && next.w >= 8 && next.h >= 8) applyRect(next);
  };

  const alignSelection = (mode) => {
    if (!selectedInfo.length) return;
    let html = slide.html;
    if (selectedInfo.length === 1) {
      const r = primary.rect;
      const next = { ...r };
      if (mode === 'left') next.x = 0;
      if (mode === 'cx') next.x = (CANVAS_W - r.w) / 2;
      if (mode === 'right') next.x = CANVAS_W - r.w;
      if (mode === 'top') next.y = 0;
      if (mode === 'cy') next.y = (CANVAS_H - r.h) / 2;
      if (mode === 'bottom') next.y = CANVAS_H - r.h;
      const styles = {
        position: 'absolute', left: `${Math.round(next.x)}px`, top: `${Math.round(next.y)}px`,
        width: `${Math.round(next.w)}px`, height: `${Math.round(next.h)}px`,
        margin: '0', right: 'auto', bottom: 'auto', flex: 'none',
      };
      if (Number(primary.styles.zIndex) < 2) styles.zIndex = '30';
      html = patchSlideHtml(html, primary.pid, { styles }).html;
    } else {
      const rs = selectedInfo.map((i) => ({ ...i.rect }));
      const minX = Math.min(...rs.map((r) => r.x));
      const maxX = Math.max(...rs.map((r) => r.x + r.w));
      const minY = Math.min(...rs.map((r) => r.y));
      const maxY = Math.max(...rs.map((r) => r.y + r.h));
      selectedInfo.forEach((info, idx) => {
        const r = rs[idx];
        let x = r.x, y = r.y;
        if (mode === 'left') x = minX;
        if (mode === 'right') x = maxX - r.w;
        if (mode === 'cx') x = (minX + maxX) / 2 - r.w / 2;
        if (mode === 'top') y = minY;
        if (mode === 'bottom') y = maxY - r.h;
        if (mode === 'cy') y = (minY + maxY) / 2 - r.h / 2;
        const styles = {
          position: 'absolute', left: `${Math.round(x)}px`, top: `${Math.round(y)}px`,
          width: `${Math.round(r.w)}px`, height: `${Math.round(r.h)}px`,
          margin: '0', right: 'auto', bottom: 'auto', flex: 'none',
        };
        if (Number(info.styles.zIndex) < 2) styles.zIndex = '30';
        html = patchSlideHtml(html, info.pid, { styles }).html;
      });
    }
    if (html !== slide.html) onApplyHtml?.(html, '对齐元素');
  };

  const distribute = (axis) => {
    if (selectedInfo.length < 3) return;
    const list = [...selectedInfo].sort((a, b) => (axis === 'x' ? a.rect.x - b.rect.x : a.rect.y - b.rect.y));
    const first = list[0].rect, last = list[list.length - 1].rect;
    const totalLen = axis === 'x' ? (last.x + last.w - first.x) : (last.y + last.h - first.y);
    const sumSize = list.reduce((s, i) => s + (axis === 'x' ? i.rect.w : i.rect.h), 0);
    const gap = (totalLen - sumSize) / (list.length - 1);
    let cursor = axis === 'x' ? first.x : first.y;
    let html = slide.html;
    list.forEach((info) => {
      const r = info.rect;
      const x = axis === 'x' ? cursor : r.x;
      const y = axis === 'y' ? cursor : r.y;
      const styles = {
        position: 'absolute', left: `${Math.round(x)}px`, top: `${Math.round(y)}px`,
        width: `${Math.round(r.w)}px`, height: `${Math.round(r.h)}px`,
        margin: '0', right: 'auto', bottom: 'auto', flex: 'none',
      };
      if (Number(info.styles.zIndex) < 2) styles.zIndex = '30';
      html = patchSlideHtml(html, info.pid, { styles }).html;
      cursor += (axis === 'x' ? r.w : r.h) + gap;
    });
    if (html !== slide.html) onApplyHtml?.(html, '等距分布元素');
  };

  const changeZ = (delta, absolute) => {
    if (!slide || !selectedInfo.length) return;
    let html = slide.html;
    for (const info of selectedInfo) {
      const cur = Number(info.styles.zIndex);
      const base = Number.isFinite(cur) ? cur : 2;
      const z = absolute === 'top' ? 999 : absolute === 'bottom' ? 1 : base + delta;
      const styles = { zIndex: String(z) };
      if (!['absolute', 'fixed', 'relative', 'sticky'].includes(info.styles.position)) styles.position = 'relative';
      html = patchSlideHtml(html, info.pid, { styles }).html;
    }
    if (html !== slide.html) onApplyHtml?.(html, absolute ? (absolute === 'top' ? '置顶元素' : '置底元素') : '调整层级');
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\//.test(file.type)) return;
    if (file.size > 3.5 * 1024 * 1024) {
      // eslint-disable-next-line no-alert
      alert(`图片过大（${formatBytes(file.size)}），请选择 3.5MB 以内的图片。`);
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    onInsertElement?.('image', { dataUrl, name: file.name });
  };

  return (
    <div className="inspector">
      {/* ———————— 选中元素属性 ———————— */}
      {selectedInfo.length > 0 && primary ? (
        <>
          <div className="insp-section">
            <div className="insp-head">
              <span className="insp-title"><Icon name="mousePointer" size={13} /> 选中元素</span>
              <span className="pid-badge" title="动画目标标识">{selectedInfo.length > 1 ? `${selectedInfo.length} 个元素` : primary.pid}</span>
            </div>
            {single && (
              <div className="insp-sub">
                <span className="tag-chip">&lt;{single.tag}&gt;</span>
                <span className="muted">双击元素可直接改字</span>
              </div>
            )}
            {single?.isTextEditable && (
              <>
                <label className="field-label">文字内容</label>
                <textarea
                  className="text-area sm"
                  rows={2}
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  onBlur={() => {
                    const clean = textDraft.replace(/\r/g, '');
                    if (clean !== primary.text) applyPatch(primary.pid, { text: clean }, '修改文字内容');
                  }}
                />
              </>
            )}
          </div>

          <div className="insp-section">
            <div className="insp-head"><span className="insp-title"><Icon name="move" size={13} /> 位置与尺寸</span></div>
            <div className="pos-grid">
              <label>X<NumInput value={pos.x} onCommit={(v) => commitPos({ x: v })} suffix="px" /></label>
              <label>Y<NumInput value={pos.y} onCommit={(v) => commitPos({ y: v })} suffix="px" /></label>
              <label>宽<NumInput value={pos.w} min={8} onCommit={(v) => commitPos({ w: v })} suffix="px" /></label>
              <label>高<NumInput value={pos.h} min={8} onCommit={(v) => commitPos({ h: v })} suffix="px" /></label>
            </div>
            <div className="align-row">
              {ALIGN_ACTIONS.map(([mode, icon, title]) => (
                <button key={mode} type="button" className="icon-btn" title={selectedInfo.length > 1 ? `${title}（相对选区）` : `${title}（相对页面）`} onClick={() => alignSelection(mode)}>
                  <Icon name={icon} size={15} />
                </button>
              ))}
            </div>
            {selectedInfo.length >= 3 && (
              <div className="align-row wide">
                <button type="button" className="mini-btn" onClick={() => distribute('x')}><Icon name="arrowRight" size={12} /> 水平等距</button>
                <button type="button" className="mini-btn" onClick={() => distribute('y')}><Icon name="arrowDown" size={12} /> 垂直等距</button>
              </div>
            )}
            <p className="panel-tip sm">位置以 1280×720 舞台左上角为原点。修改后元素会转为自由定位，可用画布拖拽或方向键微调。</p>
          </div>

          <div className="insp-section">
            <div className="insp-head"><span className="insp-title"><Icon name="type" size={13} /> 排版</span></div>
            <div className="prop-row">
              <label>字号</label>
              <NumInput
                value={fontSizeDraft} min={8} max={200}
                onCommit={(v) => { setFontSizeDraft(v); applyStyles({ fontSize: `${v}px` }, '修改字号'); }}
                suffix="px" width={64}
              />
              <div className="seg">
                {WEIGHTS.map((w) => (
                  <button
                    key={w} type="button"
                    className={primary.styles.fontWeight === w ? 'on' : ''}
                    title={`字重 ${w}`}
                    onClick={() => applyStyles({ fontWeight: String(w) }, '修改字重')}
                  >
                    {w >= 700 ? 'B' : w >= 500 ? 'M' : 'R'}
                  </button>
                ))}
              </div>
            </div>
            <div className="prop-row">
              <label>颜色</label>
              <ColorField
                value={colorLocal}
                onLocal={setColorLocal}
                onCommit={(hex) => applyStyles({ color: hex }, '修改文字颜色')}
              />
            </div>
            <div className="prop-row">
              <label>对齐</label>
              <div className="seg">
                {[['left', 'alignLeft'], ['center', 'alignCenter'], ['right', 'alignRight'], ['justify', 'alignLeft']].map(([al, icon]) => (
                  <button
                    key={al} type="button"
                    className={primary.styles.textAlign === al ? 'on' : ''}
                    title={`文本${al === 'left' ? '左对齐' : al === 'center' ? '居中' : al === 'right' ? '右对齐' : '两端对齐'}`}
                    onClick={() => applyStyles({ textAlign: al }, '修改文本对齐')}
                  >
                    <Icon name={icon} size={13} />
                  </button>
                ))}
              </div>
              <label className="inline-lbl">行高</label>
              <NumInput
                value={Number(lineHeightDraft)} step={0.1} min={0.8} max={3} width={48}
                onCommit={(v) => { setLineHeightDraft(String(v)); applyStyles({ lineHeight: String(v) }, '修改行高'); }}
              />
            </div>
          </div>

          <div className="insp-section">
            <div className="insp-head"><span className="insp-title"><Icon name="palette" size={13} /> 外观与层级</span></div>
            <div className="prop-row">
              <label>背景</label>
              <ColorField
                value={bgLocal} allowEmpty
                onLocal={setBgLocal}
                onCommit={(hex) => applyStyles({ backgroundColor: hex || 'transparent' }, hex ? '修改背景色' : '清除背景色')}
              />
            </div>
            <div className="prop-row">
              <label>圆角</label>
              <NumInput
                value={radiusDraft} min={0} max={200}
                onCommit={(v) => { setRadiusDraft(v); applyStyles({ borderRadius: `${v}px` }, '修改圆角'); }}
                suffix="px" width={62}
              />
              <label className="inline-lbl">不透明</label>
              <NumInput
                value={Math.round(opacityDraft * 100)} min={0} max={100}
                onCommit={(v) => { setOpacityDraft(v / 100); applyStyles({ opacity: String(v / 100) }, '修改不透明度'); }}
                suffix="%" width={52}
              />
            </div>
            <div className="layer-row">
              <button type="button" className="mini-btn" onClick={() => changeZ(1)} title="上移一层"><Icon name="arrowUp" size={12} /> 上移</button>
              <button type="button" className="mini-btn" onClick={() => changeZ(-1)} title="下移一层"><Icon name="arrowDown" size={12} /> 下移</button>
              <button type="button" className="mini-btn" onClick={() => changeZ(0, 'top')} title="置顶"><Icon name="chevronUp" size={12} /> 置顶</button>
              <button type="button" className="mini-btn" onClick={() => changeZ(0, 'bottom')} title="置底"><Icon name="chevronDown" size={12} /> 置底</button>
            </div>
          </div>
        </>
      ) : null}

      {/* ———————— 页面设置 ———————— */}
      <div className="insp-section">
        <div className="insp-head">
          <span className="insp-title"><Icon name="fileText" size={13} /> 页面设置</span>
          <span className="tag-chip soft">{kindName}</span>
        </div>
        <label className="field-label">页面标题 <em>用于缩略图与页面目录</em></label>
        <input
          type="text"
          className="text-input"
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={() => {
            const t = titleDraft.trim().slice(0, 60);
            if (t && t !== slide.title) onUpdateSlideFields?.({ title: t }, '修改页面标题');
            else if (!t) setTitleDraft(slide.title || '');
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          placeholder="页面标题"
        />

        <label className="field-label">演讲备注 <em>演示时按 N 查看</em></label>
        <textarea
          className="text-area"
          rows={4}
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          onBlur={() => {
            if (notesDraft !== (slide.notes || '')) onUpdateSlideFields?.({ notes: notesDraft }, '修改演讲备注');
          }}
          placeholder="写下这一页要讲的内容、停顿与提醒……"
        />

        <div className="prop-row two">
          <div>
            <label className="field-label">页面切换</label>
            <select
              className="select-input"
              value={transition.type || 'fade'}
              onChange={(e) => onUpdateSlideFields?.({ transition: { ...transition, type: e.target.value } }, '修改页面切换')}
            >
              {TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label">时长</label>
            <NumInput
              value={transition.duration || 450} min={200} max={2000} step={50}
              onCommit={(v) => onUpdateSlideFields?.({ transition: { ...transition, duration: v } }, '修改切换时长')}
              suffix="ms" width={70}
            />
          </div>
        </div>
      </div>

      {/* ———————— 插入元素 ———————— */}
      <div className="insp-section">
        <div className="insp-head">
          <span className="insp-title"><Icon name="plus" size={13} /> 插入元素</span>
          <span className="muted sm">自由定位，可拖动</span>
        </div>
        <div className="insert-grid">
          <button type="button" className="insert-btn" onClick={() => onInsertElement?.('title')}><Icon name="type" size={14} /> 标题</button>
          <button type="button" className="insert-btn" onClick={() => onInsertElement?.('text')}><Icon name="fileText" size={14} /> 文本框</button>
          <button type="button" className="insert-btn" onClick={() => onInsertElement?.('box')}><Icon name="square" size={14} /> 矩形</button>
          <button type="button" className="insert-btn" onClick={() => onInsertElement?.('circle')}><Icon name="circle" size={14} /> 圆形</button>
          <button type="button" className="insert-btn" onClick={() => onInsertElement?.('line')}><Icon name="minus" size={14} /> 分隔线</button>
          <button type="button" className="insert-btn" onClick={() => imgInputRef.current?.click()}><Icon name="image" size={14} /> 图片</button>
          <input ref={imgInputRef} type="file" accept="image/*" hidden onChange={handleImagePick} />
        </div>
        {selectedPids.length > 0 && (
          <p className="panel-tip sm">提示：插入的新元素会出现在第 {(Math.floor(slide.html.length / 97) % 5) + 1} 层，可拖动到合适位置。</p>
        )}
      </div>
    </div>
  );
}