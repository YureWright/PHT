import { escapeHtml as h, escapeAttr, pad2, uid } from './utils.js';

// ============================================================
//  Power HTML 模板库 · 15 种高完成度版式
//  所有版式共用 themes.js 的设计系统，只写结构与极少量局部样式
// ============================================================

export const TEMPLATE_CATEGORIES = [
  { id: 'all', label: '全部版式' },
  { id: 'opening', label: '开场' },
  { id: 'structure', label: '结构' },
  { id: 'content', label: '内容' },
  { id: 'data', label: '数据' },
  { id: 'closing', label: '收尾' },
];

export const TEMPLATE_KINDS = [
  { kind: 'cover', name: '封面', category: 'opening', desc: '标题、副标题与主题视觉，一眼定调' },
  { kind: 'statement', name: '观点宣言', category: 'opening', desc: '用一句话亮出核心主张' },
  { kind: 'agenda', name: '目录', category: 'structure', desc: '四个部分，一眼看清叙事结构' },
  { kind: 'section', name: '章节过渡', category: 'structure', desc: '大号章节编号与过渡标题' },
  { kind: 'threeCards', name: '三栏支柱', category: 'content', desc: '三个并列观点 / 能力 / 支柱' },
  { kind: 'twoCol', name: '图文观点', category: 'content', desc: '左文右图或左文右视觉' },
  { kind: 'compare', name: '前后对比', category: 'content', desc: '现状与方案、旧与新' },
  { kind: 'process', name: '四步流程', category: 'content', desc: '方法、步骤与落地路径' },
  { kind: 'timeline', name: '时间线', category: 'data', desc: '阶段推进与里程碑' },
  { kind: 'metrics', name: '关键指标', category: 'data', desc: '三到四个大数字与结论' },
  { kind: 'bars', name: '柱状图表', category: 'data', desc: '五组数据与一句洞察' },
  { kind: 'table', name: '表格', category: 'data', desc: '结构化对比与信息清单' },
  { kind: 'quote', name: '金句', category: 'closing', desc: '大字引用与署名，制造停顿' },
  { kind: 'closing', name: '结尾', category: 'closing', desc: '谢谢、行动号召与联系方式' },
  { kind: 'imageHero', name: '大图封面', category: 'opening', desc: '整页大图叠加标题，适合章节或封面' },
];

export const TRANSITIONS = [
  { id: 'none', label: '无切换' },
  { id: 'fade', label: '淡入淡出' },
  { id: 'push', label: '向左推入' },
  { id: 'cover', label: '向上覆盖' },
  { id: 'zoom', label: '缩放聚焦' },
  { id: 'wipe', label: '擦除揭示' },
  { id: 'flip', label: '3D 翻转' },
];

// ---------- 通用小工具 ----------
function rich(text) {
  let s = h(text ?? '');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong class="ph-strong">$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<span class="em">$1</span>');
  s = s.replaceAll('\n', '<br/>');
  return s;
}

function plain(text) {
  return String(text ?? '').replace(/\*/g, '').replace(/\n/g, ' ');
}

function foot(brand = 'POWER HTML', page = '', total = 1, right = '') {
  const label = `${pad2(page + 1)} / ${pad2(total)}${right ? ` · ${right}` : ''}`;
  return `<div class="ph-footer" data-pid="foot"><span>${h(brand)}</span><span class="ph-rule"></span><span>${h(label)}</span></div>`;
}

function dividerRule(left, right) {
  return `<div class="ph-between"><span class="ph-mono ph-muted">${h(left)}</span><span class="ph-mono ph-muted">${h(right)}</span></div>`;
}

function listHtml(items = [], cls = '') {
  return `<ul class="ph-list ${cls}">${items.map((it) => `<li>${rich(it)}</li>`).join('')}</ul>`;
}

function tagsRow(tags = [], cls = '') {
  return `<div class="ph-row" style="gap:10px;flex-wrap:wrap;align-items:center;${cls}">${tags
    .map((t, i) => (i === 0 ? `<span class="ph-pill">${h(t)}</span>` : `<span class="ph-tag">${h(t)}</span>`))
    .join('')}</div>`;
}

function headerBlock(c, pidPrefix = 'hd') {
  return `<div class="ph-between" style="align-items:flex-end;margin-bottom:28px">
    <div>
      <div class="ph-kicker" data-pid="${pidPrefix}-kicker"><span class="ph-dot"></span>${h(c.kicker || 'KEY SECTION')}</div>
      <h2 class="ph-title md" data-pid="${pidPrefix}-title">${rich(c.title)}</h2>
    </div>
    ${c.subtitle ? `<p class="ph-sub" data-pid="${pidPrefix}-sub" style="margin:0;max-width:390px;font-size:16.5px;line-height:1.6;text-align:right">${rich(c.subtitle)}</p>` : ''}
  </div>`;
}

