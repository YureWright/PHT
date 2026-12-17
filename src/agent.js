import { streamAIChat } from './api.js';
import { THEMES, resolveTheme, themeToPrompt, DESIGN_CLASSES_HINT, getThemeBase } from './themes.js';
import { EFFECTS, EFFECT_MAP } from './engine.js';
import {
  TEMPLATE_KINDS, TRANSITIONS, makeSlide, sampleContent, generateDeckFromOutline,
  defaultAnimationsForSlide, parseOutline,
} from './templates.js';
import { ensureSlidePids } from './slideDom.js';
import { clone, uid, pad2, extractPlainTextFromHtml, extractPids, sanitizeSlideHtml, pruneOrphanAnimations } from './utils.js';

// ============================================================
//  内置设计技能（随应用提供，无需联网）
// ============================================================
export const BUILTIN_SKILLS = [
  {
    id: 'builtin:swiss-grid',
    name: '瑞格 · Swiss Grid 版式规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '发丝网格、单一锚点色、超大标题与严格左对齐；正文克制，一页只讲一个判断。',
    purpose: '瑞士国际主义版式规范：用网格、单一强调色和超大标题建立清晰的信息层级，适合研究摘要、方法论与商业汇报。',
    category: '版式规范',
    version: '1.0',
    styleProfile: { themeId: 'swiss', overrides: {}, preferLayouts: ['statement', 'threeCards', 'metrics', 'table', 'process'] },
    sample: {
      kind: 'threeCards',
      content: {
        kicker: 'SWISS GRID · 版式样例',
        title: '秩序，让观点\n*更有力量*',
        subtitle: '一页只讲一个判断，其余交给网格与留白',
        items: [
          { num: '01', title: '一个判断', desc: '标题写结论，不写主题；每页只亮一张牌。', tag: 'ONE IDEA' },
          { num: '02', title: '网格对齐', desc: '发丝网格与严格左对齐，让视线自然向下。', tag: 'GRID' },
          { num: '03', title: '单一锚点色', desc: '只用一个高饱和强调色，面积不超过画面 12%。', tag: 'ACCENT' },
        ],
      },
    },
    tags: ['内置', '瑞士风', '版式'],
    license: '内置',
    accent: '#E23D28',
    kind: 'builtin',
    files: [{
      path: 'SKILL.md',
      content: `# Swiss Grid 版式规范\n- 信息对齐到清晰的列与边界，优先左对齐；标题大于正文 3–4 倍，制造明确层级。\n- 每页只使用一个高饱和强调色，面积不超过画面 12%；其余为纸白、墨黑与灰。\n- 大标题控制在 1–2 行；一个页面最多一个副标题、一个核心判断、至多三个支撑点。\n- 留白是结构的一部分：不要用装饰填满角落；发丝线、编号、网格已足够建立秩序。\n- 适合：产品发布、方法论文、研究摘要、商业汇报。`,
    }],
  },
  {
    id: 'builtin:editorial-ink',
    name: '墨刊 · Editorial 叙事规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '用杂志编辑思维组织页面：强标题、导语、编号、引用与节奏停顿。',
    purpose: '电子杂志 × 电子墨水的叙事规范：用衬线标题、导语、编号、引用与留白安排阅读节奏，适合观点长文、品牌故事与深度分享。',
    category: '叙事规范',
    version: '1.0',
    styleProfile: { themeId: 'ink', overrides: {}, preferLayouts: ['statement', 'twoCol', 'section', 'quote', 'agenda', 'closing'] },
    sample: {
      kind: 'statement',
      content: {
        kicker: 'EDITORIAL INK · 叙事样例',
        quote: '好的叙事，\n在一页之间呼吸。',
        summary: '暖纸底色 · 衬线大标题 · 报头式细节 · 层次分明的编辑排版',
        tags: ['杂志感', '节奏', '留白'],
      },
    },
    tags: ['内置', '杂志风', '叙事'],
    license: '内置',
    accent: '#B84A27',
    kind: 'builtin',
    files: [{
      path: 'SKILL.md',
      content: `# Editorial 叙事规范\n- 像编辑一期杂志那样安排节奏：封面（定调）→ 目录（预期）→ 观点（亮牌）→ 论证（证据）→ 金句（停顿）→ 收尾（行动）。\n- 标题允许带文学性与留白，但每页必须有一个可以被复述的核心句。\n- 正文控制在 60–110 字；长内容拆成两页或改写成三条要点，禁止堆成墙。\n- 善用 kicker、编号、细线、引号与署名，建立杂志式的版面秩序。\n- 适合：观点分享、品牌故事、文化/人文主题、长篇演讲。`,
    }],
  },
  {
    id: 'builtin:data-story',
    name: 'Data Story · 数据叙事规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '标题写结论而不是写主题；一个数字配一句含义；图表只突出一个对比。',
    purpose: '数据叙事规范：自动把文稿里的数字组织成指标页、柱状图或对照表，标题写结论，突出一个关键对比。',
    category: '数据叙事',
    version: '1.0',
    styleProfile: { themeId: 'signal', overrides: { accent: '#D8A84E' }, preferLayouts: ['metrics', 'bars', 'table', 'twoCol', 'statement'] },
    sample: {
      kind: 'metrics',
      content: {
        kicker: 'DATA STORY · 数据样例',
        title: '把数字，\n*翻译成判断*',
        subtitle: '一页最多四个指标，每个数字都配一句人话',
        stats: [
          { value: '68', unit: '%', label: '关键结论命中率', note: '标题写结论' },
          { value: '3', unit: '个', label: '每页核心支撑点', note: '不堆信息' },
          { value: '1', unit: '句', label: '底部洞察收束', note: '所以呢？' },
        ],
        insight: '数据页的主角不是数字，而是数字背后那句「所以呢」。',
        badge: 'INSIGHT',
      },
    },
    tags: ['内置', '数据', '图表'],
    license: '内置',
    accent: '#1F49D6',
    kind: 'builtin',
    files: [{
      path: 'SKILL.md',
      content: `# 数据叙事规范\n- 数据页标题写「结论」，不写「数据展示」；例如「转化率在第三步明显流失」优于「漏斗数据」。\n- 一页最多 4 个指标；大数字使用 .ph-stat，下方用一句人话解释它意味着什么。\n- 柱状图突出一个对比：可以只给最高的柱子或差异处加强调色，避免彩虹配色。\n- 任何数字必须带单位与口径；没有真实数据时写明「示例」或占位，不编造。\n- 最后用 .ph-pill 或底部一句洞察收束，让听众知道「所以呢？」。`,
    }],
  },
{
    id: 'builtin:studio-black',
    name: '黑场 · Studio Launch 发布规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '黑底、酸性黄绿与超粗标题，几何构成与高对比数据，适合产品发布、路演与创意提案。',
    purpose: '黑场工作室发布规范：用近黑底色 + 酸性黄绿强调 + 超粗大字营造高电压的舞台感，适合发布会、Demo Day 与创意提案。',
    tags: ['内置', '黑色', '发布', '路演'],
    category: '视觉风格',
    license: '内置',
    accent: '#EAFF3A',
    kind: 'builtin',
    version: '1.0',
    styleProfile: { themeId: 'studio', overrides: {}, preferLayouts: ['imageHero', 'statement', 'compare', 'metrics', 'closing'] },
    sample: {
      kind: 'statement',
      content: {
        kicker: 'STUDIO BLACK · 发布样例',
        quote: '用一束光，\n讲一个*新故事*。',
        summary: '近黑画布 · 酸性黄绿 · 超粗标题 · 锐利几何，让每一次发布像一场舞台灯亮起。',
        tags: ['发布会', '舞台感', '高对比'],
      },
    },
    files: [{
      path: 'SKILL.md',
      content: `# Studio Launch 发布规范\n- 默认黑场；使用 1 个高电压强调色（如酸性黄绿）制造视觉焦点，避免同时出现第三种亮色。\n- 封面与章节页使用大字号宣言式标题，单句不超过 16 字；允许断行，制造节奏。\n- 产品页优先用「大图/大数字 + 一句结论」，对比页左右强烈反差，突出 before/after。\n- 每页至少保留 55% 的深色留白，不要把卡片铺满画布。\n- 适合：产品发布、路演 Pitch、创意提案、科技主题演讲。`,
    }],
  },
  {
    id: 'builtin:coral-bold',
    name: '珊瑚 · Coral Brand 海报规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '暖黑底色、珊瑚橙与奶油白，圆润卡片与标签，亲和而有冲击力，适合品牌、营销与年轻化表达。',
    purpose: '珊瑚海报品牌规范：暖黑底 + 珊瑚橙 + 圆润卡片与标签，语气年轻、直接、有温度，适合品牌介绍、营销方案与社群分享。',
    tags: ['内置', '珊瑚', '品牌', '营销'],
    category: '视觉风格',
    license: '内置',
    accent: '#FF6B54',
    kind: 'builtin',
    version: '1.0',
    styleProfile: { themeId: 'coral', overrides: {}, preferLayouts: ['threeCards', 'imageHero', 'metrics', 'quote', 'closing'] },
    sample: {
      kind: 'threeCards',
      content: {
        kicker: 'CORAL BOLD · 品牌样例',
        title: '让品牌，\n*先被记住*',
        subtitle: '暖黑底 · 珊瑚橙 · 圆润卡片 · 年轻有力',
        items: [
          { num: '01', title: '一眼识别', desc: '高浓度暖色搭配大字号，信息流里也能被记住。', tag: 'BRAND' },
          { num: '02', title: '亲和可信', desc: '圆角卡片与手写感标签，缩短品牌与用户的距离。', tag: 'WARM' },
          { num: '03', title: '行动明确', desc: '每页一个重点，结尾用清晰 CTA 收束。', tag: 'CTA' },
        ],
      },
    },
    files: [{
      path: 'SKILL.md',
      content: `# Coral Bold 品牌海报规范\n- 暖黑为底，珊瑚橙作为绝对主强调色，奶油白负责正文与留白，整体温暖但不甜腻。\n- 卡片圆角偏大，标签与徽章可以更活泼；一页保留一个清晰的视觉重心。\n- 标题可以用动词开头，倡导行动感；营销页结尾必须有一枚明确 CTA 标签。\n- 数据页只保留 3 个数字，配口语化解释，避免生硬罗列。\n- 适合：品牌介绍、营销方案、活动策划、小红书/公众号同主题分享。`,
    }],
  },
  {
    id: 'builtin:cobalt-paper',
    name: '钴蓝 · Cobalt Proposal 设计提案规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '暖纸方格上的电光钴蓝，衬线斜体与无衬线混排，清爽有设计感，适合作品集、设计提案与方案比选。',
    purpose: '钴蓝纸设计提案规范：暖纸底色 + 电光钴蓝 + 衬线/无衬线混排，气质清爽克制，适合作品集、设计提案与竞品分析。',
    tags: ['内置', '钴蓝', '提案', '设计'],
    category: '视觉风格',
    license: '内置',
    accent: '#1F49D6',
    kind: 'builtin',
    version: '1.0',
    styleProfile: { themeId: 'cobalt', overrides: {}, preferLayouts: ['threeCards', 'twoCol', 'compare', 'table', 'agenda'] },
    sample: {
      kind: 'twoCol',
      content: {
        kicker: 'COBALT PAPER · 提案样例',
        title: '把想法，\n排成可读的*秩序*',
        subtitle: '暖纸方格与电光钴蓝，让提案既专业又有设计感',
        bullets: ['明确目标与评价标准', '用对比页说清方案差异', '每一项结论都落到行动'],
        visualNumber: '02',
        visualLabel: 'FIG. 02 — PROPOSAL',
      },
    },
    files: [{
      path: 'SKILL.md',
      content: `# Cobalt Paper 设计提案规范\n- 暖纸底色保持轻盈，电光钴蓝只用于强调与关键数字；可保留细方格或发丝线提示设计感。\n- 标题允许衬线斜体与粗无衬线混排，注意对齐基线；正文保持干净无衬线。\n- 较多使用两栏图文与左右对比版式，让「现状/方案/结论」一眼可比。\n- 每页只讲清一个提案要点；需要表格时控制 5 列以内、5 行以内。\n- 适合：设计提案、作品集、竞品分析、项目复盘与评审汇报。`,
    }],
  },
  {
    id: 'builtin:terminal-green',
    name: '终端 · Terminal Tech 技术分享规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '扫描线、荧光绿与等宽字体，像一段正在运行的程序，适合技术分享、AI 与工程主题。',
    purpose: '终端绿技术分享规范：深绿黑底 + 荧光绿 + 等宽字体，信息像终端输出一样清晰有序，适合架构分享、AI 与开发者演讲。',
    tags: ['内置', '终端', '技术', '极客'],
    category: '视觉风格',
    license: '内置',
    accent: '#43F58C',
    kind: 'builtin',
    version: '1.0',
    styleProfile: { themeId: 'terminal', overrides: {}, preferLayouts: ['process', 'metrics', 'table', 'threeCards', 'section'] },
    sample: {
      kind: 'process',
      content: {
        kicker: 'TERMINAL GREEN · 技术样例',
        title: '把复杂系统，\n讲成*四步*',
        subtitle: '输入 → 处理 → 输出 → 验证，每一步都可被度量',
        steps: [
          { title: '采集', desc: '结构化记录问题、日志与输入边界。', tag: 'INPUT' },
          { title: '建模', desc: '抽象出最小可验证的模块与接口。', tag: 'MODEL' },
          { title: '实现', desc: '小步提交，每一步都能独立回滚。', tag: 'BUILD' },
          { title: '验证', desc: '指标、压测与真实用户路径三重校验。', tag: 'TEST' },
        ],
        callout: '好的技术分享像读一份干净的日志：每一步都查得到原因。',
        badge: '4 STAGES',
      },
    },
    files: [{
      path: 'SKILL.md',
      content: `# Terminal Tech 技术分享规范\n- 深绿黑底 + 荧光绿强调 + 等宽字，必要时注释灰做次级信息；避免花哨多色。\n- 技术流程优先用步骤卡片或时间线，突出输入/输出与验证；每一步标明简短英文标签。\n- 尽量用可度量的数字说明效果（延迟 ms、覆盖率 %、耗时）；不确定的数字不编造。\n- 代码/命令只保留关键片段，标题写成「做什么」而非「代码展示」。\n- 适合：技术分享、架构评审、AI 工程实践、开发者 Meetup。`,
    }],
  },
  {
    id: 'builtin:chalk-class',
    name: '黑板 · Classroom 教学说课规范',
    repo: 'Power HTML 内置',
    repoUrl: '',
    description: '墨绿黑板、粉笔白与暖黄重点，带一点手写气质，适合教学说课、知识分享与课堂复盘。',
    purpose: '黑板课堂说课规范：墨绿黑板 + 粉笔白 + 暖黄重点，带手写气质，适合教学设计、说课、培训与知识科普。',
    tags: ['内置', '课堂', '教学', '手写'],
    category: '视觉风格',
    license: '内置',
    accent: '#F3C84B',
    kind: 'builtin',
    version: '1.0',
    styleProfile: { themeId: 'chalk', overrides: {}, preferLayouts: ['process', 'threeCards', 'timeline', 'quote', 'agenda'] },
    sample: {
      kind: 'timeline',
      content: {
        kicker: 'CLASSROOM CHALK · 教学样例',
        title: '一节课的\n*四个节拍*',
        subtitle: '导入 → 探究 → 练习 → 总结',
        steps: [
          { phase: '01 导入', title: '提出问题', desc: '用真实情境引出兴趣与先验知识。' },
          { phase: '02 探究', title: '合作发现', desc: '小组围绕核心问题动手与讨论。' },
          { phase: '03 练习', title: '迁移应用', desc: '分层练习，及时反馈并纠正误区。' },
          { phase: '04 总结', title: '结构回顾', desc: '学生用自己的话复述关键概念。' },
        ],
        callout: '把课堂讲成故事，但让每个知识点都有可检查的落点。',
      },
    },
    files: [{
      path: 'SKILL.md',
      content: `# Classroom Chalk 教学说课规范\n- 墨绿黑板底色 + 粉笔白正文，暖黄只做核心概念与关键词的圈点；标题可用手写感字体。\n- 教学流程用步骤/时间线呈现，每个阶段写清「教师做什么、学生做什么」。\n- 长解释拆成 3 条要点，每条不超过 20 字；保留一个可课堂提问的互动问题。\n- 结尾页给出本课核心收获与课后任务，避免空泛的「谢谢观看」。\n- 适合：教学设计、说课、教师培训、知识科普与课堂复盘。`,
    }],
  },
];

