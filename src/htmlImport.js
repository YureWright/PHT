/**
 * Power HTML · HTML 文件导入与分页引擎
 *
 * 职责：
 *   1. 读取任意 .html/.htm 文档，自动识别常见「幻灯片 / 分页」结构（reveal.js、.slide、section、
 *      slide/page 类名、容器子元素、<hr> 分隔线），或按用户自定义 CSS 选择器切分页面。
 *   2. 保留原始样式：提取 <style> 与本地 CSS 文件，改写 vw/vh 为 1280×720 固定舞台像素，
 *      把 html/body/:root 选择器映射到页面根容器，使每个导入页在 Shadow DOM 中还原原貌。
 *   3. 资源内联：可选补充同目录图片 / 字体 / CSS 素材，自动把相对路径替换成 data URL；
 *      缺失的本地资源用透明占位，避免编辑器出现 404 请求；外部 http(s) 资源保留并提示。
 *   4. 生成 raw 页面（raw:true），交给原生样式隔离主题渲染；并自动标注 data-pid，
 *      让导入后的每一页可以立即在画布中选中、双击改字、拖动、改属性、写代码与 AI 修改。
 *
 * 全部在浏览器端完成，不依赖任何第三方库。
 */
import { escapeAttr, uid } from './utils.js';
import { ensureSlidePids } from './slideDom.js';

const MAX_PAGES = 200;
const TRANSPARENT_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// 导入页根容器与兜底重置：把 raw 基础样式中的 .slide 默认排版清零，
// 随后原始 CSS（更高/同级但更靠后）可自由覆盖；避免主题的 padding / flex 干扰原网页布局。
const IMPORT_RESET_CSS = String.raw`
.phtml-stage .phtml-import-root{position:relative;width:1280px;height:720px;overflow:hidden;}
.phtml-stage .phtml-import-root .slide{position:relative;width:1280px;height:720px;overflow:hidden;padding:0;display:block;background:transparent;color:inherit;font-family:inherit;font-size:inherit;line-height:inherit;isolation:auto;}
.phtml-stage .phtml-import-root .slide > *{position:static;z-index:auto;}
.phtml-stage .phtml-import-root.slide{padding:0;display:block;background:transparent;color:inherit;}
`;

// ============================================================
// 通用小工具
// ============================================================
function collapse(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function clip(text, n = 36) {
  const s = collapse(text);
  if (!s) return '';
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function isRemote(url) {
  return /^(?:https?:)?\/\//i.test(String(url || '').trim());
}

function isIgnorableUrl(url) {
  const u = String(url || '').trim();
  return !u || /^(?:data:|blob:|about:|#|mailto:|tel:|javascript:|file:)/i.test(u);
}

function cleanHref(raw) {
  return String(raw || '').trim().replace(/^['"]|['"]$/g, '');
}

function normKey(k) {
  return String(k || '')
    .replace(/\\/g, '/')
    .replace(/[?#].*$/, '')
    .replace(/^\.?\//, '')
    .replace(/\/+/g, '/')
    .replace(/^\/+/, '')
    .toLowerCase();
}

function basename(k) {
  const s = normKey(k);
  const i = s.lastIndexOf('/');
  return i >= 0 ? s.slice(i + 1) : s;
}

function hasMeaningfulContent(el) {
  if (!el || el.nodeType !== 1) return false;
  const txt = collapse(el.textContent);
  if (txt) return true;
  return Boolean(el.querySelector('img,svg,video,canvas,iframe,table,audio,picture'));
}

/** 只保留最外层匹配，避免嵌套 .slide 被重复切分 */
function outermost(list) {
  const arr = [...new Set(list)].filter(Boolean);
  const set = new Set(arr);
  return arr.filter((el) => {
    let p = el.parentElement;
    while (p && p !== document.documentElement) {
      if (set.has(p)) return false;
      p = p.parentElement;
    }
    return true;
  });
}

// ============================================================
// 本地素材映射（可选：用户同时选择图片 / CSS / 字体文件）
// ============================================================
async function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error || new Error('读取失败'));
    r.readAsDataURL(file);
  });
}

async function readAsText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error || new Error('读取失败'));
    r.readAsText(file);
  });
}

export async function buildAssetMap(files = []) {
  const map = new Map();
  for (const f of files || []) {
    if (!f) continue;
    const rel = String(f.webkitRelativePath || '').replace(/\\/g, '/');
    const keys = new Set();
    const addKey = (k) => { const n = normKey(k); if (n) keys.add(n); };
    addKey(f.name);
    addKey(rel);
    if (rel) {
      const parts = rel.split('/');
      if (parts.length > 1) addKey(parts.slice(1).join('/'));
      addKey(parts[parts.length - 1]);
    }
    let hitKey = null;
    for (const k of keys) { if (map.has(k)) { hitKey = k; break; } }
    if (hitKey) continue; // 同名文件先到先得（优先精确路径）
    let kind = 'data';
    let content = '';
    try {
      if (/\.css$/i.test(f.name) || f.type === 'text/css') {
        kind = 'css';
        content = await readAsText(f);
      } else {
        content = await readAsDataUrl(f);
      }
    } catch {
      continue;
    }
    const rec = { kind, content, name: f.name, size: f.size || content.length };
    keys.forEach((k) => { if (!map.has(k)) map.set(k, rec); });
  }
  return map;
}

