/**
 * Power HTML · 文稿转 PPT 引擎（离线结构化 + 云端 AI 深度改写 + 风格 Skill 融合 + 项目重构）
 *
 *  - inferStyleFromText：自然语言风格 → 主题 / 强调色 / 字体 / 圆角 / 密度
 *  - resolveStylePlan：多个风格 Skill + 自然语言 → 统一风格计划（主题、覆盖参数、版式偏好、提示词）
 *  - recommendSkillsLocal / recommendSkillsAI：AI（或离线启发式）帮用户挑 & 搭配 skill
 *  - buildOfflineDeckFromDoc / buildOfflineDeckFromProject：无 API Key 也能生成 / 重构完整演示
 *  - generateDeckWithAI：已配置模型时由模型按版式 schema 改写内容，失败自动降级离线引擎
 *  - generateDocumentDeck：统一入口（新建项目 / 重构当前项目）
 */
import { THEMES, getThemeBase } from './themes.js';
import { TEMPLATE_KINDS, makeSlide, sampleContent } from './templates.js';
import { BUILTIN_SKILLS, getAllSkillMeta } from './agent.js';
import { streamAIChat } from './api.js';
import { clone, uid, pad2, extractPlainTextFromHtml, extractCssFromHtml } from './utils.js';

export const THEME_IDS = THEMES.map((t) => t.id);

export const STYLE_PRESETS = [
  { id: 'paper', label: '学术论文答辩', prompt: '克制的学术论文答辩风格：深蓝或纸白，衬线标题，逻辑严谨，数据清晰，少装饰' },
  { id: 'consult', label: '麦肯锡咨询报告', prompt: '像麦肯锡咨询报告：深蓝与金色、结论先行、数据驱动、结构化、克制专业' },
  { id: 'keynote', label: '苹果发布会', prompt: '像苹果发布会：黑场、超大标题、极简留白、高冲击力、每页只讲一件事' },
  { id: 'editorial', label: '杂志深度文章', prompt: '像电子杂志深度报道：暖纸底色、衬线标题、编辑排版、叙事感和留白' },
  { id: 'tech', label: '极客技术分享', prompt: '极客技术分享：黑底荧光绿、等宽字体、终端感、流程清晰、可度量' },
  { id: 'xiaohongshu', label: '小红书知识科普', prompt: '小红书知识科普风：珊瑚橙、年轻亲和、圆角卡片、口语化、重点醒目' },
  { id: 'class', label: '课堂说课', prompt: '课堂说课风格：墨绿黑板、粉笔白、暖黄重点、手写感、教学流程清楚' },
  { id: 'design', label: '设计提案 / 作品集', prompt: '设计提案与作品集风格：钴蓝配暖纸、方格纹理、衬线斜体、清爽有设计感' },
];

const THEME_RULES = [
  { id: 'swiss', kw: ['瑞士', 'swiss', '网格', '极简', '理性', '国际主义', '结构感', '秩序', '左对齐', '克制'] },
  { id: 'ink', kw: ['杂志', '编辑', 'editorial', '叙事', '人文', '书籍', '报纸', '深度报道', '墨水', '纸感', '文学'] },
  { id: 'signal', kw: ['深蓝', '海军蓝', '正式', '研究', '论文', '答辩', '学术', '战略', '金融', '权威', '机构', '咨询', '麦肯锡', '商务', '报告', '汇报'] },
  { id: 'studio', kw: ['黑场', '黑底', '黑色', '发布会', 'keynote', 'studio', '路演', 'pitch', '潮', '冲击力', '高电压', '科技感', '霓虹', '暗黑', '暗色'] },
  { id: 'cobalt', kw: ['钴蓝', 'cobalt', '作品集', '设计提案', '提案', '清爽', '方格', '蓝白', '设计感', 'portfolio'] },
  { id: 'terminal', kw: ['终端', 'terminal', '极客', '代码', '技术分享', '开发者', '程序员', 'ai 技术', '黑客', '绿黑', '等宽'] },
  { id: 'coral', kw: ['珊瑚', 'coral', '海报', '品牌', '营销', '小红书', '年轻', '暖色', '活泼', '活动', '发布海报', '亲和'] },
  { id: 'chalk', kw: ['黑板', '课堂', '教学', '教育', '说课', '手写', '粉笔', '课程', '讲课', '培训'] },
];

const THEME_DEFAULT_LAYOUTS = {
  swiss: ['statement', 'threeCards', 'metrics', 'table', 'twoCol', 'process'],
  ink: ['statement', 'twoCol', 'section', 'quote', 'table', 'agenda'],
  signal: ['metrics', 'table', 'bars', 'twoCol', 'timeline', 'process'],
  studio: ['statement', 'imageHero', 'metrics', 'compare', 'process', 'closing'],
  cobalt: ['threeCards', 'twoCol', 'compare', 'table', 'metrics'],
  terminal: ['process', 'metrics', 'table', 'threeCards', 'timeline'],
  coral: ['threeCards', 'metrics', 'imageHero', 'compare', 'quote'],
  chalk: ['process', 'threeCards', 'timeline', 'quote', 'twoCol'],
};

const COLOR_MAP = [
  { re: /(珊瑚|橙红|橙色|橘色|橘红)/, hex: '#FF6B54', name: '珊瑚橙' },
  { re: /(大红|正红|红色|中国红|红)/, hex: '#E23D28', name: '红' },
  { re: /(金色|金黄|香槟金|金)/, hex: '#D8A84E', name: '金' },
  { re: /(荧光绿|酸性黄绿|酸性绿|黄绿)/, hex: '#EAFF3A', name: '酸性黄绿' },
  { re: /(绿色|翠绿|墨绿|绿)/, hex: '#2E9E6B', name: '绿' },
  { re: /(紫色|紫罗兰|紫)/, hex: '#8B6CFF', name: '紫' },
  { re: /(粉色|粉红|粉)/, hex: '#FF6FA5', name: '粉' },
  { re: /(青色|青绿|青色系|青)/, hex: '#12B5A5', name: '青' },
  { re: /(电光蓝|钴蓝|宝蓝|蓝色|蓝)/, hex: '#1F49D6', name: '蓝' },
  { re: /(暖黄|黄色|黄)/, hex: '#F3C84B', name: '黄' },
];

const LAYOUT_FIELDS = {
  cover: 'kicker, title, subtitle, tags[]',
  statement: 'kicker, quote, summary, tags[]',
  agenda: 'kicker, title, subtitle, items[{title,desc}]',
  section: 'kicker, title, subtitle, number, chapterTag',
  threeCards: 'kicker, title, subtitle, items[3×{num,title,desc,tag}]',
  twoCol: 'kicker, title, subtitle, bullets[3-4], visualNumber, visualLabel',
  metrics: 'kicker, title, subtitle, stats[3-4×{value,unit,label,note}], insight, badge',
  timeline: 'kicker, title, subtitle, steps[3-4×{phase,title,desc}], callout',
  compare: 'kicker, title, subtitle, left{label,title,desc,points[]}, right{label,title,desc,points[]}',
  process: 'kicker, title, subtitle, steps[3-4×{title,desc,tag}], callout, badge',
  bars: 'kicker, title, subtitle, insight, bars[3-6×{label,value,display}], axis',
  quote: 'kicker, quote, by, role, initials',
  table: 'kicker, title, subtitle, headers[≤5], rows[≤5×≤5]',
  closing: 'kicker, title, subtitle, tags[], number, footer',
  imageHero: 'kicker, title, subtitle',
};

