# Power HTML v1.0

> 一款面向「HTML 原生演示」的专业创作与编辑工作台：页面即画布、代码即素材、AI 即协作者。
> 同时交付 **Windows 桌面软件** 与 **本地浏览器版**，一键演示、导出零依赖独立 HTML。

![Power HTML 编辑器主界面](docs/screenshots/01-editor.png)

---

## 0. 项目演示视频（62 秒 · 双画幅）

用「代码写视频」方式制作的项目宣传片，一套画面源码同时输出横竖两版（真实产品界面 + 中文旁白 + 原创配乐/音效，H.264 / 30 fps / 1080p）：

[![Power HTML 演示海报](video/out/poster-github-16x9.png)](video/out/power-html-promo-github-16x9.mp4)

| 版本 | 画幅 | 文件 | 用途 |
| --- | --- | --- | --- |
| GitHub 横版 | 1920×1080（16:9）· 61.9s | [`video/out/power-html-promo-github-16x9.mp4`](video/out/power-html-promo-github-16x9.mp4) | README 演示 / B 站 / 官网 |
| 小红书竖版 | 1080×1440（3:4）· 61.9s | [`video/out/power-html-promo-xhs-3x4.mp4`](video/out/power-html-promo-xhs-3x4.mp4) | 小红书视频笔记 |
| 封面 / 海报 | 3:4 · 16:9 | [`video/out/cover-xhs-3x4.png`](video/out/cover-xhs-3x4.png) · [`video/out/poster-github-16x9.png`](video/out/poster-github-16x9.png) | 封面与分享图 |

视频工程完全开源可复现：`video/`（`npm run render:all` 一键重建）。分镜与旁白稿见 [`video/docs/STORYBOARD.md`](video/docs/STORYBOARD.md)，GitHub 视频 Skill 调研与复用见 [`video/docs/SKILL_RESEARCH.md`](video/docs/SKILL_RESEARCH.md)，制作总纲见 [`video/docs/BRIEF.md`](video/docs/BRIEF.md)，发布文案见 [`video/docs/PUBLISH.md`](video/docs/PUBLISH.md)。

---

## 1. 立即开始

### 方式 A · Windows 桌面版（绿色免安装）

> 说明：`release/` 打包产物（约 152 MB）超过 GitHub 仓库托管建议，未纳入 git 历史；请按下文「9. 构建与打包」在本地执行 `npm run package:win` 一键生成，或前往 GitHub Releases 下载（如已上传）。

1. 本地完成 `npm run package:win` 后，双击项目根目录的 **`启动 Power HTML（桌面版）.cmd`**，或直接打开生成的 `release/PowerHTML/` 目录。
2. 双击 **`Power HTML.exe`** 启动（无需安装 Node.js，无需联网）。
3. 首次启动会自动创建并打开 9 页示例项目「Power HTML · 产品发布」。

也可直接解压 `release/PowerHTML-Windows-x64.zip` 后运行。桌面版数据保存在：

```
%APPDATA%\Power HTML\data\
├── projects\   项目 JSON（页面 / 对话 / 项目记忆 / 历史快照 / 素材）
├── skills\     从 GitHub 安装的设计技能
└── config.json 模型连接设置（API Key 仅存本机）
```

> 桌面版基于 Electron 44.4.5（win32-x64）。首次运行如遇 SmartScreen 提示，请选择「更多信息 → 仍要运行」（本地未签名构建）。如需便携或隔离数据目录，可设置环境变量 `POWERHTML_DATA_DIR` 指向任意文件夹。

### 方式 B · 本地浏览器版

需要 Node.js 18+（开发环境使用 Node 22）。最省事的方式是双击根目录的 **`启动 Power HTML（浏览器版）.cmd`**（自动检查依赖与构建、启动服务并打开浏览器）。手动启动：

```bash
cd PowerHTML
npm install          # 首次安装依赖
npm run build        # 构建前端到 dist/
npm start            # 启动本地服务 → 浏览器打开 http://127.0.0.1:4173
```

开发模式（前端热更新 + 本地服务）：

```bash
npm run dev          # Vite http://127.0.0.1:5173 + Express http://127.0.0.1:4173
```

浏览器版项目数据保存在 `PowerHTML/data/`（可用环境变量 `POWERHTML_DATA_DIR` 自定义，`PORT` 改端口）。

---

## 2. 它是什么

Power HTML 不是「把 Markdown 转成幻灯片」的生成器，而是一个 **以页面为单元、以 HTML 为最终媒介** 的编辑工作台：

- **像 PPT 一样编辑**：缩略图导航、点击选中、拖动移动、对齐吸附、八向缩放、双击改字、属性面板、层级调整、元素动画与顺序、演讲备注、页面切换、演示模式、撤销/重做与历史回滚。
- **像网页一样自由**：每一页本质是一段作用域隔离的 HTML（Shadow DOM + 1280×720 固定舞台），可用代码页直接编辑 HTML/CSS，突破模板限制。
- **导入已有 HTML 继续改**：支持把本地 HTML 文件按页自动切分（或自定义 CSS 选择器切分），保留原始 CSS 与页面结构、内联本地图片/样式素材、换算视口单位到 1280×720 舞台，导入后每页仍可双击改字、拖动、改属性、编辑代码、加动画和用 AI 修改。
- **文稿 / 论文 / 文章 / PPT 一键生成或重构**：顶栏「文稿转 PPT」上传 DOCX / PPTX / PDF / Markdown / TXT / HTML（或直接粘贴文稿、或重构当前项目），配置风格 Skill 或一句话描述风格，一键生成 1280×720 可编辑 HTML 演示；未配置模型时由离线结构化引擎完成，已配置模型时可开启 AI 深度改写，失败自动降级。
- **风格 Skill 市场（Skill Market）**：每个 Skill 都说明「作用」并附 16:9 效果样例；支持多选 1–3 个技能并按主→次融合主题与版式偏好，AI 可帮挑和搭配；市场默认每 6 小时从 GitHub 刷新精选技能元数据与相关仓库发现，并自动更新已安装且上游有变更的技能。
- **AI 融入工作流**：右侧 AI 创作台读取当前页、选中元素、框选区域、附件素材与 **项目级记忆**，通过多轮工具调用直接改写页面、增删页面、设置动画/过渡/主题、写入记忆；每次修改都有历史快照，可 **按消息一键回滚**。
- **设计系统可配置**：8 套主题 × 15 种版式 × 5 种字体气质 × 4 档圆角 × 2 档密度，支持项目级参数覆盖；模板工坊一次生成整套演示。
- **设计技能可扩展**：内置 8 个风格 Skill，并可通过 Skill Market 安装精选 / GitHub 发现的开源技能或粘贴任意 GitHub 仓库 URL 安装；技能文档与风格配置注入 AI 系统提示与文稿生成引擎。
- **交付即演示**：编辑器内演示模式 + 导出单文件独立 HTML（样式、页面、动画引擎、演示运行时全部内联，零外部请求，断网可放）。

---

## 3. 界面速览

