# Power HTML · GitHub 调研与设计借鉴

> 目标：在做一款「专业 HTML PPT 创作与编辑软件」之前，先弄清 2024–2026 年开源社区已经验证过的交互范式、设计语言与 Agent 架构，再决定哪些可以直接借鉴、哪些必须自己实现，并明确许可证边界。

## 1. 调研范围与方法

调研分四条线：

1. **Web 幻灯片编辑器（功能对标）**：PPTist、Slidev、reveal.js
2. **HTML 演示设计系统与设计 Skill**：Frontend Slides、归藏 PPT Skill、Beautiful HTML Templates
3. **AI Agent 架构**：Pi（`earendil-works/pi`）的极简 agent harness
4. **动画与时间轴工程方法**：本地技能 `vibe-knowledge-film` 的固定舞台 + 纯时间函数思路

对每个项目记录：解决什么问题、交互/架构亮点、许可证、可复用的部分、**不可直接搬用的部分**。原则是：

- MIT 等宽松许可：可借鉴设计、可参考实现思路，必要时保留版权声明；
- AGPL-3.0（如 PPTist）：**只做功能清单与交互范式的对标，不复制任何源码、样式或素材**，避免衍生作品许可污染；
- 设计 Skill 文档：通过服务端在用户点击安装时从原仓库拉取并存入本机，不在产品源码中打包再分发第三方文档正文。

---

## 2. 逐项目笔记

### 2.1 PPTist — `https://github.com/pipipi-pikachu/PPTist`

- **许可证**：AGPL-3.0
- **定位**：基于 Vue 3 + TypeScript 的在线 Web 幻灯片编辑器，常被视作开源 Web PPT 的功能天花板。
- **核心能力（功能对标清单）**：
  - 画布编辑：选中、拖拽、缩放、旋转、对齐/吸附、多选、层级；
  - 幻灯片管理：缩略图列表、增删复制、拖拽排序；
  - 属性面板：位置尺寸、填充、边框、阴影、字体排版；
  - 动画与切换：元素动画列表、顺序、持续时间；页面切换；
  - 文本/图片/形状/表格/图表等元素；
  - 历史记录、快捷键、演示模式/演讲者视图、导出 PPTX/PDF/图片。
- **Power HTML 的对标与取舍**：
  - 保留「页面为制作单元」的 PPT 核心心智：左侧缩略图、中间画布、右侧属性、顶部工具栏、演示模式。
  - 保留「属性面板 + 动画面板 + 历史记录 + 模板库」的成熟信息架构。
  - **不采纳**：Vue 技术栈与任何 PPTist 源码；Canvas/DOM 双场景模型。Power HTML 以 **HTML 为唯一数据源 + Shadow DOM 固定舞台**，让手动改字、代码编辑、AI 改写都在同一份 HTML 上发生，避免场景图与 HTML 双向同步问题。
  - **不复制**：不复制其模板、图标、样式、代码片段。Power HTML 的 15 种版式、8 套主题、图标与设计系统均为原创实现。
  - 技能目录中「PPTist 功能对标」仅用于展示调研结论；不将其作为可注入 AI 的技能内容，也不执行任何安装源码。
- **借鉴落地**：整体编辑器布局、动画面板列表/排序/触发方式、属性面板分组、历史时间旅行、模板库弹层。

### 2.2 reveal.js — `https://github.com/hakimel/reveal.js`

- **许可证**：MIT
- **定位**：经典 HTML 演示框架，把任意 HTML 变成可键盘导航的幻灯片。
- **亮点**：
  - 很轻的运行时：键盘/触屏/URL hash 驱动翻页；
  - 总览模式、演讲备注、进度条、全屏、跳页；
  - 插件化架构（Markdown、高亮、演讲者视图等）。
