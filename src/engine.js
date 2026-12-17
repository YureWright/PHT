import { hexToRgba } from './themes.js';

export const EASINGS = {
  easeOutCubic: { label: '缓出 · 自然', fn: (t) => 1 - (1 - t) ** 3 },
  easeOutQuart: { label: '缓出 · 强', fn: (t) => 1 - (1 - t) ** 4 },
  easeOutExpo: { label: '缓出 · 电影感', fn: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)) },
  easeInOutCubic: { label: '缓入缓出', fn: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2) },
  easeOutBack: { label: '回弹', fn: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2 },
  easeInCubic: { label: '缓入', fn: (t) => t * t * t },
  linear: { label: '匀速', fn: (t) => t },
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const EFFECTS = [
  // 入场
  { id: 'fadeIn', label: '淡入', category: 'entrance', duration: 600, easing: 'easeOutCubic', hint: '柔和出现' },
  { id: 'fadeUp', label: '上浮淡入', category: 'entrance', duration: 700, easing: 'easeOutCubic', hint: '最常用的内容入场' },
  { id: 'fadeDown', label: '下落淡入', category: 'entrance', duration: 700, easing: 'easeOutCubic', hint: '从上方落入' },
  { id: 'slideLeft', label: '从右滑入', category: 'entrance', duration: 700, easing: 'easeOutQuart', hint: '自右向左进入' },
  { id: 'slideRight', label: '从左滑入', category: 'entrance', duration: 700, easing: 'easeOutQuart', hint: '自左向右进入' },
  { id: 'zoomIn', label: '放大进入', category: 'entrance', duration: 650, easing: 'easeOutCubic', hint: '由小变大聚焦' },
  { id: 'blurIn', label: '模糊聚焦', category: 'entrance', duration: 800, easing: 'easeOutCubic', hint: '从虚到实' },
  { id: 'flipIn', label: '3D 翻入', category: 'entrance', duration: 800, easing: 'easeOutCubic', hint: '带透视的翻转入场' },
  { id: 'rotateIn', label: '旋转进入', category: 'entrance', duration: 750, easing: 'easeOutBack', hint: '轻微旋转并放大' },
  { id: 'maskRight', label: '遮罩揭示', category: 'entrance', duration: 800, easing: 'easeOutQuart', hint: '从左到右展开' },
  { id: 'wipeUp', label: '向上擦除', category: 'entrance', duration: 750, easing: 'easeOutQuart', hint: '自下而上显现' },
  { id: 'typewriter', label: '打字机', category: 'entrance', duration: 900, easing: 'linear', hint: '逐格显现（适合标题 / 代码）' },
  { id: 'growUp', label: '向上生长', category: 'entrance', duration: 700, easing: 'easeOutCubic', hint: '从底部向上展开（适合柱状图 / 卡片）' },
  // 强调
  { id: 'pulse', label: '脉冲', category: 'emphasis', duration: 700, easing: 'easeInOutCubic', hint: '放大后回到原位' },
  { id: 'bounce', label: '弹跳', category: 'emphasis', duration: 800, easing: 'easeOutCubic', hint: '向上弹跳一下' },
  { id: 'shake', label: '抖动', category: 'emphasis', duration: 600, easing: 'linear', hint: '左右摆动提醒注意' },
  { id: 'spin', label: '旋转', category: 'emphasis', duration: 900, easing: 'easeOutCubic', hint: '完整旋转 360°' },
  { id: 'grow', label: '放大强调', category: 'emphasis', duration: 600, easing: 'easeOutCubic', hint: '最终保持放大状态' },
  { id: 'glow', label: '发光', category: 'emphasis', duration: 900, easing: 'easeInOutCubic', hint: '主题色光晕一闪' },
  { id: 'highlight', label: '荧光笔', category: 'emphasis', duration: 800, easing: 'easeOutCubic', hint: '文字底色从左刷到右' },
  { id: 'countUp', label: '数字滚动', category: 'emphasis', duration: 1200, easing: 'easeOutCubic', hint: '自动识别元素中的数字并从 0 滚动' },
  // 退场
  { id: 'fadeOut', label: '淡出', category: 'exit', duration: 500, easing: 'easeInOutCubic', hint: '柔和消失' },
  { id: 'flyLeft', label: '飞向左侧', category: 'exit', duration: 600, easing: 'easeInCubic', hint: '向左滑出并淡出' },
  { id: 'flyRight', label: '飞向右侧', category: 'exit', duration: 600, easing: 'easeInCubic', hint: '向右滑出并淡出' },
  { id: 'zoomOut', label: '缩小淡出', category: 'exit', duration: 550, easing: 'easeInOutCubic', hint: '缩小并消失' },
  { id: 'collapse', label: '收起', category: 'exit', duration: 550, easing: 'easeInOutCubic', hint: '向上收起并淡出' },
];