// ============================================================
//  文本工具
// ============================================================
function cleanText(s = '') {
  return String(s ?? '').replace(/\*\*/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}
function stripNumPrefix(s = '') {
  return cleanText(s)
    .replace(/^(?:第[一二三四五六七八九十百千0-9]+[章节部分篇讲单元课]|[一二三四五六七八九十]{1,3}[、.．]|\d+(?:\.\d+){0,3}\s*[、.．)）]?\s+|（[一二三四五六七八九十]{1,3}）|[•·▪◦●\-–—]\s*)\s*/,'')
    .trim();
}
function stripStepMarker(s = '') {
  return cleanText(s).replace(/^(?:首先|其次|再次|然后|接着|最后|第一[步个，,、：:]?|第二[步个，,、：:]?|第三[步个，,、：:]?|第四[步个，,、：:]?|step\s*\d+\s*[:：.\-]?|阶段\s*[一二三四\d]+\s*[:：.\-]?)\s*/i, '').trim();
}
function splitSentences(text = '') {
  const src = cleanText(text);
  if (!src) return [];
  return src.split(/(?<=[。！？!?；;])\s*|\n+/).map((s) => cleanText(s)).filter((s) => s.length >= 2);
}
/** 截断但不切坏中文/英文单词；保留末尾省略号 */
export function clip(s = '', max = 40) {
  const t = cleanText(s);
  if (!t) return '';
  if (t.length <= max) return t;
  const cut = t.slice(0, Math.max(2, max - 1));
  const lastPunch = Math.max(cut.lastIndexOf('，'), cut.lastIndexOf(','), cut.lastIndexOf('；'), cut.lastIndexOf(';'), cut.lastIndexOf('。'), cut.lastIndexOf(' '));
  const base = lastPunch >= cut.length * 0.55 ? cut.slice(0, lastPunch) : cut;
  return `${base.replace(/[，,；;：:\s]+$/,'')}…`;
}
function plainTitle(s = '') {
  return stripNumPrefix(String(s).replace(/[*_`#]/g, '')).replace(/[。.!！?？:：;；]+$/g, '').trim();
}
function displayTitle(raw, max = 22) {
  let t = plainTitle(raw);
  if (!t) t = '未命名演示';
  if (t.length > max) t = clip(t, max).replace(/…$/, '');
  if (t.length > 10) {
    const mid = Math.ceil(t.length / 2);
    let idx = -1;
    for (const ch of ['，', ',', '：', ':', '、', '·', '—', '-', ' ']) {
      const p = t.indexOf(ch, Math.max(3, mid - 5));
      if (p > 2 && p < t.length - 3) { idx = p; break; }
    }
    if (idx < 0) idx = Math.min(t.length - 2, Math.max(4, Math.floor(t.length * 0.5)));
    const a = t.slice(0, idx).trim().replace(/[，,：:、·\s]+$/g, '');
    const b = t.slice(idx + 1).trim();
    if (a.length >= 2 && b.length >= 2) return `${a}\n*${b}*`;
  }
  return t;
}
function splitTitleDesc(raw = '') {
  const t = stripNumPrefix(stripStepMarker(raw));
  if (!t) return { title: '要点', desc: '' };
  const m = t.match(/^(.{2,16}?)[：:]\s*(.{4,})$/);
  if (m) return { title: clip(m[1], 14), desc: clip(m[2], 58) };
  const dash = t.match(/^(.{2,14}?)\s*[—–\-]\s*(.{5,})$/);
  if (dash) return { title: clip(dash[1], 14), desc: clip(dash[2], 58) };
  const p = t.search(/[，,。；;]/);
  if (p >= 3 && p <= 14) {
    return { title: clip(t.slice(0, p), 14), desc: clip(t.slice(p + 1), 58) };
  }
  if (t.length <= 14) return { title: clip(t, 14), desc: '' };
  return { title: clip(t.slice(0, 12), 12), desc: clip(t.slice(12), 58) };
}
function clipRich(s = '', max = 44) {
  const t = String(s ?? '');
  const plainLen = cleanText(t).length;
  if (plainLen <= max) return t;
  // 保守裁剪：对带 * 强调的文本按字符估算，去掉末尾落单的 *
  const clipped = clip(t.replace(/\*/g, ''), max);
  return clipped;
}
function looksEnglish(s = '') {
  const cjk = (String(s).match(/[\u4e00-\u9fff]/g) || []).length;
  return cjk < String(s).length * 0.15;
}

export function inferStyleFromText(styleText = '') {
  const src = String(styleText || '').trim();
  const lower = src.toLowerCase();
  const votes = {};
  const matched = [];
  for (const rule of THEME_RULES) {
    for (const kw of rule.kw) {
      if (!kw) continue;
      if (lower.includes(String(kw).toLowerCase())) {
        votes[rule.id] = (votes[rule.id] || 0) + (kw.length >= 2 ? 2 : 1);
        matched.push(kw);
      }
    }
  }
  let themeId = null;
  let themeExplicit = false;
  const sorted = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  if (sorted.length) {
    themeId = sorted[0][0];
    // 明确的风格名或强匹配（得分 >= 4）才覆盖所选 skill 的主题
    themeExplicit = sorted[0][1] >= 4 || THEME_RULES.some((r) => r.id === themeId && r.kw.some((k) => k.length >= 2 && /[a-z]|style|风/.test(k) && lower.includes(k.toLowerCase())));
  }
  const overrides = {};
  for (const c of COLOR_MAP) {
    if (c.re.test(src)) { overrides.accent = c.hex; matched.push(c.name); break; }
  }
  if (/(衬线|serif|杂志|文艺|人文|书籍)/i.test(src)) overrides.fontMood = 'serif';
  else if (/(等宽|mono|代码|极客|终端)/i.test(src)) overrides.fontMood = 'mono';
  else if (/(手写|粉笔|课堂|kaiti|楷体)/i.test(src)) overrides.fontMood = 'kai';
  else if (/(无衬线|现代|sans|黑体|粗体)/i.test(src)) overrides.fontMood = 'sans';
  else if (/(圆体|圆润)/.test(src)) overrides.radius = 'round';
  if (/(直角|硬朗|锐利|方正|瑞士)/.test(src)) overrides.radius = 'square';
  else if (/(圆角|圆润|柔和|亲切)/.test(src)) overrides.radius = overrides.radius || 'round';
  else if (/(微圆角|轻圆角)/.test(src)) overrides.radius = 'soft';
  if (/(紧凑|信息密度高|干货多|高密度)/.test(src)) overrides.density = 'compact';
  else if (/(舒展|留白|呼吸感|极简)/.test(src)) overrides.density = 'normal';
  if (/(浅色|亮色|白底|浅底|纸感|纸白)/.test(src) && !themeId) themeId = 'swiss';
  if (/(深色|暗色|黑底|黑色背景)/.test(src)) {
    if (!themeId || !['studio', 'terminal', 'signal', 'coral'].includes(themeId)) themeId = themeId || 'studio';
    themeExplicit = true;
  }
  return { themeId, themeExplicit, overrides, matched: [...new Set(matched)].slice(0, 8) };
}

export function shortSkillName(skill) {
  const n = String(skill?.name || '技能');
  return n.split(' · ')[0].replace(/\s*[·\-–—].*$/, '').trim().slice(0, 12) || '技能';
}

/** 将多个 Skill 与自然语言风格合成统一风格计划 */
export function resolveStylePlan({ skills = [], styleText = '' } = {}) {
  const list = (skills || []).filter(Boolean);
  const inferred = inferStyleFromText(styleText);
  const primary = list[0];
  const skillsTheme = list.map((s) => s.styleProfile?.themeId).find((id) => THEME_IDS.includes(id)) || null;
  let themeId = (inferred.themeExplicit && inferred.themeId) ? inferred.themeId : (skillsTheme || inferred.themeId || 'swiss');
  if (!THEME_IDS.includes(themeId)) themeId = 'swiss';
  const overrides = {};
  // 多个 skill 的参数：先选的主 skill 优先
  for (const s of list) {
    const ov = s.styleProfile?.overrides || {};
    for (const [k, v] of Object.entries(ov)) {
      if (v !== undefined && v !== null && v !== '' && overrides[k] === undefined) overrides[k] = v;
    }
  }
  // 自然语言覆盖优先
  for (const [k, v] of Object.entries(inferred.overrides)) if (v !== undefined) overrides[k] = v;
  // 同一主题的 skill 自带 accent 且用户没指定颜色时，使用 accent
  if (!inferred.overrides.accent && !overrides.accent && primary?.accent && primary.styleProfile?.themeId === themeId && !primary.kind?.startsWith?.('builtin')) {
    // GitHub 技能的 accent 仅在显式提供 styleProfile 时由 theme 主题色决定，保守不覆盖
  }
  const preferLayouts = [];
  for (const s of list) {
    for (const k of (s.styleProfile?.preferLayouts || [])) {
      if (!preferLayouts.includes(k)) preferLayouts.push(k);
    }
  }
  if (!preferLayouts.length) preferLayouts.push(...(THEME_DEFAULT_LAYOUTS[themeId] || THEME_DEFAULT_LAYOUTS.swiss));
  const base = getThemeBase(themeId);
  const skillNames = list.map(shortSkillName);
  const summaryParts = [];
  if (skillNames.length) summaryParts.push(`Skill：${skillNames.join(' + ')}`);
  summaryParts.push(`主题：${base.name}（${base.en}）`);
  if (inferred.matched.length) summaryParts.push(`风格词：${inferred.matched.join('、')}`);
  const promptFragments = list.map((s) => {
    const body = (s.files || []).map((f) => f.content).join('\n').slice(0, 900);
    return `【${s.name}】${s.purpose || s.description || ''}\n${body}`;
  }).join('\n\n');
  return {
    themeId,
    theme: { id: themeId, overrides: { ...overrides } },
    overrides: { ...overrides },
    preferLayouts,
    styleText: String(styleText || '').trim(),
    inferred,
    skills: list,
    skillNames,
    summary: summaryParts.join(' · '),
    promptFragments,
  };
}

// ============================================================
//  文档结构分析
// ============================================================
function blocksText(blocks = []) {
  return blocks.map((b) => {
    if (b.type === 'table') return (b.rows || []).map((r) => r.join(' ')).join(' ');
    return cleanText(b.text || '');
  }).filter(Boolean).join(' ');
}
function detectProfile(doc, mode = 'new') {
  const title = doc?.title || '';
  const name = doc?.fileName || '';
  const sample = `${title} ${(doc?.text || '').slice(0, 5000)} ${(doc?.meta?.outline || []).map((h) => h.text).join(' ')}`;
  if (doc?.kind === 'pptx') return { key: 'slides', zh: '演示文稿', en: 'DECK' };
  if (doc?.kind === 'slides') return { key: 'deck', zh: '当前项目', en: 'REFACTOR' };
  const paperScore = (/(摘要|abstract|引言|绪论|研究方法|methodology|研究结果|results|讨论|discussion|结论|conclusion|参考文献|references)/i.test(sample) ? 2 : 0)
    + (/(论文|paper|thesis|研究报告|调研报告|研究$)/i.test(`${name} ${title}`) ? 2 : 0);
  if (doc?.kind === 'pdf' && paperScore >= 2) return { key: 'paper', zh: '研究论文', en: 'PAPER' };
  if (paperScore >= 3) return { key: 'paper', zh: '研究论文', en: 'PAPER' };
  if (doc?.kind === 'docx' && paperScore >= 2) return { key: 'paper', zh: '研究论文', en: 'PAPER' };
  if (doc?.kind === 'markdown' || doc?.kind === 'html' || doc?.kind === 'text' || doc?.kind === 'docx') return { key: 'article', zh: doc.kind === 'docx' ? '文稿' : '文章', en: 'ARTICLE' };
  return { key: 'doc', zh: '文稿', en: 'DOC' };
}

export function extractStats(text = '') {
  const re = /(\d+(?:,\d{3})*(?:\.\d+)?)\s*(%|％|个百分点|倍|万亿元?|亿元|万元|万人|元|万户|万|亿|个|项|人|家|所|次|天|个月|年|小时|分钟|ms|GB|MB|KB|页|种|套|分|points?|x|×)?/gi;
  const out = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(text)) && out.length < 14) {
    const full = m[0];
    const numRaw = m[1];
    let unit = (m[2] || '').replace('％', '%');
    const value = numRaw.replace(/,/g, '');
    const num = Number(value);
    if (!Number.isFinite(num)) continue;
    if (unit === '年' && num >= 1900 && num <= 2100) continue; // “2026 年”这类年份不是指标
    if (!unit) {
      if (num >= 1900 && num <= 2100) continue; // 年份
      if (num < 3) continue;
      if (/^0\d/.test(value)) continue;
      if (value.length === 1 && num < 5 && !/[%倍万亿]/.test(text.slice(m.index + full.length, m.index + full.length + 2))) continue;
    }
    const key = `${value}${unit}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const leftBound = Math.max(-1, ...['。', '；', ';', '\n', '！', '？', '!', '?'].map((ch) => text.lastIndexOf(ch, m.index - 1)));
    const rightBounds = ['。', '；', ';', '\n', '！', '？', '!', '?', '，', ','].map((ch) => { const p = text.indexOf(ch, m.index + full.length); return p === -1 ? Infinity : p; });
    const rightBound = Math.min(...rightBounds, text.length);
    let before = text.slice(leftBound + 1, m.index).replace(/^[（(【\[]+|[，,、：:\s]+$/g, '').trim();
    let after = text.slice(m.index + full.length, rightBound).replace(/^[（(]?[，,、：:\s]+/g, '').trim();
    if (before.length > 16) {
      const p = Math.max(before.lastIndexOf('，'), before.lastIndexOf(','), before.lastIndexOf(' '));
      if (p >= 0) before = before.slice(p + 1).trim();
    }
    if (after.length > 18) after = clip(after, 18);
    const cleanedAfter = after.replace(/^(的|中|里|内|人|家|个|项|次|了)/, '').trim();
    let label = '';
    if (cleanedAfter.length >= 2) label = clip(cleanedAfter, 16);
    else if (before.length >= 2) label = clip(before, 16);
    else label = '关键指标';
    const note = cleanedAfter.length >= 2 && before.length >= 2 ? clip(before, 18) : `DATA ${pad2(out.length + 1)}`;
    const ctx = before + after;
    if (!unit) {
      // 无单位的小数字只在语境明确时保留；否定表达（没有 / 并非 / 不含）一律不算指标
      if (/(没有|没|并非|不是|不含|并未|未|无)/.test(ctx)) continue;
      const strong = /(指标|关键|数据|%|倍|万|亿|满意度|得分|占比|比例|人数|数量|价格|成本|收入|利润|规模|时长|分值|增长率|完成率)/.test(ctx);
      if (!strong && !/(增长|下降|提升|降低|达到|覆盖|包含|共|有|占|为)/.test(ctx)) continue;
    }
    out.push({ value, unit, label, note, raw: cleanText(full) });
  }
  return out;
}

function pointsFromSection(sec, max = 6) {
  const titleNorm = cleanText(sec.title || '').replace(/\s+/g, '');
  const raw = [];
  const push = (t) => {
    const s = cleanText(t);
    if (s.length < 3) return;
    const norm = s.replace(/\s+/g, '');
    if (titleNorm && (norm === titleNorm || norm === `${titleNorm}。`)) return;
    if (!raw.some((x) => x.replace(/\s+/g, '') === norm)) raw.push(s);
  };
  for (const b of sec.blocks || []) {
    if (b.type === 'bullet' || b.type === 'numbered') push(stripNumPrefix(b.text));
  }
  for (const b of sec.blocks || []) {
    if (b.type === 'quote') push(b.text);
  }
  for (const b of sec.blocks || []) {
    if (b.type === 'paragraph') {
      for (const s of splitSentences(b.text)) push(s);
    }
  }
  if (!raw.length) {
    for (const s of splitSentences(blocksText(sec.blocks))) push(s);
  }
  return raw.slice(0, max);
}

function computeSteps(sec) {
  const bullets = (sec.blocks || []).filter((b) => b.type === 'bullet' || b.type === 'numbered').map((b) => cleanText(b.text)).filter((t) => t.length >= 2);
  let raw = [];
  if (bullets.length >= 3) {
    raw = bullets.slice(0, 4);
  } else {
    const text = (sec.blocks || []).filter((b) => b.type === 'paragraph').map((b) => cleanText(b.text)).join(' ');
    const parts = text
      .split(/(?=(?:第[一二三四五六七八九十]{1,3}[步阶段，,、：:]|首先|其次|再次|然后|接着|最后|Step\s*\d+|步骤\s*[一二三四\d]+|\d+[.)、]\s*\S))/i)
      .map((s) => cleanText(s))
      .filter((s) => s.length >= 8);
    if (parts.length >= 3) raw = parts.slice(0, 4);
    else {
      const ss = splitSentences(text);
      if (ss.length >= 3) raw = ss.slice(0, 4);
    }
  }
  if (raw.length < 3) return [];
  return raw.map((r) => {
    const p = splitTitleDesc(r);
    let title = p.title.replace(/^(?:第[一二三四五六七八九十\d]+[步个]?|首先|其次|再次|然后|接着|最后)[，,、：:\s]*/,'').trim();
    if (!title) title = p.title;
    return { title: clip(title, 14), desc: clip(p.desc || r, 52) };
  }).filter((s) => s.title);
}

function buildCompareFromSection(sec, points) {
  const all = points.slice(0, 8);
  if (all.length < 4) return null;
  const half = Math.floor(all.length / 2);
  const leftRaw = all.slice(0, half).slice(0, 3);
  const rightRaw = all.slice(half).slice(0, 3);
  if (leftRaw.length < 2 || rightRaw.length < 2) return null;
  const mkSide = (arr, label) => {
    const first = splitTitleDesc(arr[0]);
    return {
      label,
      title: clip(first.title, 18),
      desc: clip(first.desc || arr[0], 46),
      points: arr.slice(1).map((x) => clip(x, 24)),
    };
  };
  return {
    left: mkSide(leftRaw, 'BEFORE / 现状'),
    right: mkSide(rightRaw, 'AFTER / 新方式'),
  };
}

function keywordsFrom(sec, doc, style, max = 4) {
  const dict = ['人工智能', 'AI', '教育', '研究', '数据', '增长', '用户', '产品', '设计', '管理', '政策', '市场', '技术', '创新', '效率', '风险', '策略', '模型', '方法', '实践', '案例', '数字化', '可持续', '组织', '学习', '教学', '品牌', '营销', '论文', '结论'];
  const text = `${sec.title || ''} ${blocksText(sec.blocks)} ${doc.title || ''}`.slice(0, 2200);
  const tags = [];
  for (const w of dict) if (text.includes(w) && !tags.includes(w)) tags.push(w);
  const titleWord = clip(stripNumPrefix(sec.title || ''), 8);
  if (titleWord && !tags.includes(titleWord)) tags.unshift(titleWord);
  for (const n of style.skillNames || []) if (n && !tags.includes(n)) tags.push(n);
  return tags.slice(0, max);
}

function chooseSectionKind(sec, style, profile) {
  const title = cleanText(sec.title || '');
  const text = blocksText(sec.blocks);
  const hasTable = (sec.blocks || []).some((b) => b.type === 'table' && (b.rows || []).length >= 2);
  if (hasTable) return 'table';
  const stats = extractStats(text);
  const paragraphs = (sec.blocks || []).filter((b) => b.type === 'paragraph').map((b) => cleanText(b.text)).filter(Boolean);
  const bullets = (sec.blocks || []).filter((b) => b.type === 'bullet' || b.type === 'numbered').map((b) => cleanText(b.text)).filter(Boolean);
  const quotes = (sec.blocks || []).filter((b) => b.type === 'quote').map((b) => cleanText(b.text)).filter(Boolean);
  const points = pointsFromSection(sec, 8);
  const steps = computeSteps(sec);
  const prefs = style.preferLayouts || [];
  const has = (k) => prefs.includes(k);

  if (/^(摘要|abstract|核心观点|核心主张|研究问题|问题提出|引言|绪论|introduction|background|研究背景|背景)$/i.test(stripNumPrefix(title).replace(/[:：]$/, '')) && points.length) return 'statement';
  if (quotes.length && paragraphs.length <= 1 && bullets.length <= 1) return 'quote';
  if (/(对比|比较|优劣|利弊|挑战与|问题与对策|机会与|before|after|versus|vs\b|现状与|传统.*(?:vs|与))/i.test(title) && points.length >= 4) {
    const cmp = buildCompareFromSection(sec, points);
    if (cmp) return 'compare';
  }
  if (steps.length >= 3 && /(方法|步骤|流程|路径|阶段|过程|实施|策略|研究设计|研究框架|框架|怎么做|如何|实验设计|技术路线|推进|methodology|method|process|workflow|pipeline)/i.test(`${title} ${text.slice(0, 90)}`)) return 'process';
  if (/(时间线|演进|发展历程|历程|路线图|里程碑|roadmap|timeline)/i.test(title) && steps.length >= 3) return 'timeline';
  if (stats.length >= 3 && /(数据|增长|下降|占比|分布|对比|趋势|结构|表现|结果|效果|指标|调查|统计|分析|发现|numbers|data)/i.test(`${title} ${text.slice(0, 120)}`)) {
    const numericCount = stats.filter((s) => Number.isFinite(Number(s.value))).length;
    if (numericCount >= 3 && has('bars') && stats.filter((s) => s.unit === '%' || s.unit === '' || s.unit === '倍').length >= 2) return 'bars';
    return 'metrics';
  }
  if (stats.length >= 3) return 'metrics';
  if (/(对比|比较|优劣|利弊|挑战与|问题与对策|机会与|before|after|versus|vs\b|现状与)/i.test(title) && points.length >= 4) {
    const cmp = buildCompareFromSection(sec, points);
    if (cmp) return 'compare';
  }
  if (/^(结论|结语|总结|讨论|conclusion|discussion|局限与展望)/i.test(stripNumPrefix(title))) {
    if (points.length >= 3 && has('threeCards')) return 'threeCards';
    return 'statement';
  }
  if (bullets.length >= 3) {
    if (points.length === 3 && has('threeCards')) return 'threeCards';
    if (points.length >= 3 && points.length <= 4 && has('threeCards')) return 'threeCards';
    if (has('twoCol')) return 'twoCol';
    if (points.length >= 3) return 'threeCards';
    return 'twoCol';
  }
  if (points.length >= 3 && has('threeCards') && !has('twoCol')) return 'threeCards';
  if (has('statement') && /(观点|判断|主张|启示|意义|价值|本质)/.test(title)) return 'statement';
  if (has('twoCol') || points.length >= 2) return 'twoCol';
  if (has('statement')) return 'statement';
  return 'twoCol';
}

function buildContentForKind(kind, sec, idx, ctx) {
  const { doc, style, profile, totalSections, withNotes } = ctx;
  const titleRaw = stripNumPrefix(sec.title || '');
  const title = displayTitle(titleRaw || '核心要点', 22);
  const paragraphs = (sec.blocks || []).filter((b) => b.type === 'paragraph').map((b) => cleanText(b.text)).filter(Boolean);
  const bullets = (sec.blocks || []).filter((b) => b.type === 'bullet' || b.type === 'numbered').map((b) => cleanText(b.text)).filter(Boolean);
  const quotes = (sec.blocks || []).filter((b) => b.type === 'quote').map((b) => cleanText(b.text)).filter(Boolean);
  const tables = (sec.blocks || []).filter((b) => b.type === 'table' && (b.rows || []).length >= 2).map((b) => b.rows);
  const text = blocksText(sec.blocks);
  const points = pointsFromSection(sec, 8);
  const stats = extractStats(text);
  const steps = computeSteps(sec);
  const kicker = `${profile.zh} · ${pad2(idx + 1)}`;
  const firstPara = paragraphs[0] || bullets[0] || quotes[0] || points[0] || '';
  const subtitle = clip(firstPara, 52) || `围绕「${clip(titleRaw || '本部分', 14)}」的关键要点`;
  const noteText = buildSectionNotes(sec, points, withNotes);

  switch (kind) {
    case 'statement': {
      const quoteSrc = quotes[0] || points[0] || firstPara || titleRaw;
      const quote = clipRich(quoteSrc, 34);
      const restSentences = [];
      for (const p of paragraphs) for (const s of splitSentences(p)) if (cleanText(s) !== cleanText(quoteSrc)) restSentences.push(s);
      for (const b of bullets) if (cleanText(b) !== cleanText(quoteSrc)) restSentences.push(b);
      const summary = clip(restSentences.join(' '), 96) || clip(text, 96);
      return {
        content: {
          kicker: `${profile.en} THESIS · ${pad2(idx + 1)}`,
          quote,
          summary: summary || '把这一部分的核心判断放在这里，再用一两句话解释它为什么重要。',
          tags: keywordsFrom(sec, doc, style, 3),
        },
        title: plainTitle(quote).slice(0, 22) || titleRaw,
        notes: noteText,
      };
    }
    case 'quote': {
      const q = quotes[0] || points[0] || firstPara || titleRaw;
      const titleWord = plainTitle(doc.title || 'Power HTML');
      const initials = looksEnglish(titleWord) ? titleWord.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() : titleWord.slice(0, 2);
      return {
        content: { kicker: 'QUOTE · 原文摘录', quote: clipRich(q, 40), by: clip(doc.title || '原文稿', 18), role: '摘自原文稿', initials: initials || 'PH' },
        title: clip(plainTitle(q), 20),
        notes: noteText,
      };
    }
    case 'threeCards': {
      const src = points.length >= 3 ? points.slice(0, 3) : [...points, ...splitSentences(`${subtitle} ${text}`)].slice(0, 3);
      const items = src.map((p, i) => {
        const td = splitTitleDesc(p);
        return {
          num: pad2(i + 1),
          title: clip(td.title || `要点 ${pad2(i + 1)}`, 12),
          desc: clip(td.desc || p, 46) || clip(p, 46),
          tag: `POINT ${pad2(i + 1)}`,
        };
      });
      while (items.length < 3) items.push({ num: pad2(items.length + 1), title: '补充要点', desc: clip(text, 40), tag: `POINT ${pad2(items.length + 1)}` });
      return {
        content: { kicker, title, subtitle, items },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'twoCol': {
      const srcBullets = bullets.length ? bullets : [];
      const combined = [];
      for (const b of srcBullets) combined.push(clip(stripNumPrefix(b), 40));
      if (combined.length < 2) {
        for (const p of paragraphs) for (const s of splitSentences(p)) if (!combined.includes(clip(s, 40))) combined.push(clip(s, 40));
      }
      for (const p of points) { const c = clip(p, 40); if (combined.length < 4 && !combined.includes(c)) combined.push(c); }
      const list = [...new Set(combined)].slice(0, 4);
      return {
        content: {
          kicker, title, subtitle,
          bullets: list.length ? list : [clip(text, 38) || '要点一', clip(doc.title || '核心观点', 32)],
          visualNumber: pad2(idx + 1),
          visualLabel: `FIG. ${pad2(idx + 1)} — ${String(profile.en)}`,
        },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'metrics': {
      const chosen = stats.slice(0, 4);
      while (chosen.length < 3) chosen.push({ value: '01', unit: '个', label: clip(titleRaw, 12) || '核心要点', note: `DATA ${pad2(chosen.length + 1)}` });
      const allSentences = splitSentences(text);
      const insightSrc = [...allSentences].reverse().find((s) => !/\d/.test(s) || s.length > 18) || subtitle;
      return {
        content: {
          kicker: `${profile.en} · DATA ${pad2(idx + 1)}`, title, subtitle,
          stats: chosen.map((s, i) => ({ value: s.value, unit: s.unit || '', label: clip(s.label || '关键指标', 16), note: clip(s.note || `DATA ${pad2(i + 1)}`, 18) })),
          insight: clip(insightSrc, 76) || '数字说明：以上指标均摘自原文稿。',
          badge: 'SOURCE DATA',
        },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'bars': {
      const numeric = stats.filter((s) => Number.isFinite(Number(s.value))).slice(0, 6);
      const bars = numeric.map((s) => ({ label: clip(s.label, 12), value: Math.abs(Number(s.value)), display: `${s.value}${s.unit === '％' ? '%' : s.unit || ''}` }));
      if (bars.length < 3) return buildContentForKind('metrics', sec, idx, ctx);
      const allSentences = splitSentences(text);
      const insightSrc = [...allSentences].reverse().find((s) => s.length >= 10) || subtitle;
      return {
        content: {
          kicker: `${profile.en} · SIGNAL ${pad2(idx + 1)}`, title, subtitle,
          insight: clip(insightSrc, 84) || '差距最大的两项，往往藏着最值得讲的洞察。',
          bars, axis: 'INDEX / 原文数据',
        },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'process': {
      const src = steps.length >= 3 ? steps.slice(0, 4) : computeSteps({ blocks: [{ type: 'bullet', text: points[0] || titleRaw }, ...points.slice(1).map((p) => ({ type: 'bullet', text: p }))] });
      const use = src.length >= 3 ? src : [0, 1, 2].map((i) => ({ title: clip(points[i] || titleRaw, 12), desc: clip(points[i + 1] || text, 46) }));
      const allSentences = splitSentences(text);
      return {
        content: {
          kicker: `${profile.en} · PROCESS ${pad2(idx + 1)}`, title, subtitle,
          steps: use.slice(0, 4).map((s, i) => ({ title: clip(s.title, 14), desc: clip(s.desc || text, 50), tag: `STEP ${pad2(i + 1)}` })),
          callout: clip(allSentences[allSentences.length - 1] || subtitle, 68),
          badge: `${use.length} STEPS`,
        },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'timeline': {
      const use = steps.length >= 3 ? steps.slice(0, 4) : [];
      const list = use.length ? use : [0, 1, 2].map((i) => ({ title: clip(points[i] || titleRaw, 12), desc: clip(points[i + 1] || text, 46) }));
      return {
        content: {
          kicker: `${profile.en} · TIMELINE ${pad2(idx + 1)}`, title, subtitle,
          steps: list.slice(0, 4).map((s, i) => ({ phase: `PHASE ${pad2(i + 1)}`, title: clip(s.title, 14), desc: clip(s.desc || text, 50) })),
          callout: clip(splitSentences(text).pop() || subtitle, 68),
        },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'compare': {
      const cmp = buildCompareFromSection(sec, points) || (() => {
        const h = Math.max(2, Math.floor(points.length / 2));
        const left = points.slice(0, h), right = points.slice(h);
        const mk = (arr, label) => { const f = splitTitleDesc(arr[0] || '现状'); return { label, title: clip(f.title, 18), desc: clip(f.desc || arr[0] || '', 44), points: arr.slice(1, 4).map((x) => clip(x, 24)) }; };
        return { left: mk(left, 'BEFORE / 现状'), right: mk(right.length ? right : points.slice(0, 2), 'AFTER / 新方式') };
      })();
      return {
        content: { kicker: `${profile.en} · COMPARE ${pad2(idx + 1)}`, title, subtitle, left: cmp.left, right: cmp.right },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'table': {
      const rows0 = tables[0] || [['维度', '说明'], ['数据', clip(text, 20)]];
      const headers = (rows0[0] || []).slice(0, 5).map((c) => clip(c, 14));
      const rows = rows0.slice(1, 6).map((r) => headers.map((_, j) => clip(r[j] || '', 24)));
      return {
        content: {
          kicker: `${profile.en} · TABLE ${pad2(idx + 1)}`, title, subtitle,
          headers: headers.length >= 2 ? headers : ['维度', '内容'],
          rows: rows.length ? rows : [['数据', clip(text, 22)]],
        },
        title: plainTitle(title),
        notes: noteText,
      };
    }
    case 'section': {
      return {
        content: { kicker: `${profile.en} · PART ${pad2(idx + 1)}`, title: plainTitle(titleRaw) || '章节', subtitle, number: pad2(idx + 1), chapterTag: profile.en },
        title: plainTitle(titleRaw) || '章节',
        notes: noteText,
      };
    }
    case 'imageHero':
      return { content: { kicker, title, subtitle }, title: plainTitle(title), notes: noteText };
    default:
      return buildContentForKind('twoCol', sec, idx, ctx);
  }
}

function buildSectionNotes(sec, points, withNotes = true) {
  if (!withNotes) return '';
  const text = points.slice(0, 2).map((p) => clip(p, 60)).join('；') || clip(blocksText(sec.blocks), 110);
  const title = clip(stripNumPrefix(sec.title || '本部分'), 18);
  return text ? `讲解提示：围绕「${title}」展开。原文要点：${clip(text, 140)}` : `讲解提示：围绕「${title}」展开，结合页面上的要点举例说明。`;
}

// ============================================================
//  章节切分 / 合并 / 拆分
// ============================================================
export function sectionsFromBlocks(blocks = []) {
  const sections = [];
  let lead = [];
  let cur = null;
  for (const b of blocks || []) {
    if (b.type === 'heading') {
      if (cur && (cur.blocks.length || cur.title)) sections.push(cur);
      cur = { title: stripNumPrefix(b.text), rawTitle: cleanText(b.text), level: b.level || 1, blocks: [] };
    } else if (!cur) {
      lead.push(b);
    } else {
      cur.blocks.push(b);
    }
  }
  if (cur && (cur.blocks.length || cur.title)) sections.push(cur);

  // 去掉没有正文的空标题（通常是文档里的一级/二级章节壳）
  let list = sections.filter((s) => blocksText(s.blocks).trim().length >= 8);
  if (!list.length) {
    // 没有标题的纯文本：按段落 / 句子分块
    const all = cur ? [...lead, ...cur.blocks] : lead;
    const chunked = chunkBlocks(all, 420);
    list = chunked.map((blk) => {
      const first = blocksText(blk);
      return { title: clip(splitSentences(first)[0] || '核心内容', 16), rawTitle: '', blocks: blk };
    });
    lead = [];
  }
  // 合并过短的小节
  const merged = [];
  for (const s of list) {
    const txtLen = blocksText(s.blocks).trim().length;
    if (txtLen < 26 && merged.length) {
      merged[merged.length - 1].blocks.push(...s.blocks);
    } else {
      merged.push({ ...s });
    }
  }
  // 太长的小节先在内部拆分
  const expanded = [];
  for (const s of merged) expanded.push(...splitSingleSection(s, 520));
  // 前置导语：较长时成为第一页，否则作为封面副标题
  const leadText = blocksText(lead).trim();
  let coverSubtitle = clip(firstUsefulSentence(leadText), 54);
  if (leadText.length >= 260) {
    expanded.unshift({ title: clip(splitSentences(leadText)[0] || '背景与问题', 16), rawTitle: '', blocks: lead, isLead: true });
    coverSubtitle = '';
  }
  if (!coverSubtitle) {
    const firstSec = expanded[0];
    const firstText = firstSec ? blocksText(firstSec.blocks) : '';
    coverSubtitle = clip(firstUsefulSentence(firstText) || (docSafeTitle(blocks, list)), 54);
  }
  return { lead, sections: expanded, coverSubtitle };
}
function docSafeTitle(blocks, list) { return ''; }
function firstUsefulSentence(text = '') {
  const ss = splitSentences(text).filter((s) => s.length >= 8);
  return ss[0] || cleanText(text).slice(0, 60);
}
function chunkBlocks(blocks = [], limit = 400) {
  const chunks = [];
  let cur = [];
  let curLen = 0;
  const flush = () => { if (cur.length) { chunks.push(cur); cur = []; curLen = 0; } };
  for (const b of blocks || []) {
    const len = blocksText([b]).length;
    if (b.type === 'table') { flush(); chunks.push([b]); continue; }
    if (curLen + len > limit && cur.length) flush();
    cur.push(b); curLen += len;
  }
  flush();
  return chunks.length ? chunks : [blocks];
}
function splitSingleSection(sec, limit = 520) {
  const txt = blocksText(sec.blocks);
  if (txt.length <= limit || (sec.blocks || []).length < 3) return [sec];
  const chunks = chunkBlocks(sec.blocks, Math.max(260, Math.floor(limit * 0.85)));
  if (chunks.length <= 1) return [sec];
  return chunks.map((blk, i) => {
    if (i === 0) return { ...sec, blocks: blk };
    const t = firstUsefulSentence(blocksText(blk));
    return { title: clip(t || `${sec.title}（续）`, 16), rawTitle: '', blocks: blk, continuationOf: sec.title };
  });
}
function mergeSections(sections, maxN) {
  if (sections.length <= maxN) return sections;
  const out = [];
  const n = sections.length;
  for (let i = 0; i < maxN; i++) {
    const start = Math.floor((i * n) / maxN);
    const end = Math.floor(((i + 1) * n) / maxN);
    const group = sections.slice(start, end);
    if (!group.length) continue;
    out.push({ title: group[0].title, rawTitle: group[0].rawTitle, level: group[0].level, blocks: group.flatMap((g) => g.blocks || []), mergedTitles: group.map((g) => g.title) });
  }
  return out;
}

// ============================================================
//  离线生成：普通文稿 / 论文 / 文章 / PPTX
// ============================================================
function coverTagsFrom(doc, style, profile) {
  const tags = [];
  const add = (t) => { const v = clip(cleanText(t), 12); if (v && !tags.includes(v) && tags.length < 4) tags.push(v); };
  add(profile.zh);
  for (const n of style.skillNames || []) add(n);
  const dict = ['人工智能', 'AI', '教育', '数据', '研究', '设计', '品牌', '技术', '增长', '管理', '政策', '数字化'];
  const text = `${doc.title || ''} ${(doc.text || '').slice(0, 1000)}`;
  for (const w of dict) if (text.includes(w)) add(w);
  add('一键生成');
  return tags.slice(0, 4);
}

function makeClosingContent(doc, style, profile, total, lastSentences) {
  const academic = profile.key === 'paper';
  const titleRaw = academic ? '汇报完毕\n*敬请指正*' : (profile.key === 'deck' ? '风格重构完成\n*继续打磨*' : '谢谢聆听\n*欢迎交流*');
  const tags = [];
  for (const n of style.skillNames || []) if (!tags.includes(n)) tags.push(n);
  tags.push('Power HTML');
  return {
    kicker: `THANK YOU · ${profile.zh}`,
    title: titleRaw,
    subtitle: clip(lastSentences || (academic ? '感谢聆听，欢迎各位老师批评指正。' : '把想法讲清楚，把每一页做成作品。'), 74),
    tags: tags.slice(0, 4),
    number: pad2(total),
    footer: `${clip(doc.title || 'Power HTML', 22)} · Power HTML`,
  };
}

function makeCoverContent(doc, style, profile, subtitle, totalHint) {
  const title = displayTitle(doc.title || doc.fileName || '未命名演示', 24);
  const sub = clip(subtitle, 58) || (totalHint ? `由原文件自动提炼为 ${totalHint} 个部分，一键生成可编辑的 HTML 演示。` : '由原文件一键生成的可编辑 HTML 演示。');
  return {
    kicker: `${profile.zh} · ${String(profile.en)} ${new Date().getFullYear()}`,
    title,
    subtitle: sub,
    tags: coverTagsFrom(doc, style, profile),
  };
}

function buildSectionsDeck(doc, style, options, profile, meta) {
  const pageMode = options.pageMode ?? 'auto';
  const maxSlides = pageMode === 'auto' ? null : Math.max(4, Math.min(20, Number(pageMode) || 8));
  const charCount = Number(doc.meta?.charCount) || (doc.text || '').length;
  const structured = sectionsFromBlocks(doc.blocks || []);
  let sections = structured.sections;
  if (!sections.length) {
    const blk = (doc.blocks || []).length ? doc.blocks : [{ type: 'paragraph', text: doc.text || doc.title || '暂无内容' }];
    sections = chunkBlocks(blk, 420).map((b) => ({ title: clip(firstUsefulSentence(blocksText(b)) || '核心内容', 16), blocks: b }));
  }
  const autoTarget = Math.min(13, Math.max(5, 2 + (sections.length >= 3 ? 1 : 0) + Math.min(8, sections.length)));
  if (sections.length > 8) {
    // 即使自动模式也避免超过 8 个正文页
  }
  const chosenMax = maxSlides || autoTarget;
  const agendaOn = sections.length >= 3 && chosenMax >= 5;
  const allowedMiddle = Math.max(1, chosenMax - 2 - (agendaOn ? 1 : 0));
  if (sections.length > allowedMiddle) sections = mergeSections(sections, allowedMiddle);
  else if (sections.length < allowedMiddle && charCount > 1200) {
    // 长文稿：继续拆分较长的小节，补足页数
    let guard = 0;
    while (sections.length < allowedMiddle && guard < 20) {
      guard++;
      let bestIdx = -1; let bestLen = 0;
      sections.forEach((s, i) => { const l = blocksText(s.blocks).length; if (l > bestLen && l > 240) { bestLen = l; bestIdx = i; } });
      if (bestIdx < 0) break;
      const parts = splitSingleSection(sections[bestIdx], Math.floor(bestLen / 2) + 120);
      if (parts.length <= 1) break;
      sections.splice(bestIdx, 1, ...parts);
    }
  }
  const total = 2 + (agendaOn ? 1 : 0) + sections.length;
  const slides = [];
  const brand = options.brand || 'POWER HTML';
  const coverSub = structured.coverSubtitle || clip(firstUsefulSentence((doc.blocks || []).map((b) => b.text || '').join(' ')), 56);
  const coverContent = makeCoverContent(doc, style, profile, coverSub, sections.length);
  slides.push(makeSlide({ kind: 'cover', content: { ...coverContent, notes: options.authorNotes ? `开场：介绍《${clip(doc.title, 24)}》的主题与结构（共 ${sections.length} 个部分），告诉听众最后会给出结论。` : '' }, index: 0, total, meta: { brand, issue: '01' }, withAnimations: options.withAnimations !== false }));
  let slideIdx = 1;
  if (agendaOn) {
    const items = sections.slice(0, 6).map((s, i) => {
      const first = pointsFromSection(s, 1)[0] || '';
      return { title: clip(stripNumPrefix(s.title || `第 ${i + 1} 部分`), 16), desc: clip(first, 28) };
    });
    slides.push(makeSlide({
      kind: 'agenda',
      content: {
        kicker: `AGENDA · ${profile.en} ${pad2(sections.length)} PARTS`,
        title: profile.key === 'paper' ? '研究脉络\n*一页看懂*' : '本次分享的\n*几个部分*',
        subtitle: clip(coverSub || `围绕「${clip(doc.title, 18)}」展开 ${sections.length} 个部分`, 56),
        items,
        notes: options.authorNotes ? `目录：快速带过 ${sections.length} 个部分，每部分只给一个关键词，提示重点在哪里。` : '',
      },
      index: slideIdx, total, meta: { brand, issue: pad2(slideIdx + 1) }, withAnimations: options.withAnimations !== false,
    }));
    slideIdx++;
  }
  const ctxBase = { doc, style, profile, totalSections: sections.length, withNotes: options.authorNotes !== false };
  const sectionSlides = [];
  sections.forEach((sec, i) => {
    const kind = chooseSectionKind(sec, style, profile);
    const built = buildContentForKind(kind, sec, i, ctxBase);
    const slide = makeSlide({
      kind,
      content: built.content,
      index: slideIdx + i,
      total,
      meta: { brand, issue: pad2(slideIdx + i + 1) },
      withAnimations: options.withAnimations !== false,
    });
    if (built.title) slide.title = built.title;
    if (options.authorNotes === false) slide.notes = '';
    else if (!slide.notes || /^(先停顿|快速带过|按顺序讲三个支柱|先指图再讲文字|每个数字只讲|强调阶段|先讲左边|每一步用一句|先让听众看|不要逐格念|用一句明确|让画面停留)/.test(slide.notes || '')) slide.notes = built.notes || slide.notes;
    sectionSlides.push(slide);
  });
  slides.push(...sectionSlides);
  // 结尾页
  const lastSec = sections[sections.length - 1];
  const lastPoints = lastSec ? pointsFromSection(lastSec, 4) : [];
  const closingContent = makeClosingContent(doc, style, profile, total, lastPoints.slice(0, 2).join('；'));
  const closingNote = options.authorNotes !== false ? '收尾：总结核心结论，用一句话给出行动建议，并留出提问时间。' : '';
  slides.push(makeSlide({
    kind: 'closing',
    content: { ...closingContent, notes: closingNote },
    index: total - 1, total, meta: { brand, issue: pad2(total) }, withAnimations: options.withAnimations !== false,
  }));
  return { slides, sections, agendaOn };
}

function sourceSlideBlocks(slide) {
  if (Array.isArray(slide.blocks) && slide.blocks.length) return slide.blocks;
  const blocks = [];
  for (const t of slide.bullets || []) blocks.push({ type: 'bullet', text: cleanText(t) });
  for (const tbl of slide.tables || []) if (Array.isArray(tbl) && tbl.length >= 2) blocks.push({ type: 'table', rows: tbl });
  if (!blocks.length && slide.paragraphs) for (const p of slide.paragraphs) blocks.push({ type: 'paragraph', text: cleanText(p) });
  return blocks;
}

function buildSlidesModeDeck(doc, style, options, profile, meta) {
  const sourceSlides = (doc.slides || []).filter((s) => s && (s.title || (s.bullets || []).length));
  const pageMode = options.pageMode ?? 'auto';
  const maxSlides = pageMode === 'auto' ? null : Math.max(4, Math.min(20, Number(pageMode) || 8));
  const brand = options.brand || 'POWER HTML';
  const src = sourceSlides.length ? sourceSlides : [{ title: doc.title || '未命名演示', bullets: [clip(doc.text || '', 60)] }];

  // 封面
  const coverTitle = plainTitle(doc.title || src[0].title || '未命名演示');
  const firstBullets = (src[0].bullets || []).map(cleanText).filter(Boolean);
  const coverBlocks = sourceSlideBlocks(src[0]).filter((b) => b.type !== 'table');
  const coverSub = clip(firstBullets[0] || blocksText(coverBlocks.filter((b) => cleanText(b.text) !== coverTitle)) || '', 56);
  let totalSections = Math.max(1, src.length - 1);
  let middleSrc = src.slice(1);

  // 如果末页明显是 closing，则用它做结尾内容
  let closingSeed = null;
  const lastSrc = middleSrc[middleSrc.length - 1];
  if (lastSrc && (/^(谢谢|感谢|thank|q\s*&\s*a|结束|敬请指正|the end|谢谢观看)/i.test(cleanText(lastSrc.title || '')) || lastSrc.originalKind === 'closing')) {
    closingSeed = lastSrc;
    middleSrc = middleSrc.slice(0, -1);
  }

  const agendaOn = middleSrc.length >= 3 && (!maxSlides || maxSlides >= 5);
  let chosenMax = maxSlides || Math.min(12, Math.max(5, 2 + (agendaOn ? 1 : 0) + Math.min(8, middleSrc.length)));
  const allowed = Math.max(1, chosenMax - 2 - (agendaOn ? 1 : 0));
  if (middleSrc.length > allowed) middleSrc = middleSrc.slice(0, allowed);
  totalSections = middleSrc.length;
  const total = 2 + (agendaOn ? 1 : 0) + totalSections;

  const slides = [];
  const coverContent = makeCoverContent({ ...doc, title: coverTitle || doc.title }, style, profile, coverSub, Math.max(1, middleSrc.length));
  slides.push(makeSlide({
    kind: 'cover',
    content: { ...coverContent, notes: options.authorNotes !== false ? `开场：介绍《${clip(coverTitle, 24)}》的主题与结构，共 ${middleSrc.length} 个部分。` : '' },
    index: 0, total, meta: { brand, issue: '01' }, withAnimations: options.withAnimations !== false,
  }));
  let cursor = 1;
  if (agendaOn) {
    const items = middleSrc.slice(0, 6).map((s) => ({ title: clip(stripNumPrefix(s.title || '未命名'), 16), desc: clip((s.bullets || [])[0] || '', 26) }));
    slides.push(makeSlide({
      kind: 'agenda',
      content: {
        kicker: `AGENDA · ${profile.en} ${pad2(middleSrc.length)} PARTS`,
        title: profile.key === 'deck' ? '重新编排后的\n*页面结构*' : `这场演示的\n*${middleSrc.length} 个部分*`,
        subtitle: clip(coverSub || doc.title || '', 54),
        items,
        notes: options.authorNotes !== false ? '目录：快速带过各部分，提示听众重点在哪里。' : '',
      },
      index: cursor, total, meta: { brand, issue: pad2(cursor + 1) }, withAnimations: options.withAnimations !== false,
    }));
    cursor++;
  }
  const ctxBase = { doc, style, profile, totalSections: middleSrc.length, withNotes: options.authorNotes !== false };
  const sectionSlides = middleSrc.map((ss, i) => {
    const blocks = sourceSlideBlocks(ss);
    const sec = { title: stripNumPrefix(ss.title || `第 ${i + 1} 部分`), blocks };
    const kind = chooseSectionKind(sec, style, profile);
    const built = buildContentForKind(kind, sec, i, ctxBase);
    const slide = makeSlide({
      kind, content: built.content, index: cursor + i, total,
      meta: { brand, issue: pad2(cursor + i + 1) }, withAnimations: options.withAnimations !== false,
    });
    if (built.title) slide.title = built.title;
    slide.notes = options.authorNotes === false ? '' : (ss.notes || built.notes || slide.notes);
    return slide;
  });
  slides.push(...sectionSlides.filter(Boolean));

  // 结尾
  let closingSubtitle = '';
  if (closingSeed) {
    closingSubtitle = clip((closingSeed.bullets || []).join('；'), 64);
  } else if (middleSrc.length) {
    const lastBlocks = sourceSlideBlocks(middleSrc[middleSrc.length - 1]);
    closingSubtitle = clip(firstUsefulSentence(blocksText(lastBlocks)), 64);
  }
  const closingContent = makeClosingContent({ ...doc, title: coverTitle || doc.title }, style, profile, total, closingSubtitle);
  slides.push(makeSlide({
    kind: 'closing',
    content: { ...closingContent, notes: options.authorNotes !== false ? '收尾：总结要点，给出下一步行动，感谢聆听并邀请提问。' : '' },
    index: total - 1, total, meta: { brand, issue: pad2(total) }, withAnimations: options.withAnimations !== false,
  }));
  return { slides, sections: middleSrc.map((s) => ({ title: s.title })), agendaOn };
}

export function buildOfflineDeck({ doc, style, options = {} }) {
  const profile = detectProfile(doc, options.mode);
  let built;
  if (doc.slides?.length) built = buildSlidesModeDeck(doc, style, options, profile, {});
  else built = buildSectionsDeck(doc, style, options, profile, {});
  return { slides: built.slides, plan: { profile: profile.key, profileLabel: profile.zh, sectionCount: built.sections.length, agendaOn: built.agendaOn, pageCount: built.slides.length } };
}

// ============================================================
//  从当前项目提取结构化文稿（用于重构）
// ============================================================
export function slideBlocksFromHtml(slide) {
  const kind = slide.kind || '';
  const html = String(slide.html || '');
  try {
    const body = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;
    body.querySelectorAll('style,script').forEach((n) => n.remove());
    const titleNorm = plainTitle(slide.title || '');
    if (kind === 'table') {
      const rows = [];
      body.querySelectorAll('table tr').forEach((tr) => {
        const cells = [...tr.querySelectorAll('th,td')].map((c) => cleanText(c.textContent)).filter(Boolean);
        if (cells.length) rows.push(cells);
      });
      const extra = [...body.querySelectorAll('.ph-sub, .ph-body')].map((n) => cleanText(n.textContent)).filter(Boolean);
      const blocks = [];
      if (rows.length >= 2) blocks.push({ type: 'table', rows: rows.slice(0, 8) });
      for (const e of extra) blocks.push({ type: 'paragraph', text: e });
      if (blocks.length) return blocks;
    }
    const selectors = kind === 'metrics'
      ? ['.ph-sub', '.ph-body', '.ph-stat', '.ph-card-foot']
      : kind === 'compare'
        ? ['.ph-sub', '.ph-card h3', '.ph-card p']
        : ['.ph-sub', '.ph-quote', '.ph-body', '.ph-card h3', '.ph-card p', '.ph-attrib', '.ph-stat', '.ph-pill', '.ph-tag'];
    const lines = [];
    const seen = new Set();
    const push = (t) => {
      const s = cleanText(t);
      if (s.length < 2) return;
      if (s === titleNorm || s.startsWith('POWER HTML') || /^\d+\s*\/\s*\d+$/.test(s)) return;
      if (seen.has(s)) return;
      seen.add(s);
      lines.push(s);
    };
    body.querySelectorAll(selectors.join(',')).forEach((n) => {
      // 避免父节点和子节点重复：仅取叶级文本
      if (n.querySelector('p,h3,.ph-stat')) return;
      push(n.textContent);
    });
    const blocks = [];
    const use = lines.slice(0, 8);
    for (const l of use) blocks.push({ type: 'bullet', text: l });
    if (!blocks.length) {
      const plain = extractPlainTextFromHtml(html);
      for (const s of splitSentences(plain)) {
        if (s.length >= 4 && s !== titleNorm) blocks.push({ type: 'paragraph', text: s });
      }
    }
    return blocks;
  } catch {
    const plain = extractPlainTextFromHtml(html);
    return splitSentences(plain).map((t) => ({ type: 'paragraph', text: t }));
  }
}

export function buildDocFromProject(project) {
  const slides = (project.slides || []).map((s, i) => {
    const blocks = slideBlocksFromHtml(s);
    return {
      index: i + 1,
      title: plainTitle(s.title || `第 ${i + 1} 页`) || `第 ${i + 1} 页`,
      bullets: blocks.filter((b) => b.type === 'bullet').map((b) => b.text),
      tables: blocks.filter((b) => b.type === 'table').map((b) => b.rows),
      blocks,
      notes: s.notes || '',
      originalKind: s.kind || 'custom',
    };
  });
  const text = slides.map((s) => `${s.title}\n${blocksText(s.blocks)}`).join('\n');
  return {
    fileName: `${project.name || '项目'}.pptx`,
    kind: 'slides',
    title: project.name || '未命名演示',
    blocks: slides.flatMap((s) => [{ type: 'heading', level: 1, text: s.title }, ...s.blocks]),
    slides,
    text,
    meta: { charCount: text.length, wordCount: text.length, headingCount: slides.length, tableCount: slides.reduce((n, s) => n + s.tables.length, 0), slideCount: slides.length, outline: slides.map((s) => ({ level: 1, text: s.title })) },
  };
}

// ============================================================
//  云端 AI：Skill 推荐 & 深度生成
// ============================================================
function parseJsonLoose(text = '') {
  let t = String(text || '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try { return JSON.parse(t); } catch { /* try extract */ }
  const s = t.indexOf('{');
  const e = t.lastIndexOf('}');
  if (s >= 0 && e > s) {
    const body = t.slice(s, e + 1);
    try { return JSON.parse(body); } catch { /* try trailing comma cleanup */ }
    try { return JSON.parse(body.replace(/,\s*([}\]])/g, '$1')); } catch { /* ignore */ }
  }
  throw new Error('模型返回的内容不是有效 JSON');
}

function skillCatalogText(skills = []) {
  return skills.map((s) => `- id=${s.id} ｜ ${s.name} ｜ 主题≈${s.styleProfile?.themeId || '—'} ｜ 用途：${clip(s.purpose || s.description || '', 72)} ｜ 标签：${(s.tags || []).join('/')}`).join('\n');
}

export function recommendSkillsLocal({ doc, skills = [], styleText = '', mode = 'new' }) {
  const inferred = inferStyleFromText(styleText);
  const profile = detectProfile(doc, mode);
  const text = `${doc?.title || ''} ${(doc?.meta?.outline || []).map((o) => o.text).join(' ')} ${(doc?.text || '').slice(0, 4000)}`;
  const styleLower = String(styleText || '').toLowerCase();
  const stats = extractStats(text);
  const tableCount = Number(doc?.meta?.tableCount) || 0;
  const scored = skills.map((sk, order) => {
    let score = 0.15 - order * 0.001;
    const reasons = [];
    const themeId = sk.styleProfile?.themeId;
    const hay = `${sk.name} ${sk.description || ''} ${sk.purpose || ''} ${(sk.tags || []).join(' ')}`.toLowerCase();
    if (inferred.themeId && themeId === inferred.themeId) { score += inferred.themeExplicit ? 6 : 3; reasons.push('匹配风格描述'); }
    for (const kw of (THEME_RULES.find((r) => r.id === themeId)?.kw || [])) {
      if (kw.length >= 2 && styleLower.includes(String(kw).toLowerCase())) { score += 2; reasons.push(`命中「${kw}」`); break; }
    }
    const hasTheme = (id) => themeId === id;
    const docLow = text.toLowerCase();
    if (profile.key === 'paper') {
      if (hasTheme('signal')) score += 4;
      if (hasTheme('swiss')) score += 3;
      if (/data|数据/.test(hay)) score += 3;
      if (hasTheme('ink')) score += 1;
    }
    if (profile.key === 'slides') {
      if (hasTheme('swiss')) score += 2;
      if (hasTheme('studio')) score += 1.5;
      if (hasTheme('ink')) score += 1;
    }
    if (profile.key === 'deck') {
      if (hasTheme('swiss')) score += 1.5;
      if (hasTheme('studio')) score += 1.5;
    }
    if (profile.key === 'article') {
      if (hasTheme('ink')) score += 4;
      if (hasTheme('coral')) score += 2;
      if (hasTheme('cobalt')) score += 2;
    }
    // 只有数据 / 研究 / 网格类技能才因“含数据表格”加分，避免发布、品牌等技能被误选
    if (stats.length >= 4 || tableCount > 0) {
      if (hasTheme('signal') || hasTheme('swiss') || /^(data|数据)/i.test(sk.name || '')) { score += 4; reasons.push('含数据/表格'); }
    }
    const techHit = /(人工智能|\bai\b|代码|编程|算法|技术|开发者|工程|大模型|agent|软件|系统架构)/i.test(text);
    if (techHit && (hasTheme('terminal') || /terminal|极客|代码/.test(hay))) { score += 4; reasons.push('技术/AI 主题'); }
    // 教学类技能只给真正的课堂 / 说课 / 课程内容加分；研究论文标题里的“教育”不等于说课
    const teachStyle = /(课堂|说课|课程|教案|教学|手写|粉笔|讲课|板书|培训课件)/.test(styleText)
      || /(说课|课堂|教案|教学课件|教学设计|课程设计|讲课|培训课件|课程)/.test(doc?.title || '');
    const classHit = /(教学|课堂|课程|说课|教师|教育|学生|培训|教案|学习)/.test(text);
    if (classHit && teachStyle && (profile.key !== 'paper' || /(说课|课堂|教案|教学|课程|讲课)/.test(`${styleText} ${doc?.title || ''}`)) && (hasTheme('chalk') || /课堂|教学/.test(hay))) { score += 4.5; reasons.push('教学/课程主题'); }
    const brandHit = /(品牌|营销|活动|小红书|公众号|种草|产品发布|用户增长|社群|传播)/.test(text);
    if (brandHit && (hasTheme('coral') || /品牌|海报|营销/.test(hay))) { score += 3.5; reasons.push('品牌/传播主题'); }
    const designHit = /(设计|作品集|提案|竞品|产品方案|用户体验|交互|视觉)/.test(text);
    if (designHit && (hasTheme('cobalt') || /设计|模板/.test(hay))) { score += 3.5; reasons.push('设计/方案主题'); }
    const consultHit = /(战略|咨询|商业|金融|市场|行业|汇报|调研报告|管理|企业|组织|政策)/.test(text);
    if (consultHit && (hasTheme('signal') || hasTheme('swiss'))) { score += 3; reasons.push('研究/商业主题'); }
    if (/(发布会|路演|产品发布|pitch|主题演讲|keynote)/i.test(text) && (hasTheme('studio') || /frontend-slides/.test(hay))) { score += 4; reasons.push('发布/路演场景'); }
    for (const tag of sk.tags || []) {
      const w = String(tag).replace(/^内置$|^GitHub 发现$/, '').trim();
      if (w.length >= 2 && (text.includes(w) || styleText.includes(w))) { score += 1.6; reasons.push(`标签「${w}」`); break; }
    }
    return { skill: sk, score, reason: [...new Set(reasons)].slice(0, 2).join('、') };
  }).sort((a, b) => b.score - a.score);

  const picked = [];
  const themes = new Set();
  for (const item of scored) {
    if (picked.length >= 3) break;
    const th = item.skill.styleProfile?.themeId;
    if (picked.length && themes.has(th) && picked.length < 2) {
      // 同一主题尽量不重复，除非没有别的技能
      if (scored.some((x) => !picked.includes(x) && !themes.has(x.skill.styleProfile?.themeId) && x.score > 0.3)) continue;
    }
    picked.push(item);
    themes.add(th);
    if (picked.length === 1 && item.score < 0.8) break;
    if (picked.length === 2 && item.score < 1.2) break;
  }
  if (!scored.length) {
    const fallbackTheme = getThemeBase(inferred.themeId || 'swiss').name;
    return {
      ids: [],
      reason: '当前没有可用的风格 Skill，可以直接用自然语言描述风格，系统会按描述自动推断主题与版式。',
      suggestedStyle: String(styleText || '').trim() || `采用${fallbackTheme}主题，风格干净、有节奏、重点醒目。`,
      themeId: inferred.themeId || 'swiss',
      source: 'local',
      detail: [],
    };
  }
  if (!picked.length) picked.push(scored[0]);
  // 数据补充：文稿有 4+ 数字或表格时，若没选数据技能则加选（最多 3 个）
  if (picked.length < 3 && (stats.length >= 4 || tableCount > 0)) {
    const dataSkill = scored.find((x) => /data|数据/.test(`${x.skill.name} ${x.skill.description || ''} ${x.skill.purpose || ''}`.toLowerCase()) && !picked.some((p) => p.skill.id === x.skill.id));
    if (dataSkill && dataSkill.score > 0.5) picked.push(dataSkill);
  }
  const chosen = picked.slice(0, 3);
  const main = chosen[0];
  const names = chosen.map((c) => c.skill.name);
  const reasonParts = chosen.map((c) => `「${shortSkillName(c.skill)}」${c.reason ? `（${c.reason}）` : ''}`);
  const themeName = getThemeBase(inferred.themeId || main?.skill.styleProfile?.themeId || 'swiss').name;
  const reason = chosen.length === 1
    ? `建议使用 ${reasonParts[0]}，整体采用「${themeName}」主题。`
    : `建议搭配 ${reasonParts.join(' + ')}：主技能定下「${themeName}」视觉基调${chosen[1] ? '，其余技能补足版式与叙事节奏' : ''}。`;
  const suggestedStyle = String(styleText || '').trim() || `根据《${clip(doc?.title || '当前文稿', 18)}》的内容气质，采用${themeName}主题，风格${profile.key === 'paper' ? '严谨、克制、结论清晰' : profile.key === 'slides' ? '结构清晰、重点突出' : '干净、有节奏、重点醒目'}。`;
  return { ids: chosen.map((c) => c.skill.id), reason, suggestedStyle, themeId: inferred.themeId || main?.skill.styleProfile?.themeId || 'swiss', source: 'local', detail: chosen.map((c) => ({ id: c.skill.id, name: c.skill.name, reason: c.reason })) };
}

export async function recommendSkillsAI({ doc, skills = [], styleText = '', mode = 'new', signal, onDelta }) {
  const profile = detectProfile(doc, mode);
  const system = `你是 Power HTML 的「风格 Skill 搭配顾问」。根据用户上传的文稿与可选风格技能，为用户挑选 1–3 个最合适的技能并说明理由，同时可以给出一句自然语言风格描述。
只能从下面列表中选择 id，禁止编造 id。
可选技能：
${skillCatalogText(skills)}

只输出一个 JSON 对象（不要 markdown 代码块、不要解释）：
{"skillIds":["id1","id2"],"reason":"一句话告诉用户为什么这么搭配（中文，<=90字）","styleText":"可选：一句自然语言风格补充（中文，<=60字）"}`;
  const outline = (doc.meta?.outline || []).map((o) => `- ${o.text}`).join('\n').slice(0, 1200);
  const user = `原始文件：${doc.fileName || ''}（${doc.kind}，约 ${doc.meta?.wordCount || doc.meta?.charCount || 0} 字，${profile.zh}）
标题：${doc.title || ''}
目录：
${outline || '（无目录）'}
正文节选：
${(doc.text || '').slice(0, 2600)}
${styleText ? `用户风格描述：${styleText}` : '用户尚未描述风格，请根据文稿气质推荐。'}`;
  const res = await streamAIChat({
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature: 0.3, max_tokens: 800, signal, onDelta,
  });
  const raw = parseJsonLoose(res.content || '');
  const validIds = new Set(skills.map((s) => s.id));
  const ids = (Array.isArray(raw.skillIds) ? raw.skillIds : []).filter((id) => validIds.has(id)).slice(0, 3);
  if (!ids.length) throw new Error('模型没有返回有效的技能选择');
  const picked = ids.map((id) => skills.find((s) => s.id === id));
  const themeId = picked[0]?.styleProfile?.themeId || 'swiss';
  return {
    ids,
    reason: clip(raw.reason || `建议使用 ${picked.map((p) => p?.name).join(' + ')}。`, 120),
    suggestedStyle: clip(raw.styleText || styleText || '', 80),
    themeId,
    source: 'ai',
    detail: picked.map((s) => ({ id: s.id, name: s.name, reason: '' })),
  };
}

export async function recommendSkills({ doc, skills = [], styleText = '', mode = 'new', aiEnabled = false, signal, onDelta }) {
  if (aiEnabled) {
    try {
      return await recommendSkillsAI({ doc, skills, styleText, mode, signal, onDelta });
    } catch (e) {
      const local = recommendSkillsLocal({ doc, skills, styleText, mode });
      return { ...local, warning: `AI 搭配失败，已改用本地推荐：${e?.message || '未知错误'}` };
    }
  }
  return recommendSkillsLocal({ doc, skills, styleText, mode });
}

export function buildAISystemPrompt(style, options = {}, mode = 'new') {
  const layoutLines = TEMPLATE_KINDS.map((t) => `- ${t.kind}（${t.name}）：content 字段 {${LAYOUT_FIELDS[t.kind] || ''}}`).join('\n');
  return `你是 Power HTML 的演示架构师。根据原始文稿，产出一套 16:9 HTML 演示的结构化内容（不要输出 HTML，渲染器会使用内置设计系统与模板版式生成最终 HTML）。
${mode === 'refactor' ? '当前任务是「重构已有演示」：保留原演示的核心事实与信息要点，用新的风格与版式重新组织页面。' : '当前任务是「把文稿变成演示」：提炼原文结构，不照搬长段落，不编造原文没有的数据或事实。'}

# 风格要求（必须遵守）
- 主题：${style.themeId}（${getThemeBase(style.themeId).name}）；覆盖参数：${JSON.stringify(style.overrides || {})}
- 风格描述：${style.styleText || '（未指定，按所选风格技能执行）'}
- 偏好版式顺序：${style.preferLayouts.join(' → ')}
${style.promptFragments ? `# 已选风格技能（内容与版式规范）\n${style.promptFragments.slice(0, 4200)}` : ''}

# 可用版式与 content 字段（kind 必须从这里选）
${layoutLines}

# 输出格式
只输出一个 JSON 对象，不要 markdown 代码块，不要任何解释。结构：
{"name":"演示标题（<=24字）","slides":[{"kind":"cover","title":"页面短标题","content":{...},"notes":"演讲者备注（1-2句）"}]}
硬性约束：
1. 共 6–${Math.max(6, Math.min(16, Number(options.pageMode) || 10))} 页；第一页必须 cover，最后一页必须 closing，中间按内容需要选择版式（不要连续使用相同版式超过 2 次）。
2. 每页只讲一个观点；中文标题 ≤ 18 字（可用 \\n 分两行，可用 *词* 标注强调）；英文标题 ≤ 8 个词。
3. 文案要短：卡片 desc ≤ 40 字，bullets ≤ 32 字，summary/insight ≤ 70 字，卡片每页 3 个、步骤每页 3–4 个。
4. 数字必须来自原文，保留单位；原文没有的数据不要编造，可改用定性表述。
5. 文本全部使用文稿的语言（默认中文）；不要出现「占位」「示例」等词。
6. 尽量优先使用「偏好版式顺序」里的版式，并确保每个版式所需的 content 字段完整。`;
}

function normalizeAISlideContent(kind, content = {}) {
  const c = { ...content };
  const clipRichText = (v, max) => (typeof v === 'string' ? clipRich(v, max) : '');
  for (const key of ['kicker', 'title', 'subtitle', 'quote', 'summary', 'insight', 'callout', 'badge', 'axis', 'by', 'role', 'initials', 'chapterTag', 'footer', 'visualNumber', 'visualLabel']) {
    if (typeof c[key] === 'string') c[key] = (key === 'title' || key === 'quote') ? clipRichText(c[key], key === 'title' ? 40 : 70) : clipRichText(c[key], key === 'subtitle' || key === 'summary' ? 100 : key === 'insight' || key === 'callout' ? 90 : 34);
  }
  if (Array.isArray(c.tags)) c.tags = c.tags.slice(0, 4).map((t) => clip(cleanText(t), 14)).filter(Boolean);
  if (Array.isArray(c.bullets)) c.bullets = c.bullets.slice(0, 4).map((t) => clip(cleanText(t), 46)).filter(Boolean);
  if (Array.isArray(c.items)) c.items = c.items.slice(0, 6).map((itRaw, i) => {
    const it = typeof itRaw === 'string' ? { title: itRaw } : (itRaw || {});
    return { ...it, num: it.num || pad2(i + 1), title: clip(cleanText(it.title || it.text || ''), 16), desc: clip(cleanText(it.desc || it.description || ''), 56), tag: clip(cleanText(it.tag || `POINT ${pad2(i + 1)}`), 14) };
  }).filter((it) => it.title);
  if (Array.isArray(c.stats)) c.stats = c.stats.slice(0, 4).map((stRaw) => {
    const st = typeof stRaw === 'string' ? { value: stRaw } : (stRaw || {});
    return { value: clip(cleanText(st.value ?? st.number ?? ''), 8), unit: clip(cleanText(st.unit || ''), 4), label: clip(cleanText(st.label || st.name || ''), 24), note: clip(cleanText(st.note || st.source || ''), 16) };
  }).filter((s) => s.value);
  if (Array.isArray(c.steps)) c.steps = c.steps.slice(0, 4).map((stRaw, i) => {
    const st = typeof stRaw === 'string' ? { title: stRaw } : (stRaw || {});
    return { ...st, phase: clip(cleanText(st.phase || `PHASE ${pad2(i + 1)}`), 14), title: clip(cleanText(st.title || st.text || ''), 16), desc: clip(cleanText(st.desc || st.description || ''), 56), tag: clip(cleanText(st.tag || `STEP ${pad2(i + 1)}`), 14) };
  }).filter((s) => s.title);
  if (Array.isArray(c.bars)) c.bars = c.bars.slice(0, 6).map((bRaw) => {
    const b = bRaw && typeof bRaw === 'object' ? bRaw : { label: String(bRaw ?? ''), value: 0 };
    return { label: clip(cleanText(b.label || b.name || ''), 14), value: Math.abs(Number(b.value) || 0), display: clip(cleanText(b.display ?? b.value ?? ''), 10) };
  }).filter((b) => b.label);
  if (c.left && typeof c.left === 'object') c.left = { label: clip(cleanText(c.left.label || 'BEFORE / 现状'), 18), title: clip(cleanText(c.left.title || ''), 18), desc: clip(cleanText(c.left.desc || ''), 60), points: (c.left.points || []).slice(0, 3).map((p) => clip(cleanText(p), 30)) };
  if (c.right && typeof c.right === 'object') c.right = { label: clip(cleanText(c.right.label || 'AFTER / 新方式'), 18), title: clip(cleanText(c.right.title || ''), 18), desc: clip(cleanText(c.right.desc || ''), 60), points: (c.right.points || []).slice(0, 3).map((p) => clip(cleanText(p), 30)) };
  if (Array.isArray(c.headers)) c.headers = c.headers.slice(0, 5).map((h) => clip(cleanText(h), 14));
  if (Array.isArray(c.rows)) c.rows = c.rows.slice(0, 5).map((r) => (Array.isArray(r) ? r : []).slice(0, 5).map((cell) => clip(cleanText(cell), 26)));
  return c;
}

export async function generateDeckWithAI({ doc, style, options = {}, mode = 'new', signal, onProgress }) {
  const profile = detectProfile(doc, mode);
  const maxText = 12000;
  const srcText = (doc.text || '').slice(0, maxText);
  const outline = (doc.meta?.outline || []).map((o, i) => `${i + 1}. ${o.text}`).join('\n').slice(0, 1600);
  const user = `原始文件：${doc.fileName || ''}（${doc.kind}，${profile.zh}，约 ${doc.meta?.wordCount || doc.meta?.charCount || 0} 字，${doc.meta?.pageCount ? `${doc.meta.pageCount} 页，` : ''}${doc.meta?.slideCount ? `${doc.meta.slideCount} 张幻灯片，` : ''}${doc.meta?.tableCount || 0} 个表格）
标题：${doc.title || ''}
目录：
${outline || '（无）'}
${doc.slides?.length ? `原幻灯片内容：\n${doc.slides.map((s, i) => `[${i + 1}] ${s.title}\n${(s.bullets || []).map((b) => `  - ${b}`).join('\n')}${(s.tables || []).map((t) => `\n  [表格] ${t.slice(0, 4).map((r) => r.join(' | ')).join(' || ')}`).join('')}${s.notes ? `\n  [备注] ${s.notes}` : ''}`).join('\n').slice(0, 9000)}` : `正文：\n${srcText}`}
${options.extraInstruction ? `\n额外要求：${options.extraInstruction}` : ''}`;
  onProgress?.({ stage: 'ai', message: '正在调用 AI 提炼结构与改写文案…' });
  const res = await streamAIChat({
    messages: [{ role: 'system', content: buildAISystemPrompt(style, options, mode) }, { role: 'user', content: user }],
    temperature: 0.35, max_tokens: 6000, signal,
  });
  onProgress?.({ stage: 'ai-parse', message: '正在校验 AI 返回的页面结构…' });
  const raw = parseJsonLoose(res.content || '');
  const rawSlides = Array.isArray(raw.slides) ? raw.slides : [];
  if (rawSlides.length < 2) throw new Error('AI 返回的页面数量不足');
  const validKinds = new Set(TEMPLATE_KINDS.map((t) => t.kind));
  const brand = options.brand || 'POWER HTML';
  const prepared = [];
  let maxCount = options.pageMode === 'auto' || !options.pageMode ? 16 : Math.max(4, Math.min(20, Number(options.pageMode) || 10));
  for (const item of rawSlides.slice(0, maxCount)) {
    let kind = validKinds.has(item?.kind) ? item.kind : 'statement';
    if (kind === 'cover' && prepared.length > 0) kind = 'statement';
    if (kind === 'closing' && prepared.length < rawSlides.length - 1) kind = 'statement';
    const content = normalizeAISlideContent(kind, item?.content && typeof item.content === 'object' ? item.content : {});
    if (!content.title && item?.title) content.title = clipRich(String(item.title), 40);
    if (kind === 'cover' && !content.title) content.title = displayTitle(doc.title || raw.name || '未命名演示', 24);
    if (kind === 'closing' && !content.title) content.title = '谢谢聆听\n*欢迎交流*';
    prepared.push({ kind, title: item?.title || '', content, notes: clip(item?.notes || '', 300) });
  }
  if (!prepared.length) throw new Error('AI 没有返回可用页面');
  // 强制 cover 开头、closing 结尾
  if (prepared[0].kind !== 'cover') {
    const profileCover = makeCoverContent(doc, style, profile, '', Math.max(1, prepared.length - 1));
    prepared.unshift({ kind: 'cover', title: plainTitle(profileCover.title), content: profileCover, notes: '' });
  }
  if (prepared[prepared.length - 1].kind !== 'closing') {
    const closing = makeClosingContent(doc, style, profile, prepared.length + 1, '');
    prepared.push({ kind: 'closing', title: '谢谢聆听', content: closing, notes: '' });
  }
  if (prepared.length > maxCount && maxCount >= 4) {
    // 去掉中间多余页面，保留封面与结尾
    prepared.splice(maxCount, prepared.length - maxCount);
    if (prepared[prepared.length - 1].kind !== 'closing') {
      const closing = makeClosingContent(doc, style, profile, prepared.length, '');
      prepared[prepared.length - 1] = { kind: 'closing', title: '谢谢聆听', content: closing, notes: '' };
    }
  }
  const total = prepared.length;
  const slides = prepared.map((p, i) => {
    const defaults = sampleContent(p.kind);
    const content = { ...defaults, ...p.content };
    // 对字符串字段做兜底，防止模板示例文案混入
    if (p.kind === 'cover') { content.kicker = content.kicker || `${profile.zh} · ${profile.en}`; content.subtitle = content.subtitle || ''; content.tags = content.tags || []; content.title = p.content.title || displayTitle(doc.title, 24); }
    if (p.kind === 'statement') { content.kicker = content.kicker || 'THESIS · 核心观点'; content.quote = content.quote || p.title || '核心观点'; content.summary = content.summary || ''; content.tags = content.tags || []; }
    if (p.kind === 'agenda') { content.kicker = content.kicker || 'AGENDA · 目录'; content.title = content.title || p.title || '目录'; content.subtitle = content.subtitle || ''; content.items = content.items?.length ? content.items : []; }
    if (p.kind === 'threeCards') { content.kicker = content.kicker || 'SECTION'; content.title = content.title || p.title; content.subtitle = content.subtitle || ''; content.items = content.items?.length ? content.items : []; }
    if (p.kind === 'metrics') { content.kicker = content.kicker || 'DATA'; content.title = content.title || p.title; content.subtitle = content.subtitle || ''; content.stats = content.stats?.length >= 2 ? content.stats : []; content.insight = content.insight || ''; content.badge = content.badge || ''; }
    if (p.kind === 'bars') { content.kicker = content.kicker || 'SIGNAL'; content.title = content.title || p.title; content.subtitle = content.subtitle || ''; content.insight = content.insight || ''; content.bars = content.bars?.length >= 2 ? content.bars : []; content.axis = content.axis || 'INDEX'; }
    if (p.kind === 'process' || p.kind === 'timeline') { content.kicker = content.kicker || 'PROCESS'; content.title = content.title || p.title; content.subtitle = content.subtitle || ''; content.steps = content.steps?.length >= 2 ? content.steps : []; content.callout = content.callout || ''; if (p.kind === 'process') content.badge = content.badge || ''; }
    if (p.kind === 'compare') { content.kicker = content.kicker || 'COMPARE'; content.title = content.title || p.title; content.subtitle = content.subtitle || ''; content.left = { label: 'BEFORE / 现状', title: '', desc: '', points: [], ...(content.left || {}) }; content.right = { label: 'AFTER / 新方式', title: '', desc: '', points: [], ...(content.right || {}) }; }
    if (p.kind === 'quote') { content.kicker = content.kicker || 'QUOTE'; content.quote = content.quote || p.title || ''; content.by = content.by || ''; content.role = content.role || ''; content.initials = content.initials || 'PH'; }
    if (p.kind === 'table') { content.kicker = content.kicker || 'TABLE'; content.title = content.title || p.title; content.subtitle = content.subtitle || ''; content.headers = content.headers?.length ? content.headers : ['维度', '内容']; content.rows = content.rows?.length ? content.rows : []; }
    if (p.kind === 'closing') { content.kicker = content.kicker || 'THANK YOU'; content.title = content.title || '谢谢聆听\n*欢迎交流*'; content.subtitle = content.subtitle || ''; content.tags = content.tags || []; content.number = pad2(total); content.footer = content.footer || `${clip(doc.title || 'Power HTML', 22)} · Power HTML`; }
    if (p.kind === 'twoCol') { content.kicker = content.kicker || 'INSIGHT'; content.title = content.title || p.title; content.subtitle = content.subtitle || ''; content.bullets = content.bullets?.length ? content.bullets : []; content.visualNumber = content.visualNumber || pad2(i + 1); content.visualLabel = content.visualLabel || `FIG. ${pad2(i + 1)}`; }
    if (p.kind === 'statement' && !content.quote) content.quote = p.title || '';
    const slide = makeSlide({ kind: p.kind, content: { ...content, notes: p.notes || '' }, index: i, total, meta: { brand, issue: pad2(i + 1) }, withAnimations: options.withAnimations !== false });
    slide.title = plainTitle(p.title || content.title || content.quote || slide.title).slice(0, 30) || slide.title;
    slide.notes = p.notes || slide.notes;
    return slide;
  });
  return { name: clip(cleanText(raw.name || doc.title || '未命名演示'), 32), slides, source: 'ai' };
}

// ============================================================
//  统一入口：生成 / 重构
// ============================================================
function buildProjectMemory({ doc, style, options, mode, existing }) {
  const prev = existing?.memory || { facts: [], decisions: [], styleNotes: [], glossary: [] };
  const facts = [...(prev.facts || [])];
  const decisions = [...(prev.decisions || [])];
  const styleNotes = [...(prev.styleNotes || [])];
  const addUnique = (arr, v, max = 12) => { const s = clip(cleanText(v), 120); if (s && !arr.includes(s)) arr.push(s); if (arr.length > max) arr.splice(0, arr.length - max); };
  if (mode === 'new' && doc.fileName) addUnique(facts, `由原文件《${doc.fileName}》通过「文稿转 PPT」生成（${doc.meta?.wordCount || doc.meta?.charCount || 0} 字）。`);
  if (style.skillNames?.length) addUnique(decisions, `${mode === 'refactor' ? '重构' : '生成'}使用风格 Skill：${style.skillNames.join(' + ')}。`);
  if (style.styleText) addUnique(styleNotes, `风格描述：${clip(style.styleText, 100)}`);
  for (const s of style.skills || []) {
    const rule = (s.files || []).map((f) => f.content).join(' ').split('\n').filter((l) => l.trim().startsWith('-')).slice(0, 2).map((l) => l.replace(/^[-*\s]+/, '').trim()).join('；');
    if (rule) addUnique(styleNotes, `${shortSkillName(s)}：${clip(rule, 90)}`);
  }
  return { ...prev, facts, decisions, styleNotes, glossary: prev.glossary || [] };
}

export async function generateDocumentDeck(args) {
  const {
    doc, mode = 'new', project = null, skills = [], selectedSkillIds = [], styleText = '',
    options = {}, aiEnabled = false, signal, onProgress = () => {},
  } = args;
  const byId = new Map(skills.map((s) => [s.id, s]));
  const chosenSkills = selectedSkillIds.map((id) => byId.get(id)).filter(Boolean);
  const style = resolveStylePlan({ skills: chosenSkills, styleText });
  const workingDoc = mode === 'refactor' ? buildDocFromProject(project) : doc;
  if (!workingDoc) throw new Error('缺少原文件或当前项目');
  const opts = {
    pageMode: options.pageMode ?? 'auto',
    withAnimations: options.withAnimations !== false,
    authorNotes: options.authorNotes !== false,
    brand: options.brand || 'POWER HTML',
    reLayout: options.reLayout !== false,
    mode,
  };
  let slides = null;
  let aiName = '';
  let source = 'offline';
  let warning = '';
  const profile = detectProfile(workingDoc, mode);

  if (mode === 'refactor' && !opts.reLayout) {
    onProgress({ stage: 'theme', message: '仅应用主题与风格，不改变页面排版…' });
    slides = clone(project.slides || []);
  } else {
    if (aiEnabled) {
      try {
        const aiRes = await generateDeckWithAI({ doc: workingDoc, style, options: opts, mode, signal, onProgress });
        slides = aiRes.slides;
        aiName = aiRes.name || '';
        source = 'ai';
      } catch (e) {
        if (e?.name === 'AbortError') throw e;
        warning = `AI 生成失败，已自动切换离线结构化引擎：${e?.message || '未知错误'}`;
        onProgress({ stage: 'fallback', message: warning });
      }
    }
    if (!slides) {
      onProgress({ stage: 'analyze', message: mode === 'refactor' ? '正在分析当前演示的页面结构…' : '正在分析文稿结构、标题层级与关键数字…' });
      const offline = buildOfflineDeck({ doc: workingDoc, style, options: opts });
      slides = offline.slides;
      onProgress({ stage: 'layout', message: `已匹配 ${slides.length} 页版式，正在套用「${getThemeBase(style.themeId).name}」主题与技能规范…` });
    }
  }
  // 项目名称
  let projectName;
  if (mode === 'refactor' && project) projectName = options.rename ? clip(options.name || workingDoc.title || project.name, 36) : project.name;
  else projectName = clip(options.name || aiName || workingDoc.title || (workingDoc.fileName || '').replace(/\.[a-z0-9]+$/i, '') || '未命名演示', 36);
  const now = new Date().toISOString();
  const theme = { id: style.themeId, overrides: { ...style.overrides } };
  let outProject;
  if (mode === 'refactor' && project) {
    outProject = clone(project);
    outProject.slides = slides;
    outProject.theme = theme;
    outProject.name = projectName;
    const enabled = new Set(outProject.enabledSkillIds || []);
    for (const s of chosenSkills) if (s.kind === 'builtin' || s.kind === 'github' || s.files) enabled.add(s.id);
    outProject.enabledSkillIds = [...enabled];
    outProject.memory = buildProjectMemory({ doc: workingDoc, style, options: opts, mode, existing: project });
    outProject.updatedAt = now;
  } else {
    const enabled = [];
    for (const s of chosenSkills) if (s.kind === 'builtin' || s.kind === 'github' || s.files) enabled.push(s.id);
    outProject = {
      id: uid('deck').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
      name: projectName,
      createdAt: now,
      updatedAt: now,
      isDemo: false,
      theme,
      canvas: { width: 1280, height: 720 },
      slides,
      enabledSkillIds: enabled,
      assets: [],
      memory: buildProjectMemory({ doc: workingDoc, style, options: opts, mode, existing: null }),
      chat: { messages: [] },
      generatedFrom: {
        fileName: workingDoc.fileName,
        kind: workingDoc.kind,
        wordCount: workingDoc.meta?.wordCount || workingDoc.meta?.charCount || 0,
        generatedAt: now,
        engine: source,
        styleText: style.styleText,
        skills: style.skillNames,
      },
    };
  }
  return {
    project: outProject,
    source,
    warning,
    stylePlan: { themeId: style.themeId, themeName: getThemeBase(style.themeId).name, overrides: style.overrides, preferLayouts: style.preferLayouts, skillNames: style.skillNames, summary: style.summary, styleText: style.styleText },
    stats: { pageCount: slides.length, profile: profile.zh, skills: style.skillNames, engine: source === 'ai' ? 'AI 深度改写' : '离线结构化引擎' },
  };
}

export { buildOfflineDeck as buildDeckOffline };