- **Power HTML 的借鉴**：
  - 独立 HTML 导出的演示运行时（`src/exportRuntime.js`）借鉴其「零依赖运行时 + 键盘优先」交互：
    - `→/↓/Space/Enter/PageDown` 下一页、`←/↑/PageUp/Backspace` 上一页、`Home/End` 首尾、数字键跳页；
    - `O` 总览（缩略图网格）、`N` 演讲备注浮层、`F` 全屏、`B` 黑屏、`P/L` 激光笔、`?` 帮助；
    - `window.__phtml = { next, prev, show, index, total }` 类似 reveal 的公开 API，便于自动化测试与外部控制；
    - `postMessage` 通知父页面退出编辑器内演示。
  - 触屏左右滑动翻页。
- **未照搬**：reveal 的插件体系与主题 CSS；Power HTML 使用自有 7 种页面切换与 26 种元素动画引擎。

### 2.3 Slidev — `https://github.com/slidevjs/slidev`

- **许可证**：MIT
- **定位**：面向开发者的「幻灯片即代码」工具（Markdown + Vue 组件 + Vite）。
- **亮点**：
  - 幻灯片以文本/代码为源，天然适合版本管理与 AI 编辑；
  - 编辑—预览一体化、主题包、代码高亮、演示者模式；
  - 布局与主题变量体系。
- **Power HTML 的借鉴**：
  - 「页面即代码」：每页服务端/本地存储的就是 HTML 字符串；右侧「代码」Tab 使用 CodeMirror 6 直接编辑 HTML/CSS，应用后立刻回到 Shadow DOM 画布；
  - 「主题变量化」：8 套主题统一用同一组 CSS 变量（`--bg / --ink / --accent / --accent-2 / --radius / --font-*` 等）驱动，允许项目级覆盖强调色/背景色/正文色/字体气质/圆角/密度；
  - 编辑—预览一体化布局：左画布、右代码/属性/动画三 Tab。
- **未照搬**：Markdown/Vue 编译管线——Power HTML 选择「HTML 为最终媒介」，让 AI 直接改写可运行的 HTML，避免 Markdown 表达力不足。

### 2.4 Frontend Slides — `https://github.com/zarazhangrui/frontend-slides`

- **许可证**：MIT
- **定位**：把任意主题变成电影感 HTML 演示的设计 Skill（16:9 视口适配、风格发现、多套设计系统）。
- **亮点**：
  - 强调固定 16:9 舞台、字体/留白/节奏的视觉规范；
  - 先确定风格与受众，再生成页面；
  - 以 SKILL.md 文档指导 AI 产出的方式。
- **Power HTML 的借鉴**：
  - 固定 1280×720 舞台与演示缩放策略；
  - 模板设计遵循「大标题 + 强对比 + 克制用色 + 清晰层级」；
  - 内置「Frontend Slides 风格规范」技能文档（原创摘要，用于指导 AI 生成页面）；
  - 技能中心把该仓库列为可安装目录，用户可一键从 GitHub 拉取原文注入 AI。

### 2.5 归藏 PPT Skill — `https://github.com/op7418/guizang-ppt-skill`

- **许可证**：以原仓库为准
- **定位**：电子杂志 × 电子墨水视觉语言的 HTML PPT 设计 Skill。
- **亮点**：
  - 版式密度、编号系统、页眉页脚、留白与网格的杂志化编排；
  - 以设计规范文档 + 模板示例驱动 AI。
- **Power HTML 的借鉴**：
  - 「墨刊 Editorial Ink」主题（米白纸感 + 衬线标题 + 红色强调 + 编号页脚）；
  - 模板中的 kicker / 大标题 / 分隔线 / 页脚元信息结构；
  - 内置「归藏视觉语法」技能摘要；技能中心提供原仓库安装入口。

### 2.6 Beautiful HTML Templates — `https://github.com/zarazhangrui/beautiful-html-templates`

- **许可证**：MIT
- **定位**：34 套大胆的 HTML 设计系统集合（Neo-Grid Bold、Editorial Tri-Tone 等）。
- **亮点**：多风格并行、强个性配色、每套风格有明确视觉标识。
- **Power HTML 的借鉴**：
  - 主题库按「性格」区分（瑞格、墨刊、深蓝信号、黑场工作室、钴蓝纸、终端绿、珊瑚海报、黑板），每套主题有明确定义的关键词与配色；
  - 模板工坊允许用户选择主题后一次性生成整套演示；
  - 技能中心提供一键安装入口。
