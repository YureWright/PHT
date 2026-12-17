import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../icons.jsx';
import { EFFECTS, EFFECT_MAP, EASINGS, buildTimeline, categoryLabel } from '../engine.js';
import { defaultAnimationsForSlide } from '../templates.js';
import { extractPids, extractPlainTextFromHtml, uid } from '../utils.js';

const TRIGGER_LABELS = { click: '单击时', with: '与上一同时', after: '上一之后' };
const CATEGORY_COLORS = { entrance: 'green', emphasis: 'orange', exit: 'red' };

function AnimNum({ value, onCommit, min, max, step = 50, suffix }) {
  const [v, setV] = useState(String(value));
  useEffect(() => { setV(String(value)); }, [value]);
  return (
    <span className="anim-num">
      <input
        type="number"
        value={v}
        step={step}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          let n = Number(v);
          if (!Number.isFinite(n)) { setV(String(value)); return; }
          n = Math.max(min ?? 0, Math.min(max ?? 99999, n));
          if (n !== value) onCommit(n); else setV(String(value));
        }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
      {suffix ? <em>{suffix}</em> : null}
    </span>
  );
}

export default function AnimationPanel({ slide, onUpdateAnimations, onPreviewAnimation, onSelectTarget }) {
  const animations = slide?.animations || [];
  const pids = useMemo(() => extractPids(slide?.html || ''), [slide?.html]);
  const pidLabels = useMemo(() => {
    const map = {};
    try {
      const tpl = document.createElement('template');
      tpl.innerHTML = slide?.html || '';
      tpl.content.querySelectorAll('[data-pid]').forEach((el) => {
        const pid = el.getAttribute('data-pid');
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        map[pid] = `${el.tagName.toLowerCase()}${txt ? ` · ${txt.slice(0, 22)}` : ''}`;
      });
    } catch { /* ignore */ }
    return map;
  }, [slide?.html]);
  const timeline = useMemo(() => buildTimeline(animations), [animations]);
  const [expanded, setExpanded] = useState('');
  const plain = useMemo(() => extractPlainTextFromHtml(slide?.html || '').slice(0, 30), [slide?.html]);

  useEffect(() => { setExpanded(''); }, [slide?.id]);

  const commit = (next, label) => {
    onUpdateAnimations?.(next.map((a, i) => ({ ...a, order: i })), label || '调整元素动画');
  };

  const updateOne = (id, patch, label) => {
    commit(animations.map((a) => (a.id === id ? { ...a, ...patch } : a)), label);
  };

  const move = (idx, dir) => {
    const j = idx + dir;
    if (j < 0 || j >= animations.length) return;
    const next = [...animations];
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next, '调整动画顺序');
  };

  const remove = (id) => commit(animations.filter((a) => a.id !== id), '删除动画');

  const addOne = () => {
    if (!pids.length) return;
    const used = new Set(animations.map((a) => a.target));
    const target = pids.find((p) => !used.has(p)) || pids[0];
    const item = {
      id: uid('anim'), target, effect: 'fadeUp',
      trigger: animations.length === 0 ? 'click' : 'after',
      duration: 600, delay: 0, easing: 'easeOutCubic', order: animations.length,
    };
    commit([...animations, item], '添加元素动画');
    setExpanded(item.id);
  };

  const autoArrange = () => {
    const auto = defaultAnimationsForSlide(slide);
    if (!auto.length) return;
    commit(auto, '自动编排本页动画');
    setExpanded('');
  };

  const clearAll = () => {
    if (!animations.length) return;
    commit([], '清空本页动画');
  };

  return (
    <div className="anim-panel">
      <div className="anim-top">
        <div className="anim-summary">
          <div className="anim-count"><strong>{animations.length}</strong><span>个动画</span></div>
          <div className="anim-groups">
            {timeline.length > 0 ? (
              timeline.map((g, i) => (
                <span key={i} className="group-chip" title={`第 ${i + 1} 次点击触发`}>
                  {i + 1}
                  <em>{g.filter((a) => a.trigger === 'click').length ? 'click' : 'auto'}</em>
                </span>
              ))
            ) : <span className="muted sm">尚未编排动画</span>}
          </div>
        </div>
        <div className="anim-top-actions">
          <button type="button" className="mini-btn" onClick={autoArrange} title="根据版式结构自动生成一套动画">
            <Icon name="wand" size={13} /> 自动编排
          </button>
          <button type="button" className="mini-btn accent" onClick={addOne} disabled={!pids.length}>
            <Icon name="plus" size={13} /> 添加动画
          </button>
        </div>
      </div>

      {animations.length === 0 ? (
        <div className="anim-empty">
          <div className="anim-empty-ico"><Icon name="zap" size={26} /></div>
          <h4>让这一页动起来</h4>
          <p>为标题、卡片、数字或任意带 <code>data-pid</code> 的元素添加入场、强调与退出动画。演示时每一次点击播放一组，和 PPT 一样。</p>
          <div className="anim-empty-actions">
            <button type="button" className="tool-btn primary" onClick={autoArrange}><Icon name="wand" size={14} /> 一键自动编排</button>
            <button type="button" className="tool-btn" onClick={addOne}><Icon name="plus" size={14} /> 手动添加</button>
          </div>
          <p className="panel-tip sm">当前页面共有 {pids.length} 个可动画目标（data-pid）。</p>
        </div>
      ) : (
        <>
          <div className="anim-list">
            {animations.map((a, idx) => {
              const meta = EFFECT_MAP[a.effect] || EFFECTS[0];
              const cat = meta.category || 'entrance';
              const open = expanded === a.id;
              return (
                <div key={a.id} className={`anim-card ${open ? 'open' : ''}`}>
                  <div className="anim-card-head">
                    <div className="anim-order">{idx + 1}</div>
                    <button
                      type="button"
                      className="anim-main"
                      onClick={() => setExpanded(open ? '' : a.id)}
                      title="点击展开详细设置"
                    >
                      <span className="anim-target">{pidLabels[a.target] ? a.target : `${a.target}（已丢失）`}</span>
                      <span className={`anim-effect cat-${cat}`}>
                        {meta.label}
                        <em>{categoryLabel(cat)}</em>
                      </span>
                    </button>
                    <div className="anim-card-actions">
                      <button type="button" className="icon-btn xs" disabled={idx === 0} onClick={() => move(idx, -1)} title="上移"><Icon name="chevronUp" size={13} /></button>
                      <button type="button" className="icon-btn xs" disabled={idx === animations.length - 1} onClick={() => move(idx, 1)} title="下移"><Icon name="chevronDown" size={13} /></button>
                      <button type="button" className="icon-btn xs danger" onClick={() => remove(a.id)} title="删除动画"><Icon name="trash" size={12} /></button>
                    </div>
                  </div>
                  <div className="anim-card-meta">
                    <span className={`trig trig-${a.trigger}`}>{TRIGGER_LABELS[a.trigger] || '上一之后'}</span>
                    <span>{a.duration}ms</span>
                    {a.delay ? <span>延迟 {a.delay}ms</span> : null}
                    <span>{a.easing || 'easeOutCubic'}</span>
                  </div>
                  {open && (
                    <div className="anim-card-body">
                      <div className="anim-field">
                        <label>目标元素</label>
                        <select value={a.target} onChange={(e) => { updateOne(a.id, { target: e.target.value }, '更换动画目标'); onSelectTarget?.(e.target.value); }}>
                          {!pids.includes(a.target) && <option value={a.target}>{a.target}（已丢失）</option>}
                          {pids.map((p) => <option key={p} value={p}>{p} — {pidLabels[p] || '元素'}</option>)}
                        </select>
                      </div>
                      <div className="anim-field two">
                        <div>
                          <label>效果</label>
                          <select value={a.effect} onChange={(e) => {
                            const m = EFFECT_MAP[e.target.value];
                            updateOne(a.id, { effect: m.id, duration: m.duration || a.duration }, '更换动画效果');
                          }}>
                            {['entrance', 'emphasis', 'exit'].map((catKey) => (
                              <optgroup key={catKey} label={categoryLabel(catKey)}>
                                {EFFECTS.filter((e) => e.category === catKey).map((e) => (
                                  <option key={e.id} value={e.id}>{e.label}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label>触发方式</label>
                          <select value={a.trigger} onChange={(e) => updateOne(a.id, { trigger: e.target.value }, '修改动画触发方式')}>
                            <option value="click">单击时</option>
                            <option value="with">与上一同时</option>
                            <option value="after">上一之后</option>
                          </select>
                        </div>
                      </div>
                      <div className="anim-field three">
                        <div>
                          <label>时长</label>
                          <AnimNum value={a.duration} min={100} max={5000} step={50} suffix="ms" onCommit={(v) => updateOne(a.id, { duration: v }, '修改动画时长')} />
                        </div>
                        <div>
                          <label>延迟</label>
                          <AnimNum value={a.delay || 0} min={0} max={5000} step={50} suffix="ms" onCommit={(v) => updateOne(a.id, { delay: v }, '修改动画延迟')} />
                        </div>
                        <div>
                          <label>缓动</label>
                          <select value={a.easing || 'easeOutCubic'} onChange={(e) => updateOne(a.id, { easing: e.target.value }, '修改动画缓动')}>
                            {Object.keys(EASINGS).map((k) => <option key={k} value={k}>{k}</option>)}
                          </select>
                        </div>
                      </div>
                      <button type="button" className="link-btn" onClick={() => onSelectTarget?.(a.target)}>
                        <Icon name="target" size={12} /> 在画布上选中该元素
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="anim-bottom">
            <button type="button" className="tool-btn primary grow" onClick={() => onPreviewAnimation?.()} disabled={!animations.length}>
              <Icon name="play" size={14} /> 预览动画
            </button>
            <button type="button" className="tool-btn" onClick={clearAll}>
              <Icon name="rotateCcw" size={13} /> 清空
            </button>
          </div>
          <p className="panel-tip">
            动画顺序即列表顺序；每次「单击」会开启一个新点击组，组内的「与上一同时 / 上一之后」会一起播放。动画由纯 JS 时间轴驱动，演示与导出完全一致。
          </p>
        </>
      )}
      {!pids.length && (
        <p className="panel-tip warn">当前页面还没有可动画目标。请给元素添加 <code>data-pid</code>，或让 AI 重写该页。</p>
      )}
      <span className="sr-only">{plain}</span>
    </div>
  );
}