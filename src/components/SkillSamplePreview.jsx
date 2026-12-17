import React, { useEffect, useMemo, useRef, useState } from 'react';
import { mountSlide } from '../slideDom.js';
import { resolveTheme } from '../themes.js';
import { makeSlide } from '../templates.js';

/** 根据 Skill 的 styleProfile 生成 16:9 样例预览的解析主题 */
export function resolveSkillTheme(skill, baseTheme = null) {
  const styleProfile = skill?.styleProfile || {};
  const themeId = styleProfile.themeId || baseTheme?.id || 'swiss';
  const overrides = { ...(baseTheme?.overrides || {}), ...(styleProfile.overrides || {}) };
  try {
    return resolveTheme({ theme: { id: themeId, overrides } });
  } catch {
    return resolveTheme({ theme: { id: 'swiss', overrides } });
  }
}

export function skillSampleSlide(skill) {
  const s = skill?.sample;
  if (s && s.kind && s.content && typeof s.content === 'object') {
    try {
      return makeSlide({ kind: s.kind, content: s.content, index: 0, total: 1, meta: { brand: 'POWER HTML', issue: 'SAMPLE' }, withAnimations: false }).html;
    } catch { /* fallthrough */ }
  }
  const fallback = {
    kind: 'statement',
    content: {
      kicker: 'SKILL SAMPLE · 效果样例',
      quote: skill?.purpose || skill?.name || '风格样例',
      summary: skill?.description || '这个 Skill 会定义演示的主题、字体气质与版式节奏。',
      tags: (skill?.tags || []).slice(0, 3),
    },
  };
  try {
    return makeSlide({ kind: fallback.kind, content: fallback.content, index: 0, total: 1, meta: { brand: 'POWER HTML', issue: 'SAMPLE' }, withAnimations: false }).html;
  } catch {
    return '';
  }
}

/** 16:9 缩略样例预览（参考模板库 TemplatePreview 的缩放挂载方式） */
export default function SkillSamplePreview({ skill, overrideTheme = null, className = '', onClick = null, title = '' }) {
  const wrapRef = useRef(null);
  const hostRef = useRef(null);
  const [scale, setScale] = useState(0.2);
  const html = useMemo(() => skillSampleSlide(skill), [skill]);
  const theme = useMemo(() => overrideTheme || resolveSkillTheme(skill), [skill, overrideTheme]);
  const themeKey = useMemo(() => JSON.stringify([theme.id, theme.palette, theme.fonts, theme.radius, theme.density]), [theme]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const measure = () => setScale((wrap.clientWidth || 240) / 1280);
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
    <div
      className={`skill-sample ${className} ${onClick ? 'clickable' : ''}`}
      ref={wrapRef}
      onClick={onClick || undefined}
      title={title || '效果样例预览：套用该 Skill 的风格与版式生成的一页 16:9 幻灯片'}
    >
      <div className="skill-sample-host" ref={hostRef} style={{ transform: `scale(${scale})` }} />
    </div>
  );
}