- **实测**：在开发环境中通过 `POST /api/skills/install {id:"beautiful-html-templates"}` 成功从 GitHub 拉取 README 并写入本地技能库，可查看、可移除。

### 2.7 Pi — `https://github.com/earendil-works/pi`

- **许可证**：MIT
- **定位**：极简、可扩展的 coding agent harness，强调「消息循环 + 工具调用 + 精简上下文」。
- **亮点**：
  - 核心循环简单清晰：组装 system + history + user → 调用模型 → 若有 tool_calls 则执行并把结果追加回 messages → 继续下一轮，直到模型输出最终文本；
  - 工具以 JSON Schema 描述，执行结果回传；
  - 流式输出与状态回调；
  - 系统提示由上下文（工作目录、技能文档、记忆）动态拼装。
- **Power HTML 的借鉴（`src/agent.js`）**：
  - 多轮 Agent Loop（最多 7 轮），支持流式文本 + 流式工具调用增量解析；
  - 11 个幻灯片领域工具（list / get / update / create / duplicate / delete / set_transition / set_animations / apply_theme / remember_fact / update_project_title）；
  - 每次工具执行返回结构化结果，前端以动作回执展示成功/失败；
  - 系统提示动态拼装：项目级记忆、当前页 HTML、选中元素、框选区域、当前页列表、已启用技能文档；
  - 为兼容不支持 function calling 的模型，保留 `phtml-actions` JSON 降级协议；
  - 错误处理保留 `partialActions`，中止/失败后已执行的修改仍可回滚。
- **未照搬**：Pi 的终端 UI 与编码工具集；Power HTML 面向幻灯片编辑领域重新设计上下文裁剪与工具协议。

### 2.8 HTML 导入与按页切分（v1 扩展）

**问题**：用户手里已有大量单文件 HTML 演示（reveal.js 课件、AI 生成的单页网页、传统 `.deck > .slide` 结构、`<hr>` 分段文章），希望导入后像 PPT 一样逐页编辑，而不是只能整页截图或重做。

**社区常见形态调研**：

- **reveal.js**（MIT）：`.reveal .slides > section` 为横向页，嵌套的 `<section>` 为纵向堆叠页，需要展开为线性分页。
- **impress.js**（MIT）：每个 `.step` 为一个 3D 定位的步骤，依赖运行时逐 step 定位；内部子元素过多时 `.step` 也常被普通网页用作步骤条，自动识别误判风险高，因此不放入默认 class 名单，可让用户用自定义选择器 `.step` 精确切分。
- **deck.js / 自定义演示**：常见 `.deck > .slide`、`.slides > .slide`、`.ppt-slide`、`.page-slide`、`[data-slide]` 等。
- **语义化 / Markdown 导出 HTML**：多段之间以 `<hr>` 分页、或每个顶层 `<section class="chapter">` 一页。
- **AI 生成网页**：常为 `#app` / `main` / `.presentation` 包若干同级页面 div，需要「已知容器 → 直接子元素」或「slide/page 类名同父分组」兜底。
- **PPT 编辑器导入思路（PPTist 等）**：大多把 HTML 解析成场景图并丢弃原 CSS；Power HTML 的定位不同：**保留原 HTML/CSS 结构与视觉**，导入为 special raw 页面，再复用既有 `data-pid` 补丁编辑体系。

**Power HTML 的落地（`src/htmlImport.js` + `src/components/HtmlImportModal.jsx`）**：