| 区域 | 说明 |
| --- | --- |
| 顶栏 | 项目名（可直接改名）、保存状态、**文稿转 PPT**、导入 HTML、模板库、模板工坊、主题、技能（Skill Market）、记忆、历史、快捷键、设置、导出 HTML、演示 |
| 左侧 · 页面栏 | 缩略图列表（实时预览）、拖拽排序、复制/删除/移动、双击缩略图从该页演示、快速新增页面 |
| 中间 · 画布 | 1280×720 固定舞台，缩放 50%–100%，标尺比例自适应；选中框、八向手柄、迷你工具条、辅助线、框选、框选 AI 区域 |
| 中间 · AI 创作台 | 上下文标签（当前页 / 已选元素 / 框选区域 / 生效技能）、对话流、流式回复、工具动作回执、素材附件、离线模板模式 / 云端 Agent 自动切换 |
| 右侧 · 属性 | 页面设置（标题、备注、切换效果、时长）与插入元素（标题/文本框/矩形/圆形/分隔线/图片）；选中元素时编辑文字、位置尺寸、对齐分布、排版、背景、圆角、不透明度、层级 |
| 右侧 · 代码 | CodeMirror 6 HTML/CSS 编辑器（语法高亮、行号、括号匹配），实时显示字符统计与未应用标记，支持还原 / 应用到画布 |
| 右侧 · 动画 | 26 种元素动画、7 种页面切换；动画列表支持拖拽/上下移排序、触发方式（单击 / 同时 / 之后）、时长、延迟、缓动、强度；一键自动编排、预览动画、清空 |

更多界面截图见 [`docs/screenshots/`](docs/screenshots/)。

| 模板库（15 种版式） | 主题与风格覆盖 |
| --- | --- |
| ![模板库](docs/screenshots/06-templates.png) | ![主题](docs/screenshots/07-themes.png) |

| 模板工坊（整套生成） | 动画与时间轴 |
| --- | --- |
| ![模板工坊](docs/screenshots/08-workshop.png) | ![动画](docs/screenshots/05-animation.png) |

| AI 创作台 · 多轮工具调用 | 项目级记忆 |
| --- | --- |
| ![AI 创作台](docs/screenshots/10-agent.png) | ![项目记忆](docs/screenshots/09-memory.png) |

| 演示模式（编辑器内） | 独立 HTML 放映 |
| --- | --- |
| ![演示模式](docs/screenshots/12-present.png) | ![独立 HTML](docs/screenshots/14-standalone.png) |

---

## 4. 核心功能详解

### 4.1 页面与画布编辑

- **固定舞台**：每页在 1280×720 的 `.phtml-stage` 中渲染，外层使用 Shadow DOM 隔离页面样式，互不污染，编辑器样式也不会串入幻灯片。
- **选择与多选**：单击选中；Shift 单击多选；空白处拖拽框选；Shift + 拖动可 8px 吸附（默认吸附阈值内自动对齐参考线）。
- **拖动与缩放**：拖动时实时显示边缘/中心吸附参考线；单选出现八向缩放手柄；多选可批量移动、删除、复制、等比分布。
- **双击改字**：双击文本元素直接行内编辑（`contenteditable`），`Ctrl+Enter` 完成、`Esc` 取消；也可在属性面板改字或使用迷你工具条。
- **属性面板**：位置 X/Y/宽/高、对齐（左/中/右/顶/中/底）、≥3 选中时横向/纵向等距分布、字号、字重（400/500/700）、颜色、对齐方式、行高、字间距、背景色、圆角、不透明度、层级（置顶/上移/下移/置底）。
- **插入元素**：标题、文本框、矩形、圆形、分隔线、图片（可拖拽/选择本地图片，自动压缩过大图片为 data URL）。
- **页面操作**：新增（按 15 种版式轮换）、复制、删除、上移/下移、拖拽排序、修改标题、演讲备注、切换效果（无/淡入/推入/覆盖/缩放/擦除/翻转）与时长（200–2000ms）。
- **历史与撤销**：所有结构修改进入历史栈（最多 80 步），顶栏「历史」可查看每一步标签与时间，点击「回到这之前」回滚到任意快照；Ctrl+Z / Ctrl+Shift+Z 快速撤销重做。

![选中与工具条](docs/screenshots/02-selection.png)

### 4.2 动画面板与「纯时间函数」动画引擎

动画引擎借鉴 `vibe-knowledge-film` 的方法论，结合 Web 演示的需求实现：

- **固定舞台 + 唯一时间轴**：一页所有动画由唯一的请求动画帧（rAF）主循环驱动，按动画顺序分组；每个动画都是「进度 t → 属性值」的纯函数，**不使用 CSS transition/keyframes**，因此导出运行时与编辑器内预览表现一致、可精确跳转、可随时暂停/继续/跳过。
- **26 种元素动画**：覆盖淡入、上浮、下沉、左滑、右滑、放大、缩小、旋转进入、遮罩揭示、模糊聚焦、弹性进入、数字/图表类等（`src/engine.js` 中 `EFFECTS` 定义）。
- **7 种页面切换**：none / fade / push / cover / zoom / wipe / flip，独立于元素动画。
- **触发与顺序**：`click`（单击时，新开一组）、`with`（与上一动画同时）、`after`（上一动画之后）；顺序即列表顺序，可上下移动或删除；可设置触发方式、时长、延迟、缓动、强度。
- **自动编排**：按版式类型为常见元素（kicker、title、cards、visual…）生成循序渐进的动画序列，可一键应用。
- **预览与演示逻辑**：编辑器内点击「预览动画」直接在画布播放；演示模式中方向键先逐步完成当前页动画组，全部完成后再翻到下一页，与 Office 放映逻辑一致。

### 4.3 主题系统与模板工坊

- **8 套主题**：瑞格 Swiss Grid、墨刊 Editorial Ink、深蓝信号 Deep Signal、黑场工作室 Studio Black、钴蓝纸 Cobalt Paper、终端绿 Terminal Green、珊瑚海报 Coral Bold、黑板 Classroom Chalk。
- **参数化覆盖**：在任意主题上覆盖强调色、背景色、正文色、字体气质（胶囊字组 / 现代无衬线 / 编辑衬线 / 等宽技术 / 手写气质）、圆角（主题原装 / 直角 / 微圆 / 圆润）、内容密度（舒展 / 紧凑），仅影响当前项目，不改主题本体。
- **15 种版式模板**：封面、观点宣言、目录、章节过渡、三栏支柱、图文观点、前后对比、四步流程、时间线、关键指标、柱状图表、引用、表格、结尾、大图 hero。
- **模板工坊**：输入主题/标题、大纲（每行一页，可写「版式 | 标题 | 要点1；要点2」）、页数、品牌落款、是否自动排动画/生成演讲备注，一键生成整套演示；也可「交给 AI 深度定制」把提示注入 AI 输入框。

### 4.4 AI 创作台（兼容 OpenAI 接口 + 内置多轮工具 Agent）

