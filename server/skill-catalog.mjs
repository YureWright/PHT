/**
 * Power HTML · Skill Market 上架目录与风格推测
 * - 精选 GitHub 技能（与 docs/RESEARCH.md 调研一致）
 * - 每个技能都带：用途 purpose / 效果样例 sample / 风格配置 styleProfile（用于生成文稿 PPT）
 * - guessMarketProfile：给 GitHub 发现的技能自动推断主题、版式偏好与样例
 */

export const MARKET_QUERIES = [
  '"ppt skill" in:name,description,readme',
  '"slides skill" in:name,description,readme',
  '"presentation skill" in:name,description,readme',
  '"html slides" in:name,description,readme',
];

export const SKILL_CATALOG = [
  {
    id: 'frontend-slides',
    name: 'Frontend Slides',
    repo: 'zarazhangrui/frontend-slides',
    repoUrl: 'https://github.com/zarazhangrui/frontend-slides',
    branch: 'main',
    path: '',
    files: ['SKILL.md', 'STYLE_PRESETS.md', 'animation-patterns.md', 'viewport-base.css', 'html-template.md'],
    license: 'MIT',
    description: '把任意主题变成电影感 HTML 演示：视觉风格发现、34 套设计系统、严格的 16:9 视口适配。',
    purpose: '把任意主题变成电影感 HTML 演示：先做视觉风格发现，再从 34 套设计系统里挑选，并严格适配 16:9 视口。',
    tags: ['视觉风格', '版式', '动效'],
    category: '视觉风格',
    accent: '#FF7A59',
    featured: true,
    version: '1.0',
    styleProfile: { themeId: 'studio', overrides: {}, preferLayouts: ['imageHero', 'statement', 'metrics', 'compare'] },
    sample: {
      kind: 'statement',
      content: {
        kicker: 'FRONTEND SLIDES · 视觉风格',
        quote: '让每一页，都有电影感。',
        summary: '视觉风格发现 · 34 套设计系统 · 严格 16:9 视口适配',
        tags: ['电影感', '视觉风格', '16:9'],
      },
    },
  },
  {
    id: 'guizang-ppt-skill',
    name: '归藏 PPT Skill',
    repo: 'op7418/guizang-ppt-skill',
    repoUrl: 'https://github.com/op7418/guizang-ppt-skill',
    branch: 'main',
    path: '',
    files: ['SKILL.md', 'references/components.md', 'references/layouts-swiss.md', 'references/themes-swiss.md', 'references/checklist.md'],
    license: '见仓库',
    description: '电子杂志 × 电子墨水与瑞士国际主义两套视觉系统，内置演讲者模式与版式校验规范。',
    purpose: '提供「电子杂志 × 电子墨水」与「瑞士国际主义」两套视觉系统，并把演讲者模式与版式校验写进生成规范。',
    tags: ['瑞士风', '杂志风', '演讲'],
    category: '视觉风格',
    accent: '#E23D28',
    featured: true,
    version: '1.0',
    styleProfile: { themeId: 'ink', overrides: {}, preferLayouts: ['statement', 'twoCol', 'section', 'quote', 'table'] },
    sample: {
      kind: 'statement',
      content: {
        kicker: 'EDITORIAL INK · 电子杂志',
        quote: '好的叙事，在一页之间呼吸。',
        summary: '暖纸底色 · 衬线大标题 · 报头细节 · 层次分明的编辑排版',
        tags: ['杂志感', '叙事', '留白'],
      },
    },
  },
  {
    id: 'beautiful-html-templates',
    name: 'Beautiful HTML Templates',
    repo: 'zarazhangrui/beautiful-html-templates',
    repoUrl: 'https://github.com/zarazhangrui/beautiful-html-templates',
    branch: 'main',
    path: '',
    files: ['README.md'],
    license: '见仓库',
    description: '34 套大胆的 HTML 设计系统：从 Neo-Grid Bold 到 Editorial Tri-Tone 的视觉语言库。',
    purpose: '一个由 34 套视觉语言组成的模板库（Neo-Grid Bold、Editorial Tri-Tone 等），为页面提供大胆的配色与构图参考。',
    tags: ['模板', '风格库', '配色'],
    category: '版式模板',
    accent: '#F0C43C',
    featured: false,
    version: '1.0',
    styleProfile: { themeId: 'cobalt', overrides: {}, preferLayouts: ['threeCards', 'imageHero', 'compare', 'twoCol'] },
    sample: {
      kind: 'threeCards',
      content: {
        kicker: 'TEMPLATE LIBRARY · 模板库',
        title: '34 套\n*大胆的*视觉语言',
        subtitle: '从网格到三色编辑风，每一套都能直接改造成你的演示',
        items: [
          { num: '01', title: 'Neo-Grid', desc: '高对比网格与超大字号，信息像海报一样有冲击力。', tag: 'GRID BOLD' },
          { num: '02', title: 'Tri-Tone', desc: '三色编辑系统，用克制的色板建立稳定的阅读节奏。', tag: 'EDITORIAL' },
          { num: '03', title: 'Modular', desc: '模块化卡片自由拼装，适配数据、案例与团队介绍。', tag: 'MODULAR' },
        ],
      },
    },
  },
  {
    id: 'pptist',
    name: 'PPTist 功能对标',
    repo: 'pipipi-pikachu/PPTist',
    repoUrl: 'https://github.com/pipipi-pikachu/PPTist',
    branch: 'master',
    path: '',
    files: ['README.md'],
    license: 'AGPL-3.0（仅作功能对标，不复制代码）',
    description: 'Web 幻灯片编辑器功能标杆：元素编辑、吸附对齐、历史记录、动画、演讲者视图。',
    purpose: 'Web 幻灯片编辑器的功能标杆：元素编辑、吸附对齐、历史记录、动画与演讲者视图；作为编辑体验的参考规范。',
    tags: ['功能对标', '编辑体验', '效率'],
    category: '编辑规范',
    accent: '#5B8CFF',
    featured: false,
    version: '1.0',
    styleProfile: { themeId: 'swiss', overrides: {}, preferLayouts: ['metrics', 'table', 'timeline', 'process'] },
    sample: {
      kind: 'metrics',
      content: {
        kicker: 'PPTIST BENCHMARK · 功能对标',
        title: '专业编辑器的\n*基础功*',
        subtitle: '把对齐、吸附、历史记录与演讲者视图做到无感',
        stats: [
          { value: '8', unit: '向', label: '缩放与对齐控制点', note: '精准编辑' },
          { value: '0.5', unit: 'px', label: '吸附阈值', note: '网格对齐' },
          { value: '∞', unit: '', label: '撤销重做步数', note: '历史记录' },
        ],
        insight: '好编辑器把复杂度留给自己，把顺手留给创作者。',
        badge: 'EDITOR UX',
      },
    },
  },
];

