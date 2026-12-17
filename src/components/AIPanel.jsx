import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { BUILTIN_SKILLS } from '../agent.js';
import { renderMarkdown, uid, readFileAsText, readFileAsDataUrl, formatBytes, timeAgo } from '../utils.js';

const QUICK_PROMPTS = [
  '把当前页改得更有设计感，保持信息不变',
  '给当前页自动编排一套循序渐进的动画',
  '记住：整套演示的标题风格保持克制，每页不超过两行',
  '生成一份关于「AI 如何重塑教培」的 8 页演示',
];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function fileToAsset(file) {
  const name = file.name || '素材';
  if (/^image\//.test(file.type)) {
    let dataUrl = await readFileAsDataUrl(file);
    try {
      if (dataUrl.length > 1_400_000) {
        const img = await loadImage(dataUrl);
        const maxSide = 1400;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const cw = Math.round(img.width * ratio), ch = Math.round(img.height * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      }
    } catch { /* keep original */ }
    return { id: uid('asset'), kind: 'image', name, mime: file.type, dataUrl, size: dataUrl.length };
  }
  if (/\.(txt|md|markdown|csv|tsv|json|html?|css|js|ts|tsx|jsx|py|xml|ya?ml)$/i.test(name) || /^text\//.test(file.type)) {
    const text = await readFileAsText(file);
    return { id: uid('asset'), kind: 'text', name, mime: file.type || 'text/plain', text: String(text).slice(0, 9000), size: file.size };
  }
  return { id: uid('asset'), kind: 'text', name, mime: file.type, text: `（暂不支持直接解析该文件类型：${name}，大小 ${formatBytes(file.size)}）`, size: file.size };
}

function isConfigured(settings) {
  if (!settings) return false;
  const base = String(settings.baseUrl || '');
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(base)) return true;
  return Boolean(settings.hasKey || settings.apiKey);
}

function SourceBadge({ src, label }) {
  return <span className={`src-badge ${src === 'ai' ? 'ai' : 'local'}`}>{label || (src === 'ai' ? '内置 Agent' : '离线模板引擎')}</span>;
}

