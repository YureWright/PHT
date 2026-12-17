export const FONT_STACKS = {
  ui: '"Segoe UI Variable","Segoe UI","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif',
  sans: '"Segoe UI","Helvetica Neue","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif',
  displaySans: '"Arial Black","Bahnschrift","Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif',
  serif: '"Songti SC","STSong","SimSun","Noto Serif SC",Georgia,serif',
  displaySerif: '"Bodoni 72","Didot","Iowan Old Style","Palatino Linotype","Songti SC",Georgia,serif',
  mono: '"Cascadia Code","SFMono-Regular",Consolas,"Microsoft YaHei",monospace',
  kai: '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif',
};

export const FONT_MOODS = [
  { id: 'default', label: '原装字型' },
  { id: 'sans', label: '现代无衬线' },
  { id: 'serif', label: '编辑衬线' },
  { id: 'mono', label: '等宽技术' },
  { id: 'kai', label: '手写气质' },
];

export const RADIUS_OPTIONS = [
  { id: 'default', label: '主题原装' },
  { id: 'square', label: '直角' },
  { id: 'soft', label: '微圆' },
  { id: 'round', label: '圆润' },
];

export const DENSITY_OPTIONS = [
  { id: 'normal', label: '舒展' },
  { id: 'compact', label: '紧凑' },
];

