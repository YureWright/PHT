# 文稿转 PPT 与 Skill Market · 设计与实现说明

> 对应功能：上传文稿 / 论文 / 文章 / PPT → 配置风格 Skill 或一句话描述风格 → 一键生成新的 HTML 演示，或把当前演示按新风格一键重构。
> 代码入口：`server/extract.mjs`、`server/skill-catalog.mjs`、`server/market.mjs`、`src/docDeck.js`、`src/components/DocDeckModal.jsx`、`src/components/SkillsModal.jsx`。

---

## 1. 功能总览

| 能力 | 位置 | 说明 |
| --- | --- | --- |
| 上传 / 粘贴 / 重构当前项目 | 顶栏「文稿转 PPT」→ 步骤 ① | 支持 DOCX / PPTX / PDF / Markdown / TXT / HTML，也可直接粘贴文稿；或读取当前项目现有页面做「重构」 |
| 文档解析 | `POST /api/extract`（`server/extract.mjs`） | 统一输出 `{ title, kind, text, blocks[], outline[], slides[], meta }`，不依赖 Office / LibreOffice / Python |
| 风格 Skill 配置 | 步骤 ②（`DocDeckModal.jsx` + `SkillSamplePreview.jsx`） | 每个技能展示「作用说明」与 16:9 效果样例；多选最多 3 个、可设主风格；支持 AI 帮挑和搭配；也可完全用自然语言描述风格并实时预览合成结果 |
| 离线结构化生成 | `src/docDeck.js` → `buildOfflineDeck` | 无需 API Key：按标题层级、列表、表格、数字自动选版式（观点 / 三卡 / 指标 / 柱状图 / 流程 / 时间线 / 对比 / 表格 / 双栏 / 引用） |
| AI 深度改写 | `src/docDeck.js` → `generateDeckWithAI` | 已配置模型时走 `/api/ai/chat`，模型按固定 JSON schema 产出内容；非法 JSON / 超时 / 上游错误自动降级离线引擎 |
| 生成结果预览与应用 | 步骤 ④ | 大图 + 缩略页列表 + 备注；可「应用并打开新项目」，或「应用到当前项目」（写入历史，可 Ctrl+Z 撤销） |
| 重构当前演示 | 模式 `refactor` | 从当前项目反推结构化文稿重新编排；关闭「重新编排版式」则只应用新主题 / 风格覆盖，不改页面版式；重构进入撤销历史 |
| Skill Market | 顶栏「技能」→ `SkillsModal.jsx` | 默认打开技能市场：全部 / 精选 / GitHub 发现 / 内置 / 已安装；定期从 GitHub 刷新目录并自动更新已安装且有上游变更的技能 |

入口截图：[`docs/screenshots/24-docdeck-style.png`](screenshots/24-docdeck-style.png)、[`25-docdeck-result.png`](screenshots/25-docdeck-result.png)、[`23-skill-market.png`](screenshots/23-skill-market.png)。

---

## 2. 文档解析（`server/extract.mjs`）

`extractDocument({ fileName, buffer, mime })` 根据扩展名 / MIME 分派：

| 格式 | 实现 | 说明 |
| --- | --- | --- |
| `.docx` | 自写轻量 ZIP + OOXML 解析（`word/document.xml`、`word/styles.xml` 等） | 识别标题样式、正文段落、列表、表格、核心属性标题；不执行宏、不解压到磁盘 |
| `.pptx` | 同上（`ppt/slides/slideN.xml`） | 按幻灯片顺序提取标题、要点、表格、备注，`kind: 'pptx'`，并输出 `slides[]` 供「按原幻灯片映射」生成 |
| `.pdf` | `pdfjs-dist@4.10.38` legacy build（Node 端无需 DOM） | 按文本行重建段落、识别编号标题；扫描件 / 加密 / 损坏 PDF 返回可读错误（HTTP 422） |
| `.md` | 文本结构解析 | 识别 ATX 标题、无序 / 有序列表、围栏代码块、GFM 表格、引用、粗体等 |
| `.txt` | 文本结构解析 | 按「短行 + 空行 + 编号」推断标题层级 |
| `.html` / `.htm` | 标签结构解析 | 提取 `h1–h6`、`p`、`li`、`table`，忽略脚本 / 样式 |
| `.doc` / `.ppt`（旧二进制） | 明确提示 | 提示另存为 `.docx` / `.pptx` 后再上传 |