- **分页优先级**：自定义 CSS 选择器 → reveal.js（含纵向 section 展开）→ 常见 class/data 属性 → `<section>` → slide/page 同父分组 → 已知容器直接子元素 → `<hr>` DOM 分组 → 整页 1 页；单文件上限 200 页，返回中文错误（空文件 / 选择器语法错误 / 无匹配 / 无内容）。
- **保留原貌的样式隔离**：
  - 新增 raw 主题：`buildThemeCss(theme, { raw: true })` 保留 `.ph-*` 组件类但去掉主题装饰，只留舞台基础布局；
  - 每个导入页以 `<link>`（外链样式，若有）+ scoped `<style>` + `.phtml-import-root` 组成；根节点继承原 `html/body` 的 class/id/data-*/style；
  - `scopeCssText` 优先走浏览器 CSSOM（`replaceSync` + 递归 `@media/@supports/@layer/@container`，展开简单 nesting），把 `html/body/:root` 映射到 `.phtml-import-root`，普通选择器加 `.phtml-stage .phtml-import-root` 前缀；回退到 regex；
  - 每页用祖先克隆链包裹（保留 `.deck > .slide` 等嵌套选择器）；页面内单独 `<style>` 只作用于该页；
  - `100vw/100vh/vmin/vmax/dvh` 等换算为 1280×720 舞台像素；`@import` 远程保留、本地 CSS 素材递归内联（最多 2 层）；素材 Map 按相对路径/文件名把 `src/srcset/poster/style url()` 等替换为 data URL，缺失用透明 GIF 占位并给出警告；脚本标签在解析后移除计数，不执行原网页 JS。
- **导入后编辑**：`slideDom.findSlideRoot` 优先 `.phtml-import-root`；`ensureSlidePids` 自动给叶子元素标注 `data-pid`；`makeAbsoluteFromCurrent` 计算相对最近定位祖先的 `parentLeft/parentTop`，画布拖动/缩放/方向键微调支持嵌套定位卡片中的导入元素；导出运行时识别 `raw:true` 并注入 `rawThemeCss`，离线独立 HTML 与编辑器画布一致。
- **交互**：拖拽/多选本地 HTML 与素材、切分选择器（可重置自动识别）、新建项目或追加到当前项目、检测摘要（页数/分页方式/CSS 体积/内联资源/脚本移除/外链警告）、左侧分页列表 + 右侧 1280×720 等比缩放实时 iframe 预览、导入按钮防重复。导入追加进入历史栈，可一键撤销。

### 2.9 `vibe-knowledge-film`（本地技能）与动画引擎

- **方法论**：
  - 固定画布（1920×1080 知识视频 / 本项目 1280×720 幻灯片舞台）；
  - 唯一时间轴：整场动画由一个主时间驱动，而非散落的 CSS transition；
  - 动画是「时间 t 的纯函数」：给定进度即可确定元素样式，方便拖拽预览、暂停、跳转、导出；
  - 零 CSS transition：避免不可控的隐式补间与导出差异。
- **Power HTML 的落地（`src/engine.js`）**：
  - `EFFECTS` 定义 26 种动画的纯函数计算（fade/slide/zoom/rotate/mask/blur/scale/elastic 等）；
  - `buildTimeline(animations)` 将动画按顺序与触发方式（click / with / after）分组成 group；
  - `SlideAnimator` 用单个 `requestAnimationFrame` 循环推进所有活动动画，支持 `playGroup`、`finishActive`、`skipAll`、`goToStep`、`playAll`、`reset`、`destroy`；
  - 编辑器画布预览与 `exportRuntime` 演示/导出共用同一引擎代码（导出时内联并去除模块语法），保证所见即所得；
  - 动画参数（时长、延迟、缓动、强度、触发方式）全部可配置并随项目持久化。

### 2.10 文稿转 PPT 与 Skill Market（v1 扩展）

**问题**：用户手里是成稿的论文 / 报告 / 文章 / PPT，只想要「一键成演示」，而不是从空白页开始；同时希望风格可复用、可搭配、可持续从社区更新。

**方案调研（公开文档与常见实践）**：

