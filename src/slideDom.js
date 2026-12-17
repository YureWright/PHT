import { buildThemeCss } from './themes.js';
import { sanitizeSlideHtml, uid } from './utils.js';

const INLINE_TAGS = new Set(['SPAN', 'STRONG', 'EM', 'B', 'I', 'U', 'S', 'CODE', 'MARK', 'SMALL', 'SUP', 'SUB', 'BR', 'A', 'WBR', 'TIME', 'ABBR', 'Q', 'CITE']);
const SKIP_TAGS = new Set(['STYLE', 'SCRIPT', 'LINK', 'META', 'TITLE', 'NOSCRIPT', 'TEMPLATE', 'SOURCE', 'TRACK']);
const MEDIA_TAGS = new Set(['IMG', 'SVG', 'VIDEO', 'CANVAS', 'HR', 'IFRAME', 'AUDIO']);

export function scopeCss(css) {
  return String(css || '').replace(/(^|[\s,{}>+~])(?::root|html|body)(?=$|[\s,.#:[{>+~])/gm, '$1.phtml-stage');
}

function hasBlockChild(el) {
  for (const child of el.children) {
    if (SKIP_TAGS.has(child.tagName)) continue;
    if (!INLINE_TAGS.has(child.tagName)) return true;
  }
  return false;
}

function maxAutoIndex(html) {
  let max = 0;
  const re = /data-pid=["']auto-(\d+)["']/g;
  let m;
  while ((m = re.exec(html))) max = Math.max(max, Number(m[1]) || 0);
  return max;
}

function findSlideRoot(container) {
  if (!container) return null;
  return container.querySelector('.phtml-import-root')
    || container.querySelector('.slide')
    || [...container.children].find((c) => !SKIP_TAGS.has(c.tagName))
    || null;
}

/** 为缺少 data-pid 的可编辑叶子元素自动补全 id；已有 data-pid 的容器内部不再重复补 */
export function ensureSlidePids(html, options = {}) {
  const clean = sanitizeSlideHtml(html);
  if (!clean) return { html: clean, changed: false };
  const tpl = document.createElement('template');
  tpl.innerHTML = clean;
  const root = findSlideRoot(tpl.content) || tpl.content;
  if (!root) return { html: clean, changed: false };
  let counter = maxAutoIndex(clean);
  let changed = false;
  const used = new Set();
  tpl.content.querySelectorAll('[data-pid]').forEach((el) => used.add(el.getAttribute('data-pid')));

  const nextId = () => {
    counter += 1;
    let id = `auto-${counter}`;
    while (used.has(id)) {
      counter += 1;
      id = `auto-${counter}`;
    }
    used.add(id);
    return id;
  };

  const walk = (el) => {
    if (!el || el.nodeType !== 1) return;
    if (SKIP_TAGS.has(el.tagName)) return;
    if (el.hasAttribute('data-pid')) return; // 已有显式目标，内部文本通过双击下钻编辑
    const tag = el.tagName;
    const isMedia = MEDIA_TAGS.has(tag);
    const text = (el.textContent || '').trim();
    const candidate = isMedia || (!hasBlockChild(el) && text.length > 0);
    if (candidate) {
      el.setAttribute('data-pid', nextId());
      changed = true;
      // 叶子文本元素内部不再继续标注
      return;
    }
    for (const child of [...el.children]) walk(child);
  };

  if (root.nodeType === 1) {
    const children = [...root.children].filter((c) => !SKIP_TAGS.has(c.tagName));
    for (const child of children) walk(child);
    // 根节点下没有可识别内容时，至少让根节点本身可选
    if (!tpl.content.querySelector('[data-pid]') && children.length) {
      root.setAttribute('data-pid', nextId());
      changed = true;
    }
  }
  return { html: changed ? tpl.innerHTML.trim() : clean, changed };
}

export function mountSlide(host, slide, theme, options = {}) {
  const annotate = options.annotate !== false;
  const rawHtml = slide?.html || '';
  const ensured = annotate ? ensureSlidePids(rawHtml) : { html: sanitizeSlideHtml(rawHtml), changed: false };
  const clean = ensured.html || '';
  const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const isRaw = Boolean(slide?.raw);
  const themeCss = buildThemeCss(theme, { raw: isRaw });
  const placeholder = '<div class="slide" style="align-items:center;justify-content:center;color:var(--muted);font-family:var(--font-body);"><div style="text-align:center"><div class="ph-kicker" style="justify-content:center">EMPTY SLIDE</div><div class="ph-title md" style="margin-top:18px">空白页面</div><p class="ph-sub" style="margin:16px auto 0">在右侧编写 HTML，或让 AI 为你创作这一页。</p></div></div>';
  shadow.innerHTML = [
    `<style data-phtml-base="1">${themeCss}</style>`,
    `<div class="phtml-stage" data-theme="${isRaw ? 'raw' : theme.id}" data-density="${theme.density || 'normal'}" data-phtml-stage="1">`,
    clean || placeholder,
    '</div>',
  ].join('');
  // 把内联 <style> 中的 html/body/:root 映射到舞台（导入页的 CSS 已提前隔离并标记 data-phtml-scoped，跳过二次处理）
  const slideStyles = shadow.querySelectorAll('.phtml-stage style');
  slideStyles.forEach((s) => {
    if (s.hasAttribute('data-phtml-scoped')) return;
    const txt = s.textContent || '';
    if (/(^|[\s,{}>+~])(?::root|html|body)(?=$|[\s,.#:[{>+~])/m.test(txt)) s.textContent = scopeCss(txt);
  });
  const stage = shadow.querySelector('.phtml-stage');
  return { shadow, stage, annotatedHtml: ensured.html, changed: ensured.changed };
}

export function serializeShadowHtml(shadow) {
  const stage = shadow?.querySelector('.phtml-stage');
  if (!stage) return '';
  const clone = stage.cloneNode(true);
  return clone.innerHTML.trim();
}

export function rgbToHex(rgb) {
  const s = String(rgb || '').trim();
  if (!s) return '#000000';
  if (s.startsWith('#')) return s;
  const m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (!m) return '#000000';
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, '0');
  return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`.toUpperCase();
}

export function findPidEl(shadow, pid) {
  if (!shadow || !pid) return null;
  try {
    return shadow.querySelector(`[data-pid="${String(pid).replace(/"/g, '\\"')}"]`);
  } catch {
    return null;
  }
}

export function getClickPid(shadow, target) {
  if (!shadow || !target) return '';
  let node = target;
  if (node && node.nodeType === 3) node = node.parentElement;
  const stage = shadow.querySelector('.phtml-stage');
  while (node && node !== stage && node.nodeType === 1) {
    if (node.hasAttribute && node.hasAttribute('data-pid')) return node.getAttribute('data-pid');
    if (node.classList && node.classList.contains('phtml-stage')) break;
    node = node.parentElement;
  }
  return '';
}

/** 双击时取最深层可编辑元素（没有 data-pid 就现场补一个），返回是否成功与新 HTML */
export function ensureDeepPid(shadow, eventTarget) {
  const stage = shadow.querySelector('.phtml-stage');
  let node = eventTarget?.nodeType === 3 ? eventTarget.parentElement : eventTarget;
  const original = node;
  while (node && node !== stage && node.nodeType === 1) {
    if (node.hasAttribute('data-pid')) return { pid: node.getAttribute('data-pid'), html: null, el: node };
    node = node.parentElement;
  }
  // 没有 data-pid 的元素：向上找到 stage 前最接近点击目标的、有文本或媒体的块
  node = original;
  while (node && node !== stage && node.nodeType === 1) {
    const tag = node.tagName;
    const isMedia = MEDIA_TAGS.has(tag);
    const hasText = (node.textContent || '').trim().length > 0;
    if ((isMedia || hasText) && !SKIP_TAGS.has(tag)) {
      const pid = `el-${uid('p').replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 28);
      node.setAttribute('data-pid', pid);
      return { pid, html: serializeShadowHtml(shadow), el: node };
    }
    node = node.parentElement;
  }
  return { pid: '', html: null, el: null };
}

export function getElementInfo(shadow, pid) {
  const el = findPidEl(shadow, pid);
  const stage = shadow?.querySelector('.phtml-stage');
  if (!el || !stage) return null;
  const stageRect = stage.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const scale = stageRect.width / 1280 || 1;
  const cs = window.getComputedStyle(el);
  const isTextEditable = !hasBlockChild(el) && !MEDIA_TAGS.has(el.tagName);
  const inlineLeft = el.style.left;
  const inlineTop = el.style.top;
  const inlineW = el.style.width;
  const inlineH = el.style.height;
  const isAbsolute = cs.position === 'absolute' || cs.position === 'fixed';
  return {
    pid,
    tag: el.tagName.toLowerCase(),
    text: el.innerText ?? el.textContent ?? '',
    html: el.outerHTML.slice(0, 4000),
    rect: {
      x: (rect.left - stageRect.left) / scale,
      y: (rect.top - stageRect.top) / scale,
      w: rect.width / scale,
      h: rect.height / scale,
    },
    isAbsolute,
    inline: { left: inlineLeft, top: inlineTop, width: inlineW, height: inlineH },
    isTextEditable,
    styles: {
      color: rgbToHex(cs.color),
      backgroundColor: cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? '' : rgbToHex(cs.backgroundColor),
      fontSize: Math.round(Number.parseFloat(cs.fontSize) || 16),
      fontWeight: Number(cs.fontWeight) || 400,
      fontFamily: cs.fontFamily,
      textAlign: cs.textAlign,
      lineHeight: cs.lineHeight,
      letterSpacing: cs.letterSpacing,
      borderRadius: Math.round(Number.parseFloat(cs.borderRadius) || 0),
      opacity: Number.parseFloat(cs.opacity) || 1,
      padding: cs.padding,
      position: cs.position,
      zIndex: cs.zIndex,
    },
  };
}

export function getSelectedInfoList(shadow, pids = []) {
  return pids.map((pid) => getElementInfo(shadow, pid)).filter(Boolean);
}

export function patchSlideHtml(html, pid, patch = {}) {
  const tpl = document.createElement('template');
  tpl.innerHTML = sanitizeSlideHtml(html);
  let el = null;
  tpl.content.querySelectorAll('[data-pid]').forEach((node) => {
    if (node.getAttribute('data-pid') === pid) el = node;
  });
  if (!el) return { html: tpl.innerHTML.trim(), changed: false };
  if (patch.text !== undefined) el.textContent = String(patch.text ?? '');
  if (patch.styles && typeof patch.styles === 'object') {
    for (const [k, v] of Object.entries(patch.styles)) {
      if (v === null || v === undefined) continue;
      try {
        el.style[k] = v;
      } catch {
        /* ignore invalid style */
      }
    }
  }
  if (patch.attrs && typeof patch.attrs === 'object') {
    for (const [k, v] of Object.entries(patch.attrs)) {
      if (v === null) el.removeAttribute(k);
      else el.setAttribute(k, String(v));
    }
  }
  return { html: tpl.innerHTML.trim(), changed: true };
}

export function deletePidFromHtml(html, pid) {
  const tpl = document.createElement('template');
  tpl.innerHTML = sanitizeSlideHtml(html);
  let el = null;
  tpl.content.querySelectorAll('[data-pid]').forEach((node) => {
    if (node.getAttribute('data-pid') === pid) el = node;
  });
  if (!el) return { html: tpl.innerHTML.trim(), changed: false };
  el.remove();
  return { html: tpl.innerHTML.trim(), changed: true };
}

export function appendElementHtml(html, elementHtml) {
  const tpl = document.createElement('template');
  tpl.innerHTML = sanitizeSlideHtml(html);
  const root = findSlideRoot(tpl.content);
  if (!root) return { html: `${html}\n${elementHtml}`.trim(), pid: '' };
  const wrap = document.createElement('template');
  wrap.innerHTML = elementHtml;
  const newEl = wrap.content.firstElementChild;
  if (!newEl) return { html: tpl.innerHTML.trim(), pid: '' };
  root.appendChild(newEl);
  const ensured = ensureSlidePids(tpl.innerHTML);
  // 新元素在末尾，读取它最终获得的 pid
  const tpl2 = document.createElement('template');
  tpl2.innerHTML = ensured.html;
  const root2 = findSlideRoot(tpl2.content);
  const appended = root2?.lastElementChild;
  const pid = appended?.getAttribute('data-pid') || newEl.getAttribute('data-pid') || '';
  return { html: ensured.html, pid };
}

export function nextPid(html, prefix = 'el') {
  const re = new RegExp(`${prefix}-(\\d+)`, 'g');
  let max = 0;
  let m;
  const s = String(html || '');
  while ((m = re.exec(s))) max = Math.max(max, Number(m[1]) || 0);
  return `${prefix}-${max + 1}`;
}

export function makeAbsoluteFromCurrent(shadow, pid) {
  const el = findPidEl(shadow, pid);
  const stage = shadow?.querySelector('.phtml-stage');
  if (!el || !stage) return null;
  const stageRect = stage.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const scale = stageRect.width / 1280 || 1;
  // 绝对定位的 left/top 相对最近的定位祖先（如导入页里的卡片），而不是舞台
  let containing = el.offsetParent;
  if (!containing || !stage.contains(containing)) containing = stage;
  const cbRect = containing.getBoundingClientRect();
  return {
    left: (rect.left - stageRect.left) / scale,
    top: (rect.top - stageRect.top) / scale,
    parentLeft: (rect.left - cbRect.left) / scale - (containing.clientLeft || 0),
    parentTop: (rect.top - cbRect.top) / scale - (containing.clientTop || 0),
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

export const CANVAS_W = 1280;
export const CANVAS_H = 720;