/** 统一的技能元数据（内置 8 个 + GitHub 已安装） */
export function getAllSkillMeta(installedSkills = []) {
  const mapInstalled = (s) => ({
    ...s,
    purpose: s.purpose || s.description || '来自 GitHub 的开源设计 / 演示技能。',
    entryType: s.entryType || 'curated',
    styleProfile: s.styleProfile || { themeId: 'swiss', overrides: {}, preferLayouts: [] },
    sample: s.sample || null,
  });
  return [...BUILTIN_SKILLS.map((s) => ({ ...s, entryType: 'builtin' })), ...installedSkills.map(mapInstalled)];
}

export function getSkillPrompt(project, installedSkills = []) {
  const enabled = new Set(project.enabledSkillIds || []);
  const parts = [];
  let budget = 9000;
  for (const s of BUILTIN_SKILLS) {
    if (!enabled.has(s.id)) continue;
    const content = s.files.map((f) => f.content).join('\n').slice(0, 3000);
    const block = `### [内置技能] ${s.name}\n${content}`;
    if (block.length > budget) break;
    parts.push(block);
    budget -= block.length;
  }
  for (const s of installedSkills) {
    if (!enabled.has(s.id)) continue;
    const main = (s.files || []).find((f) => f.path === s.mainFile) || s.files?.[0];
    if (!main) continue;
    const extraNames = (s.files || []).filter((f) => f !== main).map((f) => f.path).join(', ');
    const body = String(main.content || '').slice(0, Math.min(4500, budget - 400));
    if (!body) continue;
    const block = `### [GitHub 技能] ${s.name}（${s.repo || s.sourceUrl || ''}）\n${s.description || ''}\n${body}${extraNames ? `\n（该技能还包含参考文件：${extraNames}）` : ''}`;
    if (block.length > budget) break;
    parts.push(block);
    budget -= block.length;
  }
  return parts.length ? parts.join('\n\n') : '（未启用额外设计技能，按主题设计系统执行。）';
}