export default function AIPanel({
  project, currentSlideIndex, settings, installedSkills = [],
  selectedInfo = [], region = null, regionMode = false,
  chatBusy, streamingText = '', chatStatus = '', liveTools = [],
  onSend, onStop, onToggleRegionMode, onClearRegion, onClearChat, onRollbackMessage,
  onOpenSettings, onOpenMemory, onOpenSkills, onSelectPids, injectedPrompt = null,
}) {
  const [input, setInput] = useState('');
  const [assets, setAssets] = useState([]);
  const [assetBusy, setAssetBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);
  const inputRef = useRef(null);
  const scrollRef = useRef(null);
  const endRef = useRef(null);

  const messages = project?.chat?.messages || [];
  const memoryCount = useMemo(() => {
    const m = project?.memory || {};
    return (m.facts?.length || 0) + (m.decisions?.length || 0) + (m.styleNotes?.length || 0) + (m.glossary?.length || 0);
  }, [project?.memory]);
  const configured = isConfigured(settings);

  const enabledSkillNames = useMemo(() => {
    const ids = new Set(project?.enabledSkillIds || []);
    const names = [];
    for (const s of BUILTIN_SKILLS) if (ids.has(s.id)) names.push(s.name.split(' · ')[0]);
    for (const s of installedSkills) if (ids.has(s.id)) names.push(s.name);
    return names;
  }, [project?.enabledSkillIds, installedSkills]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, streamingText, chatStatus, liveTools.length, chatBusy]);

  useEffect(() => {
    if (project?.id) {
      setAssets([]);
      setInput('');
    }
  }, [project?.id]);

  useEffect(() => {
    if (!injectedPrompt?.id) return;
    setInput(injectedPrompt.text || '');
    const t = setTimeout(() => {
      inputRef.current?.focus();
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(t);
  }, [injectedPrompt?.id]);

  const addFiles = async (fileList) => {
    const files = [...(fileList || [])].slice(0, 6);
    if (!files.length) return;
    setAssetBusy(true);
    try {
      const next = [];
      for (const f of files) {
        if (f.size > 8 * 1024 * 1024) {
          next.push({ id: uid('asset'), kind: 'text', name: f.name, mime: f.type, text: `（文件过大：${f.name}，${formatBytes(f.size)}，已跳过）`, size: f.size });
          continue;
        }
        try {
          next.push(await fileToAsset(f));
        } catch (e) {
          next.push({ id: uid('asset'), kind: 'text', name: f.name, mime: f.type, text: `（读取失败：${e?.message || '未知错误'}）`, size: f.size });
        }
      }
      setAssets((prev) => [...prev, ...next].slice(-6));
    } finally {
      setAssetBusy(false);
    }
  };

  const canSend = !chatBusy && (input.trim().length > 0);

  const send = () => {
    const text = input.trim();
    if (!text || chatBusy) return;
    const payloadAssets = assets.slice();
    setInput('');
    setAssets([]);
    onSend?.({ text, assets: payloadAssets });
  };

  const applyQuick = (q) => {
    setInput(q);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const firstHistoryId = (msg) => {
    const acts = msg.actions || [];
    const a = acts.find((x) => x.historyId);
    if (a && (project?.history || []).some((h) => h.id === a.historyId)) return a.historyId;
    return '';
  };

  return (
    <section
      className={`ai-panel ${dragOver ? 'drag-over' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setDragOver(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }}
      onDrop={(e) => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          setDragOver(false);
          addFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* 顶部栏 */}
      <div className="ai-head">
        <div className="ai-head-left">
          <div className="ai-avatar"><Icon name="bot" size={15} /></div>
          <div className="ai-title-block">
            <div className="ai-title">AI 创作台 <span className="ai-beta">PHA</span></div>
            <div className="ai-sub">
              {configured ? `已连接 · ${settings?.model || 'OpenAI 兼容模型'}` : '离线模板模式 · 可执行结构化指令'}
            </div>
          </div>
        </div>
        <div className="ai-head-right">
          <button type="button" className="ai-pill memory" onClick={onOpenMemory} title="查看项目级记忆（跨页面共享）">
            <Icon name="brain" size={12} /> 项目记忆 <b>{memoryCount}</b>
          </button>
          <button type="button" className="ai-pill" onClick={onOpenSkills} title="配置设计技能">
            <Icon name="puzzle" size={12} /> 技能 <b>{enabledSkillNames.length}</b>
          </button>
          {messages.length > 0 && (
            <button type="button" className="icon-btn sm" onClick={onClearChat} title="清空对话记录（不会删除项目记忆）">
              <Icon name="trash" size={13} />
            </button>
          )}
        </div>
      </div>

      {/* 上下文栏 */}
      <div className="ai-context">
        <div className="ctx-chips">
          <span className="ctx-chip page"><Icon name="fileText" size={11} /> 第 {currentSlideIndex + 1} 页 · {project?.slides?.[currentSlideIndex]?.title || '未命名'}</span>
          {selectedInfo.length > 0 ? (
            <span className="ctx-chip sel">
              <Icon name="mousePointer" size={11} /> 已选 {selectedInfo.length} 个元素
              <button type="button" onClick={() => onSelectPids?.([])} title="取消选中"><Icon name="x" size={10} /></button>
            </span>
          ) : <span className="ctx-chip muted"><Icon name="layers" size={11} /> 整页上下文</span>}
          {region ? (
            <span className="ctx-chip region">
              <Icon name="crop" size={11} /> 区域 {region.w}×{region.h}
              <button type="button" onClick={onClearRegion} title="清除区域"><Icon name="x" size={10} /></button>
            </span>
          ) : null}
          {enabledSkillNames.length > 0 && (
            <span className="ctx-chip skill" title={enabledSkillNames.join('、')}>
              <Icon name="puzzle" size={11} /> {enabledSkillNames.length} 个技能生效
            </span>
          )}
        </div>
        <button
          type="button"
          className={`ctx-region-btn ${regionMode ? 'active' : ''}`}
          onClick={onToggleRegionMode}
          title="在画布上框选一个区域，让 AI 只重点编辑这里"
        >
          <Icon name="crop" size={12} /> {regionMode ? '正在框选…点击取消' : '框选区域'}
        </button>
      </div>

      {/* 消息区 */}
      <div className="ai-messages" ref={scrollRef}>
        {messages.length === 0 && !chatBusy ? (
          <div className="ai-welcome">
            <div className="welcome-art"><Icon name="sparkles" size={22} /></div>
            <h3>把想法说出来，剩下的交给 PHA</h3>
            <p>
              {configured
                ? '我会读取当前页、选中元素、整个项目与项目级记忆，直接帮你改写页面、调整动画、切换主题。'
                : '当前还没有接入模型，我仍可执行模板生成、版式、主题、动画等结构化指令；去设置接入任意 OpenAI 兼容模型后可解锁自由改写。'}
            </p>
            <div className="quick-list">
              {QUICK_PROMPTS.map((q) => (
                <button key={q} type="button" className="quick-item" onClick={() => applyQuick(q)}>
                  <Icon name="zap" size={12} /> <span>{q}</span>
                </button>
              ))}
            </div>
            <div className="welcome-memory-note">
              <Icon name="brain" size={12} /> 项目级记忆已跨页面共享：目前 {memoryCount} 条；聊天记录会随项目保存。
            </div>
          </div>
        ) : null}

        {messages.map((m) => {
          if (m.role === 'user') {
            return (
              <div key={m.id} className="msg user">
                <div className="msg-bubble">
                  <div className="msg-text">{m.content}</div>
                  {m.attachments?.length > 0 && (
                    <div className="msg-attachments">
                      {m.attachments.map((a, i) => (
                        <span key={i} className="att-chip"><Icon name={a.kind === 'image' ? 'image' : 'fileText'} size={11} /> {a.name}</span>
                      ))}
                    </div>
                  )}
                  <div className="msg-time">{timeAgo(m.at)}</div>
                </div>
              </div>
            );
          }
          const hid = firstHistoryId(m);
          return (
            <div key={m.id} className={`msg assistant ${m.error ? 'is-error' : ''}`}>
              <div className="msg-avatar"><Icon name={m.error ? 'alertTriangle' : 'sparkles'} size={13} /></div>
              <div className="msg-main">
                <div className="msg-meta">
                  <SourceBadge src={m.source || (m.local ? 'local' : 'ai')} label={m.source === 'ai' ? `内置 Agent${m.model ? ` · ${m.model}` : ''}` : '离线模板引擎'} />
                  <span className="msg-time">{timeAgo(m.at)}</span>
                </div>
                {m.actions?.length > 0 && (
                  <div className="msg-actions">
                    {m.actions.map((a, i) => (
                      <div key={i} className={`action-chip ${a.ok ? 'ok' : 'fail'}`}>
                        <Icon name={a.ok ? 'checkCircle' : 'alertTriangle'} size={12} />
                        <span>{a.summary || a.label}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="msg-content md" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content || '') }} />
                {(m.error || hid) && (
                  <div className="msg-foot">
                    {m.error && (
                      <button type="button" className="msg-foot-btn" onClick={onOpenSettings}>
                        <Icon name="settings" size={12} /> 打开连接设置
                      </button>
                    )}
                    {hid && (
                      <button type="button" className="msg-foot-btn" onClick={() => onRollbackMessage?.(m)} title="把项目恢复到这条消息执行之前的状态（含页面、主题、记忆）">
                        <Icon name="rotateCcw" size={12} /> 回滚到此消息前
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {chatBusy && (
          <div className="msg assistant streaming">
            <div className="msg-avatar"><Icon name="sparkles" size={13} /></div>
            <div className="msg-main">
              <div className="msg-meta">
                <span className="src-badge ai">内置 Agent</span>
                <span className="stream-status"><span className="spinner" /> {chatStatus || '正在思考…'}</span>
              </div>
              {liveTools.length > 0 && (
                <div className="msg-actions">
                  {liveTools.map((t, i) => (
                    <div key={i} className={`action-chip ${t.ok === false ? 'fail' : 'ok'}`}>
                      <Icon name={t.ok === false ? 'alertTriangle' : 'checkCircle'} size={12} />
                      <span>{t.summary || t.label}</span>
                    </div>
                  ))}
                </div>
              )}
              {streamingText ? (
                <div className="msg-content md" dangerouslySetInnerHTML={{ __html: renderMarkdown(streamingText) }} />
              ) : null}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* 输入区 */}
      <div className="ai-composer">
        {assets.length > 0 && (
          <div className="composer-assets">
            {assets.map((a) => (
              <div key={a.id} className="composer-asset">
                {a.kind === 'image' && a.dataUrl
                  ? <img src={a.dataUrl} alt={a.name} />
                  : <span className="asset-file-ico"><Icon name="fileText" size={14} /></span>}
                <span className="asset-name" title={a.name}>{a.name}</span>
                <button type="button" onClick={() => setAssets((prev) => prev.filter((x) => x.id !== a.id))} title="移除素材"><Icon name="x" size={11} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="composer-box">
          <textarea
            ref={inputRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={configured ? '描述你想怎么改，例如：把标题改得更有冲击力，并给三张卡片加上依次入场的动画…' : '输入指令，例如：生成一份关于绿色金融的 6 页演示 / 换成瑞士风 / 给本页自动加动画'}
            disabled={chatBusy}
            aria-label="给 AI 的消息"
          />
          <div className="composer-bar">
            <div className="composer-left">
              <button type="button" className="composer-icon-btn" onClick={() => fileRef.current?.click()} disabled={chatBusy || assetBusy} title="添加素材（图片 / 文本文件，也可直接拖入）">
                <Icon name={assetBusy ? 'loader' : 'paperclip'} size={15} className={assetBusy ? 'spin' : ''} />
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                accept="image/*,.txt,.md,.markdown,.csv,.json,.html,.css,.js,.py,.xml,.yaml,.yml"
                onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
              />
              <span className="composer-hint">
                {selectedInfo.length ? `聚焦 ${selectedInfo.length} 个元素` : region ? '聚焦框选区域' : '整页'}{assets.length ? ` · ${assets.length} 个素材` : ''} · Enter 发送 · Shift+Enter 换行
              </span>
            </div>
            {chatBusy ? (
              <button type="button" className="send-btn stop" onClick={onStop} title="停止生成">
                <Icon name="stop" size={14} /> 停止
              </button>
            ) : (
              <button type="button" className="send-btn" onClick={send} disabled={!canSend} title="发送（Enter）">
                <Icon name="send" size={14} /> 发送
              </button>
            )}
          </div>
        </div>
        <div className="composer-foot">
          <span><Icon name="lock" size={11} /> 所有修改都会生成历史快照，可随时撤销或按消息回滚</span>
          <button type="button" className="link-btn" onClick={onOpenSettings}><Icon name="settings" size={11} /> 模型设置</button>
        </div>
      </div>

      {dragOver && (
        <div className="ai-drop-mask">
          <Icon name="upload" size={22} />
          <span>松开以添加素材</span>
        </div>
      )}
    </section>
  );
}