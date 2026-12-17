/**
 * Power HTML · 原文件解析器（文稿 / 论文 / 文章 / PPT / PDF）
 * 纯 Node 实现：
 *  - .docx / .pptx：内置轻量 ZIP 读取 + OOXML 解析（无外部依赖）
 *  - .pdf：pdfjs-dist（legacy build，按文本行 + 字号还原标题/段落）
 *  - .md / .markdown / .txt / .html：Markdown / 纯文本 / HTML 结构解析
 * 输出统一的 { fileName, kind, title, blocks, slides?, text, meta }
 */
import zlib from 'node:zlib';
import path from 'node:path';

const MAX_TEXT_CHARS = 240000;
const MAX_BLOCKS = 1200;

// ============================================================
//  通用工具
// ============================================================
function decodeEntities(s = '') {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(parseInt(n, 10)); } catch { return ''; } })
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function xmlRunsText(xml = '') {
  return decodeEntities(xml
    .replace(/<w:tab\b[^>]*\/>/g, ' ')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<w:cr\b[^>]*\/>/g, '\n')
    .replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, '$1')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
}
function normalizeText(s = '') {
  return String(s).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function stripInlineMd(s = '') {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\\([\\`*_{}\[\]()#+\-.!])/g, '$1')
    .trim();
}
function stripHtmlToText(html = '') {
  return decodeEntities(String(html)
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]{2,}/g, ' ').trim();
}
function cleanTitle(t = '') {
  return String(t).replace(/\s+/g, ' ').replace(/^[#\s]+/, '').trim();
}
function baseName(fileName = 'document') {
  return path.basename(String(fileName)).replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[_-]+/g, ' ').trim() || '未命名文稿';
}
function isHeadingLine(raw) {
  const t = String(raw || '').trim();
  if (!t || t.length < 2 || t.length > 54) return 0;
  if (/[。！？；!?;，,]$/.test(t)) return 0;
  if (/^第[一二三四五六七八九十百千0-9]+[章节部分篇讲单元课]/ .test(t)) return 1;
  if (/^[一二三四五六七八九十]{1,3}[、.．]\s*\S/.test(t)) return (t.length <= 30 ? 2 : 0);
  if (/^（[一二三四五六七八九十]{1,3}）\s*\S/.test(t)) return 2;
  if (/^\d{1,2}(\.\d{1,2}){1,3}\s*\S/.test(t) && t.length <= 42) return 2;
  if (/^\d{1,2}[、.．]\s*[^\d\s].{0,30}$/.test(t)) return 2;
  if (/^(摘要|关键词|引言|绪论|结论|结语|参考文献|致谢|附录|abstract|introduction|conclusion|references|methodology|results|discussion|background|related work)\s*[:：]?$/i.test(t)) return 1;
  return 0;
}
function nextLevelHint(t = '') {
  if (/^第[一二三四五六七八九十百千0-9]+[章节部分篇讲]/.test(t)) return 1;
  if (/^（[一二三四五六七八九十]+）/.test(t)) return 2;
  if (/^\d{1,2}\.\d{1,2}/.test(t)) return 2;
  if (/^(摘要|引言|绪论|结论|结语|参考文献|致谢|附录|abstract|introduction|conclusion|references)/i.test(t)) return 1;
  return 1;
}

// ============================================================
//  轻量 ZIP 读取（支持 store / deflate，DOCX & PPTX 用）
// ============================================================
function readZip(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  let eocd = -1;
  const scanStart = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= scanStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error('不是有效的 Office 文件（ZIP 结构缺失）');
  const total = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < total; i++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const uncompSize = buf.readUInt32LE(off + 24);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.subarray(off + 46, off + 46 + nameLen).toString('utf8').replace(/\\/g, '/');
    off += 46 + nameLen + extraLen + commentLen;
    if (localOff + 30 > buf.length || buf.readUInt32LE(localOff) !== 0x04034b50) continue;
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    if (compSize > 60 * 1024 * 1024) continue; // 防止异常大条目
    entries.set(name, {
      name, method, compSize, uncompSize,
      read() {
        if (method === 0) return Buffer.from(raw);
        if (method === 8) {
          try { return zlib.inflateRawSync(raw); } catch { return Buffer.alloc(0); }
        }
        return Buffer.alloc(0);
      },
      text() { return this.read().toString('utf8'); },
    });
  }
  return entries;
}

// ============================================================
//  DOCX
// ============================================================
function docxTableRows(tblXml) {
  const rows = [];
  for (const rm of tblXml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
    const cells = [];
    for (const cm of rm[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)) {
      const paras = [...cm[1].matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map((m) => xmlRunsText(m[1])).filter(Boolean);
      cells.push(paras.join(' ').replace(/\s+/g, ' ').trim());
    }
    if (cells.some(Boolean)) rows.push(cells);
  }
  return rows;
}

function parseDocx(buffer, fileName) {
  const zip = readZip(buffer);
  const docEntry = zip.get('word/document.xml');
  if (!docEntry) throw new Error('未能读取 DOCX 正文（word/document.xml 缺失），请确认文件未损坏');
  const xml = docEntry.text();
  const core = zip.get('docProps/core.xml')?.text() || '';
  const coreTitle = decodeEntities(core.match(/<dc:title>([\s\S]*?)<\/dc:title>/)?.[1] || '').trim();

  const blocks = [];
  const tables = [];
  let body = xml;
  const bodyMatch = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/);
  if (bodyMatch) body = bodyMatch[1];

  // 先把表格替换成占位段落，保留顺序
  const withoutTables = body.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, (tbl) => {
    const rows = docxTableRows(tbl);
    if (rows.length >= 2) {
      const idx = tables.push(rows) - 1;
      return `<w:p><w:r><w:t>__PH_TABLE_${idx}__</w:t></w:r></w:p>`;
    }
    return '';
  });

  const paraRe = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let m;
  while ((m = paraRe.exec(withoutTables))) {
    const inner = m[1];
    const text = xmlRunsText(inner).replace(/\s+/g, ' ').trim();
    const tMatch = text.match(/^__PH_TABLE_(\d+)__$/);
    if (tMatch) {
      blocks.push({ type: 'table', rows: tables[Number(tMatch[1])] });
      continue;
    }
    if (!text) continue;
    const style = (inner.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/) || [])[1] || '';
    const outline = inner.match(/<w:outlineLvl\b[^>]*w:val="(\d)"/);
    const isList = /<w:numPr\b/.test(inner);
    let headingLevel = 0;
    const hm = style.match(/(?:heading|标题)\s*([1-6])/i);
    if (hm) headingLevel = Number(hm[1]);
    else if (style === 'Title' || style === '标题') headingLevel = 0;
    else if (outline) headingLevel = Math.min(6, Number(outline[1]) + 1);
    if (!headingLevel) {
      const h = isHeadingLine(text);
      if (h) headingLevel = h;
    }
    if (headingLevel) blocks.push({ type: 'heading', level: headingLevel, text });
    else if (isList) blocks.push({ type: 'bullet', text: text.replace(/^[\-•·]\s*/, '') });
    else blocks.push({ type: 'paragraph', text });
  }

  const firstH1 = blocks.find((b) => b.type === 'heading' && b.level === 1 && b.text.length <= 60);
  const title = cleanTitle(coreTitle) || (firstH1 ? firstH1.text : '') || baseName(fileName);
  return { kind: 'docx', title, blocks };
}

// ============================================================
//  PPTX
// ============================================================
function pptxRels(zip, slidePath) {
  const relPath = slidePath.replace(/([^/]+)$/, '_rels/$1.rels');
  const relXml = zip.get(relPath)?.text() || '';
  const map = {};
  for (const m of relXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const tag = m[0];
    const id = (tag.match(/\bId="([^"]+)"/) || [])[1];
    const target = (tag.match(/\bTarget="([^"]+)"/) || [])[1];
    if (id && target) map[id] = target;
  }
  return map;
}
function pptxShapeText(spprXml = '') {
  const paras = [];
  for (const pm of spprXml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
    const inner = pm[1];
    const text = decodeEntities([...inner.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map((m) => m[1]).join('')).replace(/\s+/g, ' ').trim();
    if (text) paras.push(text);
  }
  return paras;
}
function pptxTableRows(xml = '') {
  const tables = [];
  for (const tm of xml.matchAll(/<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/g)) {
    const rows = [];
    for (const rm of tm[1].matchAll(/<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/g)) {
      const cells = [];
      for (const cm of rm[1].matchAll(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g)) {
        const paras = pptxShapeText(cm[1]);
        cells.push(paras.join(' ').trim());
      }
      if (cells.some(Boolean)) rows.push(cells);
    }
    if (rows.length >= 2) tables.push(rows);
  }
  return tables;
}

function parsePptx(buffer, fileName) {
  const zip = readZip(buffer);
  const slideEntries = [...zip.keys()]
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => Number(a.match(/slide(\d+)\.xml/)[1]) - Number(b.match(/slide(\d+)\.xml/)[1]));
  if (!slideEntries.length) throw new Error('未能读取 PPTX 幻灯片（未找到 ppt/slides）');
  const core = zip.get('docProps/core.xml')?.text() || '';
  const coreTitle = decodeEntities(core.match(/<dc:title>([\s\S]*?)<\/dc:title>/)?.[1] || '').trim();

  const slides = [];
  for (let i = 0; i < slideEntries.length; i++) {
    const slidePath = slideEntries[i];
    const xml = zip.get(slidePath).text();
    const titleParts = [];
    const lines = [];
    const tables = [];
    // 逐形状提取，识别标题占位符
    for (const sm of xml.matchAll(/<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g)) {
      const sp = sm[1];
      const ph = sp.match(/<p:ph\b([^>]*)\/?>/);
      const phAttrs = ph ? ph[1] : '';
      const phType = (phAttrs.match(/\btype="([^"]+)"/) || [])[1] || (ph ? 'body' : '');
      const paras = pptxShapeText(sp);
      if (!paras.length) continue;
      if (phType === 'title' || phType === 'ctrTitle') titleParts.push(...paras);
      else if (phType === 'subTitle') lines.push(...paras);
      else if (phType === 'dt' || phType === 'ftr' || phType === 'sldNum') continue;
      else lines.push(...paras);
    }
    for (const gf of xml.matchAll(/<p:graphicFrame\b[^>]*>([\s\S]*?)<\/p:graphicFrame>/g)) {
      tables.push(...pptxTableRows(gf[1]));
    }
    // 有些文件标题不放在占位符里，兜底用第一行短文本
    let title = titleParts.join(' ').replace(/\s+/g, ' ').trim();
    if (!title && lines.length && lines[0].length <= 42 && !/[。！？.!?]$/.test(lines[0])) title = lines.shift();
    if (!title && lines.length) title = lines[0].slice(0, 28);

    // 备注：通过 rels 找 notesSlide
    let notes = '';
    const rels = pptxRels(zip, slidePath);
    for (const target of Object.values(rels)) {
      if (!/notesSlide\d+\.xml$/.test(target)) continue;
      const notePath = path.posix.normalize(path.posix.join(path.posix.dirname(slidePath), target));
      const noteXml = zip.get(notePath)?.text() || '';
      const noteParts = [];
      for (const sm of noteXml.matchAll(/<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g)) {
        const phType = (sm[1].match(/<p:ph\b[^>]*type="([^"]+)"/) || [])[1] || '';
        if (phType === 'sldNum' || phType === 'sldImg' || phType === 'dt') continue;
        noteParts.push(...pptxShapeText(sm[1]));
      }
      notes = noteParts.join('\n').trim();
      if (notes) break;
    }

    const bullets = [...new Set(lines.map((l) => l.replace(/^[•·▪◦\-–—]\s*/, '').trim()).filter(Boolean))];
    slides.push({
      index: i + 1,
      title: title || `第 ${i + 1} 页`,
      titleFromPlaceholder: titleParts.length > 0,
      bullets,
      paragraphs: bullets,
      tables,
      notes,
    });
  }

  const blocks = [];
  for (const s of slides) {
    blocks.push({ type: 'heading', level: 1, text: s.title });
    for (const b of s.bullets) blocks.push({ type: 'bullet', text: b });
    for (const tbl of s.tables) blocks.push({ type: 'table', rows: tbl });
  }
  const title = cleanTitle(coreTitle) || slides[0]?.title || baseName(fileName);
  return { kind: 'pptx', title, blocks, slides };
}

// ============================================================
//  PDF (pdfjs-dist)
// ============================================================
async function parsePdf(buffer, fileName) {
  let pdfjs;
  try {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch (e) {
    throw new Error('PDF 解析组件不可用：' + (e?.message || e));
  }
  let pdf;
  try {
    const task = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      isEvalSupported: false,
      useWorkerFetch: false,
      verbosity: 0,
    });
    pdf = await task.promise;
  } catch (e) {
    throw new Error('PDF 打开失败（文件可能已加密或损坏）：' + (e?.message || e));
  }

  const pages = [];
  const pageCount = Math.min(pdf.numPages, 160);
  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const items = [];
    for (const it of tc.items) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue;
      const tr = it.transform || [1, 0, 0, 1, 0, 0];
      items.push({ str: it.str, x: tr[4], y: tr[5], h: Math.abs(tr[3]) || it.height || 10, w: it.width || 0 });
    }
    // 按 y 聚类成行
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const it of items) {
      const tol = Math.max(1.6, it.h * 0.35);
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - it.y) <= tol) {
        last.items.push(it);
        last.y = (last.y + it.y) / 2;
        last.h = Math.max(last.h, it.h);
      } else {
        lines.push({ y: it.y, h: it.h, items: [it] });
      }
    }
    const pageLines = lines.map((ln) => {
      ln.items.sort((a, b) => a.x - b.x);
      let text = '';
      let prev = null;
      for (const it of ln.items) {
        const gap = prev ? it.x - (prev.x + prev.w) : 0;
        const needSpace = prev && gap > Math.max(1.2, ln.h * 0.28) && !/[\u4e00-\u9fff]/.test(prev.str.slice(-1)) && !/[\u4e00-\u9fff]/.test(it.str.charAt(0));
        text += (needSpace ? ' ' : '') + it.str;
        prev = it;
      }
      return { text: text.replace(/\s+/g, ' ').trim(), h: Math.round(ln.h * 10) / 10, y: ln.y };
    }).filter((ln) => ln.text);
    pages.push({ page: p, height: page.getViewport({ scale: 1 }).height, lines: pageLines });
    page.cleanup?.();
  }
  const metaInfo = await (async () => {
    try {
      const md = await pdf.getMetadata?.();
      return md?.info || {};
    } catch { return {}; }
  })();
  try { await pdf.destroy(); } catch { /* ignore */ }

  const allLines = pages.flatMap((pg) => pg.lines.map((l) => ({ ...l, page: pg.page, pageHeight: pg.height })));
  const heights = allLines.map((l) => l.h).filter((n) => n > 0).sort((a, b) => a - b);
  const medianH = heights.length ? heights[Math.floor(heights.length / 2)] : 10;
  // 去除页码与重复页眉页脚
  const edgeCounts = new Map();
  for (const pg of pages) {
    for (const ln of pg.lines) {
      const rel = ln.y / (pg.height || 842);
      if (rel > 0.92 || rel < 0.075) {
        const key = ln.text.slice(0, 50);
        if (!/^\d+$/.test(key)) edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
      }
    }
  }
  const blocks = [];
  let para = [];
  let titleCandidate = '';
  const flush = () => {
    const text = para.join(' ').replace(/\s+/g, ' ').trim();
    para = [];
    if (!text) return;
    if (isHeadingLine(text) && text.length <= 48) {
      blocks.push({ type: 'heading', level: nextLevelHint(text), text });
    } else {
      blocks.push({ type: 'paragraph', text });
    }
  };

  for (const ln of allLines) {
    const t = ln.text;
    if (!t) continue;
    if (/^(\d{1,3}|第\s*\d+\s*页(\s*\/\s*共\s*\d+\s*页)?)$/.test(t)) continue;
    const rel = ln.y / (ln.pageHeight || 842);
    if ((rel > 0.92 || rel < 0.075) && (edgeCounts.get(t.slice(0, 50)) || 0) >= Math.min(3, Math.max(2, Math.floor(pageCount / 3)))) continue;

    const isBig = ln.h >= medianH * 1.24 && t.length <= 64;
    if (isBig) {
      flush();
      const level = ln.h >= medianH * 1.6 ? 1 : (isHeadingLine(t) ? nextLevelHint(t) : 2);
      blocks.push({ type: 'heading', level, text: t });
      if (level === 1 && !titleCandidate && ln.page <= 2) titleCandidate = t;
      continue;
    }
    if (/^[•·▪◦●\-–—]\s+/.test(t) || /^[（(]?\d{1,2}[)）.、]\s*\S/.test(t) && t.length < 90) {
      flush();
      const bulletText = t.replace(/^[•·▪◦●\-–—]\s+/, '');
      if (isHeadingLine(bulletText)) blocks.push({ type: 'heading', level: nextLevelHint(bulletText), text: bulletText });
      else blocks.push({ type: 'bullet', text: bulletText });
      continue;
    }
    const h = isHeadingLine(t) && t.length <= 44;
    if (h) {
      flush();
      blocks.push({ type: 'heading', level: h, text: t });
      if (h === 1 && !titleCandidate && ln.page <= 2) titleCandidate = t;
      continue;
    }
    // 段落续行：上一行以句读或本行较短则继续拼接；行首缩进无法判断，保守拼接所有连续行
    para.push(t);
    if (/[。！？.!?：:；;]$/.test(t) && para.join('').length > 260) flush();
  }
  flush();

  const pdfTitle = cleanTitle(metaInfo?.Title || '');
  const firstH = blocks.find((b) => b.type === 'heading');
  const title = pdfTitle && pdfTitle.toLowerCase() !== 'untitled' ? pdfTitle : (titleCandidate || firstH?.text || '') || baseName(fileName);
  return { kind: 'pdf', title: title.slice(0, 120), blocks, pageCount: pdf.numPages };
}

// ============================================================
//  Markdown
// ============================================================
function parseMarkdown(text, fileName) {
  const lines = normalizeText(text).split('\n');
  const blocks = [];
  let i = 0;
  let frontTitle = '';
  if (lines[0]?.trim() === '---') {
    let j = 1;
    while (j < Math.min(lines.length, 60) && lines[j].trim() !== '---') {
      const m = lines[j].match(/^(title|标题)\s*:\s*(.+)$/i);
      if (m) frontTitle = m[2].replace(/^["']|["']$/g, '').trim();
      j++;
    }
    if (j < lines.length && lines[j].trim() === '---') i = j + 1;
  }
  let para = [];
  const flush = () => {
    const t = stripInlineMd(para.join(' ').replace(/\s+/g, ' ').trim());
    para = [];
    if (t) blocks.push({ type: 'paragraph', text: t });
  };
  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) { flush(); i++; continue; }
    if (/^```/.test(line)) {
      flush(); i++;
      const code = [];
      while (i < lines.length && !/^```/.test(lines[i].trim())) { code.push(lines[i]); i++; }
      i++;
      if (code.length) blocks.push({ type: 'code', text: code.join('\n').slice(0, 4000) });
      continue;
    }
    const hm = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (hm) { flush(); blocks.push({ type: 'heading', level: hm[1].length, text: stripInlineMd(hm[2]) }); i++; continue; }
    if (/^([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) { flush(); i++; continue; }
    // 表格
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
      flush();
      const splitRow = (s) => s.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => stripInlineMd(c.trim()));
      const header = splitRow(line);
      i += 2;
      const rows = [header];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(splitRow(lines[i])); i++; }
      blocks.push({ type: 'table', rows: rows.slice(0, 30) });
      continue;
    }
    const qm = line.match(/^>\s?(.*)$/);
    if (qm) { flush(); blocks.push({ type: 'quote', text: stripInlineMd(qm[1]) }); i++; continue; }
    const bm = line.match(/^[-*+•]\s+(.+)$/);
    if (bm) { flush(); blocks.push({ type: 'bullet', text: stripInlineMd(bm[1]) }); i++; continue; }
    const nm = line.match(/^(\d+)[.)、]\s+(.+)$/);
    if (nm) { flush(); blocks.push({ type: 'numbered', text: stripInlineMd(nm[2]) }); i++; continue; }
    para.push(line);
    i++;
  }
  flush();
  const firstH1 = blocks.find((b) => b.type === 'heading' && b.level === 1);
  return { kind: 'markdown', title: frontTitle || firstH1?.text || baseName(fileName), blocks };
}

// ============================================================
//  HTML
// ============================================================
function parseHtmlDoc(html, fileName) {
  const src = String(html);
  const titleTag = decodeEntities(src.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
  const body = src.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ');
  const blocks = [];
  const addText = (type, raw, level) => {
    const text = decodeEntities(String(raw).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (type === 'heading') blocks.push({ type: 'heading', level: level || 1, text });
    else blocks.push({ type, text });
  };
  // 提取 h1-h6 / p / li / blockquote，保持顺序
  const re = /<(h[1-6]|p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(body))) {
    const tag = m[1].toLowerCase();
    if (tag.startsWith('h')) addText('heading', m[2], Number(tag[1]));
    else if (tag === 'li') addText('bullet', m[2]);
    else if (tag === 'blockquote') addText('quote', m[2]);
    else addText('paragraph', m[2]);
  }
  // 表格
  for (const tm of body.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const rows = [];
    for (const rm of tm[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...rm[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => stripHtmlToText(c[1]).replace(/\s+/g, ' ').trim());
      if (cells.some(Boolean)) rows.push(cells);
    }
    if (rows.length >= 2) blocks.push({ type: 'table', rows: rows.slice(0, 30) });
  }
  if (!blocks.length) {
    const txt = stripHtmlToText(body);
    if (txt) blocks.push({ type: 'paragraph', text: txt });
  }
  const firstH1 = blocks.find((b) => b.type === 'heading' && b.level === 1);
  return { kind: 'html', title: titleTag || firstH1?.text || baseName(fileName), blocks };
}

function parsePlainText(text, fileName) {
  const lines = normalizeText(text).split('\n');
  const blocks = [];
  let para = [];
  const flush = () => {
    const t = para.join(' ').replace(/\s+/g, ' ').trim();
    para = [];
    if (!t) return;
    const h = isHeadingLine(t);
    if (h) blocks.push({ type: 'heading', level: nextLevelHint(t) || h, text: t });
    else blocks.push({ type: 'paragraph', text: t });
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const bm = line.match(/^([-*+•·▪◦●]|\u2022)\s+(.+)$/);
    if (bm) { flush(); blocks.push({ type: 'bullet', text: bm[2].trim() }); continue; }
    const nm = line.match(/^(\d+)[.)、]\s+(.+)$/);
    if (nm) {
      const rest = nm[2].trim();
      if (rest.length <= 18 && !/[。；，,.;]$/.test(rest) && isHeadingLine(line)) { flush(); blocks.push({ type: 'heading', level: 2, text: line }); }
      else { flush(); blocks.push({ type: 'numbered', text: rest }); }
      continue;
    }
    const h = isHeadingLine(line);
    if (h && line.length <= 48) { flush(); blocks.push({ type: 'heading', level: nextLevelHint(line) || h, text: line }); continue; }
    para.push(line);
    if (/[。！？.!?]$/.test(line) && para.join('').length > 120) flush();
  }
  flush();
  const firstH = blocks.find((b) => b.type === 'heading' && b.level === 1);
  return { kind: 'text', title: firstH?.text || baseName(fileName), blocks };
}

// ============================================================
//  统一入口 & 统计
// ============================================================
function countWords(text = '') {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}
function collectStats(text = '') {
  const found = [];
  const seen = new Set();
  const re = /(\d+(?:,\d{3})*(?:\.\d+)?\s*(?:%|％|倍|万亿元?|亿元|万元|美元|万人|万人|人|家|项|个|页|次|年|个月|天|小时|分钟|ms|GB|MB|KB|px))|(\d+(?:\.\d+)?\s*(?:to|~|-)\s*\d+(?:\.\d+)?\s*(?:%|倍|万|亿))/g;
  let m;
  while ((m = re.exec(text)) && found.length < 14) {
    const v = (m[0] || '').replace(/\s+/g, '');
    if (!v || seen.has(v)) continue;
    seen.add(v);
    found.push(v);
  }
  return found;
}

function finalize(result, fileName, extraMeta = {}) {
  const blocks = (result.blocks || [])
    .map((b) => {
      if (b.type === 'table') {
        const rows = (b.rows || []).map((r) => (r || []).map((c) => String(c ?? '').trim())).filter((r) => r.some(Boolean));
        return rows.length >= 2 ? { type: 'table', rows: rows.slice(0, 60).map((r) => r.slice(0, 12)) } : null;
      }
      if (b.type === 'heading') {
        const text = String(b.text || '').trim();
        return text ? { type: 'heading', level: Math.max(1, Math.min(6, Number(b.level) || 1)), text: text.slice(0, 200) } : null;
      }
      const text = String(b.text || '').trim();
      if (!text) return null;
      return { type: b.type || 'paragraph', text: text.slice(0, 4000) };
    })
    .filter(Boolean)
    .slice(0, MAX_BLOCKS);

  // 去掉首部重复的标题 heading（正文以同一标题开头时）
  const title = cleanTitle(result.title || baseName(fileName));
  if (blocks[0]?.type === 'heading' && cleanTitle(blocks[0].text) === title) blocks.shift();

  let fullText = '';
  for (const b of blocks) {
    if (b.type === 'table') fullText += b.rows.map((r) => r.join('\t')).join('\n') + '\n\n';
    else if (b.type === 'heading') fullText += `\n${b.text}\n`;
    else fullText += `${b.text}\n`;
  }
  const text = normalizeText(fullText).slice(0, MAX_TEXT_CHARS);
  const headings = blocks.filter((b) => b.type === 'heading');
  const tableCount = blocks.filter((b) => b.type === 'table').length;
  const stats = collectStats(text);
  const slides = (result.slides || []).map((s, i) => ({
    index: s.index || i + 1,
    title: cleanTitle(s.title || `第 ${i + 1} 页`).slice(0, 120),
    bullets: (s.bullets || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 14),
    tables: (s.tables || []).filter((t) => Array.isArray(t) && t.length >= 2).slice(0, 4),
    notes: String(s.notes || '').trim().slice(0, 2000),
  }));

  return {
    fileName: String(fileName || '未命名'),
    kind: result.kind,
    title,
    blocks,
    ...(slides.length ? { slides } : {}),
    text,
    meta: {
      ...extraMeta,
      charCount: text.length,
      wordCount: countWords(text),
      headingCount: headings.length,
      tableCount,
      paragraphCount: blocks.filter((b) => b.type === 'paragraph').length,
      bulletCount: blocks.filter((b) => b.type === 'bullet' || b.type === 'numbered').length,
      slideCount: slides.length || undefined,
      pageCount: result.pageCount || undefined,
      stats,
      outline: headings.slice(0, 16).map((h) => ({ level: h.level, text: h.text.slice(0, 80) })),
    },
  };
}

export async function extractDocument({ fileName, buffer, mime }) {
  const name = String(fileName || 'document');
  const ext = (name.match(/\.([a-z0-9]{1,6})$/i)?.[1] || '').toLowerCase();
  if (!buffer || buffer.length === 0) throw new Error('文件内容为空');
  if (buffer.length > 30 * 1024 * 1024) throw new Error('文件超过 30 MB，请压缩或拆分后再上传');
  let result;
  let extra = {};
  if (ext === 'docx') {
    result = parseDocx(buffer, name);
  } else if (ext === 'pptx') {
    result = parsePptx(buffer, name);
  } else if (ext === 'pdf') {
    result = await parsePdf(buffer, name);
    extra = { pageCount: result.pageCount };
  } else if (ext === 'md' || ext === 'markdown') {
    result = parseMarkdown(buffer.toString('utf8').replace(/^\uFEFF/, ''), name);
  } else if (ext === 'txt' || ext === 'text') {
    const raw = buffer.toString('utf8').replace(/^\uFEFF/, '');
    // 尝试 UTF-16 BOM 文本
    let text = raw;
    if (buffer[0] === 0xFF && buffer[1] === 0xFE) text = buffer.slice(2).toString('utf16le');
    result = parsePlainText(text, name);
  } else if (ext === 'html' || ext === 'htm') {
    result = parseHtmlDoc(buffer.toString('utf8').replace(/^\uFEFF/, ''), name);
  } else if (ext === 'doc' || ext === 'ppt') {
    throw new Error(`旧版 .${ext} 二进制格式暂不支持，请在 Office / WPS 中另存为 .${ext}x 后再上传`);
  } else {
    throw new Error(`暂不支持 .${ext || '未知'} 格式；支持 DOCX / PPTX / PDF / MD / TXT / HTML`);
  }
  const out = finalize(result, name, extra);
  if (!out.blocks.length || out.meta.charCount < 12) {
    throw new Error(ext === 'pdf'
      ? '这份 PDF 没有可提取的文字（可能是扫描件或纯图片），请上传可复制文字的 PDF，或改用 DOCX / TXT'
      : '没有从文件中提取到有效文字内容');
  }
  return out;
}

export const __internal = { readZip, parseDocx, parsePptx, parseMarkdown, parseHtmlDoc, parsePlainText, isHeadingLine };