解析结果结构：

```json
{
  "fileName": "report.docx",
  "kind": "docx",
  "title": "生成式人工智能赋能教育研究报告",
  "text": "全文纯文本（最多保留约 6 万字）",
  "blocks": [
    { "type": "heading", "level": 2, "text": "研究背景" },
    { "type": "paragraph", "text": "…" },
    { "type": "bullet", "text": "…" },
    { "type": "table", "headers": ["维度", "教师"], "rows": [["使用率", "68%"]] }
  ],
  "meta": {
    "charCount": 2400, "wordCount": 1500, "tableCount": 1,
    "outline": [{ "level": 2, "text": "研究背景" }],
    "pageCount": 12, "slideCount": 4
  },
  "slides": []
}
```

安全与限制：弹窗文件选择器接受 `.docx / .pptx / .pdf / .md / .markdown / .txt / .html / .htm`，单文件上限 30 MB；服务端请求体上限 80 MB；解析在内存中完成，不把上传文件写入磁盘；直接调用 API 上传旧版 `.doc/.ppt` 会得到「请另存为 .docx / .pptx」的中文提示；不支持扫描版 PDF 的 OCR；HTML 文档只取文字结构、不导入原样式（需要保留原样式请使用「导入 HTML」功能）。

---

## 3. 风格系统：自然语言 + 多 Skill 融合

### 3.1 自然语言 → 风格参数（`inferStyleFromText`）

- **8 套主题关键词投票**：瑞格 `swiss`（瑞士 / 网格 / 极简 / 理性 / 克制…）、墨刊 `ink`（杂志 / 编辑 / 叙事 / 书卷…）、深蓝信号 `signal`（深蓝 / 学术 / 论文 / 答辩 / 研究 / 商务 / 咨询…）、黑场工作室 `studio`（黑场 / 发布会 / keynote / 路演 / 冲击力…）、钴蓝纸 `cobalt`（钴蓝 / 设计提案 / 作品集 / 清爽…）、终端绿 `terminal`（终端 / 极客 / 代码 / 技术分享…）、珊瑚海报 `coral`（珊瑚 / 海报 / 品牌 / 小红书 / 年轻…）、黑板课堂 `chalk`（黑板 / 课堂 / 说课 / 教学 / 手写…）。连续长关键词权重 2，短词权重 1。
- **显式覆盖**：强匹配（得分 ≥ 4 或出现英文风格名 / “风”字）才覆盖所选 Skill 的主题；否则 Skill 主题优先。
- **覆盖参数**：强调色（珊瑚橙 / 红 / 金 / 荧光绿 / 绿 / 紫 / 粉 / 青 / 蓝 / 黄）、字体气质（`serif` 衬线 / `mono` 等宽 / `kai` 手写 / `sans` 无衬线）、圆角（`square` 直角 / `soft` 微圆 / `round` 圆润）、密度（`compact` 紧凑）。
- 实时预览：第二步右侧的「合成风格实时预览」使用与正式生成相同的 `resolveStylePlan` 与 `makeSlide`，改词 / 换 Skill 即时反映。

### 3.2 多 Skill 合成（`resolveStylePlan`）

1. 主题：自然语言显式主题 > 主 Skill（列表第 1 个）主题 > 其余 Skill 主题 > 自然语言推断主题 > `swiss`。
2. 覆盖参数：按 Skill 选择顺序「先到先得」，自然语言覆盖优先。
3. 版式偏好：按 Skill 顺序合并去重；为空时使用当前主题默认版式偏好。
4. `promptFragments`：拼接各 Skill 文档前 900 字符，注入 AI 系统提示。

### 3.3 内置 8 个风格 Skill（`src/agent.js`）