export const EFFECT_MAP = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));

export function effectMeta(id) {
  return EFFECT_MAP[id] || EFFECT_MAP.fadeUp;
}

export function categoryLabel(cat) {
  return cat === 'entrance' ? '入场' : cat === 'emphasis' ? '强调' : '退场';
}

function effectStyle(id, p, ctx = {}) {
  const accent = ctx.accent || '#FFB84D';
  switch (id) {
    case 'fadeIn':
      return { op: p };
    case 'fadeUp':
      return { op: p, tr: `translate3d(0, ${(1 - p) * 44}px, 0)` };
    case 'fadeDown':
      return { op: p, tr: `translate3d(0, ${-(1 - p) * 44}px, 0)` };
    case 'slideLeft':
      return { op: p, tr: `translate3d(${(1 - p) * 96}px, 0, 0)` };
    case 'slideRight':
      return { op: p, tr: `translate3d(${-(1 - p) * 96}px, 0, 0)` };
    case 'zoomIn':
      return { op: p, tr: `scale(${0.8 + 0.2 * p})` };
    case 'blurIn':
      return { op: p, fil: `blur(${(1 - p) * 14}px)` };
    case 'flipIn':
      return { op: p, tr: `perspective(1000px) rotateY(${(1 - p) * 72}deg)` };
    case 'rotateIn':
      return { op: p, tr: `rotate(${(1 - p) * -10}deg) scale(${0.9 + 0.1 * p})` };
    case 'maskRight':
      return { op: 1, clip: `inset(0 ${(1 - p) * 100}% 0 0)` };
    case 'wipeUp':
      return { op: 1, clip: `inset(${(1 - p) * 100}% 0 0 0)`, tr: `translate3d(0, ${(1 - p) * 18}px, 0)` };
    case 'typewriter': {
      const q = Math.round(p * 28) / 28;
      return { op: 1, clip: `inset(0 ${(1 - q) * 100}% 0 0)` };
    }
    case 'growUp':
      return { op: 1, tr: `scaleY(${0.04 + 0.96 * p})`, origin: 'center bottom' };
    case 'pulse':
      return { op: 1, tr: `scale(${1 + 0.075 * Math.sin(p * Math.PI)})` };
    case 'bounce':
      return { op: 1, tr: `translate3d(0, ${-Math.sin(p * Math.PI) * 30}px, 0)` };
    case 'shake':
      return { op: 1, tr: `translate3d(${Math.sin(p * Math.PI * 8) * 11 * (1 - p)}px, 0, 0)` };
    case 'spin':
      return { op: 1, tr: `rotate(${360 * p}deg)` };
    case 'grow':
      return { op: 1, tr: `scale(${1 + 0.14 * p})` };
    case 'glow': {
      const s = Math.sin(p * Math.PI);
      return { op: 1, fil: `drop-shadow(0 0 ${18 * s}px ${hexToRgba(accent, 0.65)}) brightness(${1 + 0.08 * s})` };
    }
    case 'highlight': {
      const w = Math.max(0.001, p) * 100;
      return {
        op: 1,
        extra: {
          backgroundImage: `linear-gradient(transparent 54%, ${hexToRgba(accent, 0.36)} 54%)`,
          backgroundSize: `${w}% 100%`,
          backgroundRepeat: 'no-repeat',
        },
      };
    }
    case 'countUp':
      return { op: 1 };
    case 'fadeOut':
      return { op: 1 - p };
    case 'flyLeft':
      return { op: 1 - p, tr: `translate3d(${-p * 110}px, 0, 0)` };
    case 'flyRight':
      return { op: 1 - p, tr: `translate3d(${p * 110}px, 0, 0)` };
    case 'zoomOut':
      return { op: 1 - p, tr: `scale(${1 - 0.18 * p})` };
    case 'collapse':
      return { op: 1 - p, tr: `translate3d(0, ${-p * 24}px, 0) scaleY(${1 - 0.2 * p})` };
    default:
      return { op: p, tr: `translate3d(0, ${(1 - p) * 36}px, 0)` };
  }
}