// ============================================================
//  默认示例内容（同时用于模板库实时预览）
// ============================================================
export function sampleContent(kind) {
  const base = { brand: 'POWER HTML', footer: '2026 · DECK' };
  switch (kind) {
    case 'cover':
      return {
        ...base, kicker: 'POWER HTML · 2026', title: '把每一页，\n做成*作品*。',
        subtitle: '面向 AI 时代的 HTML 演示工作台：页面即画布，代码即素材，想法即成品。',
        tags: ['HTML 原生', 'AI Agent', '动画时间线'],
      };
    case 'statement':
      return {
        ...base, kicker: 'THESIS · 核心主张',
        quote: '真正高效的演示，不是把内容搬上幻灯片，而是让每一个观点*拥有自己的舞台*。',
        summary: '当页面不再受模板束缚，表达就回到了它本该有的样子：清晰、有节奏、令人记住。',
        tags: ['少即是多', '一页一观点', '节奏优先'],
      };
    case 'agenda':
      return {
        ...base, kicker: 'AGENDA · 目录', title: '今天的四个部分', subtitle: '从问题出发，经过方法与证据，最终落到可执行的下一步。',
        items: [
          { title: '为什么是现在', desc: '三个正在发生的变化与一个被忽略的缺口。' },
          { title: '核心方法', desc: '用一套结构化的框架，把复杂问题讲清楚。' },
          { title: '案例与数据', desc: '真实场景中的做法、结果与关键判断。' },
          { title: '下一步行动', desc: '今天就能开始的三件事，以及衡量标准。' },
        ],
      };
    case 'section':
      return {
        ...base, kicker: 'PART 02', title: '核心方法', subtitle: '从「凭感觉做页面」到「有章法地组织信息」：四个可以立刻上手的步骤。', number: '02', chapterTag: 'METHOD',
      };
    case 'threeCards':
      return {
        ...base, kicker: 'PILLARS · 三个支柱', title: '让表达成立的三件事', subtitle: '不是功能堆砌，而是彼此咬合的一套系统。',
        items: [
          { num: '01', title: '结构先于装饰', desc: '先回答「听众要记住什么」，再决定页面长什么样。删掉不推动观点的元素。', tag: 'CLARITY' },
          { num: '02', title: '节奏创造记忆', desc: '用对比、停顿与逐次出现的信息，把注意力牵引到真正重要的地方。', tag: 'RHYTHM' },
          { num: '03', title: '交付决定完成', desc: '一份能在任何电脑上打开的演示，才算真正完成。独立 HTML 是最稳的容器。', tag: 'DELIVERY' },
        ],
      };
    case 'twoCol':
      return {
        ...base, kicker: 'INSIGHT · 关键洞察', title: '好演示，\n是*设计*出来的。', subtitle: '把「想说的」压缩成「值得记住的」，再用视觉层级与动效节奏把它送到听众心里。',
        bullets: ['一页只保留一个核心观点，其余都是证据', '用数字、对比与引用制造可被记住的锚点', '让关键内容按叙事顺序出现，而不是一次倾泻'],
        visualLabel: 'FIG. 01 — STRUCTURE / RHYTHM / DELIVERY', visualNumber: '01',
      };
    case 'metrics':
      return {
        ...base, kicker: 'BY THE NUMBERS · 数据一览', title: '把注意力，放在真正重要的数字上', subtitle: '四个指标，讲清一件事的规模与变化。',
        stats: [
          { value: '3.2', unit: '×', label: '关键内容的记忆留存提升', note: '示例指标' },
          { value: '68', unit: '%', label: '信息传达效率提升', note: '示例指标' },
          { value: '12', unit: '天', label: '从提案到落地的平均周期', note: '示例指标' },
          { value: '01', unit: '页', label: '每页只讲清一个核心观点', note: '设计原则' },
        ],
        insight: '数字不是为了装饰，而是为了让结论站得住。每个数字背后，都应该对应一个决定。',
        badge: '一页一结论',
      };
    case 'timeline':
      return {
        ...base, kicker: 'ROADMAP · 推进路径', title: '从想法到落地，四个阶段', subtitle: '把大目标拆成有先后顺序的小胜利。',
        steps: [
          { phase: 'PHASE 01', title: '对齐问题', desc: '明确受众、目标与边界，写下这次演示唯一要解决的问题。' },
          { phase: 'PHASE 02', title: '搭出骨架', desc: '先定叙事结构，再为每一页选择最合适的版式与信息密度。' },
          { phase: 'PHASE 03', title: '打磨表达', desc: '用视觉层级、对比与动画节奏，让重点自然浮现。' },
          { phase: 'PHASE 04', title: '交付与复盘', desc: '导出独立 HTML，完成排练并记录可复用的经验。' },
        ],
        callout: '关键不是一次做到完美，而是让每一轮迭代都让主线更清楚。',
      };
    case 'compare':
      return {
        ...base, kicker: 'COMPARISON · 对比', title: '同一件事，两种做法', subtitle: '把差异放在一起，选择就不再困难。',
        left: { label: 'BEFORE / 旧方式', title: '在多个工具间来回切换', desc: '排版、动效、代码与演示分散在不同地方，每次修改都要重新搬运。', points: ['内容与设计反复返工', '复杂动效难以复用', '分享前还要处理字体与导出'] },
        right: { label: 'AFTER / 新方式', title: '在一个工作台里完成闭环', desc: '页面、代码、动画与演示共用同一份源文件，每次修改即时可见。', points: ['选中即可编辑，改代码即时生效', '元素动画像 PPT 一样编排顺序', '一键导出独立 HTML，离线可放映'] },
      };
    case 'process':
      return {
        ...base, kicker: 'HOW IT WORKS · 方法', title: '四个步骤，把复杂讲简单', subtitle: '一套可以复用的演示设计流程。',
        steps: [
          { title: '定靶心', desc: '用一句话写下「听众离场时必须记住什么」。', tag: 'STEP 01' },
          { title: '搭骨架', desc: '把主张拆成 3–4 个相互支撑的部分，排出先后顺序。', tag: 'STEP 02' },
          { title: '做视觉', desc: '用版式、对比与留白建立层级，让重点无需解释。', tag: 'STEP 03' },
          { title: '排节奏', desc: '为关键元素安排出场顺序与动画，让讲述有呼吸。', tag: 'STEP 04' },
        ],
        callout: '先想清楚，再设计；先做减法，再做动效。',
        badge: '可直接套用',
      };
    case 'bars':
      return {
        ...base, kicker: 'SIGNAL · 数据洞察', title: '五个环节，\n一个*瓶颈*', subtitle: '把流程摊开，真正消耗时间的往往不是创作本身。',
        insight: '减少一次工具切换，就多保留一份表达的完整性。',
        bars: [
          { label: '需求梳理', value: 82, display: '82' }, { label: '找模板', value: 64, display: '64' },
          { label: '排版调整', value: 58, display: '58' }, { label: '动效制作', value: 46, display: '46' },
          { label: '导出交付', value: 28, display: '28' },
        ],
        axis: '耗时指数（示例）',
      };
    case 'quote':
      return {
        ...base, kicker: 'QUOTE · 一句话', quote: '人们会忘记你说过的话，但不会忘记你让他们*感受到*的东西。',
        by: 'Maya Angelou', role: '作家 / 诗人', initials: 'MA',
      };
    case 'table':
      return {
        ...base, kicker: 'MATRIX · 对照表', title: '一张表，看清选择', subtitle: '把关键维度并排比较，结论自然浮现。',
        headers: ['维度', '传统方式', 'Power HTML', '带来的变化'],
        rows: [
          ['创作入口', '空白页与模板库', 'AI 对话 + 可视化区域选择', '从想法直接到页面'],
          ['编辑方式', '鼠标拖拽为主', '画布 / 代码 / 属性三向同步', '精度与自由度兼得'],
          ['动效编排', '预设动画列表', '元素级时间线 + 可回滚', '节奏可控可复用'],
          ['交付形态', '依赖软件与字体', '单文件独立 HTML', '离线可放映、随处可打开'],
        ],
      };
    case 'closing':
      return {
        ...base, kicker: 'THANK YOU · 谢谢观看', title: '现在，做一页\n*不一样的*。', subtitle: '从模板工坊开始，或让 AI 和你一起完成第一份演示。',
        tags: ['独立 HTML 导出', '演讲者模式', '项目级记忆'], number: '01', footer: 'POWER HTML · 2026',
      };
    case 'imageHero':
      return {
        ...base, kicker: 'FEATURED · 视觉开场', title: '让画面先说话，\n再让观点被记住。', subtitle: '全幅大图叠加标题，适合章节开头、案例现场或情绪转折。', image: '',
      };
    default:
      return { ...base, title: '未命名页面', subtitle: '' };
  }
}