function lookupAsset(map, rawUrl) {
  if (!map || !map.size) return null;
  let u = cleanHref(rawUrl);
  if (!u) return null;
  u = u.split('#')[0].split('?')[0];
  try { u = decodeURIComponent(u); } catch { /* keep */ }
  const norm = normKey(u);
  if (!norm) return null;
  if (map.has(norm)) return map.get(norm);
  const base = basename(norm);
  if (map.has(base)) return map.get(base);
  for (const [k, v] of map) {
    if (k.endsWith(`/${norm}`) || basename(k) === base) return v;
  }
  return null;
}

// ============================================================
// 资源改写：HTML 属性 / CSS url() / srcset
// ============================================================
function newStats() {
  return {
    scriptCount: 0,
    inlined: new Set(),
    missing: new Set(),
    remoteAssets: new Set(),
    externalLinks: [],
    externalImports: new Set(),
    cssOriginalBytes: 0,
    imagesCount: 0,
  };
}

function rewriteCssAssets(css, map, stats) {
  return String(css || '').replace(/url\(\s*(['"]?)([^'")]*?)\1\s*\)/gi, (m, _q, rawUrl) => {
    const u = cleanHref(rawUrl).trim();
    if (isIgnorableUrl(u)) return m;
    if (isRemote(u)) { stats.remoteAssets.add(u); return m; }
    const hit = lookupAsset(map, u);
    if (hit && hit.kind === 'data') {
      stats.inlined.add(u);
      return `url("${hit.content}")`;
    }
    stats.missing.add(normKey(u) || u);
    return `url("${TRANSPARENT_GIF}")`;
  });
}

function rewriteSrcset(val, map, stats) {
  const parts = String(val || '').split(',').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    const pieces = part.split(/\s+/);
    const u = pieces[0];
    const desc = pieces.slice(1).join(' ');
    if (isIgnorableUrl(u) || isRemote(u)) {
      if (isRemote(u)) stats.remoteAssets.add(u);
      out.push(part);
      continue;
    }
    const hit = lookupAsset(map, u);
    if (hit && hit.kind === 'data') {
      stats.inlined.add(u);
      out.push(`${hit.content}${desc ? ` ${desc}` : ''}`);
    } else {
      stats.missing.add(normKey(u) || u);
    }
  }
  return out.join(', ');
}

function rewriteMarkupAssets(rootEl, map, stats) {
  if (!rootEl) return;
  const nodes = [rootEl, ...rootEl.querySelectorAll('*')];
  for (const node of nodes) {
    if (!node || node.nodeType !== 1) continue;
    const tag = (node.tagName || '').toLowerCase();
    if (tag === 'script') { node.remove(); continue; }
    let attrs = [];
    if (tag === 'img') attrs = ['src', 'srcset'];
    else if (tag === 'source') attrs = ['src', 'srcset'];
    else if (tag === 'video') attrs = ['src', 'poster'];
    else if (tag === 'audio' || tag === 'track' || tag === 'embed') attrs = ['src'];
    else if (tag === 'object') attrs = ['data'];
    else if (tag === 'image') attrs = ['href', 'xlink:href'];
    else if (tag === 'input' && (node.getAttribute('type') || '').toLowerCase() === 'image') attrs = ['src'];
    for (const attr of attrs) {
      const val = node.getAttribute(attr);
      if (!val) continue;
      if (attr === 'srcset') {
        const next = rewriteSrcset(val, map, stats);
        if (next) node.setAttribute(attr, next);
        else node.removeAttribute(attr);
        continue;
      }
      if (isIgnorableUrl(val)) {
        if (/^data:image\//i.test(val)) stats.imagesCount += 1;
        continue;
      }
      if (isRemote(val)) { stats.remoteAssets.add(val); continue; }
      const hit = lookupAsset(map, val);
      if (hit && hit.kind === 'data') {
        node.setAttribute(attr, hit.content);
        stats.inlined.add(val);
        if (tag === 'img') stats.imagesCount += 1;
      } else {
        stats.missing.add(normKey(val) || val);
        if (attr === 'src' || attr === 'poster' || attr === 'data' || (tag === 'image' && attr === 'href')) {
          node.setAttribute(attr, TRANSPARENT_GIF);
        }
      }
    }
    const styleAttr = node.getAttribute('style');
    if (styleAttr && /url\(/i.test(styleAttr)) {
      node.setAttribute('style', rewriteCssAssets(styleAttr, map, stats));
    }
  }
}

// ============================================================
// CSS 变换：@import 处理 / 视口单位转像素 / 选择器隔离
// ============================================================
const IMPORT_RE = /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)([^;]*);/gi;

function extractImports(css) {
  const imports = [];
  let out = '';
  let last = 0;
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(css))) {
    out += css.slice(last, m.index);
    last = IMPORT_RE.lastIndex;
    imports.push({ href: (m[2] || m[4] || '').trim(), tail: (m[5] || '').trim() });
  }
  out += css.slice(last);
  return { css: out, imports };
}