| Skill | 主题 | 作用 |
| --- | --- | --- |
| 瑞格 · Swiss Grid 版式规范 | `swiss` | 瑞士国际主义网格、单强调色、超大标题与严格左对齐 |
| 墨刊 · Editorial 叙事规范 | `ink` | 电子杂志 × 电子墨水：衬线标题、导语、编号、留白节奏 |
| Data Story · 数据叙事规范 | `signal` | 自动把数字组织成指标页、柱状图或对照表，标题写结论 |
| 黑场 · Studio Launch 发布规范 | `studio` | 近黑底色 + 酸性黄绿强调 + 超大字号的高电压舞台感 |
| 珊瑚 · Coral Brand 海报规范 | `coral` | 珊瑚橙、圆角卡片、年轻亲和的海报感版式 |
| 钴蓝 · Cobalt Proposal 设计提案规范 | `cobalt` | 钴蓝配暖纸、方格纹理、衬线斜体，适合设计提案与作品集 |
| 终端 · Terminal Tech 技术分享规范 | `terminal` | 黑底荧光绿、等宽字体、终端窗口与流程清晰的技术分享 |
| 黑板 · Classroom 教学说课规范 | `chalk` | 墨绿黑板、粉笔白、暖黄重点、手写感与教学流程 |

每个内置 Skill 以及 Skill Market 中的每个条目都带 `purpose`（作用说明）与 `sample`（`{ kind, content }`，由 `SkillSamplePreview` 渲染成 16:9 样例预览）。

---

## 4. 离线结构化引擎（`buildOfflineDeck`）

输入为解析后的 `doc` 与 `resolveStylePlan` 的风格计划，不需要网络与模型。返回 `{ slides, plan }`，其中 `plan = { profile, profileLabel, sectionCount, agendaOn, pageCount }`。

### 4.1 结构切分

- 文档类型：`pptx` → 按原幻灯片映射（`buildSlidesModeDeck`）；当前项目（`kind: 'slides'`）→ 从页面反推；其余按 `sectionsFromBlocks` 按标题切分（`buildSectionsDeck`）。
- 无标题文稿：按长度分块，每块以首句命名。
- 页数规则：`pageMode: 'auto'` 目标 5–11 页（封面 + 目录 + 最多 8 个正文页 + 结尾）；指定页数（6/8/10/12/16）按 `2 + (目录?1:0) + 正文页` 约束，正文过多时按长度合并小节，正文不足且全文 > 1200 字时拆分较长小节；指定 4 页时不生成目录页。
- 目录页：正文小节 ≥ 3 且总页数上限 ≥ 5 时生成。

### 4.2 版式选择（`chooseSectionKind`）

优先级从高到低：

1. 含 ≥ 2 行表格 → `table`
2. 标题为「摘要 / 核心观点 / 研究问题 / 引言 / 研究背景 / 背景」→ `statement`
3. 以引用块为主且正文 / 列表很少 → `quote`
4. 标题含「对比 / 比较 / 优劣 / 挑战与 / 现状与」且要点 ≥ 4 → `compare`（左右各 2–3 个要点）
5. 能拆出 ≥ 3 个步骤且标题 / 开头含「方法 / 步骤 / 流程 / 路径 / 实施 / 策略 / 框架 / 如何 / 研究设计」→ `process`
6. 标题含「时间线 / 演进 / 历程 / 路线图 / 里程碑」且步骤 ≥ 3 → `timeline`
7. 提取到 ≥ 3 个指标且标题 / 开头含「数据 / 增长 / 占比 / 分布 / 趋势 / 结果 / 效果 / 指标 / 调查 / 分析 / 发现」→ 优先 `bars`（需要纯数字类指标 ≥ 3、百分比 / 倍数 / 无单位指标 ≥ 2 且技能偏好含 `bars`），否则 `metrics`
8. 任意含 ≥ 3 个指标 → `metrics`
9. 结论 / 总结 / 讨论 → `threeCards`（要点 ≥ 3 且偏好含 `threeCards`）或 `statement`
10. 列表要点 ≥ 3 → `threeCards` / `twoCol`（按偏好）
11. 其余 → `statement` / `twoCol`

每个正文页都生成：标题、结构化 `content`、模板 HTML（1280×720 固定舞台，含 `data-pid` 便于继续编辑）、演讲者备注（说明页 + 原文要点，可在选项里关闭）、默认元素动画（可关闭）。

### 4.3 指标提取（`extractStats`）