// ============================================================
//  版式构建器
// ============================================================
const BUILDERS = {
  cover(c, index, total, meta) {
    const tags = (c.tags || []).slice(0, 4);
    const html = `
<div class="slide cover">
  <div class="ph-content">
    <div style="display:grid;grid-template-columns:1.18fr .82fr;gap:48px;align-items:center;height:100%;">
      <div>
        <div class="ph-kicker" data-pid="c-kicker"><span class="ph-dot"></span>${h(c.kicker)}</div>
        <h1 class="ph-title xl" data-pid="c-title" style="margin-top:24px;">${rich(c.title)}</h1>
        <p class="ph-sub lg" data-pid="c-sub" style="max-width:640px;margin-top:24px;">${rich(c.subtitle)}</p>
        ${tags.length ? `<div class="ph-row" data-pid="c-tags" style="gap:10px;flex-wrap:wrap;margin-top:32px;">${tags.map((t, i) => (i === 0 ? `<span class="ph-pill">${h(t)}</span>` : `<span class="ph-tag">${h(t)}</span>`)).join('')}</div>` : ''}
      </div>
      <div class="ph-cover-art" data-pid="c-art">
        <div class="ph-art-orbit"></div>
        <div class="ph-art-block"></div>
        <div class="ph-art-lines"><i style="width:100%"></i><i style="width:68%"></i><i style="width:86%"></i><i style="width:52%"></i></div>
        <div class="ph-art-index">${h(meta.issue || '01')}</div>
        <div class="ph-art-label">${h(c.artLabel || 'POWER HTML')}<br/>VISUAL DECK SYSTEM</div>
      </div>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) };
  },

  statement(c, index, total) {
    const tags = (c.tags || []).slice(0, 4);
    const html = `
<div class="slide statement">
  <div class="ph-content">
    <div class="ph-kicker" data-pid="st-kicker"><span class="ph-dot round"></span>${h(c.kicker)}</div>
    <div style="max-width:1080px;margin-top:26px;">
      <p class="ph-quote" data-pid="st-quote" style="font-size:56px;line-height:1.3;">${rich(c.quote)}</p>
    </div>
    <div class="ph-row" style="align-items:flex-end;justify-content:space-between;gap:56px;margin-top:40px;">
      <p class="ph-sub" data-pid="st-sub" style="margin:0;max-width:680px;font-size:19px;">${rich(c.summary)}</p>
      ${tags.length ? `<div class="ph-row" data-pid="st-tags" style="gap:10px;flex-wrap:wrap;justify-content:flex-end;max-width:380px;">${tags.slice(0, 3).map((t) => `<span class="ph-tag">${h(t)}</span>`).join('')}</div>` : ''}
    </div>
  </div>
  <div aria-hidden="true" style="position:absolute;right:74px;top:46px;font-family:var(--font-display);font-weight:900;font-size:210px;line-height:1;color:var(--accent);opacity:.12;z-index:1;">“</div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.quote).slice(0, 22) || '核心主张' };
  },

  agenda(c, index, total) {
    const items = (c.items || []).slice(0, 6);
    const html = `
<div class="slide agenda">
  <div class="ph-content">
    ${headerBlock(c, 'ag')}
    <div data-pid="ag-list" style="display:grid;grid-template-columns:1fr 1fr;gap:6px 56px;margin-top:10px;">
      ${items.map((it, i) => `<div data-pid="ag-${i + 1}" style="display:flex;gap:20px;padding:19px 0;border-top:1px solid var(--line);">
        <span class="ph-mono ph-accent" style="padding-top:7px;font-size:14px;">${it.num || pad2(i + 1)}</span>
        <div style="min-width:0;">
          <div style="font-family:var(--font-display);font-size:27px;font-weight:var(--display-weight);letter-spacing:var(--display-tracking);line-height:1.22;color:var(--ink);">${rich(it.title)}</div>
          <div class="ph-body" style="font-size:15px;line-height:1.55;margin-top:6px;">${rich(it.desc || '')}</div>
        </div>
      </div>`).join('')}
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '目录' };
  },

  section(c, index, total) {
    const html = `
<div class="slide section">
  <div class="ph-content">
    <div style="display:flex;align-items:flex-end;gap:38px;">
      <div class="ph-step-index" data-pid="sec-num" style="font-size:172px;line-height:.82;color:var(--accent);flex:none;">${h(c.number || '02')}</div>
      <div style="padding-bottom:8px;min-width:0;">
        <div class="ph-kicker" data-pid="sec-kicker">${h(c.kicker || 'SECTION')}</div>
        <h2 class="ph-title lg" data-pid="sec-title" style="margin-top:14px;">${rich(c.title)}</h2>
      </div>
    </div>
    <div class="ph-rule" data-pid="sec-rule" style="margin-top:34px;"></div>
    <div class="ph-between" style="margin-top:26px;">
      <p class="ph-sub" data-pid="sec-sub" style="margin:0;max-width:740px;">${rich(c.subtitle)}</p>
      <span class="ph-mono ph-muted" data-pid="sec-tag">${h(c.chapterTag || 'CHAPTER')}</span>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '章节' };
  },

  threeCards(c, index, total) {
    const items = (c.items || []).slice(0, 3);
    const html = `
<div class="slide three-cards">
  <div class="ph-content">
    ${headerBlock(c, 'tc')}
    <div class="ph-grid-3">
      ${items.map((it, i) => `<div class="ph-card ${i === 1 ? 'accent' : ''}" data-pid="tc-${i + 1}" style="display:flex;flex-direction:column;min-height:306px;">
        <div class="ph-card-num">${h(it.num || pad2(i + 1))}</div>
        <h3>${rich(it.title)}</h3>
        <p>${rich(it.desc || '')}</p>
        ${it.tag ? `<div class="ph-card-foot">${h(it.tag)}</div>` : ''}
      </div>`).join('')}
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '三个支柱' };
  },

  twoCol(c, index, total) {
    const bullets = (c.bullets || []).slice(0, 4);
    const visualInner = c.image
      ? `<img src="${escapeAttr(c.image)}" alt="视觉素材" data-pid="two-visual"/>`
      : `<div class="ph-art-orbit" style="right:34px;bottom:34px;left:auto;top:auto;"></div>
         <div class="ph-art-index">${h(c.visualNumber || '01')}</div>
         <div class="ph-art-block" style="left:42px;top:42px;"></div>
         <div class="ph-art-lines" style="left:46px;bottom:54px;width:210px;"><i style="width:100%"></i><i style="width:66%"></i><i style="width:84%"></i></div>
         <div style="position:absolute;left:42px;right:42px;bottom:24px;z-index:4;font-family:var(--font-mono);font-size:10.5px;letter-spacing:.12em;opacity:.7;">${h(c.visualLabel || 'FIG. 01 — VISUAL')}</div>`;
    const html = `
<div class="slide two-col">
  <div class="ph-content">
    <div style="display:grid;grid-template-columns:1.02fr .98fr;gap:54px;align-items:center;height:100%;">
      <div style="min-width:0;">
        <div class="ph-kicker" data-pid="two-kicker"><span class="ph-dot"></span>${h(c.kicker)}</div>
        <h2 class="ph-title md" data-pid="two-title" style="margin-top:14px;">${rich(c.title)}</h2>
        <p class="ph-sub" data-pid="two-sub" style="font-size:18px;margin-top:16px;">${rich(c.subtitle)}</p>
        ${bullets.length ? `<div class="ph-mt-24" data-pid="two-list">${listHtml(bullets)}</div>` : ''}
      </div>
      <div class="ph-visual" data-pid="two-visual" style="height:444px;min-height:0;">
        ${visualInner}
      </div>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '图文观点' };
  },

  metrics(c, index, total) {
    const stats = (c.stats || []).slice(0, 4);
    const cols = stats.length >= 4 ? 'ph-grid-4' : 'ph-grid-3';
    const html = `
<style>.ph-grid-4 .ph-stat b{font-size:54px;}.ph-grid-4 .ph-stat span{font-size:14px;}</style>
<div class="slide metrics">
  <div class="ph-content">
    ${headerBlock(c, 'm')}
    <div class="${cols}">
      ${stats.map((st, i) => `<div class="ph-card ${i === 0 ? 'accent' : ''}" data-pid="m-${i + 1}" style="padding:26px 24px;">
        <div class="ph-stat">
          <b>${h(st.value)}${st.unit ? `<span class="unit">${h(st.unit)}</span>` : ''}</b>
          <span>${rich(st.label)}</span>
        </div>
        ${st.note ? `<div class="ph-card-foot" style="margin-top:18px;padding-top:12px;">${h(st.note)}</div>` : ''}
      </div>`).join('')}
    </div>
    <div style="display:flex;align-items:center;gap:22px;justify-content:space-between;border-top:1px solid var(--line);margin-top:26px;padding-top:20px;">
      <p class="ph-body" data-pid="m-insight" style="max-width:900px;margin:0;color:var(--ink);font-size:17.5px;">${rich(c.insight)}</p>
      ${c.badge ? `<span class="ph-pill" data-pid="m-pill">${h(c.badge)}</span>` : ''}
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '关键指标' };
  },

  timeline(c, index, total) {
    const steps = (c.steps || []).slice(0, 4);
    const html = `
<div class="slide timeline">
  <div class="ph-content">
    ${headerBlock(c, 'tl')}
    <div style="position:relative;display:grid;grid-template-columns:repeat(${Math.max(1, steps.length)},minmax(0,1fr));gap:20px;margin-top:6px;">
      <div style="position:absolute;left:0;right:0;top:21px;height:1px;background:var(--line);z-index:0;"></div>
      ${steps.map((st, i) => `<div data-pid="tl-${i + 1}" style="position:relative;z-index:1;min-width:0;">
        <div style="width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:13px;font-weight:700;background:${i === 0 ? 'var(--accent)' : 'var(--bg)'};color:${i === 0 ? 'var(--accent-ink)' : 'var(--ink)'};border:1px solid ${i === 0 ? 'var(--accent)' : 'var(--line)'};">${pad2(i + 1)}</div>
        <div class="ph-card" style="margin-top:22px;min-height:212px;padding:24px;">
          <div class="ph-card-num">${h(st.phase || `PHASE ${pad2(i + 1)}`)}</div>
          <h3 style="font-size:25px;">${rich(st.title)}</h3>
          <p>${rich(st.desc || '')}</p>
        </div>
      </div>`).join('')}
    </div>
    ${c.callout ? `<p class="ph-body" data-pid="tl-note" style="margin:26px 0 0;border-left:3px solid var(--accent);padding-left:16px;color:var(--ink);font-size:17px;">${rich(c.callout)}</p>` : ''}
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '推进路径' };
  },

  compare(c, index, total) {
    const left = c.left || {};
    const right = c.right || {};
    const html = `
<div class="slide compare">
  <div class="ph-content">
    ${headerBlock(c, 'cmp')}
    <div style="display:grid;grid-template-columns:1fr 62px 1fr;gap:14px;align-items:stretch;margin-top:4px;">
      <div class="ph-card" data-pid="cmp-a" style="padding:30px 30px 26px;min-height:350px;">
        <div class="ph-kicker" style="color:var(--muted);letter-spacing:.14em;">${h(left.label || 'BEFORE / 现状')}</div>
        <h3 style="font-size:33px;margin-top:16px;">${rich(left.title || '')}</h3>
        <p style="margin-top:10px;">${rich(left.desc || '')}</p>
        <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--line);">${listHtml((left.points || []).slice(0, 3), 'muted')}</div>
      </div>
      <div style="display:flex;align-items:center;justify-content:center;">
        <div style="width:48px;height:48px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;letter-spacing:.02em;flex:none;">VS</div>
      </div>
      <div class="ph-card accent" data-pid="cmp-b" style="padding:30px 30px 26px;min-height:350px;">
        <div class="ph-kicker">${h(right.label || 'AFTER / 新方式')}</div>
        <h3 style="font-size:33px;margin-top:16px;">${rich(right.title || '')}</h3>
        <p style="margin-top:10px;">${rich(right.desc || '')}</p>
        <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--line);">${listHtml((right.points || []).slice(0, 3))}</div>
      </div>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '对比' };
  },

  process(c, index, total) {
    const steps = (c.steps || []).slice(0, 4);
    const html = `
<div class="slide process">
  <div class="ph-content">
    ${headerBlock(c, 'pr')}
    <div style="display:grid;grid-template-columns:repeat(${Math.max(1, steps.length)},minmax(0,1fr));gap:18px;margin-top:4px;">
      ${steps.map((st, i) => `<div class="ph-card ${i === 0 ? 'accent' : ''}" data-pid="pr-${i + 1}" style="min-height:284px;padding:26px 24px;display:flex;flex-direction:column;">
        <div class="ph-step-index" style="font-size:50px;color:${i === 0 ? 'var(--accent)' : 'var(--ink)'};opacity:${i === 0 ? 1 : 0.24};">${pad2(i + 1)}</div>
        <h3 style="font-size:26px;margin-top:26px;">${rich(st.title)}</h3>
        <p>${rich(st.desc || '')}</p>
        <div class="ph-card-foot">${h(st.tag || `STEP ${pad2(i + 1)}`)}</div>
      </div>`).join('')}
    </div>
    ${c.callout ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:24px;margin-top:24px;">
      <p class="ph-body" data-pid="pr-note" style="margin:0;color:var(--ink);font-size:17px;">${rich(c.callout)}</p>
      ${c.badge ? `<span class="ph-pill">${h(c.badge)}</span>` : ''}
    </div>` : ''}
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '四步流程' };
  },

  bars(c, index, total) {
    const bars = (c.bars || []).slice(0, 6);
    const max = Math.max(...bars.map((b) => Number(b.value) || 0), 1);
    const html = `
<div class="slide bars">
  <div class="ph-content">
    <div style="display:grid;grid-template-columns:.9fr 1.1fr;gap:54px;align-items:center;height:100%;">
      <div style="min-width:0;">
        <div class="ph-kicker" data-pid="bars-kicker"><span class="ph-dot"></span>${h(c.kicker)}</div>
        <h2 class="ph-title md" data-pid="bars-title" style="margin-top:14px;">${rich(c.title)}</h2>
        <p class="ph-sub" data-pid="bars-sub" style="font-size:18px;margin-top:16px;">${rich(c.subtitle)}</p>
        <div class="ph-card ph-mt-24" data-pid="bars-insight" style="padding:22px 24px;">
          <div class="ph-card-num">INSIGHT · 洞察</div>
          <p style="color:var(--ink);font-size:18px;margin-top:10px;line-height:1.6;">${rich(c.insight)}</p>
        </div>
      </div>
      <div class="ph-card" data-pid="bars-panel" style="padding:24px 28px 18px;">
        <div class="ph-between" style="margin-bottom:4px;">
          <span class="ph-mono ph-muted">${h(c.axis || 'INDEX / 指数')}</span>
          <span class="ph-mono ph-accent">MAX ${h(String(max))}</span>
        </div>
        <div class="ph-bars" data-pid="bars-chart">
          ${bars.map((b, i) => {
            const pct = Math.max(8, Math.round(((Number(b.value) || 0) / max) * 76));
            return `<div class="ph-bar" data-pid="bar-${i + 1}"><b>${h(b.display ?? b.value)}</b><i style="height:${pct}%"></i><span>${h(b.label)}</span></div>`;
          }).join('')}
        </div>
      </div>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '数据洞察' };
  },

  quote(c, index, total) {
    const html = `
<div class="slide quote-slide">
  <div class="ph-content">
    <div style="display:grid;grid-template-columns:1fr 122px;gap:26px;align-items:center;">
      <div style="min-width:0;">
        <div class="ph-kicker" data-pid="q-kicker"><span class="ph-dot round"></span>${h(c.kicker)}</div>
        <div style="font-family:var(--font-display);font-weight:900;font-size:140px;line-height:.5;height:64px;color:var(--accent);margin-top:38px;opacity:.9;">“</div>
        <p class="ph-quote" data-pid="q-text" style="font-size:54px;margin-top:12px;">${rich(c.quote)}</p>
        <div class="ph-attrib" data-pid="q-by">${h(c.by || '')}${c.role ? `<span class="ph-muted" style="opacity:.8;"> · ${h(c.role)}</span>` : ''}</div>
      </div>
      <div data-pid="q-mark" style="width:108px;height:108px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-weight:900;font-size:34px;letter-spacing:-.04em;justify-self:end;">${h(c.initials || 'PH')}</div>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.quote).slice(0, 20) || '金句' };
  },

  table(c, index, total) {
    const headers = (c.headers || []).slice(0, 5);
    const rows = (c.rows || []).slice(0, 5);
    const html = `
<div class="slide table-slide">
  <div class="ph-content">
    ${headerBlock(c, 'tb')}
    <div class="ph-card" data-pid="tb-wrap" style="padding:4px 22px 6px;">
      <table class="ph-table" data-pid="tb-table">
        <thead><tr>${headers.map((th) => `<th>${h(th)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.map((row, i) => `<tr data-pid="tr-${i + 1}">${row.slice(0, headers.length).map((cell, j) => `<td class="${j === 0 ? '' : 'muted'}">${rich(cell)}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '对照表' };
  },

  closing(c, index, total) {
    const tags = (c.tags || []).slice(0, 4);
    const html = `
<div class="slide closing">
  <div class="ph-content">
    <div style="display:grid;grid-template-columns:1.12fr .88fr;gap:40px;align-items:center;height:100%;">
      <div style="min-width:0;">
        <div class="ph-kicker" data-pid="cl-kicker"><span class="ph-dot"></span>${h(c.kicker)}</div>
        <h2 class="ph-title xl" data-pid="cl-title" style="margin-top:20px;">${rich(c.title)}</h2>
        <p class="ph-sub lg" data-pid="cl-sub" style="max-width:620px;margin-top:22px;">${rich(c.subtitle)}</p>
        ${tags.length ? `<div class="ph-row" data-pid="cl-tags" style="gap:10px;flex-wrap:wrap;margin-top:32px;">${tags.map((t, i) => (i === 0 ? `<span class="ph-pill">${h(t)}</span>` : `<span class="ph-tag">${h(t)}</span>`)).join('')}</div>` : ''}
      </div>
      <div data-pid="cl-meta" style="text-align:right;">
        <div class="ph-step-index" style="font-size:168px;line-height:.82;color:var(--accent);">${h(c.number || '01')}</div>
        <div class="ph-mono ph-muted" style="margin-top:18px;">${h(c.footer || 'POWER HTML')}</div>
      </div>
    </div>
  </div>
  ${foot(c.brand, index, total, c.footer)}
</div>`;
    return { html, title: plain(c.title) || '结尾' };
  },

  imageHero(c, index, total) {
    const bg = c.image
      ? `<img class="ph-bleed-img" data-pid="ih-img" src="${escapeAttr(c.image)}" alt="背景图" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;"/>`
      : `<div data-pid="ih-img" style="position:absolute;inset:0;z-index:0;background:
          radial-gradient(720px 520px at 82% 18%, color-mix(in srgb, var(--accent) 55%, transparent), transparent 70%),
          radial-gradient(520px 420px at 8% 96%, color-mix(in srgb, var(--accent2) 42%, transparent), transparent 72%),
          linear-gradient(135deg, var(--ink) 0%, var(--surface) 100%);"></div>
         <div style="position:absolute;right:96px;top:110px;width:360px;height:360px;border:1px solid rgba(255,255,255,.35);border-radius:50%;z-index:1;"></div>
         <div style="position:absolute;right:168px;top:182px;width:216px;height:216px;border-radius:50%;background:var(--accent);opacity:.88;z-index:1;"></div>`;
    const html = `
<div class="slide image-hero" style="padding:0;">
  ${bg}
  <div style="position:absolute;inset:0;z-index:1;background:linear-gradient(180deg, rgba(0,0,0,.18) 0%, rgba(0,0,0,.36) 45%, rgba(0,0,0,.82) 100%);"></div>
  <div class="ph-content" style="z-index:3;padding:68px 84px 82px;justify-content:flex-end;height:100%;">
    <div class="ph-kicker" data-pid="ih-kicker" style="color:#fff;"><span class="ph-dot"></span>${h(c.kicker)}</div>
    <h2 class="ph-title lg" data-pid="ih-title" style="color:#fff;max-width:940px;margin-top:14px;">${rich(c.title)}</h2>
    <p class="ph-sub" data-pid="ih-sub" style="color:rgba(255,255,255,.84);max-width:680px;margin-top:16px;font-size:20px;">${rich(c.subtitle)}</p>
  </div>
  <div class="ph-footer" data-pid="foot" style="color:rgba(255,255,255,.75);"><span>${h(c.brand)}</span><span class="ph-rule" style="background:rgba(255,255,255,.3);"></span><span>${pad2(index + 1)} / ${pad2(total)}</span></div>
</div>`;
    return { html, title: plain(c.title) || '大图封面' };
  },
};

// ============================================================
//  默认动画与转场
// ============================================================
function anim(target, effect, trigger = 'after', duration, delay = 0, easing = 'easeOutCubic') {
  return { target, effect, trigger, duration, delay, easing };
}

function defaultAnimationsFor(kind, html, content) {
  const has = (pid) => html.includes(`data-pid="${pid}"`);
  const list = [];
  const push = (a) => {
    if (has(a.target)) list.push(a);
  };
  switch (kind) {
    case 'cover':
      push(anim('c-kicker', 'fadeDown', 'click', 550, 0));
      push(anim('c-title', 'fadeUp', 'after', 900, 60, 'easeOutQuart'));
      push(anim('c-sub', 'fadeUp', 'after', 650, 0));
      push(anim('c-tags', 'fadeIn', 'after', 500, 40));
      push(anim('c-art', 'zoomIn', 'with', 1000, 160));
      break;
    case 'statement':
      push(anim('st-kicker', 'fadeIn', 'click', 500, 0));
      push(anim('st-quote', 'maskRight', 'after', 1000, 40, 'easeOutQuart'));
      push(anim('st-sub', 'fadeUp', 'after', 650, 0));
      push(anim('st-tags', 'fadeIn', 'after', 500, 60));
      break;
    case 'agenda': {
      push(anim('ag-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('ag-title', 'fadeUp', 'after', 650, 0));
      for (let i = 1; i <= 8; i += 1) push(anim(`ag-${i}`, 'fadeUp', i === 1 ? 'click' : 'after', 520, i === 1 ? 80 : 70));
      break;
    }
    case 'section':
      push(anim('sec-num', 'slideLeft', 'click', 800, 0, 'easeOutQuart'));
      push(anim('sec-kicker', 'fadeIn', 'after', 450, 0));
      push(anim('sec-title', 'fadeUp', 'after', 750, 0, 'easeOutQuart'));
      push(anim('sec-rule', 'maskRight', 'after', 700, 30));
      push(anim('sec-sub', 'fadeUp', 'after', 600, 0));
      break;
    case 'threeCards':
      push(anim('tc-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('tc-title', 'fadeUp', 'after', 650, 0));
      push(anim('tc-1', 'fadeUp', 'click', 650, 60));
      push(anim('tc-2', 'fadeUp', 'after', 650, 100));
      push(anim('tc-3', 'fadeUp', 'after', 650, 100));
      break;
    case 'twoCol':
      push(anim('two-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('two-title', 'fadeUp', 'after', 750, 0, 'easeOutQuart'));
      push(anim('two-sub', 'fadeUp', 'after', 600, 0));
      push(anim('two-list', 'fadeUp', 'after', 650, 60));
      push(anim('two-visual', 'zoomIn', 'click', 850, 60));
      break;
    case 'metrics': {
      push(anim('m-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('m-title', 'fadeUp', 'after', 650, 0));
      for (let i = 1; i <= 8; i += 1) push(anim(`m-${i}`, 'fadeUp', i === 1 ? 'click' : 'after', 600, i === 1 ? 50 : 110));
      push(anim('m-insight', 'fadeUp', 'click', 650, 0));
      break;
    }
    case 'timeline': {
      push(anim('tl-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('tl-title', 'fadeUp', 'after', 650, 0));
      for (let i = 1; i <= 8; i += 1) push(anim(`tl-${i}`, 'fadeUp', i === 1 ? 'click' : 'after', 600, i === 1 ? 60 : 120));
      push(anim('tl-note', 'fadeUp', 'click', 600, 0));
      break;
    }
    case 'compare':
      push(anim('cmp-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('cmp-title', 'fadeUp', 'after', 650, 0));
      push(anim('cmp-a', 'slideRight', 'click', 750, 30));
      push(anim('cmp-b', 'slideLeft', 'after', 750, 140));
      break;
    case 'process': {
      push(anim('pr-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('pr-title', 'fadeUp', 'after', 650, 0));
      for (let i = 1; i <= 8; i += 1) push(anim(`pr-${i}`, 'fadeUp', i === 1 ? 'click' : 'after', 600, i === 1 ? 60 : 110));
      push(anim('pr-note', 'fadeIn', 'click', 550, 0));
      break;
    }
    case 'bars': {
      push(anim('bars-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('bars-title', 'fadeUp', 'after', 650, 0));
      push(anim('bars-sub', 'fadeUp', 'after', 550, 0));
      push(anim('bars-panel', 'fadeUp', 'click', 700, 40));
      for (let i = 1; i <= 8; i += 1) push(anim(`bar-${i}`, 'growUp', i === 1 ? 'click' : 'after', 650, i === 1 ? 60 : 90));
      push(anim('bars-insight', 'fadeUp', 'click', 650, 0));
      break;
    }
    case 'quote':
      push(anim('q-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('q-text', 'maskRight', 'after', 1100, 40, 'easeOutQuart'));
      push(anim('q-by', 'fadeUp', 'after', 600, 0));
      push(anim('q-mark', 'zoomIn', 'with', 800, 300));
      break;
    case 'table':
      push(anim('tb-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('tb-title', 'fadeUp', 'after', 650, 0));
      push(anim('tb-wrap', 'fadeUp', 'click', 750, 40));
      break;
    case 'closing':
      push(anim('cl-kicker', 'fadeIn', 'click', 450, 0));
      push(anim('cl-title', 'fadeUp', 'after', 850, 0, 'easeOutQuart'));
      push(anim('cl-sub', 'fadeUp', 'after', 600, 0));
      push(anim('cl-tags', 'fadeIn', 'after', 550, 60));
      push(anim('cl-meta', 'zoomIn', 'with', 900, 180));
      break;
    case 'imageHero':
      push(anim('ih-kicker', 'fadeIn', 'click', 500, 0));
      push(anim('ih-title', 'fadeUp', 'after', 900, 0, 'easeOutQuart'));
      push(anim('ih-sub', 'fadeUp', 'after', 650, 0));
      break;
    default:
      break;
  }
  return list.map((a, i) => ({ id: uid('anim'), ...a, order: i }));
}

export function defaultAnimationsForSlide(slide) {
  if (!slide) return [];
  return defaultAnimationsFor(slide.kind || '', slide.html || '', {});
}

export function defaultTransitionFor(kind) {
  switch (kind) {
    case 'cover':
      return { type: 'zoom', duration: 650 };
    case 'section':
    case 'imageHero':
      return { type: 'push', duration: 600 };
    case 'statement':
    case 'quote':
      return { type: 'fade', duration: 600 };
    case 'closing':
      return { type: 'zoom', duration: 600 };
    default:
      return { type: 'fade', duration: 450 };
  }
}

export function defaultNotes(kind, title = '') {
  const map = {
    cover: `开场（约 30 秒）：用一句话说明这次分享要解决什么问题、听众能带走什么。不要逐字念标题「${title}」。`,
    statement: '先停顿 2 秒再开口。把这句话说慢一点，然后用自己的话解释「为什么这件事重要」。',
    agenda: '快速带过四个部分，每部分只给一个关键词，告诉大家最精彩的内容在哪里。',
    section: '这是一个呼吸点：总结上一部分，用一句话引出下一部分的核心问题。',
    threeCards: '按顺序讲三个支柱，每个支柱配一个具体例子或数字；不要照读卡片上的全部文字。',
    twoCol: '先指图再讲文字：用视觉锚点抓住注意力，再展开三条要点。',
    metrics: '每个数字只讲它的含义，不解释小数点。重点落在最后那句结论上。',
    timeline: '强调阶段之间的因果关系，而不是逐个念标题。可提示听众当前处在哪一阶段。',
    compare: '先讲左边的痛点，停顿一下，再揭示右边的做法。对比越具体，越有说服力。',
    process: '每一步用一句话说明「做什么 + 为什么」。最后带出底部的行动原则。',
    bars: '先让听众看最高与最低的柱子，再给出你的洞察：这个差距意味着什么？',
    quote: '放慢语速，读完引用后停顿 2 秒，再用一句话把它和你的主题连起来。',
    table: '不要逐格念表格。挑出差异最大的两行，说明它们对决策意味着什么。',
    closing: '用一句明确的行动号召收尾：下一步请听众做什么、什么时候开始。',
    imageHero: '让画面停留 2 秒再说话。先描述听众看到的关键细节，再引出标题。',
  };
  return map[kind] || '控制节奏，面向听众表达，不要照读页面文字。';
}

// ============================================================
//  对外：生成一页幻灯片
// ============================================================
export function makeSlide({ kind = 'cover', content = {}, index = 0, total = 1, meta = {}, withAnimations = true, id = null, annotations = true }) {
  const builder = BUILDERS[kind] || BUILDERS.statement;
  const c = { ...sampleContent(kind), ...content };
  const built = builder(c, index, total, meta);
  const animations = withAnimations ? (Array.isArray(content.animations) ? content.animations : defaultAnimationsFor(kind, built.html, c)) : [];
  return {
    id: id || uid('slide'),
    kind,
    title: content.title ? plain(content.title).replace(/\n/g, ' ') : built.title,
    html: built.html,
    notes: content.notes ?? defaultNotes(kind, built.title),
    transition: content.transition || defaultTransitionFor(kind),
    animations,
    duration: content.duration || 60,
  };
}

// ============================================================
//  本地模板工坊：从主题 / 大纲 / 页数一键生成整套演示
// ============================================================
export function parseOutline(outline = '') {
  const lines = String(outline || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.、)])\s*/, '').trim())
    .filter(Boolean);
  return lines.map((line) => {
    let layout = null;
    let rest = line;
    const lm = rest.match(/^\[([a-zA-Z]+)\]\s*(.*)$/);
    if (lm && BUILDERS[lm[1]]) {
      layout = lm[1];
      rest = lm[2].trim();
    }
    let title = rest;
    let details = [];
    if (/[|｜]/.test(rest)) {
      const parts = rest.split(/\s*[|｜]\s*/).filter(Boolean);
      title = parts[0] || '';
      details = parts.slice(1).flatMap((p) => p.split(/\s*[；;]\s*/)).filter(Boolean);
    } else if (/[：:]/.test(rest)) {
      const idx = rest.search(/[：:]/);
      title = rest.slice(0, idx).trim();
      details = rest.slice(idx + 1).split(/\s*[；;]\s*/).map((s) => s.trim()).filter(Boolean);
    }
    return { layout, title: title.trim(), details: details.length ? details : [] };
  });
}

const CANONICAL_MIDDLE = ['agenda', 'statement', 'threeCards', 'metrics', 'twoCol', 'process', 'compare', 'bars', 'timeline', 'quote', 'table'];

export function autoKindSequence(n) {
  const count = Math.max(1, Number(n) || 1);
  if (count === 1) return ['cover'];
  if (count === 2) return ['cover', 'closing'];
  const middleCount = count - 2;
  const seq = [];
  for (let i = 0; i < middleCount; i += 1) {
    const idx = Math.min(CANONICAL_MIDDLE.length - 1, Math.round((i * (CANONICAL_MIDDLE.length - 1)) / Math.max(1, middleCount - 1)));
    seq.push(CANONICAL_MIDDLE[idx]);
  }
  return ['cover', ...seq, 'closing'];
}

function defaultItems(details, n, fallbackTitles) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const d = details[i] || '';
    out.push({
      num: pad2(i + 1),
      title: d || fallbackTitles[i]?.title || `关键部分 ${pad2(i + 1)}`,
      desc: details[i + n] || fallbackTitles[i]?.desc || '在这里补充一句具体的解释或例证。',
      tag: `POINT ${pad2(i + 1)}`,
    });
  }
  return out;
}

function parseStatsFromDetails(details) {
  const found = [];
  details.forEach((d) => {
    const m = d.match(/^(.+?)\s*[=＝:：]?\s*(-?\d+(?:\.\d+)?)\s*(%|×|x|倍|万|亿|天|个|页|种|项|人|元|ms|s)?\s*(.*)$/);
    if (m && Number.isFinite(Number(m[2]))) {
      found.push({ value: m[2], unit: m[3] || '', label: (m[4] || m[1] || '示例指标').trim() });
    }
  });
  const defaults = [
    { value: '3.2', unit: '×', label: '关键指标的提升倍数（请替换为真实数据）', note: 'DATA 01' },
    { value: '68', unit: '%', label: '效率或满意度的变化幅度', note: 'DATA 02' },
    { value: '12', unit: '天', label: '周期 / 时长 / 规模', note: 'DATA 03' },
    { value: '01', unit: '个', label: '一句话总结这个数字的意义', note: 'DATA 04' },
  ];
  while (found.length < 3) found.push(defaults[found.length]);
  return found.slice(0, 4).map((s, i) => ({ ...s, note: s.note || `DATA ${pad2(i + 1)}` }));
}

function parseBars(details) {
  const bars = [];
  details.forEach((d) => {
    const m = d.match(/^(.+?)\s*[=＝:：]?\s*(\d+(?:\.\d+)?)\s*%?$/);
    if (m) bars.push({ label: m[1].trim(), value: Number(m[2]), display: String(m[2]) });
  });
  if (bars.length >= 2) return bars.slice(0, 6);
  return [
    { label: '需求梳理', value: 82, display: '82' }, { label: '方案设计', value: 64, display: '64' },
    { label: '内容制作', value: 58, display: '58' }, { label: '评审修改', value: 46, display: '46' },
    { label: '交付发布', value: 28, display: '28' },
  ];
}

function contentForParsed(kind, line, ctx) {
  const { topic, brand, parsedLines, idx } = ctx;
  const title = line?.title || topic || '未命名演示';
  const details = line?.details || [];
  const agendaTitles = parsedLines.slice(0, 4).map((p) => p.title);
  switch (kind) {
    case 'cover':
      return { kicker: `${brand || 'POWER HTML'} · ${new Date().getFullYear()}`, title: line ? (details[0] ? `${title}` : title) : `关于「${topic}」\n的一份*演示*。`, subtitle: details[0] || '用清晰的叙事、克制的设计与有节奏的动效，把核心观点送到听众心里。', tags: ctx.tags };
    case 'statement':
      return { kicker: 'THESIS · 核心主张', quote: title, summary: details.join('；') || '用一句话说清这次分享最重要的判断，以及它为什么值得被记住。', tags: ['核心观点', '一页一句'] };
    case 'agenda':
      return { kicker: 'AGENDA · 目录', title: title || '今天的几个部分', subtitle: details.join('；') || '先看全局，再进入每一个关键部分。', items: (agendaTitles.length >= 2 ? agendaTitles : details).slice(0, 4).map((t, i) => ({ title: t, desc: details[i] || (i === 0 ? '从背景与问题开始。' : i === 1 ? '给出核心判断与方法。' : i === 2 ? '用证据与案例展开。' : '落到下一步行动。') })) };
    case 'section':
      return { kicker: `PART ${pad2((idx % 4) + 1)}`, title, subtitle: details.join('；') || '从整体进入局部，用一个章节标题给听众一个明确的呼吸点。', number: pad2((idx % 4) + 1), chapterTag: 'SECTION' };
    case 'threeCards':
      return { kicker: 'PILLARS · 三个支柱', title, subtitle: details[0] || '三个彼此支撑的关键点，构成这一部分的核心。', items: defaultItems(details.slice(1), 3, [{ title: '关键支柱一', desc: '补充解释、例证或数据。' }, { title: '关键支柱二', desc: '补充解释、例证或数据。' }, { title: '关键支柱三', desc: '补充解释、例证或数据。' }]) };
    case 'twoCol':
      return { kicker: 'INSIGHT · 关键洞察', title, subtitle: details[0] || '把这一部分的核心洞察写在这里，下面三条是要点。', bullets: details.length > 1 ? details.slice(1, 5) : ['第一条要点：说明现状或判断', '第二条要点：给出证据或案例', '第三条要点：指出行动方向'], visualNumber: pad2((idx % 9) + 1), visualLabel: `FIG. ${pad2((idx % 9) + 1)} — ${title.slice(0, 16)}` };
    case 'metrics':
      return { kicker: 'BY THE NUMBERS · 数据一览', title, subtitle: details[0] || '用几个关键数字，为一页提供可被记住的证据。', stats: parseStatsFromDetails(details.slice(1)), insight: details[1] || '数字服务于结论：讲清每个数字背后的含义，比展示更多数字更重要。', badge: '数据说话' };
    case 'timeline':
      return { kicker: 'ROADMAP · 推进路径', title, subtitle: '把目标拆成有先后顺序的四个阶段。', steps: (() => { const src = details.length >= 4 ? details.slice(0, 4) : ['对齐问题与目标', '搭出结构与方法', '执行与迭代', '复盘与沉淀']; const titles = ['对齐问题', '搭出骨架', '执行迭代', '复盘沉淀']; return src.map((d, i) => ({ phase: `PHASE ${pad2(i + 1)}`, title: details.length >= 4 ? d : titles[i], desc: details[i + 4] || ['明确受众与边界，写下唯一要解决的问题。', '把主张拆成 3–4 个部分，选择合适版式。', '按计划推进，用数据或反馈校准方向。', '沉淀可复用的方法，进入下一轮。'][i] })); })() , callout: '每一步都要有清晰的产出，确保下一阶段可以直接接着走。' };
    case 'compare':
      return { kicker: 'COMPARISON · 对比', title, subtitle: '把两种做法放在一起，差异自然清晰。', left: { label: 'BEFORE / 现状', title: details[0] || '旧方式', desc: '描述当前做法的核心问题与代价。', points: [details[1] || '痛点一：效率低或成本高', '痛点二：体验与结果不稳定', '痛点三：难以规模化复用'] }, right: { label: 'AFTER / 新方式', title: details[2] || '新方案', desc: '描述新做法带来的关键改变。', points: [details[3] || '改变一：一次完成核心流程', '改变二：结果稳定且可复用', '改变三：更短的反馈与迭代周期'] } };
    case 'process':
      return { kicker: 'HOW IT WORKS · 方法', title, subtitle: details[0] || '四个步骤，把方法落到可执行的层面。', steps: (() => { const titles = ['明确目标', '拆解结构', '设计表达', '交付复盘']; const src = details.length ? details.slice(0, 4) : ['']; return titles.map((t, i) => ({ title: src[i] || t, desc: ['用一句话写下要达成的结果。', '把结果拆成 3–4 个关键部分。', '选择合适的版式与视觉层级。', '导出、排练并记录反馈。'][i], tag: `STEP ${pad2(i + 1)}` })); })(), callout: '先想清楚，再设计；先做减法，再做动效。', badge: '可执行流程' };
    case 'bars':
      return { kicker: 'SIGNAL · 数据洞察', title, subtitle: details[0] || '把关键对比可视化，让结论一眼可见。', insight: details[1] || '差距最大的两项，往往藏着最值得讲的洞察。', bars: parseBars(details.slice(1)), axis: 'INDEX / 示例指数' };
    case 'quote':
      return { kicker: 'QUOTE · 一句话', quote: title, by: details[0] || '—— 演讲者', role: details[1] || '', initials: 'PH' };
    case 'table':
      return { kicker: 'MATRIX · 对照表', title, subtitle: '把关键维度并排比较。', headers: ['维度', '选项 A', '选项 B', '结论'], rows: (() => { const rows = []; for (let i = 0; i < 4; i += 1) rows.push(details[i] ? [details[i], '补充说明', '补充说明', '待填写'] : [`维度 ${i + 1}`, '现状 / 方案 A', '方案 B / 目标', '关键差异']); return rows; })() };
    case 'closing':
      return { kicker: 'THANK YOU · 谢谢观看', title: title || `让「${topic}」\n*开始发生*。`, subtitle: details.join('；') || '下一步，从一个小而具体的行动开始。', tags: ctx.tags, number: pad2(parsedLines.length || 1), footer: `${brand || 'POWER HTML'} · ${new Date().getFullYear()}` };
    default:
      return { title, subtitle: details.join('；') };
  }
}

export function generateDeckFromOutline(options = {}) {
  const {
    topic = '未命名演示', outline = '', pageCount = 8, brand = 'POWER HTML',
    withAnimations = true, authorNotes = true,
  } = options;
  const parsed = parseOutline(outline);
  let lines = parsed;
  let effectiveCount = Math.max(3, Math.min(20, Number(pageCount) || 8));
  if (!lines.length) {
    const kinds = autoKindSequence(effectiveCount);
    lines = kinds.map((k) => ({ layout: k, title: '', details: [] }));
  } else if (lines.length === 1 && parsed[0].details.length > 1 && !parsed[0].layout) {
    // 单行多要点时，自动扩展为多页
    const first = parsed[0];
    lines = first.details.map((d, i) => ({ layout: i === 0 ? 'cover' : i === first.details.length - 1 ? 'closing' : null, title: d, details: [] }));
  }
  const autoSeq = autoKindSequence(lines.length);
  const slides = lines.map((line, i) => {
    const kind = line.layout || autoSeq[i] || 'statement';
    const ctx = { topic, brand, tags: ['HTML 原生', 'AI 协作', '可导出单文件'] };
    const content = contentForParsed(kind, line, { ...ctx, parsedLines: parsed.length ? parsed : lines, idx: i });
    if (kind === 'cover') {
      content.title = parsed[0]?.title ? parsed[0].title : `关于「${topic}」\n的一份*演示*。`;
      content.subtitle = parsed[0]?.details?.[0] || `从问题到行动，用清晰的叙事把「${topic}」讲明白。`;
    }
    if (kind === 'closing' && parsed.length > 1) {
      content.title = `现在，让「${topic}」\n*开始发生*。`;
      content.subtitle = parsed[parsed.length - 1]?.details?.join('；') || '下一步，从一个具体而微小的行动开始。';
    }
    return makeSlide({
      kind, content: { ...content, notes: authorNotes ? content.notes : '' }, index: i, total: lines.length,
      meta: { brand, issue: pad2(i + 1) }, withAnimations,
    });
  });
  // 修正 closing 的编号
  if (slides.length) {
    const last = slides[slides.length - 1];
    if (last.kind === 'closing') last.html = last.html.replace(/(<div class="ph-step-index"[^>]*>)(\d+)(<\/div>)/, `$1${pad2(slides.length)}$3`);
  }
  return slides;
}

export function buildDemoProject() {
  const now = new Date().toISOString();
  const mk = (kind, content, index) => makeSlide({
    kind,
    content,
    index,
    total: 9,
    meta: { brand: 'POWER HTML', issue: pad2(index + 1) },
    withAnimations: true,
  });
  const slides = [
    mk('cover', {
      kicker: 'POWER HTML · V1.0 PRODUCT LAUNCH',
      title: '把每一页，\n做成*作品*。',
      subtitle: '一套为 AI 时代而生的 HTML 演示工作台：页面即画布，代码即素材，想法即成品。',
      tags: ['HTML 原生', 'AI Agent', '项目级记忆', '动画时间线'],
      artLabel: 'POWER HTML',
      notes: '开场（约 40 秒）：欢迎大家。今天只讲一件事——当页面可以像代码一样被创作、像 PPT 一样被编辑，一场演示可以变得多自由。最后留 30 秒让大家自己打开一个模板试试。',
    }, 0),
    mk('statement', {
      kicker: 'THESIS · 为什么做 Power HTML',
      quote: '真正高效的演示，不是把内容搬上幻灯片，而是让每一个观点*拥有自己的舞台*。',
      summary: 'Power HTML 以页面为单位、以代码为边界、以 AI 为推力，让设计、编辑、动画与演示，在同一个工作台里完成。',
      tags: ['页面即画布', '可回滚的 AI', '单文件交付'],
      notes: '停顿两秒再说这句话。强调三个关键词：页面级自由、项目级记忆、单文件交付。',
    }, 1),
    mk('agenda', {
      kicker: 'AGENDA · 四个关键时刻',
      title: '一次演示的四个关键时刻',
      subtitle: '把「做一页」到「交付一场演示」的全过程，收进一个窗口。',
      items: [
        { title: '创作', desc: '选定区域、写下需求、附上素材，AI 用工具调用直接改稿。' },
        { title: '编辑', desc: '点击选中、拖拽缩放、双击改字；右侧 HTML 随时可改、可回滚。' },
        { title: '动效', desc: '像 PPT 一样给元素编排动画，设置单击、同时或上一动画之后。' },
        { title: '交付', desc: '一键导出独立 HTML，离线可放映，内置演示模式与总览。' },
      ],
      notes: '用 20 秒带过目录，告诉大家第四部分会现场演示导出与放映。',
    }, 2),
    mk('threeCards', {
      kicker: 'THREE LAYERS · 三个核心层',
      title: '三层能力，共用一套项目记忆',
      subtitle: '不是一个聊天框加一个编辑器，而是彼此咬合的一套创作系统。',
      items: [
        { num: '01', title: 'AI 创作台', desc: '内置多轮 Agent：读取项目、理解选中区域、调用工具修改页面，并把关键决策写入项目记忆。', tag: 'AGENT' },
        { num: '02', title: '可视化画布', desc: '基于 Shadow DOM 的 1280×720 固定舞台：点选、拖拽、吸附对齐、行内改字与属性面板精确调整。', tag: 'CANVAS' },
        { num: '03', title: '代码与设计系统', desc: '右侧直接编辑 HTML；8 套主题、15 种版式与 25 个动画效果，全部可配置、可复用。', tag: 'SYSTEM' },
      ],
      notes: '每个能力给一个具体场景，不要展开技术实现。第三点可以顺势指向右侧代码面板。',
    }, 3),
    mk('metrics', {
      kicker: 'BY THE NUMBERS · 能力盘点',
      title: '把专业设计，压缩成几个可调参数',
      subtitle: '不是多一个工具，而是少一次在 PPT、设计稿与浏览器之间的往返。',
      stats: [
        { value: '8', unit: '套', label: '主题设计系统，从瑞士风到终端绿', note: 'THEMES' },
        { value: '15', unit: '种', label: '高完成度版式，覆盖叙事全流程', note: 'LAYOUTS' },
        { value: '25', unit: '个', label: '入场 / 强调 / 退场动画效果', note: 'MOTION' },
        { value: '1', unit: '键', label: '导出单文件 HTML，离线可放映', note: 'EXPORT' },
      ],
      insight: '把重复劳动交给系统，把判断留给自己。',
      badge: '开箱即用',
      notes: '数字快速带过，把重点放在最后一句话：工具的价值是让人把时间花在判断上。',
    }, 4),
    mk('twoCol', {
      kicker: 'EDITING · 编辑体验',
      title: '像 PPT 一样编辑，\n像网页一样*自由*。',
      subtitle: '所有元素都长在真实的网页里，所以你能做的远不止拖动文本框。',
      bullets: [
        '单击选中、拖拽移动、八向缩放，边缘自动吸附并显示参考线',
        '双击直接改字，右侧属性面板精确调整字号、颜色与位置',
        '右侧 HTML 代码即改即生效，任何一次改动都可撤销与回滚',
        '项目级记忆让 AI 始终记得你的风格约定与已拍板的决策',
      ],
      visualNumber: '02',
      visualLabel: 'FIG. 02 — SELECT / DRAG / EDIT / CODE',
      notes: '这里建议切回编辑器现场演示：选中卡片拖拽，双击改一个字，再展示撤销。',
    }, 5),
    mk('compare', {
      kicker: 'WORKFLOW · 工作流对比',
      title: '从「做一页」到「交付一场演示」',
      subtitle: '旧流程的损耗不在创意，而在切换。',
      left: {
        label: 'BEFORE / 传统流程', title: '在几个工具之间来回搬运', desc: '排版、动效、代码与演示分散在不同地方，每次修改都要重新导出与对齐。',
        points: ['内容与设计反复返工', '复杂动效依赖插件或视频', '分享前还要处理字体与格式'],
      },
      right: {
        label: 'AFTER / POWER HTML', title: '在一个工作台里完成闭环', desc: '页面、代码、动画与演示共用同一份源文件，每次修改即时可见。',
        points: ['AI 与画布共同编辑同一页', '元素级动画时间线，像 PPT 一样排序', '单文件导出，离线可放映'],
      },
      notes: '先讲左边的三个损耗，停顿一下，再讲右边。这里的对比越具体，后面的演示越有说服力。',
    }, 6),
    mk('bars', {
      kicker: 'SIGNAL · 流程损耗',
      title: '五个环节，\n一个*连续创作*',
      subtitle: '把流程摊开，真正消耗时间的往往不是创作本身。',
      insight: '环节越少，表达越完整。Power HTML 把「找模板 → 排版 → 动效 → 导出 → 演示」收进一个窗口。',
      bars: [
        { label: '找模板', value: 82, display: '82' }, { label: '排版调整', value: 64, display: '64' },
        { label: '做动效', value: 58, display: '58' }, { label: '反复导出', value: 46, display: '46' },
        { label: '演示交付', value: 28, display: '28' },
      ],
      axis: '相对耗时指数（示例）',
      notes: '先让听众看最高的柱子和最低的柱子，再给出洞察：差距来自工具切换。',
    }, 7),
    mk('closing', {
      kicker: 'THANK YOU · 现在开始',
      title: '现在，做一页\n*不一样的*。',
      subtitle: '从模板工坊开始，或让 AI 和你一起完成第一份演示。',
      tags: ['独立 HTML 导出', '演讲者模式', '项目级记忆'],
      number: '09',
      footer: 'POWER HTML · 2026',
      notes: '收尾：告诉大家下一步可以做什么——打开模板工坊，选定一种风格，输入主题，一键生成。留时间回答一个问题。',
    }, 8),
  ];

  return {
    id: 'demo-power-html',
    name: 'Power HTML · 产品发布',
    createdAt: now,
    updatedAt: now,
    isDemo: true,
    theme: { id: 'studio', overrides: { density: 'normal' } },
    canvas: { width: 1280, height: 720 },
    slides,
    enabledSkillIds: ['builtin:swiss-grid', 'builtin:editorial-ink', 'builtin:data-story'],
    assets: [],
    memory: {
      facts: [
        '这是 Power HTML v1.0 的示例演示项目，用于展示主题、版式、动画与 AI 编辑能力，可直接修改或另存。',
        '产品定位：面向 AI 时代的 HTML 演示工作台——页面即画布，代码即素材，想法即成品。',
      ],
      decisions: [
        '视觉方向采用「黑场工作室」主题：近黑画布 + 酸性黄绿强调色，以少量珊瑚橙做辅助。',
        '全篇 9 页，每页只讲一个核心观点；第 6 页编辑体验与第 7 页工作流对比是演示重点。',
      ],
      styleNotes: [
        '标题使用 Arial Black / 微软雅黑，重点词用酸性黄绿强调；正文保持克制，避免超过 3 行。',
        '强调色只用于关键词、数字与关键标签；一页最多出现两个胶囊标签。',
      ],
      glossary: [
        { term: '项目级记忆', meaning: '跨页面共享并注入每一次 AI 对话的事实、决策、风格约定与术语。' },
        { term: '单文件交付', meaning: '把样式、动画、内容与演示运行时打进一个 HTML 文件，离线即可放映。' },
      ],
    },
    chat: {
      messages: [],
    },
    historySeed: 'demo-v1',
  };
}

// 新建空白项目（带一页封面模板，立即可用）
export function buildBlankProject({ name = '未命名演示', themeId = 'swiss', overrides = {} } = {}) {
  const now = new Date().toISOString();
  const cover = makeSlide({ kind: 'cover', content: {}, index: 0, total: 1, meta: { brand: 'POWER HTML', issue: '01' } });
  cover.title = '封面';
  return {
    id: uid('deck').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
    name: name || '未命名演示',
    createdAt: now,
    updatedAt: now,
    theme: { id: themeId, overrides },
    canvas: { width: 1280, height: 720 },
    slides: [cover],
    enabledSkillIds: ['builtin:swiss-grid'],
    assets: [],
    memory: { facts: [], decisions: [], styleNotes: [], glossary: [] },
    chat: { messages: [] },
  };
}