function normalizeViewportUnits(css) {
  return String(css || '').replace(
    /(-?(?:\d+\.?\d*|\.\d+))(dvw|svw|lvw|dvh|svh|lvh|vw|vh|vmin|vmax)\b/gi,
    (m, num, unit) => {
      const v = Number.parseFloat(num);
      if (!Number.isFinite(v)) return m;
      const u = unit.toLowerCase();
      let px;
      if (u.endsWith('vw')) px = v * 12.8;
      else if (u.endsWith('vh')) px = v * 7.2;
      else if (u === 'vmin') px = v * 7.2;
      else if (u === 'vmax') px = v * 12.8;
      else return m;
      const rounded = Math.round(px * 1000) / 1000;
      return `${Object.is(rounded, -0) ? 0 : rounded}px`;
    },
  );
}

function splitSelectorList(text) {
  const out = [];
  let cur = '';
  let depth = 0;
  let quote = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      cur += ch;
      if (ch === quote && text[i - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[') { depth += 1; cur += ch; continue; }
    if (ch === ')' || ch === ']') { depth = Math.max(0, depth - 1); cur += ch; continue; }
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

function scopeOneSelector(sel) {
  let s = String(sel || '').trim();
  if (!s) return '';
  if (s.startsWith('@')) return s;
  // html body → body；html / body / :root → 页面根容器
  s = s.replace(/\bhtml\s+body\b/gi, 'body');
  s = s.replace(/:root\b/g, '.phtml-import-root');
  s = s.replace(/(^|[\s>+~,(])(html|body)(?=$|[\s.#:[>+~,)])/gi, (m, pre) => `${pre}.phtml-import-root`);
  if (/^\.phtml-stage(?:\b|[.#:[\s>+~])/i.test(s)) return s;
  if (s.includes('.phtml-import-root')) return `.phtml-stage ${s}`;
  return `.phtml-stage .phtml-import-root ${s}`;
}

function scopeSelectorList(selectorText) {
  return splitSelectorList(selectorText)
    .map(scopeOneSelector)
    .filter(Boolean)
    .join(', ');
}

function findMatchingBrace(s, openIdx) {
  let depth = 0;
  let quote = '';
  for (let i = openIdx; i < s.length; i += 1) {
    const ch = s[i];
    if (quote) {
      if (ch === quote && s[i - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return s.length;
}

/** 纯字符串 CSS 变换（无 CSSOM 环境或 CSSOM 解析异常时的兜底） */
function regexScopeCss(css) {
  const s = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  let out = '';
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (i >= s.length) break;
    if (s[i] === '@') {
      let j = i;
      while (j < s.length && s[j] !== '{' && s[j] !== ';') j += 1;
      const head = s.slice(i, j).trim();
      if (s[j] === ';') { out += `${head};`; i = j + 1; continue; }
      if (j >= s.length) { out += head; break; }
      const end = findMatchingBrace(s, j);
      const body = s.slice(j + 1, end);
      if (/^@(media|supports|layer|container|document)\b/i.test(head)) {
        out += `${head}{${regexScopeCss(body)}}`;
      } else {
        out += `${head}{${body}}`;
      }
      i = end + 1;
      continue;
    }
    let j = i;
    while (j < s.length && s[j] !== '{') j += 1;
    if (j >= s.length) break;
    const sel = s.slice(i, j);
    const end = findMatchingBrace(s, j);
    const body = s.slice(j + 1, end).trim();
    const scoped = scopeSelectorList(sel);
    if (scoped) out += `${scoped}{${body}}`;
    i = end + 1;
  }
  return out;
}

const CSS_RULE_GROUPING = new Set([
  '@media', '@supports', '@layer', '@container', '@document', '@scope',
]);

function cssomSerializeRules(rules) {
  const out = [];
  for (const rule of rules || []) {
    const type = rule.type;
    if (type === 1) { // CSSStyleRule
      const sel = rule.selectorText || '';
      const scoped = scopeSelectorList(sel);
      if (!scoped) continue;
      if (rule.cssRules && rule.cssRules.length) {
        // CSS Nesting：将嵌套规则按外层选择器展开，避免丢失
        out.push(flattenNestedStyleRule(scoped, rule));
      } else {
        const decl = rule.style?.cssText || '';
        if (decl) out.push(`${scoped}{${decl}}`);
      }
      continue;
    }
    if (type === 4) { // CSSMediaRule
      const inner = cssomSerializeRules(rule.cssRules);
      if (inner) out.push(`@media ${rule.conditionText || rule.media?.mediaText || ''}{${inner}}`);
      continue;
    }
    if (type === 12) { // CSSSupportsRule
      const inner = cssomSerializeRules(rule.cssRules);
      if (inner) out.push(`@supports ${rule.conditionText}{${inner}}`);
      continue;
    }
    if (type === 7 || type === 5 || type === 6 || type === 2 || type === 3) {
      // keyframes / font-face / page / charset / import 原样保留（import 已提前抽离）
      out.push(rule.cssText);
      continue;
    }
    const text = rule.cssText || '';
    const brace = text.indexOf('{');
    const prelude = brace > 0 ? text.slice(0, brace).trim() : '';
    if (rule.cssRules && rule.cssRules.length && prelude && CSS_RULE_GROUPING.has(prelude.split(/\s+/)[0].toLowerCase())) {
      const inner = cssomSerializeRules(rule.cssRules);
      if (inner) out.push(`${prelude}{${inner}}`);
    } else {
      out.push(text);
    }
  }
  return out.join('\n');
}

function flattenNestedStyleRule(parentScoped, rule) {
  const ownDecl = rule.style?.cssText || '';
  const parts = [];
  if (ownDecl) parts.push(`${parentScoped}{${ownDecl}}`);
  const walkNested = (parent, children) => {
    for (const child of children || []) {
      if (child.type === 1) {
        let s = child.selectorText || '';
        s = s.replace(/&/g, parent);
        const scoped = scopeSelectorList(s);
        const decl = child.style?.cssText || '';
        if (decl && scoped) parts.push(`${scoped}{${decl}}`);
        if (child.cssRules?.length) walkNested(scoped || parent, child.cssRules);
      }
    }
  };
  if (rule.cssRules?.length) walkNested(parentScoped, rule.cssRules);
  return parts.join('\n');
}

function scopeCssText(css) {
  const source = String(css || '').trim();
  if (!source) return '';
  try {
    if (typeof CSSStyleSheet !== 'undefined' && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(source);
      return cssomSerializeRules(sheet.cssRules);
    }
  } catch { /* fall back */ }
  return regexScopeCss(source);
}

/**
 * 处理一段 CSS：@import → 资源改写 → 视口单位换算 → 选择器隔离。
 * 返回可直接内嵌到页面的 CSS 文本。
 */
function prepareCss(rawCss, map, stats, depth = 0) {
  const src = String(rawCss || '');
  if (!src.trim()) return '';
  const { css: noImports, imports } = extractImports(src);
  const prelude = [];
  for (const imp of imports) {
    const href = cleanHref(imp.href);
    if (!href) continue;
    if (isRemote(href)) {
      stats.externalImports.add(href);
      prelude.push(`@import url("${href}")${imp.tail ? ` ${imp.tail}` : ''};`);
      continue;
    }
    if (isIgnorableUrl(href)) continue;
    const hit = lookupAsset(map, href);
    if (hit && hit.kind === 'css' && depth < 2) {
      stats.inlined.add(href);
      const sub = prepareCss(hit.content, map, stats, depth + 1);
      if (sub) prelude.push(sub);
    } else {
      stats.missing.add(normKey(href) || href);
    }
  }
  stats.cssOriginalBytes += src.length;
  const rewritten = rewriteCssAssets(noImports, map, stats);
  const pxCss = normalizeViewportUnits(rewritten);
  const scoped = scopeCssText(pxCss);
  return [...prelude, scoped].filter(Boolean).join('\n');
}

// ============================================================
// 页面识别
// ============================================================
function cleanPageEls(list, doc) {
  return outermost([...list].filter((el) => {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (['HTML', 'HEAD', 'BODY', 'STYLE', 'SCRIPT', 'LINK', 'META', 'TITLE', 'TEMPLATE'].includes(tag)) return false;
    if (!doc.body.contains(el)) return false;
    return true;
  }));
}

function flattenVerticalSections(els) {
  const out = [];
  for (const el of els) {
    if (el.tagName !== 'SECTION') { out.push(el); continue; }
    const childSections = [...el.children].filter((c) => c.tagName === 'SECTION');
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent || '').join('').trim();
    const otherEls = [...el.children].filter((c) => c.tagName !== 'SECTION' && !['STYLE', 'SCRIPT', 'LINK'].includes(c.tagName));
    if (childSections.length >= 1 && !ownText && otherEls.length === 0) out.push(...childSections);
    else out.push(el);
  }
  return outermost(out);
}

function detectPageElements(doc, customSelector) {
  const body = doc.body;
  if (!body) return { error: 'HTML 文件缺少 body 内容' };

  const sel = String(customSelector || '').trim();
  if (sel) {
    let matched;
    try {
      matched = doc.querySelectorAll(sel);
    } catch (e) {
      return { error: `切分选择器语法有误：${e?.message || sel}` };
    }
    const els = flattenVerticalSections(cleanPageEls(matched, doc));
    if (!els.length) return { error: `选择器「${sel}」没有匹配到可导入的页面元素` };
    return { mode: 'elements', elements: els.slice(0, MAX_PAGES), truncated: els.length > MAX_PAGES, method: 'custom', methodLabel: `自定义选择器「${sel}」` };
  }

  // 1. reveal.js：.reveal .slides > section / .slides > section
  const revealNodes = doc.querySelectorAll('.reveal .slides > section, .slides > section');
  let els = flattenVerticalSections(cleanPageEls(revealNodes, doc));
  if (els.length >= 1) {
    return { mode: 'elements', elements: els.slice(0, MAX_PAGES), truncated: els.length > MAX_PAGES, method: 'reveal', methodLabel: `自动识别 · reveal.js 幻灯片（${els.length} 页）` };
  }

  // 2. 常见幻灯片类名 / data 属性
  const slideSel = [
    '.slide', '[data-slide]', '[data-slide-index]', '.ppt-slide', '.ppt-page',
    '.presentation-slide', '.deck-slide', '.html-slide', '.page-slide', '.slide-page', '[data-page]',
  ].join(', ');
  els = cleanPageEls(doc.querySelectorAll(slideSel), doc);
  if (els.length >= 1) {
    const label = els.length >= 2 ? `自动识别 · 幻灯片容器（${els.length} 页）` : '自动识别 · 单个幻灯片容器';
    return { mode: 'elements', elements: els.slice(0, MAX_PAGES), truncated: els.length > MAX_PAGES, method: 'class', methodLabel: label };
  }

  // 3. <section> 分页
  const sections = cleanPageEls(doc.querySelectorAll('section'), doc);
  els = flattenVerticalSections(sections);
  if (els.length >= 2) {
    return { mode: 'elements', elements: els.slice(0, MAX_PAGES), truncated: els.length > MAX_PAGES, method: 'section', methodLabel: `自动识别 · <section> 分页（${els.length} 页）` };
  }
  if (els.length === 1 && sections.length === 1) {
    // 只有一个 section：如果它占据了 body 的主要内容，就当作单页；否则继续向下找
    const bodyText = collapse(body.textContent).length || 1;
    const secText = collapse(els[0].textContent).length;
    if (secText / bodyText > 0.55) {
      return { mode: 'elements', elements: els.slice(0, MAX_PAGES), truncated: false, method: 'section', methodLabel: '自动识别 · 单个 <section> 页面' };
    }
  }

  // 4. 类名特征（slide-1 / page-2 / slide-item 等）+ 同父分组
  const classHits = [...doc.querySelectorAll('[class]')].filter((el) => {
    if (!body.contains(el)) return false;
    const tag = el.tagName;
    if (['HTML', 'HEAD', 'BODY', 'STYLE', 'SCRIPT', 'LINK', 'META', 'TITLE', 'TEMPLATE'].includes(tag)) return false;
    const tokens = String(el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    return tokens.some((t) => /^(slide|page|slide[-_]?\d+|page[-_]?\d+|slide[-_](item|active|container|page)|ppt[-_]?(slide|page)|deck[-_]?(slide|page))$/i.test(t));
  });
  if (classHits.length) {
    const groups = new Map();
    for (const el of classHits) {
      const p = el.parentElement || body;
      if (!groups.has(p)) groups.set(p, []);
      groups.get(p).push(el);
    }
    let best = [];
    for (const list of groups.values()) {
      const filtered = list.filter(hasMeaningfulContent);
      if (filtered.length > best.length) best = filtered;
    }
    if (best.length >= 2) {
      const outer = outermost(best);
      return { mode: 'elements', elements: outer.slice(0, MAX_PAGES), truncated: outer.length > MAX_PAGES, method: 'heuristic', methodLabel: `自动识别 · slide / page 类名分页（${outer.length} 页）` };
    }
  }

  // 5. 常见分页容器的直接子元素
  const containers = [
    '.slides', '#slides', '.deck', '#deck', '.presentation', '#presentation',
    '.deck-container', '#deck-container', '.ppt', '#app', 'main',
  ];
  for (const csel of containers) {
    let box;
    try { box = doc.querySelector(csel); } catch { box = null; }
    if (!box) continue;
    const kids = [...box.children].filter((el) => {
      if (['STYLE', 'SCRIPT', 'LINK', 'HR', 'HEADER', 'FOOTER', 'NAV'].includes(el.tagName)) return false;
      return hasMeaningfulContent(el);
    });
    if (kids.length >= 2) {
      return { mode: 'elements', elements: kids.slice(0, MAX_PAGES), truncated: kids.length > MAX_PAGES, method: 'container', methodLabel: `自动识别 · 容器直接子元素分页（${kids.length} 页）` };
    }
  }

  // 6. <hr> 分隔线：按 DOM 子节点切分，并用原容器（如 .wrap / main）包裹每一段，保留层级选择器
  const hrs = doc.querySelectorAll('hr');
  if (hrs.length >= 1) {
    let root = body.querySelector(':scope > main, :scope > .deck, :scope > #app') || body;
    if (root === body && body.children.length === 1 && body.firstElementChild?.querySelector('hr')) {
      root = body.firstElementChild;
    }
    const groups = [];
    let cur = [];
    const groupHasContent = (nodes) => nodes.some((n) => {
      if (n.nodeType === 3) return Boolean((n.textContent || '').trim());
      if (n.nodeType !== 1) return false;
      if (n.tagName === 'HR') return false;
      return hasMeaningfulContent(n);
    });
    for (const node of [...root.childNodes]) {
      if (node.nodeType === 1 && node.tagName === 'HR') {
        if (groupHasContent(cur)) groups.push(cur);
        cur = [];
      } else {
        cur.push(node);
      }
    }
    if (groupHasContent(cur)) groups.push(cur);
    if (groups.length >= 2) {
      const chunks = groups.map((nodes) => {
        if (root === body) {
          return nodes.map((n) => (n.nodeType === 8 ? '' : n.outerHTML ?? n.textContent ?? '')).join('').trim();
        }
        const wrap = root.cloneNode(false);
        for (const n of nodes) wrap.appendChild(n.cloneNode(true));
        return wrap.outerHTML;
      }).filter(Boolean);
      if (chunks.length >= 2) {
        return { mode: 'html', chunks: chunks.slice(0, MAX_PAGES), truncated: chunks.length > MAX_PAGES, method: 'hr', methodLabel: `自动识别 · <hr> 分隔线分页（${chunks.length} 页）` };
      }
    }
  }

  // 7. 整页作为 1 页
  const single = (body.innerHTML || '').trim();
  if (!single) return { error: '未在 HTML 文件中发现可导入的内容' };
  return { mode: 'html', chunks: [single], truncated: false, method: 'single', methodLabel: '整页导入（未发现多页结构，作为 1 页）' };
}

function inferTitle(el, doc, index, single) {
  const fromAttr = cleanHref(el?.getAttribute?.('data-title') || el?.getAttribute?.('aria-label') || '');
  if (fromAttr) return clip(fromAttr, 36);
  if (el) {
    const heading = el.querySelector('h1, h2, h3, [data-title], .slide-title, .page-title, .title');
    if (heading) {
      const t = clip(heading.textContent, 36);
      if (t) return t;
    }
    let text = clip(el.textContent, 36);
    if (text) return text;
  }
  if (single && doc.title) {
    const t = clip(doc.title, 36);
    if (t) return t;
  }
  return `第 ${index + 1} 页`;
}

/** 把原页面 body/html 的 class、id、data-*、内联 style 继承到导入根容器 */
function rootMetaOf(doc) {
  const html = doc.documentElement;
  const body = doc.body;
  const classes = [];
  const seen = new Set();
  for (const src of [html, body]) {
    if (!src) continue;
    for (const c of String(src.getAttribute('class') || '').split(/\s+/)) {
      if (!c || c === 'phtml-stage' || seen.has(c)) continue;
      seen.add(c);
      classes.push(c);
    }
  }
  if (!seen.has('phtml-import-root')) classes.unshift('phtml-import-root');
  const attrs = [];
  const dataSeen = new Map();
  for (const src of [html, body]) {
    if (!src) continue;
    for (const a of [...src.attributes]) {
      if (/^data-[a-z0-9_-]+$/i.test(a.name) && a.name !== 'data-pid') dataSeen.set(a.name, a.value);
    }
  }
  for (const [k, v] of dataSeen) attrs.push(`${k}="${escapeAttr(v)}"`);
  const id = body?.getAttribute('id') || html?.getAttribute('id') || '';
  const styles = [html?.getAttribute('style') || '', body?.getAttribute('style') || ''].filter(Boolean).join(';');
  return {
    className: classes.join(' '),
    id,
    dataAttrs: attrs.join(' '),
    style: styles,
  };
}

function buildRootMetaAttrs(meta) {
  const parts = [`class="${escapeAttr(meta.className)}"`];
  if (meta.id) parts.push(`id="${escapeAttr(meta.id)}"`);
  if (meta.dataAttrs) parts.push(meta.dataAttrs);
  if (meta.style) parts.push(`style="${escapeAttr(meta.style)}"`);
  return parts.join(' ');
}

function safeEnsurePids(html) {
  try {
    const res = ensureSlidePids(html);
    return res?.html || html;
  } catch {
    return html;
  }
}

// ============================================================
// 主入口：分析 HTML 并生成可导入页面
// ============================================================
/**
 * @param {string} source HTML 源码
 * @param {object} options { selector?: string, assetMap?: Map, fileName?: string }
 * @returns {{ok:boolean,error?:string,pages?:Array,meta?:object}}
 */
export function analyzeHtmlImport(source, options = {}) {
  const raw = String(source || '');
  if (!raw.trim()) return { ok: false, error: 'HTML 文件内容为空' };
  if (raw.length > 25 * 1024 * 1024) return { ok: false, error: 'HTML 文件过大（超过 25 MB），请精简后再导入' };

  let doc;
  try {
    doc = new DOMParser().parseFromString(raw, 'text/html');
  } catch (e) {
    return { ok: false, error: `HTML 解析失败：${e?.message || '格式不正确'}` };
  }
  if (!doc || !doc.body) return { ok: false, error: '无法解析 HTML 文档结构' };

  const assetMap = options.assetMap || new Map();
  const stats = newStats();
  stats.scriptCount = doc.querySelectorAll('script').length;
  // 脚本一律不执行、不保留
  doc.querySelectorAll('script').forEach((s) => s.remove());

  const detection = detectPageElements(doc, options.selector);
  if (detection.error) return { ok: false, error: detection.error };

  // 收集外链样式与本地 CSS
  let globalCss = '';
  const linkEls = [...doc.querySelectorAll('link[rel]')].filter((l) => /\bstylesheet\b/i.test(l.getAttribute('rel') || ''));
  for (const l of linkEls) {
    const href = cleanHref(l.getAttribute('href'));
    if (!href) continue;
    if (isRemote(href)) {
      if (!stats.externalLinks.includes(href)) stats.externalLinks.push(href);
      l.remove();
      continue;
    }
    if (isIgnorableUrl(href)) { l.remove(); continue; }
    const hit = lookupAsset(assetMap, href);
    if (hit && hit.kind === 'css') {
      stats.inlined.add(href);
      globalCss += `\n${hit.content}`;
    } else if (hit && hit.kind === 'data') {
      // 非 CSS 的 link 忽略
    } else {
      stats.missing.add(normKey(href) || href);
    }
    l.remove();
  }

  let pages;
  let globalCssPrepared = '';
  let titleOfDoc = clip(doc.title || '', 40);

  if (detection.mode === 'elements') {
    const els = detection.elements;
    // 页面级 <style> 单独收集，避免不同页面同名选择器互相覆盖
    const localCssList = els.map((el) => {
      const s = [...el.querySelectorAll('style')];
      const css = s.map((x) => x.textContent || '').join('\n');
      s.forEach((x) => x.remove());
      return css;
    });
    // 其余 <style> 视为全局样式
    const globalStyles = [...doc.querySelectorAll('style')].map((x) => {
      const css = x.textContent || '';
      x.remove();
      return css;
    }).join('\n');
    globalCss = `${globalStyles}\n${globalCss}`;
    globalCssPrepared = prepareCss(globalCss, assetMap, stats);

    const rootMeta = rootMetaOf(doc);
    const rootAttrs = buildRootMetaAttrs(rootMeta);
    const linkTags = stats.externalLinks.map((href) => `<link rel="stylesheet" href="${escapeAttr(href)}">`).join('\n');

    pages = els.map((el, i) => {
      const title = inferTitle(el, doc, i, false);
      const cloneRoot = el.cloneNode(true);
      rewriteMarkupAssets(cloneRoot, assetMap, stats);
      const markup = wrapFromClone(el, cloneRoot, doc);
      const localCss = localCssList[i]
        ? prepareCss(localCssList[i], assetMap, stats)
        : '';
      const pageCss = [IMPORT_RESET_CSS, globalCssPrepared, localCss].filter(Boolean).join('\n');
      const styleTag = `<style data-phtml-imported="1" data-phtml-scoped="1">${pageCss}</style>`;
      const rawHtml = [
        linkTags,
        styleTag,
        `<div ${rootAttrs}>${markup}</div>`,
      ].filter(Boolean).join('\n');
      return {
        id: uid('slide'),
        title,
        html: safeEnsurePids(rawHtml),
        raw: true,
        kind: 'imported',
      };
    });
  } else {
    // html 片段模式（整页 / <hr> 分隔）
    const globalStyles = [...doc.querySelectorAll('style')].map((x) => {
      const css = x.textContent || '';
      x.remove();
      return css;
    }).join('\n');
    globalCss = `${globalStyles}\n${globalCss}`;
    globalCssPrepared = prepareCss(globalCss, assetMap, stats);
    const rootMeta = rootMetaOf(doc);
    const rootAttrs = buildRootMetaAttrs(rootMeta);
    const linkTags = stats.externalLinks.map((href) => `<link rel="stylesheet" href="${escapeAttr(href)}">`).join('\n');

    pages = detection.chunks.map((chunk, i) => {
      const tpl = document.createElement('template');
      tpl.innerHTML = chunk;
      const holder = document.createElement('div');
      holder.appendChild(tpl.content.cloneNode(true));
      const heading = holder.querySelector('h1, h2, h3, .title, .slide-title');
      const title = clip(holder.getAttribute('data-title') || heading?.textContent || doc.title || '', 36) || `第 ${i + 1} 页`;
      rewriteMarkupAssets(holder, assetMap, stats);
      const markup = holder.innerHTML;
      const styleTag = `<style data-phtml-imported="1" data-phtml-scoped="1">${[IMPORT_RESET_CSS, globalCssPrepared].filter(Boolean).join('\n')}</style>`;
      const rawHtml = [
        linkTags,
        styleTag,
        `<div ${rootAttrs}>${markup}</div>`,
      ].filter(Boolean).join('\n');
      return {
        id: uid('slide'),
        title,
        html: safeEnsurePids(rawHtml),
        raw: true,
        kind: 'imported',
      };
    });
  }

  pages = pages.map((p) => ({
    ...p,
    notes: '',
    transition: { type: 'fade', duration: 420 },
    animations: [],
  }));

  const externalImports = [...stats.externalImports];
  const remoteAssets = [...stats.remoteAssets];
  const missingAssets = [...stats.missing];
  const inlinedAssets = [...stats.inlined];
  const externalCount = stats.externalLinks.length + externalImports.length + remoteAssets.length;

  const meta = {
    fileName: options.fileName || '',
    docTitle: titleOfDoc,
    method: detection.method,
    methodLabel: detection.methodLabel,
    pageCount: pages.length,
    selector: String(options.selector || '').trim(),
    truncated: Boolean(detection.truncated),
    width: 1280,
    height: 720,
    cssOriginalBytes: stats.cssOriginalBytes,
    cssPreparedBytes: globalCssPrepared.length,
    scriptsRemoved: stats.scriptCount,
    externalLinks: stats.externalLinks,
    externalImports,
    remoteAssets,
    externalCount,
    inlinedCount: inlinedAssets.length,
    inlinedAssets: inlinedAssets.slice(0, 30),
    missingCount: missingAssets.length,
    missingAssets: missingAssets.slice(0, 30),
    assetCount: assetMap.size,
    imagesCount: stats.imagesCount,
  };

  return { ok: true, pages, meta };
}

/** 用已完成资源改写的克隆节点构造「祖先链 + 当前页」，保留 .deck .slide 等后代选择器语义 */
function wrapFromClone(originalEl, rewrittenClone, doc) {
  let node = rewrittenClone;
  const ancestors = [];
  let p = originalEl.parentElement;
  while (p && p !== doc.body && p !== doc.documentElement) {
    ancestors.push(p);
    p = p.parentElement;
  }
  for (const anc of ancestors) {
    const clone = anc.cloneNode(false);
    clone.appendChild(node);
    node = clone;
  }
  return node.outerHTML;
}

/** 生成导入弹窗里的单页实时预览文档（与编辑器 raw 渲染一致） */
export function buildImportPreviewDoc(pageHtml, themeCss) {
  const title = escapeAttr('HTML 导入预览');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>${themeCss}</style>
<style>html,body{margin:0;padding:0;background:#000;width:100%;height:100%;overflow:hidden;}</style>
</head>
<body>
<div class="phtml-stage" data-theme="raw" data-density="normal">${pageHtml || ''}</div>
</body>
</html>`;
}

export const IMPORT_TIPS = [
  '自动识别 .slide / [data-slide] / <section> / .slides > section / slide·page 类名 / <hr> 分隔线；也可填写任意 CSS 选择器精确切分。',
  '导入页保留原始 CSS（包括 100vw / 100vh，会自动换算为 1280×720 固定舞台像素），不受当前主题样式干扰。',
  '原网页脚本不会执行；图片可随 HTML 一起选择本地素材自动内联，缺失的相对路径会被替换为透明占位并提示。',
  '导入后每一页都会自动标注可编辑元素：双击改字、拖动/缩放、右侧改属性、编辑 HTML、添加动画或让 AI 修改都可以继续使用。',
];