- 支持 `%`、`％`、`个百分点`、`倍`、`万亿 / 亿 / 万`、`元 / 万元 / 亿元`、`人 / 万人`、`个 / 项 / 家 / 所 / 次 / 天 / 个月 / 小时 / 分钟 / 页 / 种 / 套 / 分` 等单位。
- 过滤年份（无单位 1900–2100、或 `1900–2100 年`）、无单位小数字、重复指标；否定语境（没有 / 并非 / 不含 / 未）不算指标。
- 每个指标尽可能带上下文标签（如「教师愿意尝试」），供指标卡与柱状图展示。

### 4.4 项目字段

生成的新项目写入：`generatedFrom { fileName, kind, wordCount, generatedAt, engine, styleText, skills }`、`enabledSkillIds`（仅含内置 / GitHub 已装技能）、`theme { id, overrides }`、`memory`（来源文件事实、所用 Skill 决策、风格描述与技能首条规则）。重构项目额外进入可撤销历史并保留原 `id / createdAt / chat`。

---

## 5. AI 深度改写（可选）

- 触发：向导第 ③ 步打开「AI 深度改写」；模型需已在「设置」中配置；未配置时开关禁用并提示将使用离线引擎。
- 系统提示（`buildAISystemPrompt`）包含：当前模式（新建 / 重构）、主题与覆盖参数、风格描述、偏好版式顺序、所选 Skill 文档片段、15 种版式的 `kind` 与 `content` 字段 schema、硬性约束（页数、标题长度、文案长度、数字必须来自原文、语言跟随原文）。
- 用户消息：文件名、类型、字数、页数 / 幻灯片数、标题、目录、原文（最多 12000 字；PPTX 时优先用原幻灯片列表）与用户额外要求。
- 模型必须只输出一个 JSON 对象：

```json
{
  "name": "演示标题（<=24 字）",
  "slides": [
    { "kind": "cover", "title": "页面短标题", "content": { "title": "…", "subtitle": "…", "tags": ["…"] }, "notes": "备注" }
  ]
}
```

- 校验与规整（`generateDeckWithAI`）：
  - 解析失败、少于 2 页 → 抛错并由 `generateDocumentDeck` 捕获降级离线；
  - 未知 `kind` → `statement`；中途出现的 `cover` / 非末页的 `closing` → `statement`；
  - 字段裁剪：标题 ≤ 40 字（保留 `*强调*`）、正文 / 要点 / 卡片 / 表格单元格按上限截断；`stats`、`bars`、`steps`、`items`、`left/right` 结构校验；
  - 强制首尾：缺 `cover` 自动补封面，缺 `closing` 自动补结尾；超过 `pageMode` 上限时裁剪中间页并保留结尾。
- 降级：任何 AI 步骤失败（未配置 Key、网络错误、非法 JSON、页面不足）都回退离线引擎，并在结果中带 `warning` 显示在向导第 ④ 步，不中断流程；用户主动取消（`AbortError`）则直接中止。
- 「AI 帮挑和搭配」（`recommendSkillsAI` → `recommendSkills`）：模型从技能列表返回 `{ skillIds, reason, styleText }`，无效 id 会被过滤；无有效 id 或调用失败时回退本地启发式推荐并提示 `warning`。

### 本地推荐规则（`recommendSkillsLocal`）

按文稿类型（论文 / 文章 / 演示 / 当前项目重构）、内容关键词（数据表格、AI 技术、教学课程、品牌传播、设计提案、研究商业、发布会路演）、风格描述与标签打分，选出 1–3 个主题尽量不重复的技能；若文稿含 ≥ 4 个指标或表格且已选技能不足 3 个，会补充数据型技能。返回 `{ ids, reason, suggestedStyle, themeId, source: 'local', detail[] }`；空技能列表时优雅返回空推荐。

---

## 6. Skill Market（技能市场）

### 6.1 数据源与缓存

- 精选目录（`server/skill-catalog.mjs`）：4 个精选开源技能仓库（Frontend Slides、归藏 PPT Skill、Beautiful HTML Templates、PPTist 功能对标），每个带 `purpose`、`styleProfile`、`sample`、`license`、`tags` 等。
- GitHub 发现：`server/market.mjs` 用多组关键词搜索 GitHub 仓库（`slides`、`ppt`、`presentation`、`keynote`、`powerpoint`、`幻灯片` 等），过滤归档 / 禁用 / stars < 8 / 不相关仓库，最多发现 12 个（精选 4 + 发现最多 12，总市场上限 16），并用 `guessMarketProfile` 推断主题、强调色、版式偏好与样例。
- 缓存：`<dataDir>/skill-market.json`，记录 `updatedAt / lastCheckedAt / lastError / sources { meta, search } / entries`。没有缓存时 `GET /api/skills` 直接返回 4 个精选基线（`market.lastError` 为空，状态 idle）。
- 定时刷新：默认每 6 小时检查一次（启动后延迟 4 秒），刷新时自动更新已安装且上游 `pushed_at` 有变化的技能（`autoUpdated`）；`autoUpdate === false` 的技能跳过。测试或离线可用环境变量关闭 / 调整：