function memoryText(mem = {}) {
  const lines = [];
  if (mem.facts?.length) lines.push('事实：\n' + mem.facts.map((x) => `- ${x}`).join('\n'));
  if (mem.decisions?.length) lines.push('已拍板决策：\n' + mem.decisions.map((x) => `- ${x}`).join('\n'));
  if (mem.styleNotes?.length) lines.push('风格约定：\n' + mem.styleNotes.map((x) => `- ${x}`).join('\n'));
  if (mem.glossary?.length) lines.push('术语表：\n' + mem.glossary.map((g) => `- ${g.term}：${g.meaning}`).join('\n'));
  return lines.join('\n') || '（暂无项目记忆，可在合适时用 remember_fact 记录长期事实、决策或风格约定。）';
}

function projectSummary(project) {
  return (project.slides || []).map((s, i) => {
    const txt = extractPlainTextFromHtml(s.html || '').slice(0, 90);
    return `[${i}] id=${s.id} | ${s.kind || 'custom'} | ${s.title || '未命名'} | ${txt}`;
  }).join('\n');
}

export function buildSystemPrompt(ctx) {
  const { project, installedSkills, currentSlideIndex, selectedInfo = [], region = null } = ctx;
  const theme = resolveTheme(project);
  const slide = project.slides[currentSlideIndex] || project.slides[0];
  const slideHtml = String(slide?.html || '');
  const trimmedHtml = slideHtml.length > 22000 ? `${slideHtml.slice(0, 22000)}\n<!-- …内容过长，已截断，剩余部分请调用 get_slide 查看… -->` : slideHtml;
  const animText = (slide?.animations || []).map((a, i) => `${i + 1}. ${a.target} → ${EFFECT_MAP[a.effect]?.label || a.effect}（${a.trigger}/${a.duration}ms/delay ${a.delay}ms）`).join('\n') || '（本页暂无动画）';
  const selText = selectedInfo.length
    ? selectedInfo.slice(0, 6).map((s) => `- data-pid="${s.pid}" <${s.tag}> 文本「${String(s.text || '').replace(/\s+/g, ' ').slice(0, 80)}」 HTML: ${String(s.html || '').slice(0, 600)}`).join('\n')
    : '（未选中具体元素；若用户要局部修改，可调用 get_slide 后按 data-pid 定位）';
  const regionText = region ? `用户框选了区域：x=${Math.round(region.x)}, y=${Math.round(region.y)}, w=${Math.round(region.w)}, h=${Math.round(region.h)}（舞台坐标 1280×720），优先只改落在该区域内的元素。` : '';
  return `你是 Power HTML 的内置演示设计 Agent「PHA」。你与用户多轮协作，直接调用工具完成演示文稿的阅读与修改；所有页面、聊天与记忆都属于同一个项目，必须利用并维护项目级记忆。

# 项目
名称：${project.name}
主题：${themeToPrompt(theme)}

# 项目级记忆（跨页面共享，必须遵守）
${memoryText(project.memory)}

# 已启用的设计技能（可组合使用）
${getSkillPrompt(project, installedSkills)}

# 全部页面摘要（共 ${project.slides.length} 页）
${projectSummary(project)}

# 当前页（第 ${currentSlideIndex + 1} 页，id=${slide?.id}）
标题：${slide?.title || ''}
动画：
${animText}
HTML：
\`\`\`html
${trimmedHtml}
\`\`\`

# 当前选中上下文
${selText}
${regionText}

# 页面规范（必须遵守）
- 页面是 1280×720 固定舞台的 HTML 片段：根元素用 <div class="slide">…</div>，可含 <style>，禁止 <script>、禁止 <html>/<body> 外壳、禁止外链脚本或字体。
- 必须使用项目主题设计系统（已自动注入），不要覆盖 :root 或 .phtml-stage 的变量；只写局部 <style> 做必要补充。
${DESIGN_CLASSES_HINT}
- 所有内容必须完整落在 720px 高度内（底部页脚保留 76px），不能依赖滚动条；文字不能溢出容器。信息太多时拆页，不要缩小到不可读（正文 ≥15px，标题 ≥44px）。
- 使用 .slide / .ph-footer / data-pid 组织页面。给关键元素（标题、卡片、指标、柱子、视觉块）加稳定且语义化的 data-pid；修改未涉及元素时保持原有 data-pid 与结构不变。
- 用户选中了具体元素或框选区域时：除非用户明确说「整页重做 / 换一版 / 重新设计整页」，否则只修改选中元素或区域附近，保留其余内容与 data-pid。
- 需要图片时不要编造外链；可以用 CSS 渐变/图形/排版构图，或提示用户上传。
- 修改页面后，保持备注 notes 与页面内容一致；适当为新增关键内容配置动画（set_animations），动画目标必须是页面中存在的 data-pid。

# 工具使用原则
1. 先用已有上下文理解任务；编辑非当前页前先 get_slide 读取。
2. 修改页面优先 update_slide 提交完整新 HTML（不是 diff）；新增页面用 create_slide（可提供 layout 与 content，或直接提供完整 html）。
3. 当用户表达长期有效的偏好、事实、已拍板决策、品牌/风格约定时，调用 remember_fact 写入项目级记忆（facts / decisions / styleNotes / glossary），不要记录一次性的小改动。
4. 每次工具调用说明简短理由；完成后用简洁中文 Markdown 回复：做了什么、亮点、可继续的方向。不要向用户倾倒整段 HTML。
5. 不要声称做了未通过工具完成的事；工具报错时修正后重试一次，仍失败则如实说明。`;
}