const PALETTE = ['#FF7A59', '#E23D28', '#F0C43C', '#5B8CFF', '#8B7CFF', '#43F58C', '#12B5A5', '#FF6FA5'];

const MARKET_RULES = [
  { themeId: 'ink', kw: /(editorial|magazine|杂志|编辑|人文|叙事|newspaper|book|literary)/i, kind: 'statement', layouts: ['statement', 'twoCol', 'quote', 'section'] },
  { themeId: 'terminal', kw: /(terminal|developer|code|hacker|极客|终端|程序员|cli|ai\s*agent)/i, kind: 'process', layouts: ['process', 'threeCards', 'metrics', 'table'] },
  { themeId: 'chalk', kw: /(teach|class|education|course|课堂|教学|说课|培训|lesson)/i, kind: 'process', layouts: ['process', 'threeCards', 'timeline', 'quote'] },
  { themeId: 'coral', kw: /(coral|warm|launch|marketing|brand|social|小红书|营销|品牌|发布|海报)/i, kind: 'threeCards', layouts: ['threeCards', 'imageHero', 'metrics', 'compare'] },
  { themeId: 'cobalt', kw: /(blue|paper|portfolio|design|studio|template|设计|作品集|提案|模板)/i, kind: 'threeCards', layouts: ['threeCards', 'twoCol', 'compare', 'imageHero'] },
  { themeId: 'studio', kw: /(dark|neon|showcase|portfolio|cinematic|视觉|发布|路演|大屏|pitch|keynote)/i, kind: 'statement', layouts: ['imageHero', 'statement', 'compare', 'metrics'] },
  { themeId: 'signal', kw: /(business|consult|strategy|finance|report|research|学术|论文|研究|咨询|商业|汇报)/i, kind: 'metrics', layouts: ['metrics', 'bars', 'table', 'compare'] },
  { themeId: 'swiss', kw: /(swiss|minimal|grid|clean|grid|极简|瑞士|网格|理性|结构)/i, kind: 'threeCards', layouts: ['statement', 'threeCards', 'metrics', 'table'] },
];