```
POWERHTML_SKILL_MARKET_AUTO=0          # 关闭定时刷新
POWERHTML_SKILL_MARKET_INTERVAL_MS=... # 自定义间隔（毫秒）
GITHUB_TOKEN / POWERHTML_GITHUB_TOKEN  # 提高 GitHub API 限额（可选）
```

### 6.2 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/skills` | 返回 `{ catalog, installed, market }`；`catalog` 为精选 + GitHub 发现的市场条目（含 `purpose`、`sample`、`styleProfile`），`installed` 为本机已安装技能（含自定义仓库安装） |
| POST | `/api/skills/market/refresh` | `{}` 或 `{ trigger: 'schedule', skipAutoUpdate: true }`；返回 `{ catalog, installed, market, autoUpdated, lastError }`；上游全部失败时仍返回 200 + 精选基线 + `lastError` |
| POST | `/api/skills/install` | `{ id }` 安装精选技能；`{ marketId }` 安装市场条目（精选 / 发现均可）；`{ repoUrl }` 安装任意 GitHub 仓库（支持 `/tree/分支/子目录`） |
| POST | `/api/skills/update-all` | 重新拉取全部已安装技能，返回 `{ updated, failed, installed }` |
| DELETE | `/api/skills/:id` | 删除已安装技能；不存在返回 404 |

### 6.3 下载实现与网络降级

- 仓库元数据：`GET https://api.github.com/repos/:owner/:repo`（12s 超时，失败不阻塞，继续尝试文件下载）。
- 文件下载（`fetchGithubFile`）：优先 `GET https://api.github.com/repos/:owner/:repo/contents/:path?ref=branch`（`Accept: application/vnd.github.raw+json`，支持 Token），因为部分网络下 `raw.githubusercontent.com` 直连会超时；API 失败 / 限流时再降级到 `raw.githubusercontent.com`。
- 超时：`fetchWithTimeout` 使用 `AbortSignal.timeout()`，覆盖读取响应体阶段；同一分支多个候选文件（`SKILL.md` / `README.md`）并行拉取，按 `branch` / `default_branch` / `main` / `master` 顺序尝试。
- 解析 frontmatter 的 `name / description`，结合目录元数据与 `guessMarketProfile` 生成 `styleProfile` 与 16:9 `sample`；记录 `upstreamPushedAt`、`files`、`mainFile`、`license`、`stars` 等，写入 `<dataDir>/skills/<id>.json`。
- 安装 / 刷新失败都返回可读中文错误，不影响已有技能与编辑功能。

### 6.4 前端（`SkillsModal.jsx`）

- 默认进入「Skill Market」标签页：顶部状态条（上次刷新时间 / 上次检查 / 定时间隔 / 来源状态 / 错误提示）、「刷新市场」「更新已安装」按钮；筛选（全部 / 精选 / GitHub 发现）+ 搜索。
- 卡片：名称、来源标签（精选 / GitHub 发现 / 内置）、许可、仓库链接、Stars、**作用说明**、**16:9 样例预览**（`SkillSamplePreview`）、标签、安装 / 启用 / 已安装状态、查看仓库。
- 「内置技能」标签页展示 8 个内置技能的开关、样例、作用与规范全文；「已安装」标签页支持重新下载、查看、删除；底部提供自定义 GitHub URL 安装。
- 在文稿转 PPT 向导第 ② 步中也能直接切到 Skill Market 标签页，未安装的技能显示「下载并选用」，安装后立即进入选择列表；AI 搭配与本地推荐共用同一份合并后的技能列表（`getAllSkillMeta`）。

---

## 7. 向导交互（`DocDeckModal.jsx`，四步）

