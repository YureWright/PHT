#!/usr/bin/env node
/**
 * Power HTML · 文稿转 PPT 引擎 + 解析 + Skill Market 专项测试（无浏览器、无外网）
 *
 * 运行：npm run test:docdeck
 * 覆盖：
 *   A. 自然语言风格推断 & 多 Skill 风格合成
 *   B. 数字 / 年份提取
 *   C. 离线结构化引擎（论文 / PPTX / 长文稿 / 空文稿 / 页数 / 动画 / 备注）
 *   D. 本地 Skill 推荐 & AI 搭配（Mock 模型 / 失败降级）
 *   E. AI 深度改写生成（Mock 模型合法 JSON / 非法 JSON 降级 / 版式规整 / 页数上限）
 *   F. HTTP API：/api/extract、/api/skills、/api/skills/market/refresh、install、update-all、不可用降级
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { extractDocument } from '../server/extract.mjs';
import { startServer } from '../server/index.mjs';
import { getAllSkillMeta } from '../src/agent.js';
import {
  THEME_IDS,
  inferStyleFromText,
  resolveStylePlan,
  extractStats,
  sectionsFromBlocks,
  buildOfflineDeck,
  recommendSkillsLocal,
  recommendSkills,
  buildAISystemPrompt,
  generateDeckWithAI,
  generateDocumentDeck,
} from '../src/docDeck.js';

const realFetch = globalThis.fetch.bind(globalThis);
let passed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push({ name, error: e });
    console.log(`  ✗ ${name}\n      ${String(e?.message || e).split('\n').join('\n      ')}`);
  }
}
function section(title) { console.log(`\n${title}`); }

// ------------------------------------------------------------
//  测试夹具
// ------------------------------------------------------------
const skills = getAllSkillMeta([]);
const byId = (id) => skills.find((s) => s.id === id);
const swiss = byId('builtin:swiss-grid');
const dataStory = byId('builtin:data-story');
const editorial = byId('builtin:editorial-ink');

const PAPER_MD = `# 生成式人工智能赋能教育研究报告

生成式人工智能正在进入课堂。调查显示，68% 的教师愿意尝试 AI 工具，其中 42% 已经使用过至少一种工具。

## 研究背景

研究覆盖 120 所学校，回收有效问卷 3600 份，访谈教师 48 位。调研时间跨越 2025 年至 2026 年。

## 研究方法

- 文献梳理：明确分析框架
- 问卷调研：覆盖 120 所学校
- 深度访谈：补充课堂观察

研究遵循“提出问题—收集数据—归纳结论”的路径。

## 关键数据

调研显示，68% 的教师每周至少使用 3 次 AI 工具，42% 的教师认为效率提升超过 30%。

## 实施流程

- 培训先行：每学期 2 次工作坊
- 课堂试点：先在 12 个班级落地
- 评估迭代：每月复盘一次数据

| 维度 | 教师 | 学生 |
| --- | --- | --- |
| 使用率 | 68% | 52% |
| 满意度 | 81% | 76% |
`;

const longBlocks = [];
for (let i = 1; i <= 14; i += 1) {
  longBlocks.push({ type: 'heading', level: 2, text: `第 ${i} 部分 专题分析` });
  longBlocks.push({ type: 'bullet', text: `要点 ${i}A：围绕核心议题给出清晰判断与依据` });
  longBlocks.push({ type: 'bullet', text: `要点 ${i}B：补充可执行的动作与衡量方式` });
}
const longDoc = {
  fileName: 'long-report.md',
  kind: 'markdown',
  title: '年度长篇研究报告',
  text: longBlocks.map((b) => b.text).join(' '),
  blocks: longBlocks,
  meta: { charCount: 3200, wordCount: 2400, outline: longBlocks.filter((b) => b.type === 'heading').map((b) => ({ level: 2, text: b.text })), tableCount: 0 },
};

const pptxDoc = {
  fileName: 'product-launch.pptx',
  kind: 'pptx',
  title: 'Power HTML 产品发布',
  text: 'Power HTML 产品发布 开源 本地优先 一键导出 关键数据 8 套主题 15 种版式 26 种元素动画 下一步计划 开源仓库 每月迭代 社区共建 谢谢聆听 欢迎交流',
  meta: { slideCount: 4, wordCount: 120, outline: [{ level: 1, text: 'Power HTML 产品发布' }, { level: 1, text: '关键数据' }, { level: 1, text: '下一步计划' }, { level: 1, text: '谢谢聆听' }] },
  blocks: [],
  slides: [
    { title: 'Power HTML 产品发布', bullets: ['开源', '本地优先', '一键导出'], notes: '开场介绍', tables: [] },
    { title: '关键数据', bullets: ['8 套主题', '15 种版式', '26 种元素动画'], notes: '亮点数据', tables: [] },
    { title: '下一步计划', bullets: ['开源仓库：持续维护', '每月迭代：稳定发版', '社区共建：欢迎贡献'], notes: '', tables: [] },
    { title: '谢谢聆听', bullets: ['欢迎交流'], notes: '', tables: [] },
  ],
};

function aiOkResponse(content) {
  return {
    ok: true,
    status: 200,
    headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => ({ choices: [{ message: { content } }] }),
    text: async () => '',
  };
}
function aiErrorResponse(status = 500, message = 'mock upstream down') {
  return {
    ok: false,
    status,
    headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => ({ error: { message } }),
    text: async () => JSON.stringify({ error: { message } }),
  };
}
function withAIChat(handler) {
  globalThis.fetch = async (url, opts = {}) => {
    const u = typeof url === 'string' ? url : url?.url || '';
    if (u === '/api/ai/chat' || /\/api\/ai\/chat$/.test(u)) return handler(opts);
    return realFetch(url, opts);
  };
}
function restoreFetch() { globalThis.fetch = realFetch; }

// ------------------------------------------------------------
//  A. 风格推断与合成
// ------------------------------------------------------------
section('A. 自然语言风格推断 & 多 Skill 风格合成');

await check('自然语言：深蓝学术答辩 + 衬线 + 克制 → signal / serif / 蓝色强调', () => {
  const r = inferStyleFromText('深蓝学术答辩风格，克制，衬线标题');
  assert.equal(r.themeId, 'signal');
  assert.equal(r.themeExplicit, true);
  assert.equal(r.overrides.fontMood, 'serif');
  assert.equal(r.overrides.accent, '#1F49D6');
  assert.ok(r.matched.length >= 2);
});

await check('自然语言：黑场发布会 → studio；圆角 / 紧凑 / 等宽均可识别', () => {
  const r = inferStyleFromText('黑场发布会风格，超大标题，等宽字体，圆角卡片，紧凑信息');
  assert.equal(r.themeId, 'studio');
  assert.equal(r.overrides.fontMood, 'mono');
  assert.equal(r.overrides.radius, 'round');
  assert.equal(r.overrides.density, 'compact');
});

await check('空风格描述：无主题、无覆盖参数', () => {
  const r = inferStyleFromText('');
  assert.equal(r.themeId, null);
  assert.equal(r.themeExplicit, false);
  assert.deepEqual(r.overrides, {});
});

await check('仅选择 Skill：主题与版式偏好来自主 Skill', () => {
  const plan = resolveStylePlan({ skills: [dataStory, swiss], styleText: '' });
  assert.equal(plan.themeId, 'signal');
  assert.equal(plan.preferLayouts[0], 'metrics');
  assert.ok(plan.preferLayouts.includes('statement'));
  assert.deepEqual(plan.skillNames, ['Data Story', '瑞格']);
  assert.ok(plan.summary.includes('Data Story') && plan.summary.includes('深蓝信号'));
});

await check('自然语言显式主题覆盖 Skill 主题，但版式偏好仍保留 Skill 顺序', () => {
  const plan = resolveStylePlan({ skills: [swiss], styleText: '改成黑场发布会风格' });
  assert.equal(plan.themeId, 'studio');
  assert.equal(plan.preferLayouts[0], 'statement');
});

await check('非显式风格词（仅 2 分）不覆盖 Skill 主题', () => {
  const plan = resolveStylePlan({ skills: [dataStory], styleText: '克制一点' });
  assert.equal(plan.themeId, 'signal');
});

await check('多 Skill 的覆盖参数按主→次合并，自然语言覆盖优先', () => {
  const withOverride = { ...editorial, styleProfile: { ...editorial.styleProfile, overrides: { fontMood: 'serif', density: 'compact' } } };
  const plan = resolveStylePlan({ skills: [dataStory, withOverride], styleText: '等宽字体' });
  assert.equal(plan.overrides.fontMood, 'mono');
  assert.equal(plan.overrides.density, 'compact');
  assert.equal(plan.themeId, 'signal');
  const plan2 = resolveStylePlan({ skills: [withOverride, dataStory], styleText: '' });
  assert.equal(plan2.themeId, 'ink');
  assert.equal(plan2.overrides.fontMood, 'serif');
});

await check('未知 / 非法主题回退 swiss；promptFragments 包含技能内容', () => {
  const weird = { id: 'x', name: 'Weird', styleProfile: { themeId: 'not-a-theme', overrides: {}, preferLayouts: [] }, files: [{ path: 'SKILL.md', content: '- 统一使用 16:9 版式' }] };
  const plan = resolveStylePlan({ skills: [weird], styleText: '' });
  assert.equal(plan.themeId, 'swiss');
  assert.ok(plan.promptFragments.includes('统一使用 16:9 版式'));
  assert.ok(THEME_IDS.includes(plan.themeId));
});

await check('同主题不同 Skill 不重复选入推荐（≤3 个且主题尽量分散）', () => {
  const rec = recommendSkillsLocal({ doc: { title: '生成式人工智能教育研究报告', text: PAPER_MD, meta: { outline: [] } }, skills, styleText: '' });
  assert.ok(rec.ids.length >= 1 && rec.ids.length <= 3);
  const themes = rec.ids.map((id) => byId(id).styleProfile.themeId);
  assert.equal(new Set(themes).size, themes.length);
});

// ------------------------------------------------------------
//  B. 数字提取
// ------------------------------------------------------------
section('B. 数字 / 年份提取');

await check('提取百分比与量词，过滤“2025 年 / 2026 年”这类年份', () => {
  const stats = extractStats('调研时间跨越 2025 年至 2026 年。68% 的教师愿意尝试，其中 42% 已经使用；项目覆盖 12 个班级。');
  const raw = stats.map((s) => s.raw).join('|');
  assert.ok(raw.includes('68%'));
  assert.ok(raw.includes('42%'));
  assert.ok(stats.some((s) => s.value === '12' && s.unit === '个'));
  assert.ok(!stats.some((s) => /^(2025|2026)\s*年$/.test(s.raw)));
});

await check('无单位的小数字需要明确语境；重复指标去重', () => {
  const stats = extractStats('这里有 2 个问题和 3 个问题；增长 5 倍，又增长 5 倍；第 8 章没有数据。');
  assert.equal(stats.filter((s) => s.raw === '5 倍' || s.raw === '5倍').length, 1);
  assert.ok(!stats.some((s) => s.value === '8'));
});

await check('空文本与无数字文本返回空数组', () => {
  assert.deepEqual(extractStats(''), []);
  assert.deepEqual(extractStats('这里没有任何指标数字。'), []);
});

// ------------------------------------------------------------
//  C. 离线结构化引擎
// ------------------------------------------------------------
section('C. 离线结构化引擎');

let parsedDoc = null;

await check('extractDocument(markdown)：解析标题 / 列表 / 表格 / 数据块', async () => {
  parsedDoc = await extractDocument({ fileName: 'genai-edu-report.md', buffer: Buffer.from(PAPER_MD, 'utf8'), mime: 'text/markdown' });
  assert.equal(parsedDoc.kind, 'markdown');
  assert.ok(parsedDoc.title.includes('生成式人工智能'));
  assert.ok(parsedDoc.blocks.some((b) => b.type === 'table'));
  assert.ok(parsedDoc.blocks.some((b) => b.type === 'bullet'));
  assert.ok(parsedDoc.meta.outline.length >= 4);
  assert.ok(parsedDoc.text.length > 200);
});

await check('sectionsFromBlocks：按标题切分并生成小节标题', () => {
  const structured = sectionsFromBlocks(parsedDoc.blocks);
  assert.equal(structured.sections.length, 4);
  assert.deepEqual(structured.sections.map((s) => s.title), ['研究背景', '研究方法', '关键数据', '实施流程']);
  assert.ok(structured.coverSubtitle.includes('生成式人工智能'));
});

await check('离线生成（论文）：7 页，cover → agenda → 正文 → closing，版式按内容自适应', () => {
  const style = resolveStylePlan({ skills: [dataStory, swiss], styleText: '深蓝学术答辩风格，衬线标题' });
  const offline = buildOfflineDeck({ doc: parsedDoc, style, options: { authorNotes: true, withAnimations: true, pageMode: 'auto' }, mode: 'new' });
  const kinds = offline.slides.map((s) => s.kind);
  assert.equal(offline.slides.length, 7);
  assert.equal(kinds[0], 'cover');
  assert.equal(kinds[1], 'agenda');
  assert.equal(kinds.at(-1), 'closing');
  assert.ok(kinds.includes('statement'), `研究背景应为 statement：${kinds}`);
  assert.ok(kinds.includes('process'), `研究方法应为 process：${kinds}`);
  assert.ok(kinds.includes('bars'), `关键数据应为 bars：${kinds}`);
  assert.ok(kinds.includes('table'), `带表格的章节应为 table：${kinds}`);
  assert.equal(style.themeId, 'signal');
  assert.ok(offline.slides.every((s) => s.title && s.title.trim().length > 0));
  assert.ok(offline.slides.every((s) => typeof s.html === 'string' && s.html.length > 500 && s.html.includes('class="slide')));
  assert.ok(offline.slides.every((s) => Array.isArray(s.animations) && s.animations.length > 0));
  assert.ok(offline.slides.some((s) => s.notes && s.notes.length > 12), '应生成演讲者备注');
  const textAll = offline.slides.map((s) => s.html).join(' ');
  assert.ok(textAll.includes('68%'), '原文字数据应进入页面');
  assert.equal(offline.plan.profile, 'paper');
  assert.equal(offline.plan.sectionCount, 4);
  assert.equal(offline.plan.agendaOn, true);
});

await check('离线生成：pageMode=6 合并小节后恰好 6 页；pageMode=4 不输出 agenda 并为 4 页', () => {
  const style = resolveStylePlan({ skills: [swiss], styleText: '' });
  const d6 = buildOfflineDeck({ doc: parsedDoc, style, options: { pageMode: 6 }, mode: 'new' });
  assert.equal(d6.slides.length, 6);
  const d4 = buildOfflineDeck({ doc: parsedDoc, style, options: { pageMode: 4 }, mode: 'new' });
  assert.equal(d4.slides.length, 4);
  assert.ok(!d4.slides.some((s) => s.kind === 'agenda'));
  assert.equal(d4.slides[0].kind, 'cover');
  assert.equal(d4.slides.at(-1).kind, 'closing');
});

await check('离线生成：关闭动画与备注后不输出 animations / notes', () => {
  const style = resolveStylePlan({ skills: [swiss], styleText: '' });
  const d = buildOfflineDeck({ doc: parsedDoc, style, options: { withAnimations: false, authorNotes: false, pageMode: 'auto' }, mode: 'new' });
  assert.ok(d.slides.length >= 6);
  assert.ok(d.slides.every((s) => (s.animations || []).length === 0));
  assert.ok(d.slides.every((s) => !s.notes || s.notes.trim() === ''));
});

await check('离线生成（PPTX）：按原幻灯片映射，保留标题并生成数据页', () => {
  const style = resolveStylePlan({ skills: [swiss], styleText: '' });
  const d = buildOfflineDeck({ doc: pptxDoc, style, options: { pageMode: 'auto', authorNotes: true }, mode: 'new' });
  const kinds = d.slides.map((s) => s.kind);
  assert.ok(d.slides.length >= 4, `PPTX 映射页数不足：${d.slides.length}`);
  assert.equal(kinds[0], 'cover');
  assert.equal(kinds.at(-1), 'closing');
  assert.ok(kinds.includes('metrics'), `应识别“关键数据”幻灯片为 metrics：${kinds}`);
  assert.ok(d.slides[0].html.includes('产品发布') || d.slides[0].title.includes('产品发布'));
  assert.equal(d.plan.profile, 'slides');
  const d6 = buildOfflineDeck({ doc: pptxDoc, style, options: { pageMode: 6 }, mode: 'new' });
  assert.ok(d6.slides.length <= 6);
});

await check('长文稿（14 个小节）：自动模式 ≤ 11 页；指定 8 页 ≤ 8 页', () => {
  const style = resolveStylePlan({ skills: [swiss], styleText: '' });
  const auto = buildOfflineDeck({ doc: longDoc, style, options: { pageMode: 'auto' }, mode: 'new' });
  assert.ok(auto.slides.length <= 11 && auto.slides.length >= 8, `自动页数：${auto.slides.length}`);
  assert.equal(auto.slides[0].kind, 'cover');
  assert.equal(auto.slides.at(-1).kind, 'closing');
  const p8 = buildOfflineDeck({ doc: longDoc, style, options: { pageMode: 8 }, mode: 'new' });
  assert.ok(p8.slides.length <= 8 && p8.slides.length >= 6, `8 页模式实际：${p8.slides.length}`);
});

await check('空文稿 / 只有标题的文稿不会崩溃，仍输出封面 + 正文 + 结尾', () => {
  const style = resolveStylePlan({ skills: [swiss], styleText: '' });
  const empty = { title: '', text: '', blocks: [], meta: {} };
  const d = buildOfflineDeck({ doc: empty, style, options: { pageMode: 'auto' }, mode: 'new' });
  assert.ok(d.slides.length >= 3);
  assert.equal(d.slides[0].kind, 'cover');
  assert.equal(d.slides.at(-1).kind, 'closing');
  const onlyTitle = { title: '只有一个标题', text: '', blocks: [], meta: {} };
  const d2 = buildOfflineDeck({ doc: onlyTitle, style, options: { pageMode: 8 }, mode: 'new' });
  assert.ok(d2.slides.length >= 3);
  assert.ok(d2.slides.every((s) => typeof s.html === 'string' && s.html.includes('class="slide')));
});

await check('对比型内容识别为 compare 版式（左右各 2+ 要点）', () => {
  const doc = {
    fileName: 'compare.md',
    kind: 'markdown',
    title: '传统方式与 AI 方式对比',
    text: '传统方式制作演示需要反复排版，效率较低。AI 方式可以一键生成结构，人工再精修。',
    blocks: [
      { type: 'heading', level: 2, text: '优劣对比' },
      { type: 'bullet', text: '传统方式：手动排版，耗时 3 小时' },
      { type: 'bullet', text: '传统方式：风格不统一，返工频繁' },
      { type: 'bullet', text: 'AI 方式：一键生成，5 分钟出稿' },
      { type: 'bullet', text: 'AI 方式：主题统一，随时可改' },
    ],
    meta: {},
  };
  const style = resolveStylePlan({ skills: [swiss], styleText: '' });
  const d = buildOfflineDeck({ doc, style, options: { pageMode: 'auto' }, mode: 'new' });
  assert.ok(d.slides.some((s) => s.kind === 'compare'), `实际版式：${d.slides.map((s) => s.kind)}`);
});

// ------------------------------------------------------------
//  D. 本地推荐 & AI 搭配
// ------------------------------------------------------------
section('D. Skill 推荐（本地 + AI 搭配）');

await check('本地推荐：论文场景不误选黑场，给出 1–3 个技能、理由与风格描述', () => {
  const rec = recommendSkillsLocal({ doc: parsedDoc, skills, styleText: '', mode: 'new' });
  assert.equal(rec.source, 'local');
  assert.ok(rec.ids.length >= 1 && rec.ids.length <= 3);
  assert.ok(rec.ids.includes('builtin:data-story'), `应推荐 Data Story：${rec.ids}`);
  assert.ok(!rec.ids.includes('builtin:studio-black'), `论文场景不应推荐黑场：${rec.ids}`);
  assert.ok(rec.reason.includes('Data Story'));
  assert.ok(rec.reason.length > 10);
  assert.ok(rec.suggestedStyle.length > 10);
  assert.equal(rec.detail.length, rec.ids.length);
  assert.ok(THEME_IDS.includes(rec.themeId));
});

await check('本地推荐：教学 / 技术 / 品牌 / 设计场景匹配对应主题技能', () => {
  const teach = recommendSkillsLocal({ doc: { title: '课堂教学说课设计', text: '课堂教学 说课 课程 教学 学生活动 板书', meta: {} }, skills, styleText: '黑板课堂说课' });
  assert.ok(teach.ids.includes('builtin:chalk-class'), `教学：${teach.ids}`);
  const tech = recommendSkillsLocal({ doc: { title: 'AI Agent 技术分享', text: '代码 编程 算法 技术分享 开发者 系统架构 大模型', meta: {} }, skills, styleText: '' });
  assert.ok(tech.ids.includes('builtin:terminal-green'), `技术：${tech.ids}`);
  const brand = recommendSkillsLocal({ doc: { title: '品牌发布会海报', text: '品牌 营销 小红书 年轻 活动 海报', meta: {} }, skills, styleText: '' });
  assert.ok(brand.ids.includes('builtin:coral-bold'), `品牌：${brand.ids}`);
  const design = recommendSkillsLocal({ doc: { title: '设计提案作品集', text: '作品集 设计提案 视觉 设计感 方格', meta: {} }, skills, styleText: '' });
  assert.ok(design.ids.includes('builtin:cobalt-paper'), `设计：${design.ids}`);
});

await check('本地推荐：传入空 Skill 列表时优雅返回空推荐（不崩溃）', () => {
  const rec = recommendSkillsLocal({ doc: parsedDoc, skills: [], styleText: '深蓝学术', mode: 'new' });
  assert.deepEqual(rec.ids, []);
  assert.equal(rec.detail.length, 0);
  assert.ok(rec.reason && rec.reason.length > 5);
  assert.equal(rec.themeId, 'signal');
  assert.equal(rec.source, 'local');
});

await check('本地推荐：带数据表格的文稿会补充数据型 Skill（最多 3 个）', () => {
  const rec = recommendSkillsLocal({ doc: parsedDoc, skills, styleText: '', mode: 'new' });
  assert.ok(rec.ids.length <= 3);
  const dataPicked = rec.ids.map((id) => byId(id)).filter((s) => /data|数据/i.test(`${s.name} ${s.purpose || ''}`));
  assert.ok(dataPicked.length >= 1);
});

await check('AI 搭配（Mock）：解析模型返回的 JSON，过滤不存在的 id', async () => {
  let capturedBody = null;
  withAIChat(async (opts) => {
    capturedBody = JSON.parse(opts.body);
    assert.ok(opts.headers && opts.headers.Accept === 'text/event-stream');
    return aiOkResponse(JSON.stringify({
      skillIds: ['builtin:data-story', 'builtin:swiss-grid', 'builtin:not-exist'],
      reason: '论文需要严谨的数据叙事与网格版式',
      styleText: '深蓝学术、衬线、克制',
    }));
  });
  try {
    const rec = await recommendSkills({ doc: parsedDoc, skills, styleText: '', mode: 'new', aiEnabled: true });
    assert.equal(rec.source, 'ai');
    assert.deepEqual(rec.ids, ['builtin:data-story', 'builtin:swiss-grid']);
    assert.equal(rec.reason, '论文需要严谨的数据叙事与网格版式');
    assert.equal(rec.suggestedStyle, '深蓝学术、衬线、克制');
    assert.equal(rec.themeId, 'signal');
    assert.equal(rec.detail.length, 2);
    assert.equal(rec.detail[0].name, dataStory.name);
    // 系统提示中包含可选技能（id + 名称 + 作用），用户消息中包含文稿结构
    assert.ok(capturedBody.messages[0].content.includes('builtin:chalk-class'));
    assert.ok(capturedBody.messages[0].content.includes('Data Story'));
    assert.ok(capturedBody.messages[1].content.includes('研究背景'));
    assert.ok(capturedBody.messages[1].content.includes('生成式人工智能'));
  } finally {
    restoreFetch();
  }
});

await check('AI 搭配降级：返回非法 id 或上游报错时回退本地推荐并附带 warning', async () => {
  withAIChat(async () => aiOkResponse(JSON.stringify({ skillIds: ['builtin:ghost-skill'], reason: 'x' })));
  try {
    const rec = await recommendSkills({ doc: parsedDoc, skills, styleText: '', mode: 'new', aiEnabled: true });
    assert.equal(rec.source, 'local');
    assert.ok(rec.warning.includes('已改用本地推荐'));
    assert.ok(rec.ids.includes('builtin:data-story'));
  } finally { restoreFetch(); }

  withAIChat(async () => aiErrorResponse(500, 'mock upstream down'));
  try {
    const rec = await recommendSkills({ doc: parsedDoc, skills, styleText: '', mode: 'new', aiEnabled: true });
    assert.equal(rec.source, 'local');
    assert.ok(rec.warning.includes('mock upstream down') || rec.warning.includes('已改用本地推荐'));
  } finally { restoreFetch(); }
});

// ------------------------------------------------------------
//  E. AI 深度改写 & 统一入口
// ------------------------------------------------------------
section('E. AI 深度改写生成 & 统一入口');

const validAIDeck = {
  name: 'AI 课堂观察报告',
  slides: [
    { kind: 'cover', title: '生成式 AI 进入课堂', content: { kicker: 'RESEARCH 2026', title: '生成式 AI*\n进入课堂*', subtitle: '来自 120 所学校的调研证据', tags: ['人工智能', '教育', '调研'] }, notes: '开场问候，交代研究背景。' },
    { kind: 'metrics', title: '关键数据', content: { kicker: 'DATA', title: '三个关键数字', stats: [
      { value: '68', unit: '%', label: '教师愿意尝试 AI 工具', note: '问卷调研' },
      { value: '42', unit: '%', label: '教师已经使用过 AI 工具', note: '问卷调研' },
      { value: '30', unit: '%', label: '效率提升超过三成', note: '教师自评' },
    ], insight: '意愿高、使用率中等、效率提升明显。', badge: 'N=3600' }, notes: '强调数据来自 3600 份有效问卷。' },
    { kind: 'bars', title: '使用频次', content: { title: '每周使用频次', insight: '多数教师每周至少使用 3 次', bars: [
      { label: '愿意尝试', value: 68, display: '68%' },
      { label: '已经使用', value: 42, display: '42%' },
      { label: '效率提升', value: 30, display: '30%' },
    ], axis: 'PERCENT' }, notes: '' },
    { kind: 'closing', title: '谢谢聆听', content: { title: '谢谢聆听\n*欢迎交流*', subtitle: '生成式人工智能赋能教育研究', tags: ['Q&A'] }, notes: '留出提问时间。' },
  ],
};

await check('buildAISystemPrompt：包含风格主题、版式 schema、硬性约束与技能规范', () => {
  const style = resolveStylePlan({ skills: [dataStory], styleText: '深蓝学术答辩风格，衬线标题' });
  const prompt = buildAISystemPrompt(style, { pageMode: 8 }, 'new');
  assert.ok(prompt.includes('signal'));
  assert.ok(prompt.includes('深蓝信号'));
  assert.ok(prompt.includes('衬线'));
  assert.ok(prompt.includes('{kicker, quote, summary, tags[]}'));
  assert.ok(prompt.includes('只输出一个 JSON 对象'));
  assert.ok(prompt.includes('6–8 页'));
  assert.ok(prompt.includes('Data Story') || prompt.includes('数据叙事'));
});

await check('generateDeckWithAI（Mock 合法 JSON）：输出 cover → metrics → bars → closing，保留数据与备注', async () => {
  let reqCount = 0;
  withAIChat(async (opts) => {
    reqCount += 1;
    const body = JSON.parse(opts.body);
    assert.ok(opts.signal, '应透传 AbortSignal 以便取消生成');
    assert.ok(body.messages[0].content.includes('风格要求'));
    assert.ok(body.messages[0].content.includes('Data Story'));
    assert.ok(body.messages[1].content.includes('研究背景'));
    assert.ok(body.messages[1].content.includes('调研时间跨越'));
    return aiOkResponse(JSON.stringify(validAIDeck));
  });
  try {
    const style = resolveStylePlan({ skills: [dataStory], styleText: '深蓝学术答辩风格，衬线标题' });
    const progress = [];
    const ac = new AbortController();
    const res = await generateDeckWithAI({ doc: parsedDoc, style, options: { pageMode: 8, withAnimations: true }, mode: 'new', signal: ac.signal, onProgress: (p) => progress.push(p.stage) });
    assert.equal(reqCount, 1);
    assert.equal(res.source, 'ai');
    assert.equal(res.name, 'AI 课堂观察报告');
    assert.deepEqual(res.slides.map((s) => s.kind), ['cover', 'metrics', 'bars', 'closing']);
    assert.ok(res.slides[1].html.includes('68') && res.slides[1].html.includes('教师愿意尝试'));
    assert.ok(res.slides[1].html.includes('3600'));
    assert.equal(res.slides[1].notes, '强调数据来自 3600 份有效问卷。');
    assert.ok(res.slides[0].notes.includes('开场问候'));
    assert.ok(res.slides.every((s) => s.animations.length > 0));
    assert.ok(progress.includes('ai') && progress.includes('ai-parse'));
    assert.equal(res.slides.at(-1).title, '谢谢聆听');
  } finally { restoreFetch(); }
});

await check('generateDeckWithAI（Mock）：AI 漏掉封面 / 结尾时自动补全，并强制 cover 开头、closing 结尾', async () => {
  const partial = {
    name: '缺少首尾',
    slides: [
      { kind: 'metrics', title: '数据页', content: { title: '核心数据', stats: [{ value: '68', unit: '%', label: '愿意尝试' }, { value: '42', unit: '%', label: '已经使用' }] } },
      { kind: 'bars', title: '图表页', content: { title: '对比', bars: [{ label: 'A', value: 10 }, { label: 'B', value: 20 }] } },
    ],
  };
  withAIChat(async () => aiOkResponse(JSON.stringify(partial)));
  try {
    const style = resolveStylePlan({ skills: [swiss], styleText: '' });
    const res = await generateDeckWithAI({ doc: parsedDoc, style, options: { pageMode: 8 }, mode: 'new' });
    const kinds = res.slides.map((s) => s.kind);
    assert.equal(kinds[0], 'cover');
    assert.equal(kinds.at(-1), 'closing');
    assert.equal(res.slides.length, 4);
    assert.ok(res.slides[0].html.includes('生成式人工智能') || res.slides[0].html.length > 500);
  } finally { restoreFetch(); }
});

await check('generateDeckWithAI（Mock）：未知版式回退 statement，超长标题被裁剪，中途 cover 不重复出现', async () => {
  const messy = {
    name: '很乱的返回',
    slides: [
      { kind: 'cover', title: '正常封面', content: { title: '正常封面标题', subtitle: '副标题' } },
      { kind: 'not-a-layout', content: { title: '超长标题'.repeat(30), quote: '一句足够长的核心观点。'.repeat(20) } },
      { kind: 'cover', title: '第二个封面', content: { title: '不该出现的封面' } },
      { kind: 'closing', title: '谢谢', content: { title: '谢谢聆听\n*欢迎交流*' } },
    ],
  };
  withAIChat(async () => aiOkResponse(JSON.stringify(messy)));
  try {
    const style = resolveStylePlan({ skills: [swiss], styleText: '' });
    const res = await generateDeckWithAI({ doc: parsedDoc, style, options: { pageMode: 'auto' }, mode: 'new' });
    assert.deepEqual(res.slides.map((s) => s.kind), ['cover', 'statement', 'statement', 'closing']);
    const st = res.slides[1];
    const titleText = st.title;
    assert.ok(titleText.startsWith('超长标题'), `标题应保留前缀：${titleText}`);
    assert.ok(titleText.length <= 46, `标题未裁剪：${titleText.length}`);
    assert.ok(st.html.includes('核心观点'), 'statement 版式应使用 quote 作为大标题渲染');
  } finally { restoreFetch(); }
});

await check('generateDeckWithAI（Mock）：pageMode=4 时即使模型返回 8 页也裁剪到 4 页且保留结尾', async () => {
  const eight = {
    name: '八页',
    slides: [
      { kind: 'cover', title: '封面', content: { title: '封面标题' } },
      ...Array.from({ length: 6 }, (_, i) => ({ kind: 'statement', title: `观点 ${i + 1}`, content: { quote: `第 ${i + 1} 个核心观点` } })),
      { kind: 'closing', title: '谢谢', content: { title: '谢谢聆听' } },
    ],
  };
  withAIChat(async () => aiOkResponse(JSON.stringify(eight)));
  try {
    const style = resolveStylePlan({ skills: [swiss], styleText: '' });
    const res = await generateDeckWithAI({ doc: parsedDoc, style, options: { pageMode: 4 }, mode: 'new' });
    assert.equal(res.slides.length, 4);
    assert.equal(res.slides[0].kind, 'cover');
    assert.equal(res.slides.at(-1).kind, 'closing');
  } finally { restoreFetch(); }
});

await check('generateDeckWithAI（Mock）：非法 JSON / 页数不足时抛错，由调用方降级', async () => {
  withAIChat(async () => aiOkResponse('{"name":"坏掉的 JSON","slides":[{"kind":"cover"'));
  try {
    const style = resolveStylePlan({ skills: [swiss], styleText: '' });
    await assert.rejects(() => generateDeckWithAI({ doc: parsedDoc, style, options: {}, mode: 'new' }));
  } finally { restoreFetch(); }
  withAIChat(async () => aiOkResponse(JSON.stringify({ name: '只有一页', slides: [{ kind: 'cover', title: 'x', content: { title: 'x' } }] })));
  try {
    const style = resolveStylePlan({ skills: [swiss], styleText: '' });
    await assert.rejects(() => generateDeckWithAI({ doc: parsedDoc, style, options: {}, mode: 'new' }), /页面数量不足/);
  } finally { restoreFetch(); }
});

await check('generateDocumentDeck（离线）：写入项目字段 generatedFrom / enabledSkillIds / memory', async () => {
  const res = await generateDocumentDeck({
    doc: parsedDoc,
    mode: 'new',
    skills,
    selectedSkillIds: ['builtin:data-story', 'builtin:swiss-grid'],
    styleText: '深蓝学术答辩风格，衬线标题',
    options: { name: '单测演示', pageMode: 6, withAnimations: true, authorNotes: true },
    aiEnabled: false,
  });
  assert.equal(res.source, 'offline');
  assert.equal(res.warning, '');
  assert.equal(res.project.name, '单测演示');
  assert.equal(res.project.slides.length, 6);
  assert.equal(res.project.theme.id, 'signal');
  assert.equal(res.project.theme.overrides.fontMood, 'serif');
  assert.deepEqual(res.project.enabledSkillIds, ['builtin:data-story', 'builtin:swiss-grid']);
  assert.equal(res.project.generatedFrom.engine, 'offline');
  assert.equal(res.project.generatedFrom.fileName, parsedDoc.fileName);
  assert.equal(res.project.generatedFrom.kind, 'markdown');
  assert.deepEqual(res.project.generatedFrom.skills, ['Data Story', '瑞格']);
  assert.ok(res.project.generatedFrom.styleText.includes('深蓝学术'));
  assert.ok(res.project.memory.decisions.some((x) => x.includes('Data Story')));
  assert.ok(res.project.memory.facts.some((x) => x.includes('genai-edu-report.md')));
  assert.ok(res.project.memory.styleNotes.some((x) => x.includes('衬线') || x.includes('风格描述')));
  assert.equal(res.stylePlan.themeId, 'signal');
  assert.equal(res.stats.engine, '离线结构化引擎');
  assert.equal(res.stats.pageCount, 6);
  assert.equal(res.project.isDemo, false);
  assert.deepEqual(res.project.canvas, { width: 1280, height: 720 });
});

await check('generateDocumentDeck（AI Mock 成功）：source=ai，项目记录引擎与技能', async () => {
  withAIChat(async () => aiOkResponse(JSON.stringify(validAIDeck)));
  try {
    const res = await generateDocumentDeck({
      doc: parsedDoc,
      mode: 'new',
      skills,
      selectedSkillIds: ['builtin:data-story'],
      styleText: '深蓝学术答辩风格',
      options: { pageMode: 8, withAnimations: true, authorNotes: true, extraInstruction: '突出教育公平' },
      aiEnabled: true,
    });
    assert.equal(res.source, 'ai');
    assert.equal(res.warning, '');
    assert.equal(res.project.slides.length, 4);
    assert.equal(res.project.generatedFrom.engine, 'ai');
    assert.equal(res.stats.engine, 'AI 深度改写');
    assert.equal(res.stats.pageCount, 4);
    assert.equal(res.project.name, 'AI 课堂观察报告');
  } finally { restoreFetch(); }
});

await check('generateDocumentDeck（AI Mock 失败）：自动降级离线引擎，warning 说明原因，流程不中断', async () => {
  withAIChat(async () => aiErrorResponse(503, '模型服务暂时不可用'));
  const stages = [];
  try {
    const res = await generateDocumentDeck({
      doc: parsedDoc,
      mode: 'new',
      skills,
      selectedSkillIds: ['builtin:swiss-grid'],
      styleText: '瑞士极简风',
      options: { pageMode: 8, withAnimations: true, authorNotes: true },
      aiEnabled: true,
      onProgress: (p) => stages.push(p.stage),
    });
    assert.equal(res.source, 'offline');
    assert.ok(res.warning.includes('AI 生成失败'));
    assert.ok(res.warning.includes('已自动切换离线'));
    assert.ok(res.project.slides.length >= 5 && res.project.slides.length <= 8);
    assert.equal(res.project.generatedFrom.engine, 'offline');
    assert.ok(stages.includes('fallback'));
  } finally { restoreFetch(); }
});

// ------------------------------------------------------------
//  F. HTTP API（隔离数据目录 + 注入 GitHub Mock，无外网）
// ------------------------------------------------------------
section('F. HTTP API：解析 / Skill Market / 安装 / 更新');

function jsonRes(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}
function textRes(content) {
  const buf = Buffer.from(String(content), 'utf8');
  return {
    ok: true,
    status: 200,
    headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? 'text/plain; charset=utf-8' : null) },
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    text: async () => String(content),
    json: async () => ({}),
  };
}
function makeGithubStub(state) {
  const skillMd = () => `---\nname: AI Deck Kit\ndescription: AI 演示工作流技能\n---\n\n# AI Deck Kit\n\n## 规范\n- 每页只讲一个观点，标题不超过 18 字\n- 数据优先用大数字卡片呈现\n\n版本：${state.version}\n`;
  const repoMeta = (fullName, description) => ({
    full_name: fullName,
    description,
    default_branch: 'main',
    stargazers_count: 345,
    pushed_at: state.pushedAt,
    language: 'TypeScript',
    topics: ['ppt', 'slides', 'ai'],
    html_url: `https://github.com/${fullName}`,
    license: { spdx_id: 'MIT' },
    archived: false,
    disabled: false,
  });
  return async (url) => {
    const u = String(url);
    if (u.includes('api.github.com/search/repositories')) {
      return jsonRes({
        items: [
          { ...repoMeta('acme/ai-deck-kit', 'AI generated slides and ppt toolkit'), name: 'ai-deck-kit', full_name: 'acme/ai-deck-kit' },
          { ...repoMeta('acme/unrelated-tool', 'Database ORM and cache'), name: 'unrelated-tool', full_name: 'acme/unrelated-tool', stargazers_count: 9999, topics: ['database'] },
        ],
      });
    }
    if (u.includes('/contents/')) {
      if (u.includes('/acme/ai-deck-kit/contents/SKILL.md')) return textRes(skillMd());
      return jsonRes({ message: 'Not Found' }, 404);
    }
    const m = u.match(/api\.github\.com\/repos\/([^/]+\/[^/?#]+)$/);
    if (m) return jsonRes(repoMeta(m[1], 'Open source slides toolkit'));
    if (u.includes('raw.githubusercontent.com')) return jsonRes({ message: 'Not Found' }, 404);
    return jsonRes({ message: 'unexpected url' }, 404);
  };
}

const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'powerhtml-docdeck-test-'));
const ghState = { pushedAt: '2026-12-01T00:00:00Z', version: 'v1' };
const ghStub = makeGithubStub(ghState);
const server = await startServer({
  port: 0,
  dataDir,
  staticDir: path.join(dataDir, 'no-dist'),
  silent: true,
  enableMarketTimers: false,
  marketFetch: async () => { throw new Error('market offline'); },
  githubFetch: ghStub,
});
const base = server.url;
const postJson = (p, body) => realFetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
const getJson = (p) => realFetch(`${base}${p}`);

try {
  await check('POST /api/extract：Markdown 文档解析成功，返回 blocks / outline / meta', async () => {
    const res = await postJson('/api/extract', { fileName: 'genai.md', mime: 'text/markdown', dataBase64: Buffer.from(PAPER_MD, 'utf8').toString('base64') });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.document.kind, 'markdown');
    assert.ok(body.document.blocks.length >= 8);
    assert.ok(body.document.meta.outline.length >= 4);
    assert.ok(body.document.title.includes('生成式人工智能'));
    // 解析得到的文档可直接用于生成引擎
    const generated = await generateDocumentDeck({ doc: body.document, mode: 'new', skills, selectedSkillIds: ['builtin:data-story'], styleText: '深蓝学术答辩', options: { pageMode: 8 }, aiEnabled: false });
    assert.ok(generated.project.slides.length >= 5 && generated.project.slides.length <= 8);
  });

  await check('POST /api/extract：缺少文件参数返回 400；损坏 PDF 返回 422 与中文提示', async () => {
    const r1 = await postJson('/api/extract', { fileName: 'a.md' });
    assert.equal(r1.status, 400);
    const r2 = await postJson('/api/extract', { fileName: 'broken.pdf', mime: 'application/pdf', dataBase64: Buffer.from('this is not a real pdf').toString('base64') });
    assert.equal(r2.status, 422);
    const b2 = await r2.json();
    assert.ok(b2.error && typeof b2.error.message === 'string' && b2.error.message.length > 0);
  });

  await check('GET /api/skills：无缓存时返回 4 个精选 GitHub 技能基线，每项都有作用与 16:9 样例', async () => {
    const res = await getJson('/api/skills');
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.catalog) && body.catalog.length === 4, `精选基线应 4 个：${body.catalog?.length}`);
    assert.deepEqual(body.installed, []);
    for (const item of body.catalog) {
      assert.equal(item.entryType, 'curated');
      assert.ok(item.purpose && item.purpose.length > 8, `${item.id} 缺少作用说明`);
      assert.ok(item.sample && item.sample.kind && item.sample.content && typeof item.sample.content === 'object', `${item.id} 缺少样例内容`);
      assert.ok(item.sample.content.quote || item.sample.content.title, `${item.id} 样例缺少标题/观点文案`);
      assert.ok(item.styleProfile && THEME_IDS.includes(item.styleProfile.themeId));
      assert.ok(item.repo && item.repoUrl.includes('github.com'));
    }
    assert.ok(body.market && typeof body.market.intervalMs === 'number');
  });

  await check('POST /api/skills/market/refresh：全部上游失败时仍返回精选基线 + 错误说明（不 5xx）', async () => {
    const res = await postJson('/api/skills/market/refresh', { skipAutoUpdate: true });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.catalog.length, 4);
    assert.ok(body.lastError && body.lastError.length > 0);
    assert.equal(body.market.sources.meta, 'failed');
    assert.equal(body.market.sources.search, 'failed');
    assert.ok(body.market.intervalMs > 0);
  });

  await check('POST /api/skills/install：无效输入分别返回 404 / 400', async () => {
    const r1 = await postJson('/api/skills/install', { marketId: 'no-such-skill' });
    assert.equal(r1.status, 404);
    const r2 = await postJson('/api/skills/install', { repoUrl: 'https://example.com/not-github' });
    assert.equal(r2.status, 400);
    const b2 = await r2.json();
    assert.ok(b2.error.message.includes('GitHub'));
  });
} finally {
  await new Promise((resolve) => server.server.close(resolve));
}

// 第二个服务：带可用 GitHub Mock 的完整市场 / 安装 / 更新流程
const dataDir2 = await fs.mkdtemp(path.join(os.tmpdir(), 'powerhtml-docdeck-market-'));
const ghState2 = { pushedAt: '2026-12-01T00:00:00Z', version: 'v1' };
const ghStub2 = makeGithubStub(ghState2);
const server2 = await startServer({
  port: 0,
  dataDir: dataDir2,
  staticDir: path.join(dataDir2, 'no-dist'),
  silent: true,
  enableMarketTimers: false,
  marketFetch: ghStub2,
  githubFetch: ghStub2,
});
const base2 = server2.url;
const post2 = (p, body) => realFetch(`${base2}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
const get2 = (p) => realFetch(`${base2}${p}`);

try {
  await check('刷新 Skill Market：精选仓库元数据更新 + GitHub 搜索发现相关仓库（过滤无关仓库）', async () => {
    const res = await post2('/api/skills/market/refresh', { skipAutoUpdate: true });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.lastError, null);
    assert.equal(body.market.sources.meta, 'ok');
    assert.equal(body.market.sources.search, 'ok');
    const curated = body.catalog.filter((e) => e.entryType === 'curated');
    const discovered = body.catalog.filter((e) => e.entryType === 'discovered');
    assert.equal(curated.length, 4);
    assert.equal(curated[0].stars, 345, '精选仓库 stars 应来自 GitHub 元数据');
    assert.equal(curated[0].pushedAt, '2026-12-01T00:00:00Z');
    assert.equal(discovered.length, 1, `只保留相关仓库：${discovered.map((d) => d.repo)}`);
    const d = discovered[0];
    assert.equal(d.id, 'gh-acme-ai-deck-kit');
    assert.equal(d.repo, 'acme/ai-deck-kit');
    assert.ok(d.stars >= 8);
    assert.ok(d.purpose && d.purpose.length > 8);
    assert.ok(d.sample && d.sample.kind && d.sample.content && (d.sample.content.title || d.sample.content.quote));
    assert.ok(d.styleProfile && THEME_IDS.includes(d.styleProfile.themeId));
    assert.ok(!body.catalog.some((e) => e.repo === 'acme/unrelated-tool'));
    assert.ok(body.market.updatedAt);
    const cacheRaw = await fs.readFile(path.join(dataDir2, 'skill-market.json'), 'utf8');
    const cache = JSON.parse(cacheRaw);
    assert.ok(Array.isArray(cache.entries) && cache.entries.length === 5);
  });

  await check('从市场安装“GitHub 发现”的技能：写入文件与样式配置、记录上游版本', async () => {
    const res = await post2('/api/skills/install', { marketId: 'gh-acme-ai-deck-kit' });
    assert.equal(res.status, 200);
    const { skill } = await res.json();
    assert.equal(skill.id, 'gh-acme-ai-deck-kit');
    assert.equal(skill.repo, 'acme/ai-deck-kit');
    assert.equal(skill.entryType, 'discovered');
    assert.equal(skill.discovered, true);
    assert.equal(skill.branch, 'main');
    assert.equal(skill.mainFile, 'SKILL.md');
    assert.equal(skill.files.length, 1);
    assert.ok(skill.files[0].content.includes('AI Deck Kit'));
    assert.ok(skill.files[0].content.includes('每页只讲一个观点'));
    assert.ok(skill.purpose && skill.purpose.length > 8);
    assert.ok(skill.styleProfile && THEME_IDS.includes(skill.styleProfile.themeId));
    assert.ok(skill.sample && skill.sample.kind && skill.sample.content);
    assert.equal(skill.upstreamPushedAt, '2026-12-01T00:00:00Z');
    assert.equal(skill.license, 'MIT');
    const saved = JSON.parse(await fs.readFile(path.join(dataDir2, 'skills', 'gh-acme-ai-deck-kit.json'), 'utf8'));
    assert.equal(saved.files[0].path, 'SKILL.md');
    // 通过 /api/skills 能看到已安装技能与所有技能元数据
    const list = await (await get2('/api/skills')).json();
    assert.equal(list.installed.length, 1);
    assert.equal(list.installed[0].id, 'gh-acme-ai-deck-kit');
    // 安装后的技能元数据可直接用于前端推荐 / 生成
    const allSkills = getAllSkillMeta(list.installed);
    const meta = allSkills.find((s) => s.id === 'gh-acme-ai-deck-kit');
    assert.equal(meta.entryType, 'discovered');
    assert.ok(meta.purpose.includes('AI'));
  });

  await check('上游仓库有新提交：刷新市场时自动更新已安装技能（autoUpdated）', async () => {
    ghState2.pushedAt = '2026-12-10T00:00:00Z';
    ghState2.version = 'v2';
    const res = await post2('/api/skills/market/refresh', {});
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.autoUpdated.length, 1, `应自动更新 1 个：${JSON.stringify(body.autoUpdated)}`);
    assert.equal(body.autoUpdated[0].id, 'gh-acme-ai-deck-kit');
    assert.equal(body.autoUpdated[0].upstreamPushedAt, '2026-12-10T00:00:00Z');
    assert.equal(body.lastError, null);
    const saved = JSON.parse(await fs.readFile(path.join(dataDir2, 'skills', 'gh-acme-ai-deck-kit.json'), 'utf8'));
    assert.ok(saved.files[0].content.includes('v2'), '技能内容应更新到 v2');
    assert.equal(saved.upstreamPushedAt, '2026-12-10T00:00:00Z');
    assert.ok(saved.installedAt && saved.updatedAt);
  });

  await check('POST /api/skills/update-all：重新拉取全部已安装技能并返回结果列表', async () => {
    const res = await post2('/api/skills/update-all', {});
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.updated.length, 1);
    assert.equal(body.updated[0].id, 'gh-acme-ai-deck-kit');
    assert.deepEqual(body.failed, []);
    assert.equal(body.installed.length, 1);
    assert.ok(body.installed[0].updatedAt);
  });

  await check('DELETE /api/skills/:id：删除已安装技能；重复删除返回 404', async () => {
    const r1 = await realFetch(`${base2}/api/skills/gh-acme-ai-deck-kit`, { method: 'DELETE' });
    assert.equal(r1.status, 200);
    const list = await (await get2('/api/skills')).json();
    assert.equal(list.installed.length, 0);
    const r2 = await realFetch(`${base2}/api/skills/gh-acme-ai-deck-kit`, { method: 'DELETE' });
    assert.equal(r2.status, 404);
    const r3 = await realFetch(`${base2}/api/skills/bad%20id!`, { method: 'DELETE' });
    assert.equal(r3.status, 400);
  });
} finally {
  await new Promise((resolve) => server2.server.close(resolve));
  await fs.rm(dataDir, { recursive: true, force: true }).catch(() => {});
  await fs.rm(dataDir2, { recursive: true, force: true }).catch(() => {});
}

// ------------------------------------------------------------
//  汇总
// ------------------------------------------------------------
console.log(`\n${'─'.repeat(48)}`);
if (failures.length) {
  console.log(`✗ 失败 ${failures.length} 项 / 通过 ${passed} 项`);
  for (const f of failures) console.log(`  - ${f.name}\n    ${f.error?.stack || f.error}`);
  process.exit(1);
} else {
  console.log(`✓ 全部通过：${passed} 项检查`);
}