export const THEMES = [
  {
    id: 'swiss',
    name: '瑞格',
    en: 'Swiss Grid',
    tag: '瑞士国际主义',
    desc: '发丝网格、单一高饱和锚点色、超大字号与严格左对齐，适合事实、产品与方法论表达。',
    palette: {
      bg: '#F2EFE8', surface: '#E7E2D7', ink: '#12120F', muted: '#66635C',
      accent: '#E23D28', accentInk: '#FFFFFF', accent2: '#1F49D6', line: 'rgba(18,18,15,.17)',
    },
    fonts: { display: FONT_STACKS.displaySans, body: FONT_STACKS.sans, mono: FONT_STACKS.mono },
    displayWeight: 900,
    tracking: '-0.045em',
    radius: 0,
    swatches: ['#F2EFE8', '#12120F', '#E23D28', '#1F49D6'],
    keywords: ['瑞士', 'swiss', '网格', '理性', '极简', '国际主义'],
  },
  {
    id: 'ink',
    name: '墨刊',
    en: 'Editorial Ink',
    tag: '电子杂志 × 电子墨水',
    desc: '暖纸底色、衬线大标题、报头式细节与层次分明的编辑排版，适合叙事、观点与深度分享。',
    palette: {
      bg: '#F0E7D8', surface: '#E5D8C4', ink: '#1D1A16', muted: '#6C6256',
      accent: '#B84A27', accentInk: '#FFF8EE', accent2: '#274C3B', line: 'rgba(29,26,22,.2)',
    },
    fonts: { display: FONT_STACKS.serif, body: FONT_STACKS.sans, mono: FONT_STACKS.mono },
    displayWeight: 700,
    tracking: '-0.03em',
    radius: 0,
    swatches: ['#F0E7D8', '#1D1A16', '#B84A27', '#274C3B'],
    keywords: ['杂志', '编辑', 'editorial', '叙事', '人文', '书籍'],
  },
  {
    id: 'signal',
    name: '深蓝信号',
    en: 'Deep Signal',
    tag: '机构感 × 克制权威',
    desc: '深海军蓝、骨白衬线标题与细金线，适合研究汇报、战略分析与正式提案。',
    palette: {
      bg: '#091524', surface: '#11243A', ink: '#F2EAD9', muted: '#9EB0C2',
      accent: '#D8A84E', accentInk: '#0B1724', accent2: '#74A9D8', line: 'rgba(242,234,217,.18)',
    },
    fonts: { display: FONT_STACKS.displaySerif, body: FONT_STACKS.sans, mono: FONT_STACKS.mono },
    displayWeight: 600,
    tracking: '-0.025em',
    radius: 0,
    swatches: ['#091524', '#F2EAD9', '#D8A84E', '#74A9D8'],
    keywords: ['深蓝', '正式', '研究', '战略', '金融', '权威', '机构'],
  },
  {
    id: 'studio',
    name: '黑场工作室',
    en: 'Studio Black',
    tag: '高电压 × 展现力',
    desc: '近黑画布搭配酸性黄绿、超粗标题与锐利几何，适合产品发布、路演与创意提案。',
    palette: {
      bg: '#0A0A0B', surface: '#151518', ink: '#F5F3EC', muted: '#9B9A94',
      accent: '#EAFF3A', accentInk: '#0A0A0B', accent2: '#FF5C45', line: 'rgba(245,243,236,.16)',
    },
    fonts: { display: FONT_STACKS.displaySans, body: FONT_STACKS.sans, mono: FONT_STACKS.mono },
    displayWeight: 900,
    tracking: '-0.04em',
    radius: 6,
    swatches: ['#0A0A0B', '#F5F3EC', '#EAFF3A', '#FF5C45'],
    keywords: ['黑', 'studio', '发布', '潮', '路演', '创意', '冲击', '科技'],
  },
  {
    id: 'cobalt',
    name: '钴蓝纸',
    en: 'Cobalt Paper',
    tag: '编辑感 × 实验排版',
    desc: '暖纸方格上的一抹电光钴蓝，衬线斜体与粗无衬线混排，清爽而有设计感。',
    palette: {
      bg: '#F4F0E6', surface: '#E9E3D6', ink: '#11141C', muted: '#5E6472',
      accent: '#1F49D6', accentInk: '#FFFFFF', accent2: '#E4572E', line: 'rgba(17,20,28,.16)',
    },
    fonts: { display: FONT_STACKS.displaySerif, body: FONT_STACKS.sans, mono: FONT_STACKS.mono },
    displayWeight: 700,
    tracking: '-0.03em',
    radius: 0,
    swatches: ['#F4F0E6', '#11141C', '#1F49D6', '#E4572E'],
    keywords: ['钴蓝', '蓝', '纸', '清爽', '设计', '作品集', '提案'],
  },
  {
    id: 'terminal',
    name: '终端绿',
    en: 'Terminal Green',
    tag: '极客 × 开发者审美',
    desc: '扫描线、荧光绿与等宽字体，像一段正在运行的程序，适合技术分享、AI 与工程主题。',
    palette: {
      bg: '#06110C', surface: '#0C1E15', ink: '#D8FFE8', muted: '#79A990',
      accent: '#43F58C', accentInk: '#06110C', accent2: '#F5D547', line: 'rgba(67,245,140,.24)',
    },
    fonts: { display: FONT_STACKS.mono, body: FONT_STACKS.mono, mono: FONT_STACKS.mono },
    displayWeight: 700,
    tracking: '-0.03em',
    radius: 6,
    swatches: ['#06110C', '#D8FFE8', '#43F58C', '#F5D547'],
    keywords: ['终端', '代码', '技术', '开发者', 'terminal', 'AI', '黑客'],
  },
  {
    id: 'coral',
    name: '珊瑚海报',
    en: 'Coral Bold',
    tag: '暖黑 × 珊瑚能量',
    desc: '暖黑底色与珊瑚橙、奶油白的大字号海报感，圆润卡片与标签让表达更具亲和力。',
    palette: {
      bg: '#171412', surface: '#231E1A', ink: '#F7EEDF', muted: '#AC9F91',
      accent: '#FF6B54', accentInk: '#1B1310', accent2: '#FFD36B', line: 'rgba(247,238,223,.17)',
    },
    fonts: { display: FONT_STACKS.displaySans, body: FONT_STACKS.sans, mono: FONT_STACKS.mono },
    displayWeight: 900,
    tracking: '-0.035em',
    radius: 26,
    swatches: ['#171412', '#F7EEDF', '#FF6B54', '#FFD36B'],
    keywords: ['珊瑚', '暖', '海报', '品牌', '营销', '发布', '年轻'],
  },
  {
    id: 'chalk',
    name: '黑板',
    en: 'Classroom Chalk',
    tag: '课堂叙事 × 手写温度',
    desc: '墨绿黑板、粉笔白与暖黄重点，带一点手写气质，适合教学说课、知识分享与复盘。',
    palette: {
      bg: '#16332B', surface: '#1E4036', ink: '#F6F0DD', muted: '#A9C1B4',
      accent: '#F3C84B', accentInk: '#17251F', accent2: '#FF9174', line: 'rgba(246,240,221,.2)',
    },
    fonts: { display: FONT_STACKS.kai, body: FONT_STACKS.sans, mono: FONT_STACKS.mono },
    displayWeight: 700,
    tracking: '-0.015em',
    radius: 14,
    swatches: ['#16332B', '#F6F0DD', '#F3C84B', '#FF9174'],
    keywords: ['黑板', '课堂', '教学', '教育', '手写', '说课', '课程'],
  },
];