- **连接设置**：顶栏齿轮 → 内置 6 个预设（OpenAI、DeepSeek、通义千问、智谱 GLM、Ollama 本地、LM Studio 本地），支持任意兼容 OpenAI Chat Completions 的 Base URL / API Key / 模型名称 / temperature；「保存并测试连接」会真实发起一次最小请求验证。API Key 仅保存在本机数据目录，不写入前端代码。
- **无需 Key 也能用**：未配置 Key 且非本地地址时自动进入 **离线模板模式**（本地结构化指令引擎），可执行：新增某版式页面、生成整套演示、自动编排/清空动画、切换主题、复制/删除页面、写备注、写入项目记忆等；回复会明确标注「离线模板引擎」来源，不冒充大模型。
- **内置 Agent 循环**：参考 Pi（`earendil-works/pi`，MIT）的极简 agent harness 思路，多轮工具调用最多 7 轮，SSE 流式输出，保留每一轮已执行动作；模型不支持 function calling 时自动降级为 `phtml-actions` JSON 行动计划协议。
- **11 个内置工具**：`list_slides`、`get_slide`、`update_slide`、`create_slide`、`duplicate_slide`、`delete_slide`、`set_transition`、`set_animations`、`apply_theme`、`remember_fact`、`update_project_title`。
- **上下文注入**：每次请求都会带上系统提示（含已启用技能文档）、历史对话、项目级记忆、当前页完整 HTML、选中元素信息（标签/文字/样式）、框选区域（舞台坐标）、附件素材（文本截断 6000 字；图片以 data URL 传入视觉模型）、当前页码与整页数量。
- **上下文标签**：输入框上方实时显示「第 N 页 · 标题」「已选 X 个元素」「区域 W×H」「X 个技能生效」，可一键清除选中/区域。
- **动作回执与可回滚**：每条 AI 回复下方列出本次工具动作（读取/改写/记忆等成功或失败），并记录每个改写动作对应的历史快照，点击「回滚到此消息前」可精确恢复到本轮消息前的项目状态（含页面、主题、记忆、技能配置）；只读工具不会污染回滚点。
- **停止生成**：发送按钮在忙碌时变为停止按钮，可中断流式请求；已执行的修改仍保留并给出回滚入口。
- **错误可读**：NO_API_KEY / NO_BASE_URL / 上游 500 / 网络错误 均有中文提示气泡，并附「打开连接设置」入口。

![AI 连接设置](docs/screenshots/15-settings.png)

### 4.5 项目级记忆

记忆不属于某一页、某一段对话，而是跟随 **项目 JSON** 长期保存：

- **四类记忆**：项目事实（facts）、已拍板决策（decisions）、风格约定（styleNotes）、术语表（glossary：术语 + 含义）。
- **双通道写入**：在 AI 对话中说「记住：…」由 Agent 调用 `remember_fact` 写入；也可在顶栏「记忆」面板中手动新增、编辑、删除，点击「保存项目记忆」写入历史快照。
- **每次请求完整注入**：AI 每次请求都会读取全部项目记忆；记忆计数显示在 AI 面板与顶栏。
- **随历史回滚**：记忆属于时间旅行快照的一部分，撤销或按消息回滚时同步恢复。

### 4.6 设计技能中心与 Skill Market