function parseNumericText(text) {
  const m = String(text).match(/-?\d[\d,]*(?:\.\d+)?/);
  if (!m) return null;
  const raw = m[0];
  const cleaned = raw.replace(/,/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  const decimals = cleaned.includes('.') ? cleaned.split('.')[1].length : 0;
  const hasComma = raw.includes(',');
  return { start: m.index, end: m.index + raw.length, raw, num, decimals, hasComma };
}

function formatCount(num, decimals, hasComma) {
  const fixed = num.toFixed(decimals);
  if (!hasComma) return fixed;
  const [a, b] = fixed.split('.');
  const withComma = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return b ? `${withComma}.${b}` : withComma;
}

export function buildTimeline(animations = []) {
  const sorted = [...animations].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const groups = [];
  let prevStart = 0;
  let prevEnd = 0;
  let prevGroup = -1;
  sorted.forEach((a, idx) => {
    const meta = effectMeta(a.effect);
    const dur = Math.max(40, Number(a.duration) || meta.duration || 600);
    const delay = Math.max(0, Number(a.delay) || 0);
    let groupIndex;
    let start;
    if (idx === 0 || a.trigger === 'click' || !['with', 'after'].includes(a.trigger)) {
      groups.push([]);
      groupIndex = groups.length - 1;
      start = delay;
    } else if (a.trigger === 'with') {
      groupIndex = prevGroup;
      start = prevStart + delay;
    } else {
      groupIndex = prevGroup;
      start = prevEnd + delay;
    }
    const item = { ...a, effect: meta.id, category: meta.category, duration: dur, delay, start, end: start + dur, groupIndex, seq: idx };
    groups[groupIndex].push(item);
    prevStart = start;
    prevEnd = start + dur;
    prevGroup = groupIndex;
  });
  return groups.map((g) => g.sort((a, b) => a.start - b.start));
}

const TRANSIENT_PROPS = ['opacity', 'transform', 'filter', 'clipPath', 'visibility', 'transformOrigin', 'backgroundImage', 'backgroundSize', 'backgroundRepeat'];

export class SlideAnimator {
  constructor(root, animations = [], options = {}) {
    this.root = root;
    this.animations = animations || [];
    this.accent = options.accent || '#FFB84D';
    this.groups = buildTimeline(this.animations);
    this.base = new Map();
    this.byTarget = new Map();
    this.raf = 0;
    this.runId = 0;
    this.state = { armed: false, playedGroups: 0, activeGroup: -1, t: 0 };
    this._capture();
    this._buildTargets();
    this.reset();
  }

  _capture() {
    const els = this.root.querySelectorAll('[data-pid]');
    els.forEach((el) => {
      const cs = window.getComputedStyle(el);
      const baseOpacity = Number.parseFloat(cs.opacity);
      this.base.set(el, {
        inline: Object.fromEntries(TRANSIENT_PROPS.map((p) => [p, el.style[p] || ''])),
        opacity: Number.isFinite(baseOpacity) ? baseOpacity : 1,
        transform: el.style.transform || '',
        filter: el.style.filter || '',
        clipPath: el.style.clipPath || '',
        visibility: el.style.visibility || '',
        transformOrigin: el.style.transformOrigin || '',
        backgroundImage: el.style.backgroundImage || '',
        backgroundSize: el.style.backgroundSize || '',
        backgroundRepeat: el.style.backgroundRepeat || '',
        text: el.textContent,
      });
    });
  }

  _buildTargets() {
    this.byTarget.clear();
    for (const group of this.groups) {
      for (const item of group) {
        if (!this.byTarget.has(item.target)) this.byTarget.set(item.target, []);
        this.byTarget.get(item.target).push(item);
      }
    }
  }

  _el(target) {
    try {
      return this.root.querySelector(`[data-pid="${String(target).replace(/"/g, '\\"')}"]`);
    } catch {
      return null;
    }
  }

  _restore(el, b) {
    el.style.opacity = b.inline.opacity;
    el.style.transform = b.inline.transform;
    el.style.filter = b.inline.filter;
    el.style.clipPath = b.inline.clipPath;
    el.style.visibility = b.inline.visibility;
    el.style.transformOrigin = b.inline.transformOrigin;
    el.style.backgroundImage = b.inline.backgroundImage;
    el.style.backgroundSize = b.inline.backgroundSize;
    el.style.backgroundRepeat = b.inline.backgroundRepeat;
    if (el.textContent !== b.text) el.textContent = b.text;
  }

  _restoreAll() {
    for (const [el, b] of this.base.entries()) this._restore(el, b);
  }

  cancel() {
    this.runId += 1;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** 编辑器静默态：全部恢复为原始可见状态，不隐藏任何入场元素 */
  reset() {
    this.cancel();
    this.state = { armed: false, playedGroups: 0, activeGroup: -1, t: 0 };
    this._restoreAll();
  }

  /** 演示 / 预览开始前：进入武装态，尚未播放的入场元素隐藏 */
  begin() {
    this.cancel();
    this.state = { armed: true, playedGroups: 0, activeGroup: -1, t: 0 };
    this._render();
  }

  get groupCount() {
    return this.groups.length;
  }

  get hasPending() {
    return Boolean(this.state.armed && (this.state.activeGroup >= 0 || this.state.playedGroups < this.groups.length));
  }

  _render() {
    const { armed, playedGroups, activeGroup, t } = this.state;
    if (!armed) {
      this._restoreAll();
      return;
    }
    for (const [el, b] of this.base.entries()) this._restore(el, b);
    for (const [target, anims] of this.byTarget.entries()) {
      const el = this._el(target);
      const b = this.base.get(el);
      if (!el || !b) continue;
      const first = anims[0];
      const firstIsEntrance = first && first.category === 'entrance';
      let hiddenByPending = false;
      let opFactor = 1;
      const transforms = [];
      const filters = [];
      let clip = null;
      let extra = null;
      let origin = null;
      let textOverride = null;

      for (const anim of anims) {
        let p = null;
        if (anim.groupIndex < playedGroups) p = 1;
        else if (anim.groupIndex === activeGroup) {
          const lt = t - anim.start;
          if (lt >= anim.duration) p = 1;
          else if (lt > 0) p = clamp01(lt / anim.duration);
          else if (anim.seq === first.seq && anim.category === 'entrance') hiddenByPending = true;
        } else if (anim.seq === first.seq && anim.category === 'entrance') {
          hiddenByPending = true;
        }
        if (p === null) continue;
        // countUp 在起点也应用（p=0 时显示 0）
        if (anim.effect === 'countUp') {
          const parsed = parseNumericText(b.text);
          if (parsed) {
            const val = parsed.num * p;
            const formatted = formatCount(val, parsed.decimals, parsed.hasComma);
            textOverride = b.text.slice(0, parsed.start) + formatted + b.text.slice(parsed.end);
          } else {
            const st = effectStyle('fadeUp', p, { accent: this.accent });
            opFactor *= st.op;
            if (st.tr) transforms.push(st.tr);
          }
          if (p < 1) continue;
        }
        const ease = (EASINGS[anim.easing] || EASINGS.easeOutCubic).fn(clamp01(p));
        const st = effectStyle(anim.effect, ease, { accent: this.accent });
        if (typeof st.op === 'number') opFactor *= st.op;
        if (st.tr) transforms.push(st.tr);
        if (st.fil) filters.push(st.fil);
        if (st.clip !== undefined) clip = st.clip;
        if (st.extra) extra = st.extra;
        if (st.origin) origin = st.origin;
      }

      if (hiddenByPending) {
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        continue;
      }
      el.style.opacity = String(b.opacity * clamp01(opFactor));
      el.style.visibility = '';
      el.style.transform = [b.transform, ...transforms].filter(Boolean).join(' ');
      el.style.filter = [b.filter, ...filters].filter(Boolean).join(' ');
      el.style.clipPath = clip !== null ? clip : b.clipPath;
      if (origin) el.style.transformOrigin = origin;
      if (extra) {
        if (extra.backgroundImage !== undefined) el.style.backgroundImage = extra.backgroundImage;
        if (extra.backgroundSize !== undefined) el.style.backgroundSize = extra.backgroundSize;
        if (extra.backgroundRepeat !== undefined) el.style.backgroundRepeat = extra.backgroundRepeat;
      }
      if (textOverride !== null) el.textContent = textOverride;
    }
  }

  _groupDuration(group) {
    return group.reduce((m, a) => Math.max(m, a.end), 0);
  }

  /** 播放某一组动画（通常由一次点击触发） */
  playGroup(index, { onDone, speed = 1 } = {}) {
    if (index < 0 || index >= this.groups.length) {
      onDone?.();
      return;
    }
    this.cancel();
    if (!this.state.armed) {
      this.state.armed = true;
      this.state.playedGroups = Math.min(this.state.playedGroups, index);
    }
    this.state.playedGroups = Math.min(this.state.playedGroups, index);
    this.state.activeGroup = index;
    this.state.t = 0;
    const group = this.groups[index];
    const total = Math.max(1, this._groupDuration(group));
    const myRun = this.runId;
    const t0 = performance.now();
    const tick = (now) => {
      if (myRun !== this.runId) return;
      const elapsed = (now - t0) * speed;
      this.state.t = Math.min(total, elapsed);
      this._render();
      if (elapsed >= total) {
        this.raf = 0;
        this.state.playedGroups = Math.max(this.state.playedGroups, index + 1);
        this.state.activeGroup = -1;
        this.state.t = 0;
        this._render();
        onDone?.();
        return;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** 立即完成当前正在播放的组（用户连按下一步时可跳过等待） */
  finishActive() {
    if (this.state.activeGroup < 0) return false;
    const idx = this.state.activeGroup;
    this.cancel();
    this.state.playedGroups = Math.max(this.state.playedGroups, idx + 1);
    this.state.activeGroup = -1;
    this.state.t = 0;
    this._render();
    return true;
  }

  /** 自动连续播放全部动画组（编辑器预览用） */
  playAll({ onDone, speed = 1, gap = 160 } = {}) {
    this.begin();
    if (!this.groups.length) {
      onDone?.();
      return;
    }
    const runSeq = () => {
      let i = this.state.playedGroups;
      const next = () => {
        if (i >= this.groups.length) {
          onDone?.();
          return;
        }
        const cur = i;
        i += 1;
        this.playGroup(cur, {
          speed,
          onDone: () => {
            if (i >= this.groups.length) onDone?.();
            else setTimeout(() => this.state.armed && next(), gap);
          },
        });
      };
      next();
    };
    runSeq();
  }

  goToStep(n) {
    this.cancel();
    this.state.armed = true;
    this.state.activeGroup = -1;
    this.state.t = 0;
    this.state.playedGroups = Math.max(0, Math.min(this.groups.length, n));
    this._render();
  }

  skipAll() {
    this.cancel();
    this.state.armed = true;
    this.state.playedGroups = this.groups.length;
    this.state.activeGroup = -1;
    this.state.t = 0;
    this._render();
  }

  destroy() {
    this.reset();
  }
}