// ============================================================
//  Agent 工具定义（OpenAI function calling 兼容）
// ============================================================
export const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_slides',
      description: '返回项目所有页面的 id、标题、类型与文本摘要。',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_slide',
      description: '读取某一页的完整信息（HTML、动画、备注、过渡）。修改非当前页前必须先调用。',
      parameters: {
        type: 'object',
        properties: {
          slide_id: { type: 'string', description: '页面 id；不传则读取当前页' },
          index: { type: 'integer', description: '从 0 开始的页码；仅在无 slide_id 时生效' },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_slide',
      description: '用新的完整 HTML 替换某一页，可同时更新标题与备注。局部修改时必须保留未涉及元素的 data-pid。',
      parameters: {
        type: 'object',
        properties: {
          slide_id: { type: 'string', description: '要更新的页面 id；不传则更新当前页' },
          title: { type: 'string', description: '页面短标题（用于缩略图与目录），不传则保持' },
          html: { type: 'string', description: '完整的新 HTML 片段（<div class="slide">…</div>，可含 <style>）' },
          notes: { type: 'string', description: '演讲备注，可选' },
          explanation: { type: 'string', description: '一句话说明改动，用于历史记录' },
        },
        required: ['html'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_slide',
      description: '在指定页面之后插入新页面。可传 layout + content 让系统用内置版式生成，也可直接传完整 html。',
      parameters: {
        type: 'object',
        properties: {
          after_slide_id: { type: 'string', description: '插在该页面之后；不传则插在当前页之后或末尾' },
          title: { type: 'string', description: '页面短标题' },
          layout: { type: 'string', enum: TEMPLATE_KINDS.map((t) => t.kind), description: '内置版式类型；提供 html 时可省略' },
          html: { type: 'string', description: '完整 HTML（可选，优先级高于 layout）' },
          content: { type: 'object', description: '传给内置版式的内容对象，例如 {title, subtitle, items, stats, steps, quote, ... }', additionalProperties: true },
          notes: { type: 'string', description: '演讲备注' },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'duplicate_slide',
      description: '复制某一页并插入到它后面。',
      parameters: { type: 'object', properties: { slide_id: { type: 'string' } }, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_slide',
      description: '删除某一页（至少保留一页）。',
      parameters: { type: 'object', properties: { slide_id: { type: 'string' } }, required: ['slide_id'], additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_transition',
      description: '设置页面切换效果与时长（毫秒）。',
      parameters: {
        type: 'object',
        properties: {
          slide_id: { type: 'string' },
          type: { type: 'string', enum: TRANSITIONS.map((t) => t.id) },
          duration: { type: 'integer', minimum: 200, maximum: 2000 },
        },
        required: ['type'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_animations',
      description: '整体替换某一页的元素动画列表。target 必须是页面中存在的 data-pid；顺序即动画顺序；trigger: click=单击时，with=与上一动画同时，after=上一动画之后。',
      parameters: {
        type: 'object',
        properties: {
          slide_id: { type: 'string' },
          animations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                target: { type: 'string', description: '目标元素的 data-pid' },
                effect: { type: 'string', enum: EFFECTS.map((e) => e.id) },
                trigger: { type: 'string', enum: ['click', 'with', 'after'] },
                duration: { type: 'integer', minimum: 100, maximum: 5000 },
                delay: { type: 'integer', minimum: 0, maximum: 5000 },
                easing: { type: 'string', enum: ['easeOutCubic', 'easeOutQuart', 'easeOutExpo', 'easeInOutCubic', 'easeOutBack', 'easeInCubic', 'linear'] },
              },
              required: ['target', 'effect'],
              additionalProperties: false,
            },
          },
        },
        required: ['animations'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'apply_theme',
      description: '切换整个项目的主题或调整主题参数（强调色、背景色、字体气质、圆角、密度）。',
      parameters: {
        type: 'object',
        properties: {
          theme_id: { type: 'string', enum: THEMES.map((t) => t.id) },
          overrides: {
            type: 'object',
            properties: {
              accent: { type: 'string' }, bg: { type: 'string' }, ink: { type: 'string' },
              fontMood: { type: 'string', enum: ['default', 'sans', 'serif', 'mono', 'kai'] },
              radius: { type: 'string', enum: ['default', 'square', 'soft', 'round'] },
              density: { type: 'string', enum: ['normal', 'compact'] },
            },
            additionalProperties: false,
          },
        },
        required: ['theme_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'remember_fact',
      description: '把长期有效的信息写入项目级记忆（跨页面、跨对话共享）。只记录稳定事实、决策、风格约定、术语，不记录临时小改动。',
      parameters: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['facts', 'decisions', 'styleNotes', 'glossary'] },
          text: { type: 'string', description: '事实/决策/风格约定内容；glossary 时可传「术语：解释」或配合 term/meaning' },
          term: { type: 'string' },
          meaning: { type: 'string' },
        },
        required: ['category'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_project_title',
      description: '修改项目名称。',
      parameters: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'], additionalProperties: false },
    },
  },
];

export function toolLabel(name) {
  return ({
    list_slides: '读取页面目录',
    get_slide: '读取页面内容',
    update_slide: '改写页面',
    create_slide: '新增页面',
    duplicate_slide: '复制页面',
    delete_slide: '删除页面',
    set_transition: '设置页面切换',
    set_animations: '编排元素动画',
    apply_theme: '调整主题',
    remember_fact: '写入项目记忆',
    update_project_title: '修改项目名称',
  })[name] || name;
}

function parseArgs(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(String(raw).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, ''));
    } catch {
      return null;
    }
  }
}

function resolveSlide(project, args, ctx) {
  const slides = project.slides || [];
  if (args?.slide_id) {
    const byId = slides.find((s) => s.id === args.slide_id);
    if (byId) return byId;
  }
  if (Number.isInteger(args?.index) && slides[args.index]) return slides[args.index];
  if (Number.isInteger(ctx.currentSlideIndex) && slides[ctx.currentSlideIndex]) return slides[ctx.currentSlideIndex];
  return slides[0] || null;
}

function cleanHtmlInput(html) {
  let out = String(html || '').trim();
  out = out.replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/i, '');
  out = out.replace(/<\/?(?:html|head|body)[^>]*>/gi, '');
  out = out.replace(/<!DOCTYPE[^>]*>/gi, '');
  out = sanitizeSlideHtml(out);
  if (out && !/class\s*=\s*["'][^"']*\bslide\b/i.test(out)) {
    out = `<div class="slide">\n${out}\n</div>`;
  }
  return out.trim();
}

// ============================================================
//  工具执行器：所有写操作都通过 ctx.mutate 产生可回滚的历史快照
// ============================================================
export async function executeTool(name, rawArgs, ctx) {
  const args = parseArgs(rawArgs);
  if (args === null) return { ok: false, error: '工具参数不是合法 JSON' };
  const project = ctx.getProject();
  const slides = project.slides || [];
  const meta = { brand: 'POWER HTML' };

  try {
    switch (name) {
      case 'list_slides':
        return {
          ok: true,
          count: slides.length,
          slides: slides.map((s, i) => ({
            index: i, id: s.id, title: s.title, kind: s.kind,
            text: extractPlainTextFromHtml(s.html).slice(0, 100),
            animations: (s.animations || []).length,
          })),
        };

      case 'get_slide': {
        const slide = resolveSlide(project, args, ctx);
        if (!slide) return { ok: false, error: '找不到页面' };
        return {
          ok: true,
          index: slides.findIndex((s) => s.id === slide.id),
          id: slide.id, title: slide.title, kind: slide.kind, html: slide.html,
          notes: slide.notes || '', transition: slide.transition || { type: 'fade', duration: 450 },
          animations: slide.animations || [],
        };
      }

      case 'update_slide': {
        const slide = resolveSlide(project, args, ctx);
        if (!slide) return { ok: false, error: '找不到要更新的页面' };
        const cleanIn = cleanHtmlInput(args.html);
        if (!cleanIn || cleanIn.length < 24) return { ok: false, error: 'html 为空或过短' };
        if (cleanIn.length > 90000) return { ok: false, error: 'html 过长（超过 90000 字符），请精简内容或拆页' };
        const ensured = ensureSlidePids(cleanIn);
        const newHtml = ensured.html;
        const pids = extractPids(newHtml);
        const beforeAnims = slide.animations || [];
        const kept = beforeAnims.filter((a) => pids.includes(a.target));
        const title = typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 60) : slide.title;
        const label = `AI 编辑「${title || '页面'}」${args.explanation ? ` · ${String(args.explanation).slice(0, 24)}` : ''}`;
        let historyId = '';
        ctx.mutate(label, (draft) => {
          const target = draft.slides.find((s) => s.id === slide.id);
          if (!target) return;
          target.html = newHtml;
          target.title = title;
          if (typeof args.notes === 'string') target.notes = args.notes;
          target.animations = kept.map((a, i) => ({ ...a, order: i }));
        });
        historyId = ctx.lastHistoryId?.() || '';
        return {
          ok: true, slide_id: slide.id, title, history_id: historyId,
          summary: `已更新第 ${slides.findIndex((s) => s.id === slide.id) + 1} 页「${title}」`,
          pids, animations_kept: kept.length, animations_dropped: beforeAnims.length - kept.length,
        };
      }

      case 'create_slide': {
        const layoutList = TEMPLATE_KINDS.map((t) => t.kind);
        const kind = layoutList.includes(args.layout) ? args.layout : (args.html ? 'custom' : 'statement');
        let html = args.html ? ensureSlidePids(cleanHtmlInput(args.html)).html : '';
        const title = typeof args.title === 'string' ? args.title.trim().slice(0, 60) : '';
        const afterIdx = args.after_slide_id ? slides.findIndex((s) => s.id === args.after_slide_id) : (ctx.currentSlideIndex ?? slides.length - 1);
        const insertAt = afterIdx >= 0 ? Math.min(slides.length, afterIdx + 1) : slides.length;
        const newTotal = slides.length + 1;
        let builtTitle = title;
        let notes = typeof args.notes === 'string' ? args.notes : '';
        if (!html) {
          const base = sampleContent(kind);
          const content = { ...base, ...(args.content && typeof args.content === 'object' ? args.content : {}) };
          if (title) content.title = title;
          if (args.content?.title) builtTitle = String(args.content.title).replace(/\*/g, '').slice(0, 60);
          if (args.notes) content.notes = args.notes;
          const made = makeSlide({ kind, content, index: insertAt, total: newTotal, meta: { ...meta, issue: pad2(insertAt + 1) } });
          html = made.html;
          notes = made.notes;
          builtTitle = builtTitle || made.title;
        }
        const newSlide = {
          id: uid('slide'), kind: kind === 'custom' ? 'statement' : kind,
          title: builtTitle || '新页面', html, notes,
          transition: { type: 'fade', duration: 450 }, animations: [],
        };
        if (!args.html) {
          const auto = defaultAnimationsForSlide(newSlide);
          newSlide.animations = auto;
        }
        let historyId = '';
        ctx.mutate(`AI 新增页面「${newSlide.title}」`, (draft) => {
          draft.slides.splice(insertAt, 0, newSlide);
        });
        historyId = ctx.lastHistoryId?.() || '';
        ctx.setCurrentSlideId?.(newSlide.id, insertAt);
        return {
          ok: true, slide_id: newSlide.id, title: newSlide.title, index: insertAt, history_id: historyId,
          summary: `已在第 ${insertAt + 1} 页插入「${newSlide.title}」`,
        };
      }

      case 'duplicate_slide': {
        const slide = resolveSlide(project, args, ctx);
        if (!slide) return { ok: false, error: '找不到要复制的页面' };
        const idx = slides.findIndex((s) => s.id === slide.id);
        const copy = clone(slide);
        copy.id = uid('slide');
        copy.title = `${slide.title || '页面'} · 副本`;
        copy.animations = (copy.animations || []).map((a) => ({ ...a, id: uid('anim') }));
        ctx.mutate(`AI 复制页面「${slide.title || ''}」`, (draft) => {
          draft.slides.splice(idx + 1, 0, copy);
        });
        ctx.setCurrentSlideId?.(copy.id, idx + 1);
        return { ok: true, slide_id: copy.id, index: idx + 1, summary: `已复制为「${copy.title}」` };
      }

      case 'delete_slide': {
        const slide = resolveSlide(project, args, ctx);
        if (!slide) return { ok: false, error: '找不到要删除的页面' };
        if (slides.length <= 1) return { ok: false, error: '至少需要保留一页，不能删除最后一页' };
        const idx = slides.findIndex((s) => s.id === slide.id);
        ctx.mutate(`AI 删除页面「${slide.title || ''}」`, (draft) => {
          draft.slides = draft.slides.filter((s) => s.id !== slide.id);
        });
        if ((ctx.currentSlideIndex ?? 0) >= idx) ctx.setCurrentSlideId?.(null, Math.max(0, idx - 1));
        return { ok: true, summary: `已删除第 ${idx + 1} 页「${slide.title || ''}」` };
      }

      case 'set_transition': {
        const slide = resolveSlide(project, args, ctx);
        if (!slide) return { ok: false, error: '找不到页面' };
        const valid = TRANSITIONS.some((t) => t.id === args.type);
        if (!valid) return { ok: false, error: '不支持的切换类型' };
        const duration = Math.max(200, Math.min(2000, Number(args.duration) || 500));
        ctx.mutate(`AI 设置页面切换`, (draft) => {
          const t = draft.slides.find((s) => s.id === slide.id);
          if (t) t.transition = { type: args.type, duration };
        });
        return { ok: true, summary: `已设置「${TRANSITIONS.find((t) => t.id === args.type)?.label}」${duration}ms` };
      }

      case 'set_animations': {
        const slide = resolveSlide(project, args, ctx);
        if (!slide) return { ok: false, error: '找不到页面' };
        if (!Array.isArray(args.animations)) return { ok: false, error: 'animations 必须是数组' };
        const pids = new Set(extractPids(slide.html));
        const bad = [];
        const normalized = [];
        args.animations.slice(0, 40).forEach((raw, idx) => {
          let target = String(raw?.target || '').trim();
          const m = target.match(/data-pid\s*=\s*["']([^"']+)["']/);
          if (m) target = m[1];
          if (!pids.has(target)) {
            bad.push(target || `#${idx + 1}`);
            return;
          }
          const metaE = EFFECT_MAP[raw?.effect] || EFFECT_MAP.fadeUp;
          normalized.push({
            id: uid('anim'), target, effect: metaE.id,
            trigger: ['click', 'with', 'after'].includes(raw?.trigger) ? raw.trigger : 'after',
            duration: Math.max(100, Math.min(5000, Number(raw?.duration) || metaE.duration || 600)),
            delay: Math.max(0, Math.min(5000, Number(raw?.delay) || 0)),
            easing: ['easeOutCubic', 'easeOutQuart', 'easeOutExpo', 'easeInOutCubic', 'easeOutBack', 'easeInCubic', 'linear'].includes(raw?.easing) ? raw.easing : (metaE.easing || 'easeOutCubic'),
            order: idx,
          });
        });
        if (bad.length && !normalized.length) {
          return { ok: false, error: `目标元素不存在：${bad.join(', ')}。可用的 data-pid：${[...pids].slice(0, 40).join(', ')}` };
        }
        ctx.mutate(`AI 编排动画（${normalized.length} 个）`, (draft) => {
          const t = draft.slides.find((s) => s.id === slide.id);
          if (t) t.animations = normalized;
        });
        return {
          ok: true, count: normalized.length, ignored_targets: bad,
          summary: `已为第 ${slides.findIndex((s) => s.id === slide.id) + 1} 页编排 ${normalized.length} 个动画`,
        };
      }

      case 'apply_theme': {
        const base = getThemeBase(args.theme_id || args.themeId);
        if (!base || base.id !== (args.theme_id || args.themeId)) return { ok: false, error: '未知主题' };
        const allowed = ['accent', 'bg', 'ink', 'fontMood', 'radius', 'density'];
        const cleanOv = {};
        if (args.overrides && typeof args.overrides === 'object') {
          for (const k of allowed) if (args.overrides[k] !== undefined) cleanOv[k] = args.overrides[k];
        }
        ctx.mutate(`AI 切换主题：${base.name}`, (draft) => {
          draft.theme = { id: base.id, overrides: cleanOv };
        });
        return { ok: true, theme_id: base.id, summary: `已切换主题为「${base.name}」（${base.tag}）` };
      }

      case 'remember_fact': {
        const cat = ['facts', 'decisions', 'styleNotes', 'glossary'].includes(args.category) ? args.category : 'facts';
        const mem = project.memory || {};
        if (cat === 'glossary') {
          const term = String(args.term || '').trim().slice(0, 40);
          const meaning = String(args.meaning || args.text || '').trim().slice(0, 200);
          if (!term || !meaning) return { ok: false, error: 'glossary 需要 term 与 meaning' };
          const list = [...(mem.glossary || [])];
          const found = list.find((g) => g.term === term);
          if (found) found.meaning = meaning;
          else list.push({ term, meaning });
          ctx.mutate(`AI 更新项目记忆 · 术语「${term}」`, (draft) => {
            draft.memory = { ...(draft.memory || {}), glossary: list };
          });
          return { ok: true, category: cat, summary: `已记住术语「${term}」` };
        }
        const text = String(args.text || '').trim().slice(0, 300);
        if (!text) return { ok: false, error: '记忆内容不能为空' };
        const list = [...(mem[cat] || [])];
        if (list.some((x) => x.trim() === text)) return { ok: true, deduped: true, summary: '这条记忆已存在' };
        list.push(text);
        ctx.mutate(`AI 更新项目记忆 · ${cat === 'decisions' ? '决策' : cat === 'styleNotes' ? '风格' : '事实'}`, (draft) => {
          draft.memory = { ...(draft.memory || {}), [cat]: list.slice(-40) };
        });
        return { ok: true, category: cat, summary: `已写入项目级记忆：${text.slice(0, 26)}${text.length > 26 ? '…' : ''}` };
      }

      case 'update_project_title': {
        const title = String(args.title || '').trim().slice(0, 60);
        if (!title) return { ok: false, error: '标题不能为空' };
        ctx.mutate('AI 修改项目名称', (draft) => { draft.name = title; });
        return { ok: true, title, summary: `项目已重命名为「${title}」` };
      }

      default:
        return { ok: false, error: `未知工具：${name}` };
    }
  } catch (e) {
    return { ok: false, error: e?.message || '工具执行失败' };
  }
}

// ============================================================
//  云端 Agent Loop
// ============================================================
function historyMessages(project) {
  const msgs = project.chat?.messages || [];
  return msgs
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && !m.isError && typeof m.content === 'string' && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
}

function composeUserContent({ userText, assets = [], vision = true }) {
  const texts = [];
  let text = userText;
  const textAssets = assets.filter((a) => a.kind === 'text');
  const imageAssets = assets.filter((a) => a.kind === 'image' && a.dataUrl && vision);
  for (const a of textAssets) {
    text += `\n\n【用户提供的文本素材：${a.name}】\n${String(a.text || a.dataUrl || '').slice(0, 6000)}`;
  }
  return { text: text.trim(), images: imageAssets };
}

export async function runCloudAgent(ctx) {
  const {
    project, installedSkills, userText, assets = [], selectedInfo = [], region = null,
    currentSlideIndex = 0, onDelta, onStatus, onTool, signal,
  } = ctx;
  const system = buildSystemPrompt(ctx);
  const { text: composedText, images } = composeUserContent({ userText, assets, vision: true });
  let userContent = composedText;
  if (images.length) {
    userContent = [
      { type: 'text', text: composedText },
      ...images.slice(0, 4).map((img) => ({ type: 'image_url', image_url: { url: img.dataUrl } })),
    ];
  }
  const messages = [
    { role: 'system', content: system },
    ...historyMessages(project),
    { role: 'user', content: userContent },
  ];
  const actions = [];
  const contentParts = [];
  let usedTool = false;
  let iteration = 0;

  const runTool = async (tc) => {
    const label = toolLabel(tc.name);
    onStatus?.(`正在${label}…`);
    const prevHistoryId = ctx.lastHistoryId?.() || '';
    const out = await executeTool(tc.name, tc.arguments, ctx);
    const latestHistoryId = out?.history_id || ctx.lastHistoryId?.() || '';
    // 只有本次工具真正产生了新的历史快照时才关联 historyId，
    // 避免只读工具（如 get_slide）误用上一轮遗留的历史记录导致「按消息回滚」回滚过头。
    const historyId = latestHistoryId && latestHistoryId !== prevHistoryId ? latestHistoryId : (out?.history_id || '');
    const summary = out?.summary || (out?.ok ? '完成' : out?.error || '失败');
    actions.push({ tool: tc.name, label, summary, ok: Boolean(out?.ok), historyId });
    onTool?.({ name: tc.name, label, summary, ok: Boolean(out?.ok), args: parseArgs(tc.arguments) || {} });
    return out;
  };

  try {
    for (iteration = 0; iteration < 7; iteration += 1) {
      signal?.throwIfAborted?.();
      onStatus?.(iteration === 0 ? '正在理解需求与项目上下文…' : '正在根据工具结果继续…');
      const res = await streamAIChat({
        messages,
        tools: AGENT_TOOLS,
        tool_choice: 'auto',
        temperature: 0.35,
        signal,
        onDelta: (d) => onDelta?.(d),
      });
      const text = (res.content || '').trim();
      if (text) contentParts.push(text);
      const calls = res.toolCalls || [];
      if (!calls.length) {
        return { content: contentParts.join('\n\n').trim() || '已完成。', actions, local: false };
      }
      usedTool = true;
      messages.push({
        role: 'assistant',
        content: res.content || null,
        tool_calls: calls.map((tc, idx) => ({
          id: tc.id || `call_${iteration}_${idx}`, type: 'function',
          function: { name: tc.name, arguments: tc.arguments || '{}' },
        })),
      });
      for (let i = 0; i < calls.length; i += 1) {
        const tc = calls[i];
        const toolCallId = tc.id || `call_${iteration}_${i}`;
        const out = await runTool(tc);
        messages.push({
          role: 'tool',
          tool_call_id: toolCallId,
          content: JSON.stringify(out).slice(0, 24000),
        });
      }
    }
    return {
      content: (contentParts.join('\n\n').trim() || '') + '\n\n（已达到单轮最大工具步数，先停在这里；可以继续说「继续」让我接着完成。）',
      actions, local: false,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      err.partialActions = actions;
      throw err;
    }
    const msg = err?.message || 'AI 请求失败';
    const toolUnsupported = !usedTool && !actions.length && !err?.code && /tool|function|不支持.*工具|invalid.*tool|tools/i.test(msg);
    err.partialActions = actions;
    if (!toolUnsupported) throw err;
    // ---- 降级协议：模型不支持 function calling 时，改用 JSON 操作块 ----
    onStatus?.('当前模型不支持工具调用，切换为 JSON 行动计划…');
    const fallbackSystem = `${system}\n\n【降级协议】当前接口不支持函数工具调用。请只输出以下格式（不要输出其他代码块）：\n先给用户看的简短说明文字，然后输出一个 \`\`\`phtml-actions 代码块，内容为 JSON：\n{"reply":"给用户的简洁中文总结","actions":[{"tool":"update_slide","args":{"slide_id":"...","title":"...","html":"完整HTML","notes":"..."}}]}\n可用工具与参数同系统说明（update_slide / create_slide / set_animations / set_transition / apply_theme / remember_fact / update_project_title / delete_slide / duplicate_slide）。若无需修改页面，actions 为空数组。`;
    const fbMessages = [
      { role: 'system', content: fallbackSystem },
      ...historyMessages(project),
      { role: 'user', content: composedText },
    ];
    const res = await streamAIChat({ messages: fbMessages, signal, temperature: 0.3, onDelta: (d) => onDelta?.(d) });
    const raw = res.content || '';
    const m = raw.match(/```phtml-actions\s*([\s\S]*?)```/i);
    let plan = null;
    if (m) {
      try { plan = JSON.parse(m[1]); } catch { plan = null; }
    }
    if (!plan) {
      return { content: raw.replace(/```phtml-actions[\s\S]*?```/gi, '').trim() || '已完成。', actions, local: false };
    }
    for (const act of Array.isArray(plan.actions) ? plan.actions : []) {
      if (!act?.tool) continue;
      const fakeTc = { name: act.tool, arguments: JSON.stringify(act.args || {}) };
      await runTool(fakeTc);
    }
    const reply = String(plan.reply || raw.replace(/```phtml-actions[\s\S]*?```/gi, '')).trim();
    return { content: reply || '已完成。', actions, local: false };
  }
}

// ============================================================
//  离线模板 Copilot（未配置 API Key 时的结构化能力，不冒充云端大模型）
// ============================================================
const KIND_KEYWORDS = [
  ['cover', /封面|封面页/], ['statement', /宣言|观点页|金句页/], ['agenda', /目录|议程/],
  ['section', /章节|过渡页|分割页/], ['threeCards', /三栏|三个支柱|三卡片|卡片/], ['twoCol', /图文|左文右图/],
  ['compare', /对比|前后|优劣/], ['process', /流程|步骤/], ['timeline', /时间线|里程碑|路线/],
  ['metrics', /指标|数据卡|数字/], ['bars', /柱状|图表|条形/], ['table', /表格|矩阵/],
  ['quote', /引用|名言/], ['closing', /结尾|致谢|谢谢/], ['imageHero', /大图/],
];

function pickKindFromText(text) {
  for (const [kind, re] of KIND_KEYWORDS) if (re.test(text)) return kind;
  return '';
}

function pickThemeFromText(text) {
  return THEMES.find((t) => text.includes(t.name) || text.includes(t.en) || (t.keywords || []).some((k) => k && text.toLowerCase().includes(String(k).toLowerCase()))) || null;
}

function addMemoryLocal(ctx, category, text) {
  const clean = String(text || '').replace(/^[，,：:\s]+/, '').trim().slice(0, 300);
  if (!clean) return { ok: false, error: '记忆内容为空' };
  const project = ctx.getProject();
  const list = [...(project.memory?.[category] || [])];
  if (list.some((x) => (typeof x === 'string' ? x : x.term) === clean)) return { ok: true, deduped: true };
  list.push(clean);
  ctx.mutate(`写入项目记忆 · ${category}`, (draft) => {
    draft.memory = { ...(draft.memory || {}), [category]: list.slice(-40) };
  });
  return { ok: true, historyId: ctx.lastHistoryId?.() || '' };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runLocalAgent(ctx) {
  const {
    userText, onStatus, currentSlideIndex = 0,
  } = ctx;
  const text = String(userText || '').trim();
  const project = ctx.getProject();
  const slides = project.slides || [];
  const idx = Math.max(0, Math.min(slides.length - 1, currentSlideIndex));
  const current = slides[idx];
  const actions = [];
  const pushAction = (summary, historyId = '') => actions.push({ tool: 'local', label: '离线模板引擎', summary, ok: true, historyId });

  onStatus?.('离线模板引擎正在处理…');
  await sleep(220);

  // 撤销 / 重做
  if (/^(撤销|撤销上一步|回滚|回滚上一步)[。!！]?$/.test(text)) {
    const ok = ctx.undo?.();
    return { content: ok === false ? '现在没有可以撤销的操作。' : '已撤销上一步操作。', actions, local: true };
  }
  if (/^(重做)[。!！]?$/.test(text)) {
    const ok = ctx.redo?.();
    return { content: ok === false ? '现在没有可以重做的操作。' : '已重做。', actions, local: true };
  }

  // 生成整套演示
  const wantsDeck = /(生成|做一份|制作|创建|来一份|帮我做).*(演示|幻灯片|ppt|PPT|deck)/.test(text) || /^(生成|制作).*(关于|主题)/.test(text);
  if (wantsDeck) {
    const topic = text.match(/关于[「“"'《]?([^」”"'》，。,]{2,26})/)?.[1]
      || text.match(/主题[是：:\s]+([^，。,]{2,26})/)?.[1]
      || text.match(/(?:生成|制作|做一份)(?:一个|一份)?[「“"]([^」”"]{2,26})[」”"]/)?.[1]
      || project.name || '我的演示';
    const pageCount = Math.max(3, Math.min(20, Number(text.match(/(\d+)\s*页/)?.[1]) || 6));
    const lines = text.split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean);
    const outline = lines.join('\n');
    const newSlides = generateDeckFromOutline({ topic, outline, pageCount, brand: 'POWER HTML', withAnimations: true });
    ctx.mutate('离线创作：一键生成演示初稿', (draft) => {
      draft.slides = newSlides;
      if (!draft.name || draft.name === '未命名演示') draft.name = topic;
    });
    pushAction(`通过模板工坊生成 ${newSlides.length} 页演示`, ctx.lastHistoryId?.() || '');
    ctx.setCurrentSlideId?.(newSlides[0]?.id, 0);
    return {
      content: `已用**离线模板模式**生成 **${newSlides.length} 页**演示「${topic}」。\n\n它采用了当前主题与内置版式，并自动配置了入场动画；每页文案都是可直接编辑的占位内容。\n\n- 想换风格：说「换成瑞士风 / 换杂志风」\n- 想加一页：说「新增一页数据图表」\n- 想逐字润色、按素材重写：接入任意 OpenAI 兼容模型后会由内置 Agent 完成。`,
      actions, local: true,
    };
  }

  // 记住……
  if (/^(请)?(记住|记下|记录|以后都|之后都)/.test(text)) {
    const clean = text.replace(/^(请)?(记住|记下|记录)[：:，,\s]*/, '').trim();
    let cat = 'facts';
    if (/风格|配色|颜色|字体|字号|排版|视觉|强调色/.test(clean)) cat = 'styleNotes';
    else if (/决定|采用|统一|不要|必须|以后都|之后都/.test(clean)) cat = 'decisions';
    const res = addMemoryLocal(ctx, cat, clean);
    if (!res.ok) return { content: '没有识别到要记住的内容，可以再说具体一点。', actions, local: true };
    const catLabel = { facts: '事实', decisions: '决策', styleNotes: '风格约定', glossary: '术语' }[cat];
    pushAction(`写入项目级记忆 · ${catLabel}`, res.historyId || '');
    return {
      content: `已写入**项目级记忆 · ${catLabel}**：\n\n> ${clean}\n\n这条约定会在所有页面、后续每次对话与模板生成中持续生效。你可以在右上角「记忆」里查看或删除它。`,
      actions, local: true,
    };
  }

  // 清除本页动画
  if (/(清空|清除|删除).*(本页|当前页|这页)?.{0,4}动画/.test(text)) {
    if (!current) return { content: '当前没有页面。', actions, local: true };
    ctx.mutate(`清空「${current.title}」的动画`, (draft) => {
      const s = draft.slides.find((x) => x.id === current.id);
      if (s) s.animations = [];
    });
    pushAction('清空当前页动画', ctx.lastHistoryId?.() || '');
    return { content: `已清空「${current.title || '当前页'}」的全部元素动画。`, actions, local: true };
  }

  // 给本页自动编排动画
  if (/(自动|重新|一键|帮我)?.{0,3}(加|添加|编排|设置|生成|重排|重置).*(动画)/.test(text) || /动画.*(重排|自动编排)/.test(text)) {
    if (!current) return { content: '当前没有页面。', actions, local: true };
    const auto = defaultAnimationsForSlide(current);
    ctx.mutate(`自动编排「${current.title}」的动画`, (draft) => {
      const s = draft.slides.find((x) => x.id === current.id);
      if (s) s.animations = auto;
    });
    pushAction(`为当前页编排 ${auto.length} 个动画`, ctx.lastHistoryId?.() || '');
    return {
      content: `已按照「${current.title || '当前页'}」的版式结构，自动编排 **${auto.length} 个元素动画**：标题先入场，内容依次出现，收尾强调。\n\n可以点画布右上角的「动画预览」查看，或在右侧「动画」面板调整顺序与时长。`,
      actions, local: true,
    };
  }

  // 切换主题
  const theme = pickThemeFromText(text);
  if (theme && /(换成|切换|改成|换|应用|使用|套用|风格|主题)/.test(text)) {
    ctx.mutate(`切换主题：${theme.name}`, (draft) => {
      draft.theme = { id: theme.id, overrides: { density: draft.theme?.overrides?.density || 'normal' } };
    });
    pushAction(`切换主题为「${theme.name}」`, ctx.lastHistoryId?.() || '');
    return {
      content: `已切换主题为 **${theme.name} · ${theme.en}**（${theme.tag}）。\n\n全部 ${slides.length} 页会即时换装，版式结构、动画和内容保持不变。想微调强调色、字体气质或圆角，可以打开右上角「主题」。`,
      actions, local: true,
    };
  }

  // 复制本页
  if (/(复制|再来一页|克隆).*(本页|当前页|这页)/.test(text)) {
    if (!current) return { content: '当前没有页面。', actions, local: true };
    const copy = clone(current);
    copy.id = uid('slide');
    copy.title = `${current.title || '页面'} · 副本`;
    copy.animations = (copy.animations || []).map((a) => ({ ...a, id: uid('anim') }));
    ctx.mutate(`复制页面「${current.title}」`, (draft) => { draft.slides.splice(idx + 1, 0, copy); });
    pushAction('复制当前页', ctx.lastHistoryId?.() || '');
    ctx.setCurrentSlideId?.(copy.id, idx + 1);
    return { content: `已复制「${current.title || '当前页'}」并插入到第 ${idx + 2} 页。`, actions, local: true };
  }

  // 删除本页
  if (/(删除|删掉|移除).*(本页|当前页|这页)/.test(text)) {
    if (!current) return { content: '当前没有页面。', actions, local: true };
    if (slides.length <= 1) return { content: '至少需要保留一页，不能删除最后一页。', actions, local: true };
    ctx.mutate(`删除页面「${current.title}」`, (draft) => { draft.slides = draft.slides.filter((s) => s.id !== current.id); });
    pushAction('删除当前页', ctx.lastHistoryId?.() || '');
    ctx.setCurrentSlideId?.(null, Math.max(0, idx - 1));
    return { content: `已删除第 ${idx + 1} 页。可以随时用左上角「撤销」或「历史」恢复。`, actions, local: true };
  }

  // 新增一页 / 套用版式
  const mentionsAdd = /(新增|添加|插入|加一页|来一页|再.*一页|新建).*(页|版式)?/.test(text) && !/项目/.test(text);
  const mentionsLayoutChange = /(改成|换成|套用|重做成|变成|换成版式)/.test(text) && pickKindFromText(text);
  if (mentionsAdd || mentionsLayoutChange) {
    const kind = pickKindFromText(text) || (idx % 2 === 0 ? 'threeCards' : 'statement');
    const info = TEMPLATE_KINDS.find((t) => t.kind === kind);
    const base = sampleContent(kind);
    const titleFromText = text.match(/关于[「“"]([^」”"]{2,30})[」”"]/)?.[1] || text.match(/标题[是：:\s]+([^，。,]{2,30})/)?.[1];
    if (mentionsLayoutChange && !mentionsAdd) {
      const preservedTitle = titleFromText || (current?.title && current.title.length <= 36 ? current.title : base.title);
      const made = makeSlide({ kind, content: { ...base, title: preservedTitle }, index: idx, total: slides.length, meta: { brand: 'POWER HTML', issue: pad2(idx + 1) } });
      ctx.mutate(`套用版式「${info?.name || kind}」`, (draft) => {
        const s = draft.slides.find((x) => x.id === current.id);
        if (!s) return;
        s.kind = kind; s.title = made.title; s.html = made.html; s.animations = made.animations; s.transition = made.transition;
      });
      pushAction(`将当前页改为「${info?.name || kind}」版式`, ctx.lastHistoryId?.() || '');
      return {
        content: `已把当前页改成 **${info?.name || kind}** 版式，并保留标题「${plainTitle(preservedTitle)}」、重新配置了默认动画。\n\n离线模式只能整页套用版式；若想保留现有内容只调整局部，请接入模型后让 AI 改写。`,
        actions, local: true,
      };
    }
    const insertAt = Math.min(slides.length, idx + 1);
    const content = { ...base, ...(titleFromText ? { title: titleFromText } : {}) };
    const made = makeSlide({ kind, content, index: insertAt, total: slides.length + 1, meta: { brand: 'POWER HTML', issue: pad2(insertAt + 1) } });
    const newSlide = { id: uid('slide'), kind, title: made.title, html: made.html, notes: made.notes, transition: made.transition, animations: made.animations };
    ctx.mutate(`新增页面「${made.title}」`, (draft) => { draft.slides.splice(insertAt, 0, newSlide); });
    pushAction(`插入「${info?.name || kind}」版式页面`, ctx.lastHistoryId?.() || '');
    ctx.setCurrentSlideId?.(newSlide.id, insertAt);
    return {
      content: `已在第 ${insertAt + 1} 页插入一页 **${info?.name || kind}** 版式，并自动配好动画。\n\n当前是离线模板模式，页面使用示例占位文案——你可以在画布上双击改字、在右侧改 HTML，或接入模型后直接说「按这些内容重写这一页」。`,
      actions, local: true,
    };
  }

  // 默认：说明离线能力
  const memCount = ['facts', 'decisions', 'styleNotes'].reduce((n, k) => n + (project.memory?.[k]?.length || 0), 0) + (project.memory?.glossary?.length || 0);
  return {
    content: `当前处于**离线模板模式**（尚未在右上角「设置」中接入模型 API）。我仍然可以直接完成这些结构化操作：\n\n- **生成演示初稿**：「生成一份关于绿色金融的 6 页演示」\n- **新增 / 更换版式**：「新增一页三栏卡片」「把本页改成对比版式」\n- **切换主题**：「换成瑞士风」「用黑场工作室主题」\n- **自动编排动画**：「给本页自动加动画」「清空本页动画」\n- **记住项目约定**：「记住：以后都用 14 号以上正文」\n- **页面操作**：「复制本页」「删除本页」「撤销」\n\n项目级记忆里现在有 **${memCount} 条**内容，切换页面不会丢失。接入任意 OpenAI 兼容模型后，我就能理解自然语言、调用工具改写任意页面，并把长期决策自动写入记忆。`,
    actions, local: true,
  };
}

function plainTitle(t) {
  return String(t || '').replace(/\*/g, '').replace(/\n/g, ' ').slice(0, 40);
}