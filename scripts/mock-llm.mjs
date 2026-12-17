#!/usr/bin/env node
/**
 * Power HTML · 本地 OpenAI 兼容 Mock 模型
 * 用于端到端验证 PHA 多轮工具调用、流式输出、项目记忆与回滚，不消耗任何真实 token。
 *
 * 启动：node scripts/mock-llm.mjs [port]
 * 接口：POST /v1/chat/completions （SSE 流式，支持 tools）
 *
 * 脚本化行为（3 轮工具循环）：
 *   1) 无 tool 消息            → 流式发起 get_slide({}) 工具调用
 *   2) 只有 1 个 tool 结果     → 流式发起 update_slide(注入标记) + remember_fact(styleNotes)
 *   3) 已有 ≥3 个 tool 结果    → 流式输出最终 Markdown 回复
 * 特殊指令：用户最后一句包含「纯文本测试」时直接流式回复，不调用工具。
 */
import http from 'node:http';

const PORT = Number(process.argv[2] || process.env.MOCK_LLM_PORT || 4180);
const stats = { requests: 0, toolCalls: 0, lastMode: '' };

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function sseStart(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();
}

function sse(res, obj) {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

function sseDone(res) {
  res.write('data: [DONE]\n\n');
  res.end();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function lastUserText(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== 'user') continue;
    if (typeof m.content === 'string') return m.content;
    if (Array.isArray(m.content)) return m.content.map((c) => c.text || '').join('\n');
  }
  return '';
}

function lastToolMessages(messages) {
  // 统计本轮用户请求内的全部 tool 结果（跨越多次工具往返累计）
  return messages.filter((m) => m.role === 'tool');
}

async function streamText(res, chunks, { delay = 28, finish = 'stop' } = {}) {
  sse(res, { id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content: '' } }] });
  for (const ch of chunks) {
    sse(res, { id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: ch }, finish_reason: null }] });
    await sleep(delay);
  }
  sse(res, { id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: finish }] });
  sseDone(res);
}

async function streamToolCalls(res, calls, { delay = 26 } = {}) {
  sse(res, { id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content: null, tool_calls: calls.map((c, idx) => ({ index: idx, id: c.id, type: 'function', function: { name: c.name, arguments: '' } })) } }] });
  await sleep(delay);
  // 逐个参数分片输出，模拟真实模型流式工具调用
  for (let idx = 0; idx < calls.length; idx += 1) {
    const raw = calls[idx].arguments;
    const size = 37;
    for (let i = 0; i < raw.length; i += size) {
      const part = raw.slice(i, i + size);
      sse(res, { id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { tool_calls: [{ index: idx, function: { arguments: part } }] }, finish_reason: null }] });
      await sleep(12);
    }
  }
  sse(res, { id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] });
  sseDone(res);
}

function injectBadge(html) {
  const src = String(html || '').trim();
  const badge = '<div data-pid="mock-badge" style="position:absolute;left:46px;top:28px;z-index:99;padding:5px 10px;border-radius:6px;background:#E7FF3F;color:#111;font:700 12px sans-serif;letter-spacing:.02em;">MOCK AGENT 已编辑</div>';
  const m = src.match(/^<div\b[^>]*>/i);
  if (m && /class\s*=\s*["'][^"']*slide/i.test(m[0])) {
    return src.slice(0, m[0].length) + badge + src.slice(m[0].length);
  }
  return `<div class="slide" style="position:relative;">${badge}${src}</div>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/__stats') return sendJson(res, 200, stats);
  if (req.method === 'GET' && url.pathname === '/__reset') { stats.requests = 0; stats.toolCalls = 0; stats.lastMode = ''; return sendJson(res, 200, { ok: true }); }
  if (req.method === 'GET' && url.pathname === '/v1/models') {
    return sendJson(res, 200, { object: 'list', data: [{ id: 'mock-pha', object: 'model', owned_by: 'power-html-test' }] });
  }
  if (req.method !== 'POST' || !/\/chat\/completions$/.test(url.pathname)) {
    return sendJson(res, 404, { error: { message: 'mock: not found' } });
  }
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', async () => {
    let body;
    try { body = JSON.parse(raw || '{}'); } catch { return sendJson(res, 400, { error: { message: 'invalid json' } }); }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const userText = lastUserText(messages);
    const tools = Array.isArray(body.tools) && body.tools.length > 0;
    stats.requests += 1;
    try {
      if (/触发错误/.test(userText)) {
        return sendJson(res, 500, { error: { message: 'MOCK 上游模拟错误：模型服务暂时不可用（用于测试错误提示）' } });
      }
      if (!tools || /纯文本测试/.test(userText)) {
        stats.lastMode = 'text';
        await streamText(res, ['这是一段', '**纯文本**', '流式响应，用于验证不调用工具的对话路径。'], { delay: 30 });
        return;
      }
      const toolMsgs = lastToolMessages(messages);
      if (toolMsgs.length === 0) {
        stats.lastMode = 'get_slide';
        stats.toolCalls += 1;
        await streamToolCalls(res, [{ id: 'call_mock_get', name: 'get_slide', arguments: '{}' }]);
        return;
      }
      if (toolMsgs.length < 3) {
        stats.lastMode = 'update_and_remember';
        let slideId = '';
        let html = '';
        for (const tm of toolMsgs) {
          try {
            const data = JSON.parse(tm.content || '{}');
            if (data && data.html) { slideId = data.id || slideId; html = data.html; break; }
          } catch { /* ignore */ }
        }
        if (!html) {
          await streamText(res, ['读取页面失败，无法完成示例编辑。'], { delay: 20 });
          return;
        }
        stats.toolCalls += 2;
        await streamToolCalls(res, [
          {
            id: 'call_mock_update',
            name: 'update_slide',
            arguments: JSON.stringify({
              slide_id: slideId,
              html: injectBadge(html),
              explanation: '加入 MOCK AGENT 标记（端到端测试）',
            }),
          },
          {
            id: 'call_mock_remember',
            name: 'remember_fact',
            arguments: JSON.stringify({
              category: 'styleNotes',
              text: 'MOCK 测试约定：所有页面保持高对比、充足留白与克制用色',
            }),
          },
        ]);
        return;
      }
      stats.lastMode = 'final';
      await streamText(res, [
        '已完成两处项目级修改：\n\n',
        '1. **改写当前页**：在页面左上角加入了 `MOCK AGENT 已编辑` 标记，保留原有元素与 `data-pid`；\n',
        '2. **写入项目记忆**：把「MOCK 测试约定」记录到风格约定（styleNotes），后续生成页面会持续遵守；\n\n',
        '可以在消息下方点击「回滚到此消息前」，或按 `Ctrl+Z` 撤销这两步操作；也可以打开右上角「记忆」或「历史」面板检查结果。',
      ], { delay: 18 });
    } catch (e) {
      if (!res.headersSent) sendJson(res, 500, { error: { message: e?.message || 'mock error' } });
      else { try { res.end(); } catch { /* ignore */ } }
    }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock-llm] OpenAI-compatible mock listening on http://127.0.0.1:${PORT}/v1`);
  console.log(`[mock-llm] stats: http://127.0.0.1:${PORT}/__stats`);
});