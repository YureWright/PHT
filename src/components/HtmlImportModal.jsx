import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { Modal } from './Modals.jsx';
import { resolveTheme, buildThemeCss } from '../themes.js';
import { formatBytes } from '../utils.js';
import {
  analyzeHtmlImport, buildAssetMap, buildImportPreviewDoc, IMPORT_TIPS,
} from '../htmlImport.js';

function baseNameOf(fileName) {
  const n = String(fileName || '').replace(/\.[^.]+$/, '').replace(/[\\/]/g, ' ').trim();
  return n && n.length <= 60 ? n : (n.slice(0, 60) || 'HTML 导入项目');
}

function isHtmlFile(f) {
  return Boolean(f) && (/\.(html?|xhtml)$/i.test(f.name || '') || /^text\/html$/i.test(f.type || ''));
}

function mergeAssets(prev, incoming) {
  const out = [...prev];
  const seen = new Set(prev.map((f) => `${f.name}|${f.size}|${f.lastModified}`));
  for (const f of incoming || []) {
    if (!f) continue;
    if (isHtmlFile(f)) continue;
    if ((f.name || '').startsWith('.')) continue;
    const key = `${f.name}|${f.size}|${f.lastModified}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
    if (out.length >= 300) break;
  }
  return out;
}

function ScaledPreview({ html, rawThemeCss }) {
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const measure = () => {
      const w = wrap.clientWidth || 640;
      setScale(w / 1280);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  const doc = useMemo(() => (html ? buildImportPreviewDoc(html, rawThemeCss) : ''), [html, rawThemeCss]);
  return (
    <div className="html-import-preview" ref={wrapRef}>
      {html ? (
        <iframe
          title="导入页面预览"
          srcDoc={doc}
          sandbox="allow-same-origin"
          tabIndex={-1}
          style={{ width: 1280, height: 720, transform: `scale(${scale})` }}
        />
      ) : (
        <div className="html-import-preview-empty">选择页面后在此预览</div>
      )}
    </div>
  );
}

export default function HtmlImportModal({ project, onImport, onClose }) {
  const [htmlFile, setHtmlFile] = useState(null);
  const [assets, setAssets] = useState([]);
  const [assetMap, setAssetMap] = useState(() => new Map());
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [selector, setSelector] = useState('');
  const [name, setName] = useState('');
  const [mode, setMode] = useState('new');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const htmlInputRef = useRef(null);
  const assetInputRef = useRef(null);

  const rawThemeCss = useMemo(() => {
    try { return buildThemeCss(resolveTheme({ theme: { id: 'studio', overrides: {} } }), { raw: true }); } catch { return ''; }
  }, []);

  const currentSlideCount = project?.slides?.length || 0;

  useEffect(() => {
    let alive = true;
    if (!assets.length) {
      setAssetMap(new Map());
      setLoadingAssets(false);
      return () => { alive = false; };
    }
    setLoadingAssets(true);
    buildAssetMap(assets)
      .then((m) => { if (alive) { setAssetMap(m); setLoadingAssets(false); } })
      .catch(() => { if (alive) { setAssetMap(new Map()); setLoadingAssets(false); } });
    return () => { alive = false; };
  }, [assets]);

  const analysis = useMemo(() => {
    if (!htmlFile || loadingAssets) return null;
    try {
      return analyzeHtmlImport(htmlFile.text, {
        selector, assetMap, fileName: htmlFile.name,
      });
    } catch (e) {
      return { ok: false, error: `解析失败：${e?.message || e}` };
    }
  }, [htmlFile, selector, assetMap, loadingAssets]);

  const pages = analysis?.ok ? analysis.pages : [];
  const meta = analysis?.ok ? analysis.meta : null;

  useEffect(() => {
    setSelectedIndex(0);
    setSubmitError('');
  }, [htmlFile, selector]);

  useEffect(() => {
    if (selectedIndex > pages.length - 1) setSelectedIndex(Math.max(0, pages.length - 1));
  }, [pages.length, selectedIndex]);

  const acceptEntryFile = async (file) => {
    if (!file) return;
    setReadError('');
    setSubmitError('');
    if (!isHtmlFile(file)) {
      setReadError('请选择 .html / .htm 文件（图片、CSS 等可作为素材添加）');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setReadError('HTML 文件超过 25 MB，请精简后再导入');
      return;
    }
    try {
      const text = await file.text();
      if (!String(text || '').trim()) {
        setReadError('HTML 文件内容为空');
        return;
      }
      setHtmlFile({ name: file.name, size: file.size, text });
      const suggested = baseNameOf(file.name);
      setName(suggested === 'index' ? 'HTML 导入项目' : suggested);
    } catch (e) {
      setReadError(`读取文件失败：${e?.message || '无法读取该文件'}`);
    }
  };

  const onDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const files = [...(e.dataTransfer?.files || [])];
    const entry = files.find(isHtmlFile);
    if (!entry) {
      setReadError('没有找到 .html / .htm 文件；请把 HTML 文件和素材一起拖入，或点击选择 HTML 文件');
      return;
    }
    const extras = files.filter((f) => f !== entry && !isHtmlFile(f));
    if (extras.length) setAssets((prev) => mergeAssets(prev, extras));
    await acceptEntryFile(entry);
  };

  const onPickAssets = (fileList) => {
    const list = [...(fileList || [])];
    if (list.length) setAssets((prev) => mergeAssets(prev, list));
  };

  const canImport = Boolean(analysis?.ok && pages.length > 0 && !busy && !loadingAssets);

  const submit = async () => {
    if (!canImport || busy) return;
    setBusy(true);
    setSubmitError('');
    try {
      await onImport({
        mode,
        name: (name.trim() || baseNameOf(htmlFile?.name)).slice(0, 60),
        pages: pages.map((p, i) => ({ ...p, title: p.title || `第 ${i + 1} 页` })),
        meta: {
          ...meta,
          fileName: htmlFile?.name || '',
          importedAt: new Date().toISOString(),
          targetMode: mode,
        },
      });
    } catch (e) {
      setSubmitError(`导入失败：${e?.message || e}`);
      setBusy(false);
    }
  };

  const externalCount = meta?.externalCount || 0;
  const missingCount = meta?.missingCount || 0;

  const footer = (
    <div className="modal-foot-row">
      <span className="muted sm html-import-foot-hint">
        {analysis?.ok
          ? (mode === 'append'
            ? `将追加 ${pages.length} 页到当前项目（现有 ${currentSlideCount} 页）`
            : `将创建包含 ${pages.length} 页的新项目，保留原样式并可继续编辑`)
          : '选择 HTML 文件后先预览分页结果，再确认导入'}
      </span>
      <button type="button" className="tool-btn" onClick={onClose} disabled={busy}>取消</button>
      <button
        type="button"
        className="tool-btn primary"
        disabled={!canImport}
        onClick={submit}
      >
        {busy ? <span className="spinner" /> : <Icon name="check" size={14} />}
        {mode === 'append'
          ? `追加 ${pages.length || ''} 页到当前项目`
          : `导入并创建项目${pages.length ? `（${pages.length} 页）` : ''}`}
      </button>
    </div>
  );

  return (
    <Modal
      title="导入 HTML 并分页编辑"
      subtitle="把已有 HTML 演示按页面切分导入为可编辑幻灯片 · 保留原始 CSS · 自动适配 1280×720 舞台"
      icon="upload"
      size="lg"
      className="html-import-modal"
      onClose={onClose}
      footer={footer}
    >
      <div className="html-import-wrap">
        <div
          className={`html-import-drop ${dragOver ? 'over' : ''} ${htmlFile ? 'has-file' : ''}`}
          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true); }}
          onDragLeave={(e) => { e.preventDefault(); if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false); }}
          onDrop={onDrop}
          onClick={() => htmlInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); htmlInputRef.current?.click(); } }}
        >
          {!htmlFile ? (
            <>
              <div className="html-import-drop-ico"><Icon name="upload" size={21} /></div>
              <div className="html-import-drop-text">
                <b>点击选择 HTML 文件，或把文件拖到这里</b>
                <p>支持 .html / .htm · 可同时拖入同目录图片 / CSS 素材自动内联 · 单文件 ≤ 25 MB</p>
              </div>
              <span className="tool-btn primary">选择 HTML 文件</span>
            </>
          ) : (
            <>
              <div className="html-import-drop-ico file"><Icon name="fileText" size={18} /></div>
              <div className="html-import-drop-text">
                <b>{htmlFile.name}</b>
                <p>{formatBytes(htmlFile.size)} · 点击更换 HTML 文件{dragOver ? ' · 松开以替换' : ''}</p>
              </div>
              {analysis?.ok ? <span className="html-import-count">{pages.length} 页</span> : null}
              <span className="tool-btn">更换文件</span>
            </>
          )}
          <input
            ref={htmlInputRef}
            type="file"
            hidden
            accept=".html,.htm,.xhtml,text/html"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) acceptEntryFile(f);
            }}
          />
        </div>

        {readError ? (
          <div className="export-status err"><Icon name="alertTriangle" size={13} /> {readError}</div>
        ) : null}

        {!htmlFile ? (
          <div className="html-import-guide">
            <h4><Icon name="lightbulb" size={14} /> 导入后可以做什么？</h4>
            <ul>
              {IMPORT_TIPS.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </div>
        ) : (
          <>
            <div className="html-import-options">
              <div className="html-import-opt">
                <label className="field-label" htmlFor="html-import-selector">切分方式 · 自定义 CSS 选择器（可选）</label>
                <div className="html-import-selector-row">
                  <input
                    id="html-import-selector"
                    type="text"
                    className="text-input mono"
                    value={selector}
                    onChange={(e) => setSelector(e.target.value)}
                    placeholder="留空自动识别；例如 .slide 或 #deck > section.page"
                    spellCheck={false}
                  />
                  <button type="button" className="tool-btn" disabled={!selector} onClick={() => setSelector('')} title="清空选择器，恢复自动识别">自动识别</button>
                </div>
              </div>

              <div className="html-import-opt">
                <label className="field-label">导入到</label>
                <div className="seg-tabs">
                  <button type="button" className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>
                    <Icon name="filePlus" size={12} /> 新建项目
                  </button>
                  <button type="button" className={mode === 'append' ? 'on' : ''} onClick={() => setMode('append')}>
                    <Icon name="layers" size={12} /> 追加到当前项目（现有 {currentSlideCount} 页）
                  </button>
                </div>
              </div>

              {mode === 'new' ? (
                <div className="html-import-opt">
                  <label className="field-label" htmlFor="html-import-name">新项目名称</label>
                  <input
                    id="html-import-name"
                    type="text"
                    className="text-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    placeholder="导入后的项目名称"
                  />
                </div>
              ) : null}

              <div className="html-import-opt">
                <label className="field-label">本地素材（可选，用于内联图片 / CSS / 字体相对路径）</label>
                <div className="html-import-assets-row">
                  <button type="button" className="tool-btn" onClick={() => assetInputRef.current?.click()}>
                    <Icon name="paperclip" size={13} /> 添加素材文件
                  </button>
                  {assets.length > 0 ? (
                    <>
                      <span className="html-import-assets-chip" title={assets.map((f) => f.name).join('\n')}>
                        {assets.length} 个素材：{assets.slice(0, 2).map((f) => f.name).join('、')}{assets.length > 2 ? ` 等` : ''}
                      </span>
                      <button type="button" className="icon-btn sm" onClick={() => setAssets([])} title="清空已选素材">
                        <Icon name="x" size={13} />
                      </button>
                    </>
                  ) : (
                    <span className="muted sm">
                      {loadingAssets ? '读取素材中…' : '图片已是 data URL 或单文件导出时无需添加'}
                    </span>
                  )}
                  <input
                    ref={assetInputRef}
                    type="file"
                    hidden
                    multiple
                    accept="image/*,.css,image/svg+xml,.woff,.woff2,.ttf,.otf,.eot"
                    onChange={(e) => { onPickAssets(e.target.files); e.target.value = ''; }}
                  />
                </div>
              </div>
            </div>

            {loadingAssets ? (
              <div className="html-import-empty"><span className="spinner" /> 正在读取素材并准备预览…</div>
            ) : analysis?.ok ? (
              <>
                <div className="html-import-summary">
                  <div className="html-import-summary-main">
                    <Icon name="checkCircle" size={14} />
                    <span>识别到 <b>{pages.length}</b> 页</span>
                    <em>{meta.methodLabel}</em>
                  </div>
                  <div className="html-import-stats">
                    <span>1280×720</span>
                    <span>CSS {(meta.cssOriginalBytes / 1024).toFixed(1)} KB</span>
                    {meta.inlinedCount > 0 ? <span className="ok">已内联 {meta.inlinedCount} 个资源</span> : null}
                    {meta.scriptsRemoved > 0 ? <span>已移除 {meta.scriptsRemoved} 个脚本</span> : null}
                    {externalCount > 0 ? <span className="warn">外部资源 {externalCount}</span> : null}
                    {missingCount > 0 ? <span className="warn">未找到资源 {missingCount}</span> : null}
                  </div>
                </div>

                {externalCount > 0 || missingCount > 0 || meta.scriptsRemoved > 0 || meta.truncated ? (
                  <div className="html-import-warns">
                    {meta.truncated ? (
                      <p><Icon name="info" size={12} /> 页面数量超过上限 200 页，仅取前 200 页；可用自定义选择器缩小范围。</p>
                    ) : null}
                    {meta.scriptsRemoved > 0 ? (
                      <p><Icon name="info" size={12} /> 已移除 {meta.scriptsRemoved} 个 &lt;script&gt; 标签：导入不会执行原网页 JS，以保证安全；如需动画可在右侧「动画」面板重新添加。</p>
                    ) : null}
                    {externalCount > 0 ? (
                      <p><Icon name="alertTriangle" size={12} /> 保留 {externalCount} 个外部资源链接（http/https，例如在线字体、图片、外部 CSS）。联网时预览与演示可用，离线导出前建议替换为本地资源。</p>
                    ) : null}
                    {missingCount > 0 ? (
                      <p>
                        <Icon name="alertTriangle" size={12} /> 有 {missingCount} 个相对路径资源未找到，已用透明占位避免报错：{meta.missingAssets.slice(0, 4).join('、')}{missingCount > 4 ? ' 等' : ''}。可点击上方「添加素材文件」补充同目录图片 / CSS 后再导入。
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="html-import-workspace">
                  <aside className="html-import-pages">
                    <div className="html-import-pages-head">
                      <b><Icon name="layers" size={13} /> 分页结果</b>
                      <span>{pages.length} 页</span>
                    </div>
                    <div className="html-import-page-list">
                      {pages.map((p, i) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`html-import-page ${i === selectedIndex ? 'on' : ''}`}
                          onClick={() => setSelectedIndex(i)}
                          title={p.title}
                        >
                          <span className="html-import-page-num">{String(i + 1).padStart(2, '0')}</span>
                          <span className="html-import-page-title">{p.title}</span>
                        </button>
                      ))}
                    </div>
                  </aside>
                  <section className="html-import-stage">
                    <div className="html-import-stage-head">
                      <b>第 {selectedIndex + 1} / {pages.length} 页</b>
                      <span className="html-import-stage-title">{pages[selectedIndex]?.title}</span>
                      <em>实际渲染预览 · 导入后可编辑</em>
                    </div>
                    <ScaledPreview html={pages[selectedIndex]?.html || ''} rawThemeCss={rawThemeCss} />
                  </section>
                </div>
              </>
            ) : (
              <div className="export-status err">
                <Icon name="alertTriangle" size={13} /> {analysis?.error || '解析失败，请检查 HTML 文件'}
              </div>
            )}

            {submitError ? (
              <div className="export-status err"><Icon name="alertTriangle" size={13} /> {submitError}</div>
            ) : null}

            <details className="html-import-tips">
              <summary><Icon name="info" size={13} /> 导入规则与可编辑性说明</summary>
              <ul>
                {IMPORT_TIPS.map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            </details>
          </>
        )}
      </div>
    </Modal>
  );
}