- **DOCX / PPTX 解析**：常见 Web 方案基于 ZIP 容器 + OOXML（`w:document` / `a:p` / `a:tbl` 等）解包读取；引入 `mammoth` 等重依赖虽能转 HTML，但会丢失原始标题层级与表格结构，且 Office 文档解析对轻量产品来说只需标题 / 段落 / 列表 / 表格 / 备注五类语义块。PPTist（AGPL-3.0）等项目的 PPTX 导入思路仅作功能对标，不复制代码。
- **PDF 解析**：`pdf.js`（Mozilla）提供 Node 端 legacy build，可按文本内容与行高 / 字号重建段落与标题；`pdf-parse` 等封装同样基于它。本机 Node 22 环境下选用 `pdfjs-dist@4.10.38` legacy build，按文本行与字号方差区分标题 / 正文，扫描版 PDF 无文本层时明确返回错误提示。
- **Markdown / TXT / HTML**：沿用「标题 + 段落 + 列表 + 表格」统一 `blocks` 中间表示，生成引擎与来源格式解耦；不把 HTML 原样式带进生成流程（原样式复用走 4.8 的「导入 HTML」）。
- **风格 Skill 与 Skill 文档**：Frontend Slides 的「先发现视觉风格，再从设计系统挑选」思路被复用为「自然语言风格推断 + 多 Skill 风格合成」；归藏 PPT Skill 的电子杂志视觉语法、Beautiful HTML Templates 的多套设计系统被抽象为 `styleProfile { themeId, overrides, preferLayouts }` 与 `sample { kind, content }`（16:9 样例），使任何 GitHub 技能都能被映射到本项目的 8 套主题与 15 种版式；市场条目与内置技能统一为「作用 + 样例 + 可开关」。
- **GitHub Skill Market**：GitHub Search API 按关键词发现相关仓库（按 stars 排序，过滤归档 / 禁用 / stars < 8 / 不相关仓库），Contents API 取 `SKILL.md` / `README.md`（`Accept: application/vnd.github.raw+json`，未认证限额 60 次/小时，配置 `GITHUB_TOKEN` 提升至 5000 次/小时）；定时器每 6 小时刷新缓存并对已安装且 `pushed_at` 变化的技能自动重装，离线 / 限流 / 超时时回退缓存或 4 个精选基线。`raw.githubusercontent.com` 在部分网络下直连易挂起，因此采用「Contents API 优先、raw 降级、`AbortSignal.timeout` 覆盖响应体读取」的策略。
- **离线结构化 vs AI 改写**：纯 AI 生成在无 Key、限流、JSON 不合法时会彻底失败；因此采用「离线规则引擎兜底 + AI 可选增强」双引擎，AI 输出必须通过 schema 规整（未知版式回退、字段裁剪、强制封面 / 结尾、页数上限），失败时在结果页明示降级原因。

**Power HTML 的落地**：`server/extract.mjs`、`server/skill-catalog.mjs`、`server/market.mjs`、`src/docDeck.js`、`src/components/DocDeckModal.jsx`、`src/components/SkillSamplePreview.jsx`、`src/components/SkillsModal.jsx`；详细规则与接口见 [`docs/DOCDECK.md`](DOCDECK.md)。

---

## 3. 关键设计选择与理由