1. **选择内容**：`上传原文件`（点击 / 拖拽，白名单 8 种扩展名，≤ 30 MB）/ `粘贴文稿`（标题 + 正文，调用本地解析）/ `重构当前项目`（展示当前项目页数与缩略图）；解析中显示加载态，失败显示后端返回的中文错误；解析完成展示字数、块数、标题、目录与页数。
2. **配置风格**：左栏为 Skill 选择（筛选：全部 / 内置 / 已安装 / Skill Market，搜索，卡片展示作用 + 16:9 样例，点击选择 / 设为当前主风格 / 取消，已选上限 3 个，超限时提示并自动替换第 3 个）；右上「AI 帮挑和搭配」按钮（未配置模型时提示并给出建议，配置后调用 `recommendSkills`）；右栏为风格预设 8 个 + 自然语言风格输入 + 补充风格词 chips + 实时合成主题 / 覆盖参数 + 风格说明 + 16:9 实时样例；两个「技能市场未刷新」时按钮「刷新市场」。
3. **生成选项**：项目名称、页数模式（自动 / 6 / 8 / 10 / 12 / 16）、生成动画、演讲者备注、重构时「重新编排版式」开关、AI 深度改写开关（未配置模型禁用）、额外要求 textarea、生成按钮；生成中显示阶段进度与取消按钮。
4. **预览并应用**：结果头部（名称、页数、引擎来源、主题、技能 chips、warning 提示）；大图预览 + 缩略页列表（可点选）+ 标题 / 类型 / 备注；底部「返回调整 / 重新生成」与「应用并打开新项目」或「应用到当前项目（可撤销）」。

---

## 8. 重构模式说明

- `buildDocFromProject(project)` 把当前页面按 `kind` 与 HTML 选择器反推为 blocks（表格、指标、卡片、引用、正文等），标题取项目名，生成 `kind: 'slides'` 的伪文稿。
- `reLayout = true`（默认）：按新风格与版式偏好重新编排页面（当前页视为单份文稿；如果项目已有页面且能拆出多节则重排，否则按幻灯片映射），进入历史 `文稿重构`。
- `reLayout = false`：仅替换 `theme`（含自然语言覆盖参数），保留原页面 HTML 不动，同样可撤销。
- 应用到当前项目时通过 `mutate` 写入历史；项目 `memory` 追加所用 Skill 与风格描述。

---

## 9. 测试

```bash
npm run test:extract   # 23 项：DOCX / PPTX / PDF / MD / TXT / HTML 解析与错误处理
npm run test:docdeck   # 46 项：风格合成、指标提取、离线引擎、推荐、AI Mock、HTTP API + 市场安装更新（无外网）
npm run test:unit      # 以上两项合并
npm run test:e2e       # 21 步浏览器端到端（含第 18 步：文稿转 PPT 完整向导 + 应用 + 重构 + 撤销）
```

`test:docdeck` 通过 `startServer({ marketFetch, githubFetch })` 注入 GitHub Mock，覆盖：市场刷新发现相关仓库并过滤无关仓库、安装发现的技能、上游 `pushed_at` 变化时自动更新、`update-all`、删除、以及上游全部失败时返回基线不崩溃；AI 路径使用 `fetch` Mock 验证合法 JSON、缺失首尾补全、未知版式回退、超长标题裁剪、页数裁剪、非法 JSON 降级与统一入口降级。

---

## 10. 边界与已知限制

- `.doc` / `.ppt` 旧二进制格式需要先另存为 `.docx` / `.pptx`；扫描版 PDF 暂无 OCR；PDF 的复杂分栏 / 图表会按文本流提取。
- AI 深度改写的输出质量取决于所配置模型；任何异常都会回退离线结构化引擎，不会让生成流程中断。
- 离线引擎的版面节奏由规则决定，「指定页数」是上限目标而非强制凑页（例如 8 页模式在内容不足时可能输出 6 页）。
- Skill Market 依赖 GitHub 可访问性；无外网时仍可展示 4 个精选基线，但安装需联网（或通过 `GITHUB_TOKEN` 提高限额）；GitHub 发现的结果仅做元数据抓取与风格推断，不执行仓库代码。
- 生成的页面仍可像普通页面一样继续编辑、改主题、加动画、演示与导出独立 HTML。