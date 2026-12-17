# GitHub 视频 Skill 调研与复用说明

> 目标：在动手前先看 GitHub 上别人怎么做「项目介绍 / 产品演示视频」的 skill，吸收成熟方法论，再结合本地 `vibe-knowledge-film` 落地到 Power HTML 这支 62 秒双画幅短片。

## 1. 检索方式

- 通过 GitHub Search API / 仓库页面搜索关键词：`project showcase video skill`、`promo video skill`、`video presentation skill`、`vibe knowledge film`、`remotion skills`。
- 筛出星标或文档完整度较高的候选，抓取 `SKILL.md`、`references/*.md`、README 等原文到调研工作区逐篇阅读（快照见交付说明里的 `video-research/`，未打包进仓库以免混淆许可）。
- 统一原则：**学结构、流程与质检方法；不复制受版权或强 copyleft 限制的代码**。本次最终成片为原创 HTML/CSS/JS/Node 脚本，无第三方视频模板代码。

## 2. 调研候选一览

| 仓库 | 定位 | 关键方法论 | 本片采纳情况 |
| --- | --- | --- | --- |
| [HeyChengC/vibe-knowledge-film](https://github.com/HeyChengC/vibe-knowledge-film) | 「代码写视频」知识短片 | 固定舞台、唯一时间轴、纯函数 `renderFrame(t)`、零 CSS transition、逐帧截图 + ffmpeg、音频 cue 同源、P0–P7 闸门 | **主骨架**：`src/film.js`、`src/timeline.json`、`scripts/render.mjs`、`scripts/audio` 全按此范式；与本地 `vibe-knowledge-film` skill 一致 |
| [ConardLi/garden-skills · web-video-presentation](https://github.com/ConardLi/garden-skills/tree/main/skills/web-video-presentation) | 网页演示视频 skill | 先定内容大纲与脚本再开发；分章推进、每章强制验收；旁白/字幕/画面三段对齐；硬性自检协议 | 先写 `script.json` 并生成 `timeline.json`，再逐幕开发；每幕用抽帧预览验收后才铺全片 |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | Remotion 官方最佳实践 | 用组件/函数描述帧、数据驱动序列、可复现渲染、资源预加载（字体/图片 `delayRender` 思想） | 不引入 Remotion 运行时，但沿用「时间即数据、组件即帧」；`window.__filmReady` 等待字体与图片解码完成后再开拍 |
| [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) | 电影感产品视频工作流 | 镜头表/故事板先行；一个镜头只讲一个重点；景别切换、节奏与声音设计；交付前实片审查 | 7 幕各自只承担一个卖点；每幕有明确「钩子 → 演示 → 收束」镜头；配乐/音效做情绪曲线；成片抽帧复核 |
| [Maximus2580/project-showcase](https://github.com/Maximus2580/project-showcase) | 项目展示片（含 design / production 参考） | 先写项目事实与规格；多方向风格比较；旁白/语速/动作节奏；真实产品证据入镜；检查与真实 review | 写 `BRIEF.md` 固化事实与受众；界面截图全部来自真实产品重拍；字幕按旁白节拍逐句切分；成片 QA 抽帧审查 |
| [zhuyansen/awesome-claude-video-skills](https://github.com/zhuyansen/awesome-claude-video-skills) | 视频 skill 索引与横评 | 把视频 skill 分为 Promo & demos、Explainers、Shorts & social 等；强调按场景选型而非堆工具 | 确认本片属于 Promo & demos + Shorts & social 交叉场景；因此做双画幅（3:4 社媒 + 16:9 仓库），并把前 3 秒做成强钩子 |

## 3. 关键结论（落地为具体决策）

### 3.1 用代码写视频，而不是 AI 生成视频

- 产品演示需要**准确的界面文字与真实交互**，AI 视频模型容易产生乱码文字与假界面。全部界面采用 Power HTML 真实运行截图（`scripts/capture.mjs` 重拍 11 张），在时间轴上做窗口推拉、聚焦框、光标移动、代码逐行出现等「运镜」。
- 固定 1920×1080 / 1080×1440 舞台，全部动画写成 `t → style` 的纯函数，**整片 0 个 CSS transition / animation**。好处：渲染逐帧确定、可任意抽帧检查、修改文案后只需重跑同一条流水线。

### 3.2 先叙事、后画面

- 脚本结构遵循「钩子 → 是什么 → 怎么用 → 为什么强 → 怎么交付 → 开源 CTA」：
  - 0–7.4s 反常识钩子：还在用 PPT 做 PPT？
  - 7.4–13.8s 命名与定位：开源的 Power HTML，HTML 原生演示工作台
  - 13.8–22.6s 双模编辑：像 PPT 一样点选拖动双击改字；像网页一样改 HTML/CSS
  - 22.6–30.2s 设计系统与动效：8 主题 / 15 版式 / 26 动画 / F5 放映
  - 30.2–41.2s AI：11 工具、项目记忆可回滚、无 Key 离线模板引擎
  - 41.2–49.1s HTML 导入：按页切分、保留样式、继续编辑（本次视频最新功能，给足 7.9s）
  - 49.1–61.9s 交付：单文件离线 HTML → GitHub 开源二维码 → 「把每一页，做成作品」

### 3.3 前 15 秒决定完播：钩子 + 真实画面

- 0s 直接大字抛问题，1.25s 划掉旧「PPT」、3.3s 切换为「用 HTML 做 PPT。」并弹出真实编辑器窗口。
- 前 7 秒内出现品牌名与真实产品界面；每幕都保持「一句大字 + 一个真实界面/截图 + 一句底部字幕」的清晰阅读层级。

### 3.4 声音与画面同源

- 时间轴由 `scripts/build-timeline.mjs` 根据 TTS 实测时长生成（`timeline.json` + `timeline.js`），画面和音频都读它。
- 配乐/音效不走素材库，纯 Node 合成（110 BPM 四小节和声、鼓组、琶音），按旁白包络 ducking；音效 cue 直接绑定场景切点、镜头点击、F5 按下、分页卡弹出等画面事件，避免「音效对不上画面」。

### 3.5 双画幅不是简单裁切

- 同一套 HTML 通过 `body.f-xhs` / `body.f-github` 两套 CSS 布局与各自的截图窗口尺寸常量重排；`film.js` 中 `fmt.xhs / fmt.github` 分别控制字号、窗口尺寸、字幕安全区与部分元素位置。
- 小红书 3:4：字幕距底 266px 避开 App 文案区；GitHub 16:9：左文右图，信息密度更高。

### 3.6 字幕、旁白与节拍

- 每句旁白绑定一个 beat（`t0–t1`），字幕逐词/逐段以高亮色推进；每幕开头留约 0.32s 的 lead-in，让转场先落地、旁白再进入。
- 旁白末尾和下一幕之间留 0.25–0.3s 呼吸，避免句子贴脸切换。

### 3.7 QA 前置

- 开发期用 `scripts/preview.mjs` 以指定时间点抽帧到 `out/preview/`，逐张目视检查：溢出、遮挡、黑边、错位、字幕空格丢失、emoji/字体缺字。
- 成片期用 `scripts/qa.mjs` 校验 ffprobe（编码/分辨率/30fps/1857 帧/时长/faststart）、EBU R128 响度、两版各幕中点抽帧亮度，并输出 `out/qa/report.json`。

## 4. 未采纳的方案及原因

| 方案 | 未采纳原因 |
| --- | --- |
| 用 AI 视频生成模型生成产品界面演示 | 界面文字必然失真、与真实产品不一致，观众会误以为是概念图而非可用软件 |
| 用 TTS / 音乐生成类平台工具直接出旁白与 BGM | 本任务主要意图是制作视频，平台内置音频工具的调用约束不适用于视频主流程；改用本地 edge-tts 与程序化合成，保证可重复构建、无版权风险 |
| Remotion 运行时 | 需要 React 工程与无头浏览器视频合成链路；单页固定舞台 + Playwright 逐帧更轻、复用本地 `vibe-knowledge-film` 范式，且两画幅共享同一份舞台源码 |
| 录屏 + 后期剪辑 | 录屏受机器性能影响易掉帧、音画漂移；且难以在同一画面中精确叠加高亮框、数据数字与转场，不易复现双画幅 |
| 直接复制 GitHub 上 skill 的模板代码 | 部分仓库许可不明或带 copyleft；仅吸收方法论，画面与脚本 100% 原创 |

## 5. 对应到本仓库的产物

| 方法论 | 文件 |
| --- | --- |
| 脚本/旁白 | `src/script.json`、`assets/audio/vo/*.mp3`、`assets/audio/vo/meta.json` |
| 唯一时间轴 | `scripts/build-timeline.mjs` → `src/timeline.json`、`src/timeline.js` |
| 舞台与纯函数渲染 | `src/index.html`、`src/film.css`、`src/film.js` |
| 真实素材采集 | `scripts/capture.mjs` → `assets/screenshots/*.png`、`assets/import-demo/` |
| 声音与同源 cue | `scripts/build-audio.mjs` → `out/audio/mix.wav`、`mix-master.wav`、`cues.json` |
| 逐帧渲染与编码 | `scripts/render.mjs` → `out/power-html-promo-*.mp4`、封面/海报 |
| 一键构建 | `scripts/render-all.mjs` |
| 自动化 QA | `scripts/qa.mjs` → `out/qa/report.json` + 抽帧 |
| 抽帧预览 | `scripts/preview.mjs` → `out/preview/` |