export function getThemeBase(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function hexLuminance(hex) {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastText(bg) {
  return hexLuminance(bg) > 0.42 ? '#101114' : '#FFFFFF';
}

export function hexToRgba(hex, alpha = 1) {
  const h = String(hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function resolveTheme(project) {
  const themeRef = project?.theme || { id: project?.themeId || 'swiss', overrides: {} };
  const base = getThemeBase(themeRef.id);
  const ov = themeRef.overrides || {};
  const palette = { ...base.palette };
  if (ov.bg) palette.bg = ov.bg;
  if (ov.ink) palette.ink = ov.ink;
  if (ov.accent) {
    palette.accent = ov.accent;
    palette.accentInk = contrastText(ov.accent);
  }
  if (ov.surface) palette.surface = ov.surface;
  if (ov.muted) palette.muted = ov.muted;
  const fonts = { ...base.fonts };
  if (ov.fontMood === 'sans') fonts.display = FONT_STACKS.displaySans;
  if (ov.fontMood === 'serif') fonts.display = FONT_STACKS.displaySerif;
  if (ov.fontMood === 'mono') fonts.display = FONT_STACKS.mono;
  if (ov.fontMood === 'kai') fonts.display = FONT_STACKS.kai;
  let radius = `${base.radius}px`;
  if (ov.radius === 'square') radius = '0px';
  if (ov.radius === 'soft') radius = '18px';
  if (ov.radius === 'round') radius = '32px';
  const density = ov.density === 'compact' ? 'compact' : 'normal';
  return {
    ...base,
    palette,
    fonts,
    radius,
    radiusPx: parseInt(radius, 10) || 0,
    density,
    overrides: ov,
  };
}

export function themeToPrompt(theme) {
  return [
    `主题：${theme.name}（${theme.en}）— ${theme.tag}`,
    `背景 ${theme.palette.bg} / 表面 ${theme.palette.surface} / 正文 ${theme.palette.ink} / 次要 ${theme.palette.muted} / 强调 ${theme.palette.accent}（其上文字 ${theme.palette.accentInk}）/ 辅助 ${theme.palette.accent2} / 线 ${theme.palette.line}`,
    `标题字体：${theme.fonts.display}；正文字体：${theme.fonts.body}；标题字重 ${theme.displayWeight}；字距 ${theme.tracking}；圆角 ${theme.radius}`,
  ].join('\n');
}

const BASE_DESIGN_CSS = String.raw`
.phtml-stage{position:relative;width:1280px;height:720px;overflow:hidden;background:var(--bg);color:var(--ink);font-family:var(--font-body);font-size:20px;line-height:1.5;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;}
.phtml-stage *{box-sizing:border-box;}
.phtml-stage .slide{position:relative;width:1280px;height:720px;overflow:hidden;padding:64px 84px 78px;background:var(--bg);color:var(--ink);font-family:var(--font-body);display:flex;flex-direction:column;isolation:isolate;}
.phtml-stage .slide > *{position:relative;z-index:2;}
.phtml-stage .slide::before,.phtml-stage .slide::after{pointer-events:none;}

/* ---------- 主题装饰层 ---------- */
.phtml-stage[data-theme="swiss"] .slide::before{content:"";position:absolute;inset:0;z-index:0;background-image:linear-gradient(to right,var(--line) 1px,transparent 1px),linear-gradient(to bottom,var(--line) 1px,transparent 1px);background-size:80px 80px;opacity:.5;}
.phtml-stage[data-theme="swiss"] .slide::after{content:"";position:absolute;left:0;top:0;bottom:0;width:10px;background:var(--accent);z-index:1;}
.phtml-stage[data-theme="ink"] .slide::before{content:"";position:absolute;inset:0;z-index:0;background-image:radial-gradient(circle at 15% 10%,rgba(120,86,42,.13),transparent 42%),repeating-linear-gradient(0deg,rgba(40,25,10,.022) 0 1px,transparent 1px 4px);}
.phtml-stage[data-theme="ink"] .slide::after{content:"";position:absolute;left:84px;right:84px;top:40px;height:3px;border-top:1px solid var(--ink);border-bottom:1px solid var(--ink);z-index:1;opacity:.65;}
.phtml-stage[data-theme="signal"] .slide{background:radial-gradient(circle at 94% 2%,rgba(216,168,78,.2),transparent 38%),linear-gradient(155deg,#091524 0%,#0d2035 58%,#08121f 100%);}
.phtml-stage[data-theme="signal"] .slide::before{content:"";position:absolute;inset:24px;border:1px solid var(--line);z-index:0;}
.phtml-stage[data-theme="signal"] .slide::after{content:"";position:absolute;right:24px;top:24px;width:120px;height:120px;border-top:1px solid var(--accent);border-right:1px solid var(--accent);z-index:0;opacity:.75;}
.phtml-stage[data-theme="studio"] .slide{background:radial-gradient(circle at 102% -4%,rgba(234,255,58,.14),transparent 34%),#0a0a0b;}
.phtml-stage[data-theme="studio"] .slide::before{content:"";position:absolute;right:-86px;top:-86px;width:300px;height:300px;border:1px solid rgba(234,255,58,.24);border-radius:50%;z-index:0;}
.phtml-stage[data-theme="studio"] .slide::after{content:"";position:absolute;left:0;right:0;top:0;height:5px;background:linear-gradient(90deg,var(--accent) 0 15%,transparent 15%);z-index:1;}
.phtml-stage[data-theme="cobalt"] .slide::before{content:"";position:absolute;inset:0;z-index:0;background-image:linear-gradient(to right,var(--line) 1px,transparent 1px),linear-gradient(to bottom,var(--line) 1px,transparent 1px);background-size:32px 32px;opacity:.45;}
.phtml-stage[data-theme="cobalt"] .slide::after{content:"";position:absolute;right:0;top:0;width:16px;height:180px;background:var(--accent);z-index:1;}
.phtml-stage[data-theme="terminal"] .slide{background:radial-gradient(circle at 88% 10%,rgba(67,245,140,.11),transparent 36%),#06110c;}
.phtml-stage[data-theme="terminal"] .slide::before{content:"";position:absolute;inset:0;z-index:0;background:repeating-linear-gradient(0deg,rgba(67,245,140,.05) 0 1px,transparent 1px 4px);}
.phtml-stage[data-theme="terminal"] .slide::after{content:"[ POWER HTML ]";position:absolute;right:84px;top:32px;font-family:var(--font-mono);font-size:12px;letter-spacing:.13em;color:var(--accent);opacity:.55;z-index:1;}
.phtml-stage[data-theme="coral"] .slide{background:radial-gradient(620px 430px at 102% -4%,rgba(255,107,84,.24),transparent 68%),radial-gradient(420px 300px at -4% 104%,rgba(255,211,107,.1),transparent 68%),#171412;}
.phtml-stage[data-theme="chalk"] .slide{background:radial-gradient(circle at 24% 18%,rgba(255,255,255,.065),transparent 36%),radial-gradient(circle at 84% 82%,rgba(255,255,255,.04),transparent 30%),#16332b;}
.phtml-stage[data-theme="chalk"] .slide::before{content:"";position:absolute;inset:19px;border:2px solid rgba(246,240,221,.13);border-radius:16px;z-index:0;}

/* ---------- 排版 ---------- */
.ph-kicker{display:inline-flex;align-items:center;gap:10px;font-size:14px;font-weight:700;letter-spacing:var(--kicker-spacing,.18em);text-transform:uppercase;color:var(--accent);line-height:1.2;}
.ph-dot{display:inline-block;width:10px;height:10px;background:var(--accent);border-radius:1px;flex:none;}
.ph-dot.round{border-radius:50%;}
.ph-title{margin:16px 0 0;font-family:var(--font-display);font-weight:var(--display-weight);font-size:72px;line-height:1.06;letter-spacing:var(--display-tracking);color:var(--ink);text-wrap:balance;}
.ph-title.xl{font-size:94px;line-height:1.02;}
.ph-title.lg{font-size:82px;line-height:1.04;}
.ph-title.md{font-size:58px;line-height:1.1;}
.ph-title.sm{font-size:44px;line-height:1.15;}
.ph-title .em{font-style:italic;color:var(--accent);}
.ph-title .outline{color:transparent;-webkit-text-stroke:1.5px var(--ink);}
.ph-sub{margin:20px 0 0;font-size:21px;line-height:1.65;color:var(--muted);max-width:780px;}
.ph-sub.lg{font-size:24px;}
.ph-lead{font-size:24px;line-height:1.6;color:var(--ink);opacity:.92;}
.ph-body{font-size:18px;line-height:1.65;color:var(--muted);margin:0;}
.ph-small{font-size:14px;line-height:1.5;color:var(--muted);}
.ph-mono{font-family:var(--font-mono);letter-spacing:.07em;font-size:13px;text-transform:uppercase;}
.ph-accent{color:var(--accent);}
.ph-muted{color:var(--muted);}
.ph-strong{font-weight:700;color:var(--ink);}
.ph-center{text-align:center;}
.ph-right{text-align:right;}

/* ---------- 布局 ---------- */
.ph-content{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;position:relative;z-index:2;}
.ph-content.top{justify-content:flex-start;}
.ph-top{display:flex;justify-content:space-between;align-items:center;gap:24px;}
.ph-row{display:flex;gap:var(--gap,24px);align-items:stretch;}
.ph-between{display:flex;justify-content:space-between;align-items:flex-end;gap:32px;}
.ph-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap,22px);}
.ph-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap,22px);}
.ph-grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--gap-sm,18px);}
.ph-mt-8{margin-top:8px}.ph-mt-12{margin-top:12px}.ph-mt-16{margin-top:16px}.ph-mt-20{margin-top:20px}.ph-mt-24{margin-top:24px}.ph-mt-32{margin-top:32px}.ph-mt-40{margin-top:40px}.ph-mt-a{margin-top:auto}.ph-mb-16{margin-bottom:16px}
.ph-grow{flex:1;min-width:0;}
.ph-footer{position:absolute;left:84px;right:84px;bottom:26px;display:flex;justify-content:space-between;align-items:center;gap:16px;font-family:var(--font-mono);font-size:11.5px;letter-spacing:.09em;color:var(--muted);z-index:6;text-transform:uppercase;}
.ph-footer .ph-rule{flex:1;height:1px;background:var(--line);margin:0 12px;}
.ph-footer span{white-space:nowrap;}

/* ---------- 组件 ---------- */
.ph-card{--card-bg:rgba(255,255,255,.42);--card-border:1px solid var(--line);background:var(--card-bg);border:var(--card-border);border-radius:var(--radius);padding:var(--card-pad,26px);position:relative;overflow:hidden;}
.ph-card.accent{border-top:4px solid var(--accent);}
.ph-card .ph-card-num{font-family:var(--font-mono);font-size:13px;color:var(--accent);letter-spacing:.09em;line-height:1;}
.ph-card h3{font-family:var(--font-display);font-weight:var(--display-weight);font-size:27px;line-height:1.25;margin:16px 0 10px;letter-spacing:var(--display-tracking);color:var(--ink);}
.ph-card p{font-size:16px;line-height:1.65;color:var(--muted);margin:0;}
.ph-card .ph-card-foot{margin-top:18px;padding-top:14px;border-top:1px solid var(--line);font-family:var(--font-mono);font-size:11px;letter-spacing:.09em;color:var(--muted);text-transform:uppercase;}
.ph-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-size:13px;font-weight:700;line-height:1.25;white-space:nowrap;}
.ph-tag{display:inline-flex;align-items:center;padding:6px 12px;border:1px solid var(--line);border-radius:999px;color:var(--muted);font-size:13px;line-height:1.2;white-space:nowrap;}
.ph-rule{display:block;height:1px;background:var(--line);width:100%;}
.ph-rule.accent{height:3px;background:var(--accent);width:56px;}
.ph-stat b{display:block;font-family:var(--font-display);font-weight:var(--display-weight);font-size:66px;line-height:1;letter-spacing:var(--display-tracking);color:var(--ink);}
.ph-stat b .unit{font-size:28px;color:var(--accent);margin-left:4px;letter-spacing:0;}
.ph-stat span{display:block;margin-top:12px;font-size:15px;line-height:1.45;color:var(--muted);}
.ph-quote{font-family:var(--font-display);font-weight:var(--display-weight);font-size:52px;line-height:1.28;letter-spacing:var(--display-tracking);margin:0;color:var(--ink);}
.ph-quote .hl{color:var(--accent);}
.ph-attrib{display:flex;align-items:center;gap:12px;font-size:15px;color:var(--muted);margin-top:26px;}
.ph-attrib::before{content:"";width:28px;height:2px;background:var(--accent);flex:none;}
.ph-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:14px;}
.ph-list li{position:relative;padding-left:26px;font-size:18px;line-height:1.55;color:var(--ink);}
.ph-list li::before{content:"";position:absolute;left:0;top:.66em;width:10px;height:2px;background:var(--accent);}
.ph-list.muted li{color:var(--muted);}
.ph-list.lg li{font-size:21px;gap:18px;}
.ph-bars{display:flex;align-items:flex-end;gap:20px;height:290px;padding-top:18px;}
.ph-bar{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:9px;height:100%;min-width:0;}
.ph-bar i{display:block;width:100%;max-width:62px;background:var(--accent);border-radius:3px 3px 0 0;min-height:8px;transform-origin:bottom;box-shadow:0 0 0 1px rgba(0,0,0,.02);}
.ph-bar:nth-child(even) i{background:var(--ink);opacity:.82;}
.ph-bar span{font-family:var(--font-mono);font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}
.ph-bar b{font-family:var(--font-display);font-size:16px;color:var(--ink);line-height:1;}
.ph-table{width:100%;border-collapse:collapse;font-size:16.5px;}
.ph-table th{font-family:var(--font-mono);font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;text-align:left;color:var(--accent);padding:11px 14px;border-bottom:2px solid var(--ink);font-weight:700;white-space:nowrap;}
.ph-table td{padding:15px 14px;border-bottom:1px solid var(--line);color:var(--ink);vertical-align:top;line-height:1.45;}
.ph-table tr:last-child td{border-bottom:none;}
.ph-table td:first-child{font-weight:700;}
.ph-table td.muted{color:var(--muted);}
.ph-step-index{font-family:var(--font-display);font-weight:var(--display-weight);font-size:56px;line-height:1;letter-spacing:var(--display-tracking);color:var(--accent);}
.ph-visual{position:relative;border-radius:var(--radius);overflow:hidden;background:var(--ink);color:var(--bg);isolation:isolate;min-height:300px;}
.ph-visual img,.ph-bleed-img{width:100%;height:100%;object-fit:cover;display:block;}
.ph-visual .ph-art-index{position:absolute;right:-6px;bottom:-34px;font-family:var(--font-display);font-weight:900;font-size:220px;line-height:1;letter-spacing:-.08em;color:transparent;-webkit-text-stroke:2px var(--bg);opacity:.5;}
.ph-art-orbit{position:absolute;width:210px;height:210px;border:1px solid var(--bg);border-radius:50%;opacity:.35;}
.ph-art-block{position:absolute;width:112px;height:112px;background:var(--accent);border-radius:calc(var(--radius) * .45);}
.ph-art-lines{position:absolute;display:flex;flex-direction:column;gap:8px;}
.ph-art-lines i{display:block;height:2px;background:var(--bg);opacity:.35;}
.ph-cover-art{position:relative;height:100%;min-height:420px;border-radius:var(--radius);overflow:hidden;background:var(--ink);color:var(--bg);isolation:isolate;}
.ph-cover-art .ph-art-index{position:absolute;right:-8px;bottom:-40px;font-family:var(--font-display);font-weight:900;font-size:236px;line-height:1;letter-spacing:-.08em;color:transparent;-webkit-text-stroke:2px var(--bg);opacity:.55;z-index:1;}
.ph-cover-art .ph-art-orbit{width:250px;height:250px;left:-70px;top:-70px;}
.ph-cover-art .ph-art-block{width:130px;height:130px;left:46px;top:52px;z-index:2;box-shadow:0 22px 50px rgba(0,0,0,.22);}
.ph-cover-art .ph-art-label{position:absolute;left:46px;bottom:44px;z-index:3;font-family:var(--font-mono);font-size:12px;letter-spacing:.16em;text-transform:uppercase;opacity:.72;line-height:1.7;}
.ph-cover-art .ph-art-lines{right:42px;top:52px;width:120px;z-index:2;}

/* ---------- 主题化组件覆盖 ---------- */
.phtml-stage[data-theme="swiss"] .ph-card{--card-bg:rgba(255,255,255,.52);border-top:4px solid var(--ink);border-left:0;border-right:0;border-bottom:0;border-radius:0;}
.phtml-stage[data-theme="swiss"] .ph-card.accent{border-top-color:var(--accent);}
.phtml-stage[data-theme="ink"] .ph-card{--card-bg:rgba(255,250,240,.38);box-shadow:4px 4px 0 rgba(29,26,22,.09);border-radius:0;}
.phtml-stage[data-theme="signal"] .ph-card{--card-bg:rgba(17,36,58,.72);border-top:3px solid var(--accent);border-radius:0;}
.phtml-stage[data-theme="studio"] .ph-card{--card-bg:#141416;border-color:rgba(255,255,255,.11);}
.phtml-stage[data-theme="studio"] .ph-card.accent{box-shadow:inset 0 3px 0 var(--accent);border-top:1px solid rgba(255,255,255,.11);}
.phtml-stage[data-theme="cobalt"] .ph-card{--card-bg:rgba(255,255,255,.56);border:1px solid var(--ink);box-shadow:6px 6px 0 rgba(31,73,214,.14);border-radius:0;}
.phtml-stage[data-theme="terminal"] .ph-card{--card-bg:rgba(12,30,21,.78);border:1px dashed rgba(67,245,140,.42);}
.phtml-stage[data-theme="terminal"] .ph-card-num::before{content:"[";}
.phtml-stage[data-theme="terminal"] .ph-card-num::after{content:"]";}
.phtml-stage[data-theme="coral"] .ph-card{--card-bg:#231e1a;border:1px solid rgba(247,238,223,.12);padding:28px;}
.phtml-stage[data-theme="coral"] .ph-pill{background:var(--accent);}
.phtml-stage[data-theme="chalk"] .ph-card{--card-bg:rgba(255,255,255,.055);border:1.5px solid rgba(246,240,221,.2);box-shadow:2px 3px 0 rgba(0,0,0,.16);}
.phtml-stage[data-theme="swiss"] .ph-title{text-transform:uppercase;}
.phtml-stage[data-theme="ink"] .ph-title{font-style:normal;}
.phtml-stage[data-theme="cobalt"] .ph-title .em{font-style:italic;}
.phtml-stage[data-theme="studio"] .ph-cover-art{background:var(--accent);color:#0a0a0b;}
.phtml-stage[data-theme="studio"] .ph-cover-art .ph-art-index{-webkit-text-stroke-color:#0a0a0b;}
.phtml-stage[data-theme="studio"] .ph-cover-art .ph-art-block{background:#0a0a0b;}
.phtml-stage[data-theme="studio"] .ph-art-lines i{background:#0a0a0b;}
.phtml-stage[data-theme="studio"] .ph-cover-art .ph-art-orbit{border-color:#0a0a0b;}
.phtml-stage[data-theme="swiss"] .ph-cover-art{background:var(--accent);color:#fff;}
.phtml-stage[data-theme="swiss"] .ph-cover-art .ph-art-index{-webkit-text-stroke-color:#fff;}
.phtml-stage[data-theme="swiss"] .ph-cover-art .ph-art-block{background:var(--ink);}
.phtml-stage[data-theme="swiss"] .ph-cover-art .ph-art-orbit{border-color:#fff;}
.phtml-stage[data-theme="ink"] .ph-cover-art{background:var(--surface);color:var(--ink);border:1px solid var(--line);box-shadow:8px 8px 0 rgba(29,26,22,.1);}
.phtml-stage[data-theme="ink"] .ph-cover-art .ph-art-index{-webkit-text-stroke-color:var(--ink);}
.phtml-stage[data-theme="ink"] .ph-cover-art .ph-art-lines i{background:var(--ink);}
.phtml-stage[data-theme="ink"] .ph-cover-art .ph-art-orbit{border-color:var(--ink);}
.phtml-stage[data-theme="coral"] .ph-cover-art{background:var(--accent);color:var(--accent-ink);}
.phtml-stage[data-theme="coral"] .ph-cover-art .ph-art-index{-webkit-text-stroke-color:var(--accent-ink);}
.phtml-stage[data-theme="coral"] .ph-cover-art .ph-art-block{background:var(--bg);}
.phtml-stage[data-theme="coral"] .ph-cover-art .ph-art-lines i{background:var(--accent-ink);}
.phtml-stage[data-theme="coral"] .ph-cover-art .ph-art-orbit{border-color:var(--accent-ink);}
.phtml-stage[data-theme="terminal"] .ph-cover-art{background:#0c1e15;color:var(--accent);border:1px solid rgba(67,245,140,.35);}
.phtml-stage[data-theme="terminal"] .ph-cover-art .ph-art-index{-webkit-text-stroke-color:var(--accent);}
.phtml-stage[data-theme="terminal"] .ph-cover-art .ph-art-block{background:var(--accent);border-radius:0;}
.phtml-stage[data-theme="cobalt"] .ph-cover-art{background:var(--accent);color:#fff;}
.phtml-stage[data-theme="cobalt"] .ph-cover-art .ph-art-index{-webkit-text-stroke-color:#fff;}
.phtml-stage[data-theme="cobalt"] .ph-cover-art .ph-art-block{background:var(--bg);}
.phtml-stage[data-theme="chalk"] .ph-cover-art{background:#1d4439;color:var(--ink);border:2px solid rgba(246,240,221,.2);}
.phtml-stage[data-theme="chalk"] .ph-cover-art .ph-art-index{-webkit-text-stroke-color:var(--ink);}
.phtml-stage[data-theme="chalk"] .ph-cover-art .ph-art-lines i{background:var(--ink);}
.phtml-stage[data-theme="chalk"] .ph-cover-art .ph-art-orbit{border-color:var(--ink);}
.phtml-stage[data-theme="chalk"] .ph-cover-art .ph-art-block{background:var(--accent);}

/* 紧凑模式 */
.phtml-stage[data-density="compact"]{--gap:16px;--gap-sm:14px;--card-pad:20px;}
.phtml-stage[data-density="compact"] .slide{padding:54px 76px 68px;}
.phtml-stage[data-density="compact"] .ph-footer{left:76px;right:76px;bottom:22px;}
.phtml-stage[data-density="compact"] .ph-title.xl{font-size:82px;}
.phtml-stage[data-density="compact"] .ph-title.lg{font-size:72px;}
.phtml-stage[data-density="compact"] .ph-title.md{font-size:52px;}
.phtml-stage[data-density="compact"] .ph-title.sm{font-size:40px;}
.phtml-stage[data-density="compact"] .ph-card h3{font-size:24px;margin-top:12px;}
.phtml-stage[data-density="compact"] .ph-quote{font-size:46px;}
.phtml-stage[data-density="compact"] .ph-stat b{font-size:58px;}
`;

// 导入页面使用的「原貌隔离」基础样式：保留 .ph-* 组件类（方便导入后继续插入/编辑元素），
// 但去掉主题装饰层；导入页自己的 CSS 通过更高优先级选择器还原原网页的 .slide 样式。
const RAW_DESIGN_CSS = String.raw`
.phtml-stage{position:relative;width:1280px;height:720px;overflow:hidden;background:var(--bg);color:var(--ink);font-family:var(--font-body);font-size:20px;line-height:1.5;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;}
.phtml-stage .slide{position:relative;width:1280px;height:720px;overflow:hidden;padding:64px 84px 78px;background:var(--bg);color:var(--ink);font-family:var(--font-body);font-size:20px;line-height:1.5;display:flex;flex-direction:column;isolation:isolate;}
.phtml-stage .slide *{box-sizing:border-box;}
.phtml-stage .slide > *{position:relative;z-index:2;}
.phtml-stage .phtml-import-root{position:relative;width:1280px;height:720px;overflow:hidden;}
${BASE_DESIGN_CSS.slice(BASE_DESIGN_CSS.indexOf('/* ---------- 排版 ---------- */'))}
`;

export function buildThemeCss(theme, options = {}) {
  const p = theme.palette;
  const vars = [
    `--bg:${p.bg}`, `--surface:${p.surface}`, `--ink:${p.ink}`, `--muted:${p.muted}`,
    `--accent:${p.accent}`, `--accent-ink:${p.accentInk}`, `--accent2:${p.accent2}`, `--line:${p.line}`,
    `--font-display:${theme.fonts.display}`, `--font-body:${theme.fonts.body}`, `--font-mono:${theme.fonts.mono}`,
    `--display-weight:${theme.displayWeight}`, `--display-tracking:${theme.tracking}`,
    `--radius:${theme.radius}`, `--kicker-spacing:${theme.id === 'ink' ? '.24em' : '.18em'}`,
    `--gap:24px`, `--gap-sm:18px`, `--card-pad:26px`,
  ].join(';');
  const base = options.raw ? RAW_DESIGN_CSS : BASE_DESIGN_CSS;
  return `.phtml-stage{${vars};}\n${base}`;
}

export const DESIGN_CLASSES_HINT = `可用设计系统类（无需重复定义，已随主题注入）：
- 根容器：<div class="slide">…</div>（务必使用；1280×720，内边距 64/84px，底部留 78px）
- 排版：.ph-kicker(.ph-dot) .ph-title(.xl/.lg/.md/.sm, 可含 <span class="em">) .ph-sub(.lg) .ph-lead .ph-body .ph-small .ph-mono .ph-accent .ph-center
- 布局：.ph-content(.top) .ph-top .ph-row .ph-between .ph-grid-2 .ph-grid-3 .ph-grid-4 .ph-grow .ph-mt-{8,12,16,20,24,32,40,a}
- 组件：.ph-card(.accent) 内含 .ph-card-num > h3 > p；.ph-pill .ph-tag .ph-rule(.accent) .ph-stat>b+span .ph-quote(.hl) .ph-attrib .ph-list(.muted/.lg) .ph-bars>.ph-bar>i+b+span .ph-table .ph-step-index .ph-visual/.ph-cover-art
- 页脚：<div class="ph-footer" data-pid="foot"><span>品牌</span><span class="ph-rule"></span><span>03 / 10</span></div>（使用 position:absolute，不用再包在 flex 内容里）
- 动画目标：关键元素加稳定 data-pid="…"（如 data-pid="s3-title"），不要给内部 span 加 id。`;