- **内置 8 个风格 Skill**：瑞格 · Swiss Grid、墨刊 · Editorial 叙事、Data Story · 数据叙事、黑场 · Studio Launch 发布、珊瑚 · Coral Brand 海报、钴蓝 · Cobalt Proposal 设计提案、终端 · Terminal Tech 技术分享、黑板 · Classroom 教学说课——开箱即用，可开关、查看规范全文；每个技能都带「作用」说明与 16:9 效果样例。
- **精选目录（4 个开源项目）**：Frontend Slides（`zarazhangrui/frontend-slides`，MIT）、归藏 PPT Skill（`op7418/guizang-ppt-skill`）、Beautiful HTML Templates（`zarazhangrui/beautiful-html-templates`，MIT）、PPTist 功能对标（`pipipi-pikachu/PPTist`，AGPL-3.0，仅作功能对标，不复制代码、不作为技能内容安装使用）。
- **技能市场（默认打开「Skill Market」标签页）**：展示每个技能的「作用」、16:9 样例、标签、许可、Stars 与仓库链接；支持全部 / 精选 / GitHub 发现筛选与搜索；「刷新市场」触发一次 GitHub 目录刷新（4 个精选元数据 + 关键词搜索发现最多 12 个相关演示技能仓库），「更新已安装」重新拉取全部已安装技能；也可在底部粘贴任意 GitHub 仓库链接（含 `/tree/分支/子目录`）安装自定义技能。详见 [4.10 Skill Market](#410-skill-market技能上架与定时更新)。
- **安装机制**：服务端优先经 GitHub Contents API 拉取 `SKILL.md` / `README.md`（携带 `Accept: application/vnd.github.raw+json`，支持 `GITHUB_TOKEN` 提高限额），失败或限流时降级 `raw.githubusercontent.com`；同一分支多个文件并行下载，`AbortSignal.timeout` 覆盖响应体读取阶段。安装后缓存到本机 `data/skills/<id>.json`，并生成 `purpose`、`styleProfile` 与 16:9 `sample`；安装 / 刷新失败给出可读中文错误，不阻塞已有功能。
- **如何生效**：技能内容作为设计指导注入 AI 系统提示（不执行仓库中的任何代码）；在文稿转 PPT 中，所选技能还会参与主题、覆盖参数、版式偏好与生成提示的合成。安装后可在技能面板逐项开关、查看全文、重新下载、删除；已安装技能的 `enabledSkillIds` 随项目 JSON 保存。

![Skill Market · 设计技能市场](docs/screenshots/23-skill-market.png)

![设计技能中心 · 内置 8 个风格 Skill](docs/screenshots/16-skills.png)

### 4.7 演示模式与独立 HTML 导出

- **编辑器内演示**：点击顶栏「演示」或 F5，以 iframe 加载与导出完全一致的 `exportRuntime` 运行时；支持从当前页开始播放、顶部悬浮控制（提示 / 全屏 / 退出）。
- **演示运行时能力**：
  - 翻页：`→ / ↓ / Space / Enter / PageDown` 下一页（先播放当前页动画组）；`← / ↑ / PageUp / Backspace` 上一页；`Home / End` 首尾页；数字键 `1–9` 跳页。
  - 动画与切换：每页元素动画按顺序分组播放；7 种页面切换；`R` 重播本页动画；`S` 跳过本页剩余动画。
  - 放映辅助：`O` 幻灯片总览（缩略图网格，方向键选页）、`N` 演讲备注浮层、`P` / `L` 激光笔、`B` / `.` 黑屏、`F` 全屏、`?` / `H` 快捷键帮助、`Esc` 逐层退出浮层/全屏并通知父页面关闭演示。
  - HUD：自动隐藏的底部控制条，含上一页/下一页、页码、计时器、总览、备注、激光笔、全屏、帮助。
  - 触屏：左右滑动翻页；点击画布空白也可翻页。
- **独立 HTML 导出**：顶栏「导出 HTML」→ 内联全部 CSS、主题变量、幻灯片 HTML、动画引擎、演示运行时和项目数据（含演讲备注可选是否包含），生成 **单个 `.html` 文件**；无 CDN、无外链字体/脚本/图片；图片以 data URL 内联；断网双击即可放映。导出面板显示页数、元素动画数、备注数、预估文件大小，支持复制 HTML、新窗口预览、下载 HTML（桌面版走系统「另存为」对话框）。
- **v1 范围说明**：按产品设计，v1 **只提供独立 HTML 导出与演示模式**，不包含 PDF / PNG / PPTX 导出；2.0 规划加入视频编辑器能力。

![导出独立 HTML](docs/screenshots/13-export.png)

### 4.8 HTML 文件导入与按页切分

顶栏「导入 HTML」或项目中心的「导入 HTML 文件」打开导入弹窗，把任意单文件网页演示拆成可编辑的幻灯片：

- **自动识别分页结构**（按优先级）：自定义 CSS 选择器 → reveal.js（`.reveal .slides > section`，支持纵向 section 展开）→ 常见幻灯片类名/属性（`.slide`、`[data-slide]`、`.ppt-slide`、`.presentation-slide`、`.html-slide`、`.page-slide` 等）→ `<section>`（2 个以上，或占正文主体）→ slide/page 类名同父分组 → 常见演示容器（`.slides`、`.deck`、`.presentation`、`#app`、`main` 等）的直接子元素 → `<hr>` 分页 → 整页作为 1 页。
- **自定义切分**：在「切分方式」输入任意 CSS 选择器（如 `#deck > .slide`、`.panel`），即时重新分页；无匹配或语法错误会在弹窗内给出中文提示，点「自动识别」恢复。
- **实时预览**：左侧分页列表（页码 + 标题），右侧 iframe 按 1280×720 等比缩放实时预览每一页原貌。
- **保留原始样式、适配固定舞台**：提取 `<head>/<body>` 全局 CSS、本地 `<link rel="stylesheet">` 与页面内 `<style>`；CSS 中的 `html/body/:root` 映射到导入根节点，普通选择器加作用域前缀避免串页；`vw/vh/vmin/vmax/dvh` 等视口单位自动换算为 1280×720 像素；原 CSS 属性（如 `padding`、`::before` 装饰、自定义卡片定位）优先保留。
- **资源内联**：可同时选择多张本地图片、CSS 等「素材文件」，按相对路径/文件名把 `src`、`srcset`、`poster`、`style="url(...)"`、CSS `url()` 中的引用替换为 data URL；本地 CSS 文件可内联并递归处理 `@import`（最多 2 层）；缺失素材用透明占位并列出警告，远程资源保留并计数提示。
- **安全与提示**：导入时移除 `<script>` 与内联事件（不执行原网页 JS），在弹窗摘要与警告中明确告知；CSS 注释与脚本统计、已内联资源、外部资源、未找到资源、CSS 体积一目了然。
- **两种导入方式**：「新建项目」（可填项目名）或「追加到当前项目」（作为新页面加到末尾，可一键撤销）。
- **导入后照常编辑**：导入页标记为 `HTML 导入` 类型，使用独立的 raw 主题渲染（只保留基础布局重置，不加主题装饰）；每个元素自动标注 `data-pid`，可双击改字、拖动/缩放（包括定位卡片内部的嵌套元素）、方向键微调、在属性/代码面板修改、添加动画、用 AI 改写或让 AI 插入新元素；撤销/重做、自动保存、演示与导出均完整支持，导出的独立 HTML 同样保留导入页原貌与内联资源。

![HTML 导入弹窗](docs/screenshots/20-import-html.png)

![导入后的编辑器](docs/screenshots/21-imported-editor.png)

### 4.9 文稿转 PPT：上传原文件 + 风格 Skill / 一句话 → 一键生成或重构

顶栏「文稿转 PPT」打开四步向导，把 **文稿 / 论文 / 文章 / PPT** 变成可直接继续编辑的 HTML 演示，或按新风格重构当前项目（完整设计说明见 [`docs/DOCDECK.md`](docs/DOCDECK.md)）：

- **① 选择内容**：拖拽 / 选择原文件（`.docx / .pptx / .pdf / .md / .markdown / .txt / .html / .htm`，单文件 ≤ 30 MB），或直接粘贴文稿，或选择「重构当前项目」；解析由本地 `POST /api/extract` 完成（DOCX / PPTX 走自写轻量 ZIP + OOXML，PDF 走 `pdfjs-dist` legacy build，Markdown / TXT / HTML 走文本结构解析），统一输出 `blocks / outline / meta`，不依赖 Office 或 Python，上传文件不落盘。解析完成展示标题、字数、表格数、目录与页数。
- **② 配置风格 Skill 或描述风格**：左栏为技能卡片（每个 Skill 都写明「作用」并附 16:9 效果样例，支持全部 / 内置 / 已安装 / Skill Market 筛选与搜索、未安装技能可「下载并选用」）；最多选择 3 个技能并可设主风格（1 号为主，主题由主技能决定，其余补足版式与叙事）；「AI 帮挑和搭配」根据文稿类型、关键数字、表格与风格描述推荐 1–3 个 Skill 并给出理由（模型失败或返回非法 id 自动回退本地启发式推荐）；右栏提供 8 个风格预设、自然语言风格输入、补充风格词 chips（如 `+ 深蓝学术答辩风`、`+ 黑场发布会`、`+ 衬线`、`+ 紧凑`）与「合成风格实时预览」——自然语言可映射主题、强调色、衬线 / 等宽 / 手写字体、直角 / 圆角与密度，显式主题词会覆盖主 Skill 主题，且同屏渲染 16:9 样例。
- **③ 生成选项**：项目名称、页数（自动 / 6 / 8 / 10 / 12 / 16）、生成动画、演讲者备注；重构时可选择「重新编排版式」（关闭则只应用主题与风格覆盖）；已配置模型时可开启「AI 深度改写」并填写额外要求，未配置模型时使用无需 Key 的离线结构化引擎；生成过程显示阶段进度并可取消。
- **④ 预览并应用**：大图预览 + 缩略页列表（可点选查看标题、版式类型与演讲者备注），展示引擎来源（AI 深度改写 / 离线结构化引擎）、主题与所选技能；可「应用并打开新项目」，或「应用到当前项目」（可撤销重构，进入历史栈，Ctrl+Z 可恢复原页面）。AI 改写失败会自动降级离线引擎并在结果页显示原因，不中断流程。
- **离线结构化引擎能做什么**：按标题层级切分章节（长文稿 5–11 页自动目标，指定页数时自动合并 / 拆分小节，必要时生成目录页与结尾页），按内容识别并选择版式——封面、目录、观点宣言、三栏支柱、双栏要点、关键指标、柱状图、四步流程、时间线、前后对比、表格、引用、结尾；自动提取百分比 / 倍数 / 量词等指标（过滤年份与否定语境）、把原文字句写入演讲者备注、按版式生成默认元素动画；正文页直接写入 1280×720 固定舞台 HTML 并带 `data-pid`，应用后照常双击改字、拖动、改属性、改代码、加动画、演示与导出。
- **新项目可追溯**：项目 JSON 记录 `generatedFrom`（原文件名、类型、字数、生成时间、引擎、风格描述、技能名）与 `enabledSkillIds`，项目记忆自动写入来源事实、技能决策与风格约定。
- **支持的输入**：DOCX（标题样式 / 段落 / 列表 / 表格）、PPTX（按原幻灯片标题、要点、表格、备注映射）、PDF（文本流重建段落，损坏 / 加密会给出可读错误）、Markdown、TXT、HTML；旧版 `.doc / .ppt` 会提示另存为 `.docx / .pptx`；扫描版 PDF 暂不做 OCR。

| 配置风格 Skill + 自然语言实时预览 | 生成结果预览（大图 + 缩略页 + 备注） |
| --- | --- |
| ![文稿转 PPT · 配置风格](docs/screenshots/24-docdeck-style.png) | ![文稿转 PPT · 结果预览](docs/screenshots/25-docdeck-result.png) |

| 应用并打开新项目（可继续编辑） | 重构当前项目（可撤销） |
| --- | --- |
| ![文稿转 PPT · 应用新项目](docs/screenshots/26-docdeck-applied.png) | ![文稿转 PPT · 重构](docs/screenshots/27-docdeck-refactored.png) |

### 4.10 Skill Market：技能上架与定时更新

- **市场目录**：4 个精选 GitHub 技能 + 通过 GitHub 搜索 API 按多组关键词发现的演示 / 幻灯片相关仓库（`slides`、`ppt`、`presentation`、`keynote`、`powerpoint`、`幻灯片` 等，过滤归档 / 禁用 / stars < 8 / 不相关仓库，最多 12 个，总市场上限 16），缓存于 `data/skill-market.json`；GitHub 不可用时自动回退本地缓存或 4 个精选基线，不阻塞编辑器。
- **定时刷新与自动更新**：服务启动后默认每 6 小时检查一次 GitHub（可用 `POWERHTML_SKILL_MARKET_INTERVAL_MS` 调整、`POWERHTML_SKILL_MARKET_AUTO=0` 关闭，`GITHUB_TOKEN` / `POWERHTML_GITHUB_TOKEN` 提高 API 限额）；刷新时更新 stars / 分支 / 最近推送 / 许可，并对已安装且上游 `pushed_at` 有变化的技能自动重新下载（`autoUpdated` 记录在刷新结果中，`autoUpdate: false` 的技能跳过）。
- **技能卡片**：每个技能都有 `purpose`（「作用」说明）与 16:9 `sample` 样例预览（`SkillSamplePreview`），可查看仓库、许可、Stars；市场条目安装后立即出现在「已安装」和「文稿转 PPT → 配置风格」列表中。
- **接口**：`GET /api/skills`（目录 + 已安装 + 市场状态）、`POST /api/skills/market/refresh`（刷新市场 / 自动更新）、`POST /api/skills/install`（`{id}` 精选 / `{marketId}` 市场条目 / `{repoUrl}` 任意 GitHub 仓库）、`POST /api/skills/update-all`（重新下载全部已安装）、`DELETE /api/skills/:id`；除定时任务外，也可随时在界面点「刷新市场」「更新已安装」手动触发。
- **下载可靠性**：优先走 `api.github.com/repos/:owner/:repo/contents/:path?ref=branch`（`Accept: application/vnd.github.raw+json`），失败 / 限流再降级 `raw.githubusercontent.com`；`AbortSignal.timeout` 覆盖响应头与响应体读取；同一分支多个文件并行拉取。

### 4.11 项目中心与数据管理

- 顶栏文件夹图标打开「项目中心」：新建空白演示（选名称与主题）、导入 HTML 文件、打开示例项目、导入项目 JSON、打开历史项目、删除项目（带确认）。
- 每次修改后 420ms 自动保存到本地服务（状态显示「保存中… / 已保存 / 保存失败」）；切换页面/关闭前会强制落盘；所有项目独立保存页面、对话、记忆、技能配置、素材与历史。
- 项目可导出/导入 JSON，便于备份和跨机器迁移。

![项目中心](docs/screenshots/17-hub.png)

---

## 5. 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl+S` | 立即保存当前项目 |
| `Ctrl+Z` | 撤销 |
| `Ctrl+Shift+Z` / `Ctrl+Y` | 重做 |
| `F5` | 进入 / 退出演示模式 |
| `Ctrl+↑` / `Ctrl+↓` | 上一页 / 下一页 |
| `Ctrl+D` | 复制选中元素 |
| `Delete` / `Backspace` | 删除选中元素 |
| `Esc` | 退出框选区域模式 → 取消选中 → 关闭弹窗 |
| 方向键 | 微调选中元素位置（1px，Shift 10px） |
| 双击元素 | 行内编辑文字；`Ctrl+Enter` 完成、`Esc` 取消 |
| 演示模式 | `→/Space` 下一步 · `←` 上一步 · `O` 总览 · `N` 备注 · `P` 激光笔 · `B` 黑屏 · `F` 全屏 · `R` 重播 · `S` 跳过动画 · `?` 帮助 · `Esc` 退出 |

> 输入框、文本域、CodeMirror 编辑器聚焦时，编辑类快捷键会自动让位给文本输入；`Ctrl+S` 始终可用。

---

## 6. 技术架构

```
PowerHTML/
├── index.html                 入口页（含 favicon）
├── vite.config.js             Vite + React 构建配置（base './'，/api 代理到 4173）
├── package.json               依赖与脚本
├── server/
│   ├── index.mjs              Express 本地服务：项目 / 设置 / 技能与市场 / 文档解析 / OpenAI 兼容代理 / 静态站点
│   ├── extract.mjs            DOCX / PPTX / PDF / MD / TXT / HTML 解析 → 统一 blocks / outline / meta
│   ├── skill-catalog.mjs      4 个精选 GitHub 技能 + GitHub 搜索关键词 + 风格画像推断（guessMarketProfile）
│   └── market.mjs             Skill Market：GitHub 刷新 / 发现去重 / 缓存 / 6 小时定时 / 已安装技能自动更新
├── electron/
│   ├── main.cjs               Electron 主进程：单实例、启动内置服务(port 0)、窗口、IPC 保存/打开文件
│   └── preload.cjs            contextBridge 暴露 window.powerhtml（isDesktop / saveFile / openTextFile / appInfo）
├── src/
│   ├── main.jsx               React 挂载入口
│   ├── App.jsx                应用状态机：项目/页面/选择/历史/撤销重做/AI 对话/弹窗/快捷键/演示/文稿转 PPT
│   ├── api.js                 前端 API 封装（项目/设置/技能/市场/文档解析/流式 Chat Completions 解析）
│   ├── docDeck.js             文稿转 PPT 引擎：风格推断与合成 / 指标提取 / 离线结构化生成 / 重构 / Skill 推荐 / AI 改写与校验
│   ├── themes.js              8 套主题、主题变量、基础设计 CSS、参数覆盖、raw 导入隔离样式
│   ├── htmlImport.js          HTML 导入引擎：结构识别/自定义选择器分页、CSS 作用域与视口换算、资源内联、raw 页面生成
│   ├── templates.js           15 种版式、示例内容、大纲解析、整套生成、示例/空白项目、默认动画
│   ├── slideDom.js            Shadow DOM 挂载、data-pid 标注、元素信息读取、HTML 补丁/删除/追加
│   ├── engine.js              26 种动画、7 种缓动、时间轴分组、SlideAnimator（rAF 纯函数驱动）
│   ├── export.js              独立 HTML 构建（内联运行时/引擎/主题/数据）、新窗口预览
│   ├── exportRuntime.js       导出/演示运行时（iframe 与独立文件共用，含 HUD、总览、备注、激光笔、黑屏）
│   ├── agent.js               8 个内置风格 Skill、系统提示、11 个工具、云端多轮 Agent Loop、JSON 降级协议、离线模板 Copilot
│   ├── present.jsx            编辑器内演示浮层（iframe 封装 + 全屏/退出）
│   ├── icons.jsx              内置 80+ 线性 SVG 图标
│   ├── utils.js               HTML 清洗、转义、Markdown 渲染、文件读写、剪贴板/下载等
│   ├── styles.css             深色专业工作台设计系统（约 1900 行，含文稿转 PPT 与 Skill Market 样式，响应式）
│   └── components/
│       ├── Canvas.jsx         固定舞台画布：选择/拖动/吸附/缩放/行内改字/框选/AI 区域/动画预览/缩略图同步
│       ├── SlideRail.jsx      缩略图列表与拖拽排序
│       ├── CodeEditor.jsx     CodeMirror 6 封装（HTML/CSS 高亮、主题）
│       ├── CodeTab.jsx        代码页：dirty 标记、统计、还原、应用到画布
│       ├── Inspector.jsx      属性面板：页面设置 / 选中元素 / 插入元素
│       ├── AnimationPanel.jsx 动画面板：列表、参数、自动编排、预览、清空
│       ├── RightPanel.jsx     右侧三 Tab 壳
│       ├── AIPanel.jsx        AI 创作台：上下文、对话流、流式状态、附件、动作回执、记忆入口
│       ├── Modals.jsx         通用 Modal、模板库、模板工坊、主题、导出、设置
│       ├── HtmlImportModal.jsx HTML 导入弹窗：拖拽选文件、素材多选、选择器、分页列表与实时预览
│       ├── DocDeckModal.jsx   文稿转 PPT 四步向导：上传/粘贴/重构 → Skill 配置与实时预览 → 选项 → 结果预览与应用
│       ├── SkillSamplePreview.jsx  16:9 技能效果样例预览（挂在弹窗卡片中，按容器宽度缩放）
│       ├── SkillsModal.jsx    Skill Market + 内置技能 + 已安装管理（作用说明、样例、刷新市场、更新全部、自定义 URL 安装）
│       └── MoreModals.jsx     项目记忆、历史、项目中心、快捷键（及旧版技能弹窗 LegacySkillsModal 兼容导出）
├── scripts/
│   ├── test-e2e.mjs           21 步端到端自动化测试（Playwright + 本地 Edge + 隔离数据目录 + Mock LLM）
│   ├── test-import.mjs        8 步 HTML 导入/分页/编辑/追加/导出/持久化端到端测试
│   ├── test-extract.mjs       23 项 DOCX / PPTX / PDF / MD / TXT / HTML 解析与错误处理测试
│   ├── test-docdeck.mjs       46 项文稿转 PPT 引擎 + 推荐 + AI Mock + Skill Market API 测试（无外网）
│   ├── test-desktop.mjs       打包后 Windows 桌面版 CDP 冒烟测试
│   ├── mock-llm.mjs           本地 OpenAI 兼容流式 Mock 模型（3 轮工具循环 / 错误模拟 / 纯文本模式）
│   ├── package-win.mjs        Windows 桌面版打包脚本（@electron/packager + zip）
│   └── make-icon.py           图标生成脚本（build/icon.ico、build/icon.png、public/favicon.png）
├── build/icon.ico             应用图标
├── docs/RESEARCH.md           GitHub 调研与复用说明
├── docs/DOCDECK.md            文稿转 PPT 与 Skill Market 设计 / 接口 / 规则 / 测试说明
├── docs/screenshots/          自动化测试生成的产品截图
├── video/                     项目介绍视频工程（源码 / 旁白 / 配乐 / 成片 / 文档）
├── dist/                      前端构建产物
├── data/                      浏览器版运行时数据（首次运行自动生成）
├── test-artifacts/            E2E 报告、导出样例与截图
└── release/                   Windows 桌面版输出（PowerHTML/ 与 PowerHTML-Windows-x64.zip）
```

**关键设计决策**

- **页面渲染隔离**：每页 HTML 挂载到独立 Shadow DOM，主题 CSS 变量与基础设计 CSS 注入 shadow root；页面根节点统一 `.slide`，带 `data-pid` 的元素可被选择、动画和 AI 引用。
- **HTML 即唯一数据源**：画布交互不维护第二份场景图，而是直接对 HTML 做补丁（`patchSlideHtml` / `deletePidFromHtml` / `appendElementHtml` / `serializeShadowHtml`），因此手动编辑与 AI 修改永远落在同一份 HTML 上，无同步冲突。
- **撤销/重做**：每次 mutate 前对 `{name, theme, slides, memory, enabledSkillIds, importMeta}` 做深拷贝快照；最多 80 条；时间旅行时清空选择、恢复项目名输入、校正当前页；历史随项目 JSON 持久化。
- **导入隔离（raw 页面）**：导入页不套用主题装饰，只用 `RAW_DESIGN_CSS` 提供 1280×720 舞台基础重置；原样式经 CSSOM 作用域化（`html/body/:root` → `.phtml-import-root`，普通选择器加前缀提升优先级，`@media/@supports/@layer/@container` 递归处理，支持简单 CSS nesting），并以克隆祖先链包裹页面以保留 `.deck > .slide` 等层级选择器。编辑仍复用同一套 `data-pid` 画布补丁，导出运行时按 `raw` 标记注入 `rawThemeCss`，所以「导入原貌 = 画布 = 演示 = 独立 HTML」。
- **AI 与 UI 解耦**：`runCloudAgent(ctx)` 只通过 `ctx` 注入 `mutate / getProject / lastHistoryId / setCurrentSlideId / undo / redo`，工具执行全部走与手动编辑相同的 mutate 通道，因此自动拥有历史快照、撤销、持久化与回滚能力。
- **演示运行时同源**：编辑器内演示与导出 HTML 共用 `exportRuntime` 字符串；`export.js` 内联 `engine.js` 时去掉 `import/export` 语句，保证行为一致。
- **服务端代理**：前端不直接请求模型厂商域名，统一走本地 `/api/ai/chat` SSE 代理，规避浏览器 CORS 并统一错误透传；本地 `localhost / 127.0.0.1 / ::1` 地址免 API Key（适配 Ollama / LM Studio / 本地 Mock）。
- **文稿转 PPT 双引擎**：`generateDocumentDeck` 是新项目生成与当前项目重构的唯一入口——`aiEnabled` 时先调 `generateDeckWithAI`（严格 JSON schema → 字段校验裁剪 → 强制首尾封面 / 结尾 → 页数上限），任何异常（含非法 JSON、上游报错）都回退 `buildOfflineDeck` 并在结果里带 `warning`；离线引擎完全由确定性规则驱动，无 Key 可用、可测试、可复现。生成结果统一落到项目现有数据模型（`slides[].kind/html/notes/animations`、`theme`、`enabledSkillIds`、`memory`、`generatedFrom`），因此后续编辑、撤销、演示、导出无需任何特殊分支。
- **风格即数据**：自然语言与 Skill 都先归一为 `{ themeId, overrides, preferLayouts, styleText, promptFragments }` 风格计划，实时预览、离线模板、AI 提示词、项目记忆全部消费同一份计划，避免「预览与生成不一致」；覆盖参数沿用主题系统的 5 个维度（强调色 / 背景色 / 正文色 / 字体气质 / 圆角 / 密度），不改主题本体。
- **Skill Market 可降级**：市场缓存 `data/skill-market.json`；刷新时精选元数据与搜索发现各自 `Promise.allSettled`，部分失败只记入 `lastError`，全部失败仍返回 4 个精选基线；已安装技能在刷新时按 `pushed_at` 差异自动更新。下载优先 GitHub Contents API、失败降级 raw，超时覆盖响应体阶段，解决直连 `raw.githubusercontent.com` 在部分网络下挂起的问题。
- **文档解析零重依赖**：DOCX / PPTX 用 `node:zlib` + 手写 OOXML 解析替代 `mammoth` / LibreOffice，PDF 仅引入 `pdfjs-dist` legacy build；服务端与前端共享同一份 `blocks` 结构，不依赖系统已安装 Office。

---

## 7. 测试与验证

```bash
npm run build
npm run test:unit     # 解析 23 项 + 文稿转 PPT / Skill Market 46 项（无浏览器、无外网）
npm run test:e2e      # 21 步浏览器端到端（需先 build）
```

`scripts/test-e2e.mjs` 会启动独立数据目录的本地服务与 `mock-llm.mjs`，用无头 Edge（Playwright）跑完整 21 步：

1. 首屏加载与 9 页示例项目
2. 缩略图与 Ctrl+↑/↓ 切页
3. 画布选中、双击行内改字、撤销
4. 画布拖动、吸附、撤销
5. 属性面板改字、撤销
5B. 插入标题元素、Delete 删除、两次撤销
5C. AI 框选区域模式与区域标签
6. 代码页 CodeMirror 编辑 HTML → 应用 → 撤销
7. 动画面板清空、自动编排、撤销恢复
8. 模板库 15 种版式并插入页面、撤销
9. 主题弹窗切换墨刊并验证主题变量、撤销恢复
10. 模板工坊生成整套演示、撤销恢复（含项目名）
11. 项目级记忆手动新增、保存、计数更新
12. Mock LLM 3 轮工具调用（get_slide → update_slide + remember_fact → 总结），验证画布出现标记、动作回执、记忆写入、按消息回滚精确恢复
13. 上游 500 错误提示气泡与「打开连接设置」
14. 编辑器内演示 iframe：`window.__phtml` 翻页、总览、跳过动画、退出
15. 导出独立 HTML 下载：断言无外链脚本/样式/CDN；新页面 `file://` 离线打开，翻页、总览、跳页、零外部请求、零报错
16. 设置、Skill Market（默认市场页：4 个精选技能卡片均含「作用」与 16:9 样例、刷新/筛选/搜索；内置 8 个技能与 8 个样例；已安装 / 自定义 URL 安装区）、快捷键、项目中心弹窗
17. 无 Key 离线模板 Agent（「新增一页流程页」）生成新页、撤销、检查持久化（页面/记忆/历史/对话）
18. 文稿转 PPT：粘贴 Markdown → 本地解析 → 本地推荐与 AI 搭配入口 → 选择 / 替换 Skill → 风格预设与中文实时预览 → 离线生成（7 页左右）→ 应用并打开新项目（API 校验 `generatedFrom` / `enabledSkillIds` / `data-pid`）→ 重构当前项目（API 校验历史含「文稿重构」）→ Ctrl+Z 撤销恢复原页数
19. 运行期无未预期 console/page error

测试输出位于 `test-artifacts/`：`e2e-report.json`、`export-standalone.html` 与步骤截图（同步精选到 `docs/screenshots/`，包括 `23-skill-market.png`、`24-docdeck-style.png`、`25-docdeck-result.png`、`26-docdeck-applied.png`、`27-docdeck-refactored.png`）。

专项测试（均不依赖浏览器与外网）：

- `npm run test:extract`（`scripts/test-extract.mjs`，23 项）：DOCX（标题样式 / 段落 / 列表 / 表格）、PPTX（幻灯片 / 备注 / 表格）、PDF（正文 / 标题 / 加密 / 损坏）、Markdown、TXT、HTML 解析，旧版 `.doc / .ppt` 提示与损坏 PDF 拒绝。
- `npm run test:docdeck`（`scripts/test-docdeck.mjs`，46 项）：
  - **风格**：自然语言主题 / 颜色 / 衬线 / 等宽 / 圆角 / 密度识别，Skill 主题与多 Skill 覆盖合并，显式风格词才覆盖 Skill 主题，非法主题回退；
  - **指标提取**：百分比 / 量词 / 年份过滤 / 否定语境 / 去重；
  - **离线引擎**：真实 Markdown 解析结果 → 7 页论文演示（cover → agenda → statement / process / bars / table → closing），逐条校验 `pageMode` 6 / 4 页、关闭动画与备注、PPTX 按原幻灯片映射、14 小节长文稿页数上限、空文稿与对比版式；
  - **推荐**：论文 / 教学 / 技术 / 品牌 / 设计场景匹配，空技能列表优雅返回；AI 搭配 Mock 成功解析、过滤非法 id、失败降级本地推荐；
  - **AI 深度改写 Mock**：合法 JSON 四页生成并保留原文数据与备注；缺封面 / 结尾自动补全；未知版式回退 `statement`、超长标题裁剪、中途 `cover` 不重复；`pageMode=4` 裁剪 8 页并保留结尾；非法 JSON 与页数不足抛错；统一入口在 AI 成功与失败降级两条路径下校验 `source / warning / generatedFrom / enabledSkillIds / memory`；
  - **HTTP API + Skill Market**（通过 `startServer({ marketFetch, githubFetch })` 注入 GitHub Mock）：`/api/extract` 成功 / 400 / 422；`/api/skills` 无缓存基线（4 个精选，每项有 `purpose` 与 `sample`）；刷新全失败仍 200 返回基线 + `lastError`；刷新成功更新精选元数据并从搜索发现相关仓库（过滤无关仓库）；`{marketId}` 安装发现的技能写入 `skills/<id>.json`；上游 `pushed_at` 变化后刷新自动更新（`autoUpdated`）；`update-all`；删除与 404 / 400 校验。

HTML 导入专项测试（`npm run test:import`，独立夹具位于 `test-artifacts/import-fixtures/`）覆盖 8 步：

1. 打开导入弹窗，加载 `.slide` 结构 HTML + 本地 SVG 素材：自动分页 4 页、摘要统计、实时预览样式还原（`100vw/100vh` → 1280×720、`::before` 装饰、data URL 图片、脚本移除）
2. 分页切换预览与页面级 `<style>` 生效；自定义选择器切分、无匹配/语法错误提示与「自动识别」恢复
3. 导入为新项目：raw 主题、舞台/根节点/容器 1280×720、原 CSS 颜色字号、`data-pid` 标注、原脚本未执行
4. 双击改字与撤销；`position:relative` 卡片内嵌套元素拖动与撤销（验证相对定位祖先坐标换算）；局部样式保留
5. 追加导入 `<section>` 结构并撤销；reveal.js 纵向分页展开、`<hr>` 分页、自定义 `.panel` 选择器识别
6. 导出独立 HTML：包含 `raw` 标记与 `rawThemeCss`、无外链；`file://` 离线打开验证导入页原貌与零外部请求
7. 刷新后数据持久化：`raw` / `kind=imported` / 原貌 HTML / 内联图片 / `importMeta` 来源信息
8. 运行时无页面异常与控制台错误

其他已验证项：

- GitHub 技能真实网络下载：`POST /api/skills/market/refresh` 在开发机网络下 4 秒左右返回 12 条目录（4 精选 + 8 发现，`sources.meta/search` 均为 ok）；`POST /api/skills/install {marketId:"frontend-slides"}` 约 5.5 秒安装成功（5 个文件、`entryType: curated`）；`POST /api/skills/update-all` 约 1 秒；`DELETE` 正常。下载优先 GitHub Contents API，避免本机网络直连 `raw.githubusercontent.com` 超时。
- Mock LLM 模拟真实 OpenAI SSE 流式工具调用分片，不消耗外部 token；`test:docdeck` 另用 `fetch` Mock 验证 AI 深度改写与 AI 技能搭配的成功 / 失败降级路径。
- Windows 桌面版打包与启动：`npm run package:win` 生成 `release/PowerHTML/Power HTML.exe` 与 zip；`npm run test:desktop` 使用隔离临时数据目录启动打包后的 exe 并通过 CDP 验证应用加载、Electron 44.4.5 运行时、9 页示例、`window.powerhtml.isDesktop === true`、preload 三个接口（`saveFile` / `openTextFile` / `appInfo`）、打开「导入 HTML」弹窗上传本地 HTML 自动识别 2 页并实时预览（不落盘）、无 console/page 报错，截图见 `docs/screenshots/19-desktop.png`。

---

## 8. GitHub 调研与复用（概览）

完整调研笔记见 [`docs/RESEARCH.md`](docs/RESEARCH.md)。原则：**学习功能设计与交互范式、复用 MIT 等宽松许可项目的思路与可借鉴代码；AGPL 项目只做功能对标，不复制任何代码**。

| 项目 | 许可 | 借鉴/复用的设计 | 落地位置 |
| --- | --- | --- | --- |
| [pipipi-pikachu/PPTist](https://github.com/pipipi-pikachu/PPTist) | AGPL-3.0（仅功能对标） | Web 幻灯片编辑器功能清单：缩略图、画布选中/缩放/吸附、属性面板、历史、动画列表、演示者视图、模板库 | 整体编辑器工作流与功能对标，不复制代码 |
| [hakimel/reveal.js](https://github.com/hakimel/reveal.js) | MIT | HTML 演示的键盘导航、总览、演讲备注、URL/页码驱动、触屏翻页；`.reveal .slides > section` 纵向分页结构被导入器识别并展开 | `exportRuntime.js` 的键盘映射、总览、备注、HUD 交互；`src/htmlImport.js` reveal 分页识别 |
| [slidevjs/slidev](https://github.com/slidevjs/slidev) | MIT | 「幻灯片即代码」、左右编辑-预览工作流、主题变量化、演示者工具 | 代码页 + 画布联动、主题系统、演示辅助 |
| [zarazhangrui/frontend-slides](https://github.com/zarazhangrui/frontend-slides) | MIT | 16:9 视觉规范、风格发现、成套设计系统分类 | 模板设计原则、内置 Frontend Slides 技能、技能目录 |
| [op7418/guizang-ppt-skill](https://github.com/op7418/guizang-ppt-skill) | 见仓库 | 电子杂志 × 电子墨水视觉语法、设计 skill 文档结构 | 主题配色与排版气质、技能目录与内置技能 |
| [zarazhangrui/beautiful-html-templates](https://github.com/zarazhangrui/beautiful-html-templates) | MIT | 多套大胆 HTML 设计系统作为风格库 | 技能目录、主题灵感、模板工坊版式气质 |
| [earendil-works/pi](https://github.com/earendil-works/pi) | MIT | 极简 agent harness：消息循环、工具调用、流式输出、上下文注入 | `src/agent.js` 多轮 Agent Loop 与工具协议 |
| `vibe-knowledge-film`（本地技能） | 内部参考 | 固定舞台、唯一时间轴、动画为时间纯函数、零 CSS transition | `src/engine.js`、`src/exportRuntime.js` 动画引擎 |

---

## 9. 构建与打包

```bash
npm run build         # 构建前端
npm run start         # 浏览器版本地服务（默认 4173）
npm run desktop       # 构建并以 Electron 开发方式启动桌面窗口
npm run package:win   # 打包 Windows 绿色版到 release/PowerHTML/ 并生成 zip
npm run test:unit     # 解析（23 项）+ 文稿转 PPT / Skill Market（46 项）专项测试
npm run test:e2e      # 浏览器端到端测试（21 步）
npm run test:import   # HTML 导入与按页切分端到端测试（8 步）
npm run test:desktop  # 打包后的 Windows 桌面版 CDP 冒烟测试

# 项目介绍视频（见 video/README.md）
cd video && npm install
npm run render:all    # 时间轴 → 音频 → 双画幅逐帧渲染/编码 → QA
```

打包说明：

- `package:win` 使用 `@electron/packager`，优先读取本机 `%LOCALAPPDATA%\electron\Cache` 中的 `electron-v44.4.5-win32-x64.zip`（离线可打包）；缓存不存在时自动联网下载。
- 采用 `asar: false` 以保证 `server/index.mjs`（ESM 动态 import）与 express 在打包后稳定加载；仅保留生产依赖（express 及其依赖）与运行所需文件（`dist/`、`server/`、`electron/`、`build/icon.ico`、`package.json`）。
- 图标由 `scripts/make-icon.py` 生成（酸性黄绿圆角方块 + 黑色几何 P + 珊瑚橙点睛方块），同时写入 exe 资源图标与网页 favicon。

---

## 10. v1 边界与 2.0 规划

- **v1 已交付**：页面级可视化编辑、HTML/CSS 代码编辑、元素动画与顺序、页面切换、8 主题与参数覆盖、15 版式与模板工坊、兼容 OpenAI 的 Agent + 项目级记忆 + 技能、多步历史/撤销/按消息回滚、编辑器内演示、独立 HTML 导出、**HTML 文件导入与按页切分编辑**（自动识别 / 自定义选择器 / 素材内联 / 追加导入 / 原貌保留与二次编辑）、**文稿 / 论文 / 文章 / PPT 一键生成与重构 HTML 演示**（DOCX / PPTX / PDF / MD / TXT / HTML 解析、多风格 Skill + 自然语言融合、AI 帮挑与 AI 深度改写、离线结构化引擎、可撤销重构）、**Skill Market**（作用说明 + 16:9 样例、GitHub 发现、6 小时定时刷新与自动更新、自定义仓库安装）、项目中心与 JSON 导入导出、Windows 桌面版 + 本地浏览器版。
- **v1 不包含**（按设计稿确认）：PDF / PNG / PPTX 导出、多人实时协作、云端账号同步；文稿转 PPT 为「导入 / 生成」方向，不提供 PPTX 导出；扫描版 PDF 不做 OCR，旧版 `.doc / .ppt` 需先另存为 OOXML 格式。
- **2.0 规划**：按设计稿加入 **视频编辑器** 能力——时间轴轨道、关键帧、音视频素材与旁白、镜头转场与录屏/配音导出，把「静态演示」扩展为「可播放的知识视频」。

---

## 11. 许可与致谢

- 本项目代码采用 MIT License（见 `LICENSE`）。
- 内置技能文档与可安装目录内容来自各自开源仓库，遵循原仓库许可；安装到本机的内容请遵循对应仓库许可。
- 感谢 PPTist、reveal.js、Slidev、Frontend Slides、归藏 PPT Skill、Beautiful HTML Templates、Pi 以及 `vibe-knowledge-film` 对交互与架构设计的启发。
- 项目介绍视频借鉴了 GitHub 上 `vibe-knowledge-film`、`garden-skills/web-video-presentation`、`remotion-dev/skills`、`video-shotcraft`、`project-showcase` 等开源 skill 的方法论（详见 [`video/docs/SKILL_RESEARCH.md`](video/docs/SKILL_RESEARCH.md)）；成片画面、文案、配乐与音效均为原创。
- 图标为内联自绘 SVG；字体使用系统字体栈（PingFang SC / Microsoft YaHei / Noto Sans SC + 各主题字体族），不依赖外链字体。

---

**Power HTML v1.0 — 把每一页，做成作品。**