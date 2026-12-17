import engineSource from './engine.js?raw';
import { resolveTheme, buildThemeCss } from './themes.js';
import { EXPORT_RUNTIME_CSS, EXPORT_RUNTIME_JS } from './exportRuntime.js';
import { escapeHtml, slugifyName } from './utils.js';

/** 把编辑器同一套动画引擎内联进导出文件：动画与编辑器完全一致、零依赖、可复现 */
function inlineEngine() {
  let src = String(engineSource || '');
  src = src.replace(/^import[^\n]*\r?\n/m, '');
  src = src.replace(/^export\s+/gm, '');
  return src;
}

const HELP_ROWS = [
  ['下一页 / 播放下一组动画', '→ · 空格 · Enter'],
  ['上一页', '← · PageUp'],
  ['上一页 / 下一页（点击）', '点击画面 / 左右滑动'],
  ['总览缩略图', 'O'],
  ['演讲备注', 'N'],
  ['激光笔', 'P / L'],
  ['黑屏 / 静场', 'B / .'],
  ['全屏', 'F'],
  ['重播本页动画', 'R'],
  ['立即显示本页全部内容', 'S'],
  ['跳转到第 N 页', '1 – 9'],
  ['退出总览 / 退出全屏', 'Esc'],
];

export function standaloneFileName(project) {
  const base = slugifyName(project?.name || 'power-html') || 'power-html';
  return `${base}.html`;
}

export function buildStandaloneHtml({ project, includeNotes = true, startIndex = 0 }) {
  const theme = resolveTheme(project);
  const themeCss = buildThemeCss(theme);
  const hasRawSlides = (project.slides || []).some((s) => s.raw);
  const rawThemeCss = hasRawSlides ? buildThemeCss(theme, { raw: true }) : '';
  const slides = (project.slides || []).map((s) => ({
    id: s.id,
    title: s.title || '未命名',
    html: s.html || '',
    raw: Boolean(s.raw),
    notes: includeNotes ? (s.notes || '') : '',
    animations: Array.isArray(s.animations) ? s.animations : [],
    transition: s.transition || { type: 'fade', duration: 450 },
  }));
  const data = {
    title: project.name || 'Power HTML 演示',
    themeId: theme.id,
    density: theme.density,
    accent: theme.palette.accent,
    themeCss,
    rawThemeCss,
    includeNotes: Boolean(includeNotes),
    startIndex: Math.max(0, Number(startIndex) || 0),
    slides,
  };
  const json = JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const title = escapeHtml(project.name || 'Power HTML 演示');
  const helpRows = HELP_ROWS.map(([label, keys]) => `<div class="help-row"><span>${escapeHtml(label)}</span><kbd>${escapeHtml(keys)}</kbd></div>`).join('');
  const exportedAt = new Date().toLocaleDateString('zh-CN');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta name="generator" content="Power HTML 1.0">
<title>${title}</title>
<style>${EXPORT_RUNTIME_CSS}</style>
</head>
<body>
<div id="view">
  <div id="fit"></div>
  <div id="click-catcher"></div>
</div>
<div id="progress"><i></i></div>
<div id="hud"></div>
<div id="notes"><h4>演讲备注 · SPEAKER NOTES</h4><p id="notes-body"></p></div>
<div id="overview"><h3>总览 · OVERVIEW <b>— ${slides.length} 页</b></h3><div id="ov-grid"></div></div>
<div id="laser"></div>
<div id="blackout"><span>按 B 或点击恢复</span></div>
<div id="help">
  <div id="help-card">
    <h3>演示快捷键</h3>
    <p class="sub">${title} · 共 ${slides.length} 页</p>
    <div id="help-grid">${helpRows}</div>
    <p class="tip">这是由 Power HTML v1.0 导出的独立演示文件：样式、动画、转场与演示运行时都已内联，不依赖网络、服务器或任何外部文件。把这一个 HTML 发给任何人，双击即可全屏演示。</p>
  </div>
</div>
<div id="boot"><div class="dot"></div><span>Power HTML · ${escapeHtml(exportedAt)}</span></div>
<script type="application/json" id="phtml-data">${json}</script>
<script>
/* ================= Power HTML Animation Engine (inlined) ================= */
${inlineEngine()}
/* ================= Power HTML Present Runtime ================= */
${EXPORT_RUNTIME_JS}
</script>
</body>
</html>
`;
}

export function openHtmlPreview(html) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    URL.revokeObjectURL(url);
    return false;
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}