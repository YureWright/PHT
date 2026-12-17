#!/usr/bin/env node
/**
 * Power HTML · 原文件解析单测（无需浏览器）
 * 生成最小 DOCX / PPTX / PDF / MD / TXT 夹具并验证 server/extract.mjs
 */
import zlib from 'node:zlib';
import { extractDocument } from '../server/extract.mjs';

let pass = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { console.error('  ✗ ' + msg); process.exitCode = 1; }
}

// ---- 最小 ZIP（store）用于夹具 ----
function makeZip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const crc32 = typeof zlib.crc32 === 'function' ? (b) => zlib.crc32(b) >>> 0 : (() => {
    const table = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    return (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  })();
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt32LE(0, 10); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(0, 10);
    cen.writeUInt32LE(0, 12); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt16LE(0, 30); cen.writeUInt16LE(0, 32); cen.writeUInt16LE(0, 34); cen.writeUInt16LE(0, 36);
    cen.writeUInt32LE(0, 38); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const cenStart = offset;
  const cenBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(Object.keys(files).length, 8); eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cenBuf.length, 12); eocd.writeUInt32LE(cenStart, 16); eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...parts, cenBuf, eocd]);
}

function makeDocx() {
  const doc = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>人工智能赋能教育研究</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>一、研究背景</w:t></w:r></w:p>
<w:p><w:r><w:t>生成式人工智能正在进入课堂。调查显示 68% 的教师愿意在教学中尝试 AI 工具，其中 42% 已经使用过至少一种工具。</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>个性化学习路径</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>即时反馈与批改</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>指标</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>比例</w:t></w:r></w:p></w:tc></w:tr>
<w:tr><w:tc><w:p><w:r><w:t>愿意尝试</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>68%</w:t></w:r></w:p></w:tc></w:tr>
<w:tr><w:tc><w:p><w:r><w:t>已经使用</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>42%</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>二、研究方法</w:t></w:r></w:p>
<w:p><w:r><w:t>本研究采用混合研究方法：首先收集 12 所学校的问卷，其次访谈 24 位教师，最后进行课堂观察。</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>三、研究结论</w:t></w:r></w:p>
<w:p><w:r><w:t>AI 工具能显著降低备课时间并提升反馈及时性，但需要配套的数据隐私规范与教师培训。</w:t></w:r></w:p>
</w:body></w:document>`;
  const core = `<?xml version="1.0"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>人工智能赋能教育研究</dc:title></cp:coreProperties>`;
  return makeZip({ 'word/document.xml': doc, 'docProps/core.xml': core });
}

function makePptx() {
  const slide = (title, lines) => `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>
<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:txBody>${lines.map((l) => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>
</p:spTree></p:cSld></p:sld>`;
  const notes = `<?xml version="1.0"?><p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>开场先问候观众，说明汇报结构。</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>`;
  const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/></Relationships>`;
  return makeZip({
    'ppt/slides/slide1.xml': slide('Power HTML 产品发布', ['像 PPT 一样编辑', '像网页一样自由', '导出单个 HTML 文件']),
    'ppt/slides/slide2.xml': slide('关键数据', ['8 套主题', '15 种版式', '26 种动画']),
    'ppt/slides/_rels/slide1.xml.rels': rels,
    'ppt/notesSlides/notesSlide1.xml': notes,
    'docProps/core.xml': '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>产品发布路演</dc:title></cp:coreProperties>',
  });
}

function makePdf() {
  const objs = [];
  const content = [
    'BT /F1 24 Tf 72 700 Td (Research on AI in Education) Tj ET',
    'BT /F1 12 Tf 72 660 Td (68% of teachers are willing to try AI tools in class.) Tj ET',
    'BT /F1 12 Tf 72 640 Td (42% have already used at least one AI tool.) Tj ET',
    'BT /F1 16 Tf 72 590 Td (1. Background) Tj ET',
    'BT /F1 12 Tf 72 560 Td (Generative AI is entering classrooms and changing how students learn.) Tj ET',
  ].join('\n');
  const add = (s) => { objs.push(s); return objs.length; };
  add(`<< /Type /Catalog /Pages 2 0 R >>`);
  add(`<< /Type /Pages /Kids [3 0 R] /Count 1 >>`);
  add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`);
  add(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  add(`<< /Title (AI Education PDF) /Author (PowerHTML Test) >>`);
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((body, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

async function main() {
  console.log('\nDOCX');
  {
    const d = await extractDocument({ fileName: 'ai-education.docx', buffer: makeDocx() });
    ok(d.kind === 'docx', 'kind=docx');
    ok(d.title === '人工智能赋能教育研究', 'core title');
    ok(d.meta.headingCount >= 3, `headings=${d.meta.headingCount}`);
    ok(d.meta.tableCount === 1, `tables=${d.meta.tableCount}`);
    ok(d.blocks.some((b) => b.type === 'bullet' && b.text.includes('个性化')), 'list bullets parsed');
    ok(d.blocks.some((b) => b.type === 'table' && b.rows[1][1] === '68%'), 'table rows parsed');
    ok(d.meta.stats.includes('68%'), 'stats detected');
    ok(d.meta.charCount > 80, 'charCount');
  }
  console.log('\nPPTX');
  {
    const d = await extractDocument({ fileName: 'launch.pptx', buffer: makePptx() });
    ok(d.kind === 'pptx', 'kind=pptx');
    ok(d.meta.slideCount === 2, `slides=${d.meta.slideCount}`);
    ok(d.slides[0].title === 'Power HTML 产品发布', 'slide1 title');
    ok(d.slides[0].bullets.length === 3, 'slide1 bullets');
    ok(d.slides[1].title === '关键数据', 'slide2 title');
    ok(d.slides[0].notes.includes('开场先问候观众'), 'notes via rels');
  }
  console.log('\nPDF');
  {
    const d = await extractDocument({ fileName: 'paper.pdf', buffer: makePdf() });
    ok(d.kind === 'pdf', 'kind=pdf');
    ok(/AI in Education/i.test(d.text), 'pdf text extracted');
    ok(d.meta.pageCount === 1, 'pageCount=1');
    ok(d.blocks.some((b) => b.type === 'heading'), 'heading detected via font size');
  }
  console.log('\nMarkdown / TXT / HTML / Errors');
  {
    const md = await extractDocument({ fileName: 'note.md', buffer: Buffer.from('# 标题\n\n## 一、背景\n正文 35% 增长。\n\n- 要点一\n- 要点二\n\n| 指标 | 数值 |\n|---|---|\n| 用户 | 100 |\n') });
    ok(md.kind === 'markdown' && md.meta.tableCount === 1 && md.meta.bulletCount === 2, 'markdown blocks');
    const txt = await extractDocument({ fileName: 'essay.txt', buffer: Buffer.from('数字时代的公共管理\n\n一、问题提出\n这是一篇关于数字治理的文章，覆盖 12 个城市。\n\n二、分析框架\n从数据、组织与制度三个维度展开分析。') });
    ok(txt.kind === 'text' && txt.meta.headingCount >= 2, 'plain text headings');
    const html = await extractDocument({ fileName: 'article.html', buffer: Buffer.from('<html><head><title>网页文章</title></head><body><h1>网页文章</h1><h2>一、引言</h2><p>正文内容。</p><ul><li>要点 A</li></ul></body></html>') });
    ok(html.kind === 'html' && html.title === '网页文章' && html.meta.bulletCount === 1, 'html blocks');
    let err = '';
    try { await extractDocument({ fileName: 'old.doc', buffer: Buffer.from('xx') }); } catch (e) { err = e.message; }
    ok(/另存为/.test(err), 'reject legacy .doc with hint');
    let err2 = '';
    try { await extractDocument({ fileName: 'empty.pdf', buffer: Buffer.from('not a pdf') }); } catch (e) { err2 = e.message; }
    ok(/PDF/.test(err2), 'invalid pdf rejected');
  }
  console.log(`\n${process.exitCode ? 'FAILED' : 'PASS'} · ${pass} checks`);
}
main().catch((e) => { console.error(e); process.exit(1); });