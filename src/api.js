async function parseError(res) {
  let message = `请求失败（HTTP ${res.status}）`;
  let code = '';
  try {
    const data = await res.json();
    if (data?.error?.message) message = data.error.message;
    if (data?.error?.code) code = data.error.code;
  } catch {
    /* noop */
  }
  const err = new Error(message);
  err.code = code;
  err.status = res.status;
  return err;
}

export async function apiGet(path) {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiPost(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiPut(path, body) {
  const res = await fetch(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiDelete(path) {
  const res = await fetch(path, { method: 'DELETE', headers: { Accept: 'application/json' } });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

// ---------- 项目 ----------
export const listProjects = () => apiGet('/api/projects').then((d) => d.projects || []);
export const getProject = (id) => apiGet(`/api/projects/${encodeURIComponent(id)}`).then((d) => d.project);
export const createProject = (project) => apiPost('/api/projects', { project }).then((d) => d.project);
export const saveProject = (id, project) => apiPut(`/api/projects/${encodeURIComponent(id)}`, { project }).then((d) => d.project);
export const deleteProject = (id) => apiDelete(`/api/projects/${encodeURIComponent(id)}`);

// ---------- 设置 ----------
export const getSettings = () => apiGet('/api/settings').then((d) => d.settings);
export const saveSettings = (patch) => apiPut('/api/settings', patch).then((d) => d.settings);

// ---------- GitHub 技能 ----------
export const getSkills = () => apiGet('/api/skills');
export const installSkill = (payload) => apiPost('/api/skills/install', payload).then((d) => d.skill);
export const removeSkill = (id) => apiDelete(`/api/skills/${encodeURIComponent(id)}`);
export const refreshSkillMarket = () => apiPost('/api/skills/market/refresh', {});
export const updateAllSkills = () => apiPost('/api/skills/update-all', {}).then((d) => d);

// ---------- 文稿解析（文稿 / 论文 / PPT → HTML PPT）----------
export const extractDocument = (payload) => apiPost('/api/extract', payload).then((d) => d.document);

// ---------- AI 流式调用 ----------
/**
 * 调用本地代理的 OpenAI 兼容 Chat Completions（流式）。
 * 返回 { content, toolCalls: [{ id, name, arguments }] }
 */
export async function streamAIChat({ messages, tools, tool_choice, max_tokens, temperature, signal, onDelta, onReasoning }) {
  const payload = { messages };
  if (Array.isArray(tools) && tools.length) payload.tools = tools;
  if (tool_choice) payload.tool_choice = tool_choice;
  if (max_tokens) payload.max_tokens = max_tokens;
  if (typeof temperature === 'number') payload.temperature = temperature;

  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) throw await parseError(res);

  const contentType = res.headers.get('content-type') || '';
  let content = '';
  const toolCalls = [];
  const mergeToolDelta = (arr) => {
    for (const tc of arr) {
      const idx = typeof tc.index === 'number' ? tc.index : toolCalls.length;
      if (!toolCalls[idx]) toolCalls[idx] = { id: '', name: '', arguments: '' };
      const slot = toolCalls[idx];
      if (tc.id) slot.id = tc.id;
      if (tc.function?.name) {
        if (!slot.name) slot.name = tc.function.name;
        else if (!slot.name.endsWith(tc.function.name) && tc.function.name !== slot.name) slot.name += tc.function.name;
      }
      if (tc.function?.arguments) slot.arguments += tc.function.arguments;
    }
  };

  if (!contentType.includes('text/event-stream')) {
    const data = await res.json().catch(() => null);
    if (data?.error) throw new Error(data.error.message || '模型返回错误');
    const msg = data?.choices?.[0]?.message || {};
    content = msg.content || '';
    if (content && onDelta) onDelta(content);
    if (Array.isArray(msg.tool_calls)) {
      for (const tc of msg.tool_calls) {
        toolCalls.push({ id: tc.id || '', name: tc.function?.name || '', arguments: tc.function?.arguments || '' });
      }
    }
    return { content, toolCalls: toolCalls.filter((t) => t && t.name) };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let doneFlag = false;

  const handleLine = (rawLine) => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return;
    const dataStr = line.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') {
      doneFlag = true;
      return;
    }
    let data;
    try {
      data = JSON.parse(dataStr);
    } catch {
      return;
    }
    if (data?.error) {
      throw new Error(data.error.message || '模型返回错误');
    }
    const choice = data?.choices?.[0];
    if (!choice) return;
    const delta = choice.delta || choice.message || {};
    if (typeof delta.content === 'string' && delta.content) {
      content += delta.content;
      onDelta?.(delta.content);
    }
    if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
      onReasoning?.(delta.reasoning_content);
    }
    if (Array.isArray(delta.tool_calls)) mergeToolDelta(delta.tool_calls);
  };

  try {
    while (!doneFlag) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        handleLine(line);
        if (doneFlag) break;
      }
    }
    if (buffer.trim()) handleLine(buffer);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* noop */
    }
  }
  return { content, toolCalls: toolCalls.filter((t) => t && t.name) };
}