function hashStr(s = '') {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function sampleFor(kind, label) {
  const base = {
    cover: { kind: 'cover', content: { kicker: `POWER HTML · ${label}`, title: '把内容，\n*变成作品*。', subtitle: '从 GitHub 发现并安装的风格技能，可直接套用到文稿生成', tags: [label, 'HTML 演示', '一键生成'] } },
    threeCards: { kind: 'threeCards', content: { kicker: `POWER HTML · ${label}`, title: '三种能力，\n一次*到位*', subtitle: '风格技能会把版式偏好与配色一起带进生成结果', items: [{ num: '01', title: '风格', desc: '主题色、字体气质与装饰系统一次切换。', tag: 'STYLE' }, { num: '02', title: '版式', desc: '按内容结构自动选出更适合的版式组合。', tag: 'LAYOUT' }, { num: '03', title: '节奏', desc: '观点、数据、对比交替出现，阅读更有呼吸感。', tag: 'RHYTHM' }] } },
    statement: { kind: 'statement', content: { kicker: `POWER HTML · ${label}`, quote: '风格不是装饰，\n而是信息的秩序。', summary: '来自 GitHub Skill Market 的视觉规范，会自动参与文稿排版与重构。', tags: ['Skill Market', '风格系统', '自动排版'] } },
    metrics: { kind: 'metrics', content: { kicker: `POWER HTML · ${label}`, title: '用数字\n*建立信任*', subtitle: '自动识别文稿中的关键数字，并生成指标页', stats: [{ value: '08', unit: '套', label: '内置设计主题', note: '可叠加 Skill' }, { value: '15', unit: '种', label: '结构版式', note: '自动匹配' }, { value: '1', unit: '键', label: '生成 / 重构', note: '上传即用' }], insight: '当观点被数字化表达，观众才能在几秒内抓住重点。', badge: 'DATA' } },
    process: { kind: 'process', content: { kicker: `POWER HTML · ${label}`, title: '从文稿到演示，\n只需要*三步*', subtitle: '解析结构 · 匹配技能 · 一键生成', steps: [{ title: '上传原文件', desc: '支持 DOCX / PPTX / PDF / MD / TXT', tag: 'STEP 01' }, { title: '选择风格 Skill', desc: '让 AI 帮你挑，或用一句话描述风格', tag: 'STEP 02' }, { title: '生成或重构', desc: '直接得到可继续编辑的 HTML 演示', tag: 'STEP 03' }], callout: '每一步都可以在编辑器里继续精修，直到满意。', badge: '3 STEPS' } },
  }[kind] || null;
  return base;
}

/** 根据技能名称/描述/主题推断可用的主题与版式偏好（用于 GitHub 市场动态发现） */
export function guessMarketProfile({ name = '', description = '', topics = [], id = '' } = {}) {
  const text = `${name} ${description} ${(topics || []).join(' ')}`;
  let rule = MARKET_RULES.find((r) => r.kw.test(text));
  if (!rule) rule = MARKET_RULES[hashStr(id || name) % MARKET_RULES.length];
  const accent = PALETTE[hashStr(name || id) % PALETTE.length];
  const kind = rule.kind;
  return {
    themeId: rule.themeId,
    overrides: {},
    preferLayouts: rule.layouts,
    accent,
    sample: sampleFor(kind, String(name || 'GitHub Skill').slice(0, 20)) || sampleFor('threeCards', 'GitHub Skill'),
  };
}