| 问题 | 社区常见方案 | Power HTML 的选择 | 理由 |
| --- | --- | --- | --- |
| 页面数据形态 | Markdown（Slidev）或场景图 JSON（PPTist） | **HTML 字符串 + `data-pid` 标注** | AI 生成 HTML 最直接；手动改 HTML 与画布编辑同一数据源；导出零转换 |
| 样式隔离 | 全局 CSS / iframe | **Shadow DOM + CSS 变量注入** | 每页样式互不污染、编辑器样式不串页；性能好于多 iframe；导出时合并为单文件 |
| 舞台尺寸 | 响应式自由布局 | **1280×720 固定舞台 + 外层缩放** | 与 PPT 16:9 一致；动画坐标稳定；缩略图/画布/导出完全一致 |
| 动画实现 | CSS keyframes + transition | **rAF 纯函数时间轴，零 CSS transition** | 可暂停/跳步/跳过/重播；编辑器与导出行为一致；可自动化测试 |
| AI 接入 | 固定内置模型 / 仅文本建议 | **兼容 OpenAI 协议 + 多轮工具 Agent + 离线模板引擎** | 用户可接任意模型/本地模型；无 Key 仍可用结构化指令；工具修改可回滚 |
| 记忆粒度 | 会话级 / 页面级 | **项目级（事实/决策/风格/术语）写入项目 JSON** | 跨页、跨对话持续生效；随项目迁移与历史回滚 |
| 设计扩展 | 硬编码模板 | **内置技能 + GitHub 技能目录 + 自定义仓库 URL** | 持续吸纳社区设计规范，不改代码即可升级 AI 设计能力 |
| 导出范围 | 多格式导出 | **仅独立 HTML + 演示模式（v1 按设计确认）** | 聚焦 HTML 原生优势：单文件、离线、零依赖；避免 PDF/PNG 渲染一致性陷阱 |
| 已有 HTML 复用 | 重新生成 / 转成场景图丢弃样式 | **按页切分 + raw 隔离原样保留 + 自定义选择器兜底 + 导入后沿用 data-pid 编辑** | 保留原设计资产，同时不另起一套编辑器；无法自动判断的结构交给用户一行 CSS 选择器 |
| 文稿一键成演示 | 固定模板 / 纯 AI 生成 | **离线结构化引擎 + 可选 AI 深度改写，异常自动降级并明示** | 无 Key 可用、结果可复现；AI 负责文案提炼，规则引擎保证永远有可编辑成片 |
| 风格 Skill | 仅 Prompt 文本 / 仅主题 | **purpose + 16:9 sample + styleProfile（theme / overrides / preferLayouts）** | 用户能先看效果再选；风格可叠加、可由自然语言覆盖；同一份计划驱动预览、离线生成与 AI |
| Skill Market | 写死技能列表 | **精选 + GitHub 搜索发现 + 6 小时缓存刷新 + 安装自动更新 + 离线降级** | 技能生态持续更新但不破坏离线可用性；GitHub Contents API 优先解决 raw 超时问题 |
| 原文件解析 | 依赖 Office / LibreOffice / 重型库 | **自写 OOXML + pdfjs-dist legacy + 文本结构解析，统一 blocks** | 零系统依赖、内存解析不落盘；前后端共享一套中间结构 |

---

## 4. 许可证合规说明

1. **Power HTML 自有代码**采用 MIT License。
2. **PPTist** 为 AGPL-3.0：本项目仅将其作为功能竞品进行交互对标；未复制其源代码、样式表、模板或资源文件；未在构建产物中包含其任何文件。
3. **reveal.js / Slidev / Frontend Slides / Beautiful HTML Templates / Pi** 为 MIT：本项目借鉴其公开设计思想与交互模式，独立实现全部代码；未直接拷贝其源码文件。HTML 导入仅做公开文件结构格式的互操作识别（如 reveal.js 的 `section` 嵌套约定），不引入其运行时或样式。
4. **归藏 PPT Skill**：仅在技能目录中提供 GitHub 安装入口；不预置其正文内容。内置技能「归藏视觉语法」为原创摘要。
5. **通过技能中心 / Skill Market 安装的内容**：由用户主动触发、服务端实时从原仓库拉取并存放在用户本机数据目录，属于用户本地使用行为；内容许可遵循原仓库（市场卡片展示许可与仓库链接），界面与 README 均有提示「请仅安装你信任的公开仓库」。
6. **pdfjs-dist**（Apache-2.0，Mozilla）作为运行依赖仅用于 PDF 文本层提取；DOCX / PPTX 解析为自写实现，未拷贝第三方解析库代码。

---

## 5. 后续可继续吸纳的方向（2.0）

- **Slidev** 的组件化布局与代码块主题 → 为技术分享模板增加代码片段版式。
- **reveal.js** 的插件生态 → 数学公式（KaTeX）、Mermaid 图表按需注入导出文件（注意保持离线内联）。
- **PPTist** 的图表/表格编辑能力 → 在属性面板增加轻量数据表编辑并生成内联 SVG 图表。
- **Pi** 的子 Agent 与长期记忆分层 → 多页批量重构时拆分「规划 / 执行 / 校对」子步骤。
- **视频编辑器（2.0）**：把现有 `SlideAnimator` 时间轴扩展为多轨时间线（页面轨道 + 元素动画轨道 + 音视频轨道 + 关键帧），复用纯函数动画引擎输出可录制/可导出的帧序列。