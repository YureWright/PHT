# Power HTML 项目介绍视频

用「代码写视频」的方式，为 **Power HTML v1.0** 制作的一支约 62 秒项目宣传片：一份画面源码 + 一条时间轴 + 一轨同源声音，同时输出 **小红书 3:4 竖版** 与 **GitHub 16:9 横版**。

- 成片（小红书 1080×1440）：[`out/power-html-promo-xhs-3x4.mp4`](out/power-html-promo-xhs-3x4.mp4)
- 成片（GitHub 1920×1080）：[`out/power-html-promo-github-16x9.mp4`](out/power-html-promo-github-16x9.mp4)
- 封面 / 海报：[`out/cover-xhs-3x4.png`](out/cover-xhs-3x4.png) · [`out/poster-github-16x9.png`](out/poster-github-16x9.png)
- 文档：[制作总纲 BRIEF](docs/BRIEF.md) · [分镜脚本 STORYBOARD](docs/STORYBOARD.md) · [GitHub Skill 调研 SKILL_RESEARCH](docs/SKILL_RESEARCH.md) · [发布文案 PUBLISH](docs/PUBLISH.md)

## 为什么是这套做法

参考 GitHub 上的 `vibe-knowledge-film`、`garden-skills/web-video-presentation`、`remotion-dev/skills`、`video-shotcraft`、`project-showcase` 等 skill 的方法论（详见 [SKILL_RESEARCH.md](docs/SKILL_RESEARCH.md)），核心只有四条：

1. **固定舞台 + 唯一时间轴 + 纯函数 `renderFrame(t)`**：整支片子是一个 HTML 页面，任意时刻的画面完全由 `t` 决定，全片零 CSS transition / animation，逐帧确定性渲染，可任意抽帧检查。
2. **真实产品截图**：界面画面由 `scripts/capture.mjs` 启动真实 Power HTML 后截取，不用 AI 伪造界面。
3. **旁白、字幕、配乐、音效同源**：时间轴由 TTS 实测时长生成；音效 cue 与画面事件共用同一张表。
4. **自动 QA**：ffprobe 校验编码/帧数/时长/faststart，EBU R128 校验响度，逐幕抽帧校验亮度并留档。

## 目录结构

```
video/
├── src/
│   ├── script.json           # 7 段旁白 + 字幕分句（唯一文案源）
│   ├── timeline.json         # 由 TTS 时长生成的唯一时间轴
│   ├── timeline.js           # 同内容 JS 版（供 file:// 加载）
│   ├── index.html            # 双画幅固定舞台（7 幕）
│   ├── film.css              # 小红书 3:4 / GitHub 16:9 全部样式
│   └── film.js               # 纯函数逐帧渲染器 window.renderFrame(t)
├── assets/
│   ├── screenshots/          # 真实产品界面截图（capture.mjs 重拍）
│   ├── import-demo/          # 导入演示用 HTML 素材
│   ├── audio/vo/             # 7 段中文旁白 MP3 + meta.json
│   ├── logo.png              # Power HTML 图标
│   └── qr-repo.png           # GitHub 仓库二维码
├── scripts/
│   ├── tts.py                # edge-tts 旁白合成
│   ├── build-timeline.mjs    # script.json + VO 时长 → timeline.json / timeline.js
│   ├── capture.mjs           # 启动隔离实例重拍真实界面截图
│   ├── build-audio.mjs       # 程序化 BGM/SFX + VO 混音 + loudnorm 母带
│   ├── render.mjs            # Playwright 逐帧截图 + ffmpeg 编码 + 封面
│   ├── render-all.mjs        # 时间轴 → 音频 → 双画幅渲染 → QA 一键构建
│   ├── preview.mjs           # 任意时间点抽帧预览（开发期目检）
│   └── qa.mjs                # 成片自动验收，输出 out/qa/report.json
├── docs/                     # BRIEF / STORYBOARD / SKILL_RESEARCH / PUBLISH
└── out/                      # 成片、封面、母带音频、QA 抽帧与报告
```

## 复现流程

### 0. 环境

- Node.js 18+（开发环境 Node 22）
- Python 3（仅重新生成旁白时需要）与 `edge-tts`（安装在 `video/.tools/`，联网调用微软 TTS）
- Microsoft Edge（Playwright-core 驱动本机 `msedge.exe` 截帧）
- ffmpeg / ffprobe 由 `video/node_modules` 中的 `@ffmpeg-installer/ffmpeg`、`@ffprobe-installer/ffprobe` 提供

```powershell
cd video
npm install
```

### 1. 修改旁白（仅改文案时）

编辑 `src/script.json` 后：

```powershell
# 首次需要：python -m pip install --target .tools edge-tts
python scripts/tts.py                 # 重新合成 7 段旁白并写 meta.json
node scripts/build-timeline.mjs       # 重新生成 timeline.json / timeline.js
```

> 只改画面/样式时不需要跑 TTS；时间轴保持 `timeline.json` 不变即可。

### 2. 重拍真实产品截图（仅主程序 UI 改动时）

先确保主程序已构建（仓库根目录 `npm run build`），然后：

```powershell
node scripts/capture.mjs
```

脚本会用隔离临时数据目录在 4389 端口启动 `../server/index.mjs`，按固定脚本操作真实编辑器并截图到 `assets/screenshots/`（`editor.png`、`ai.png`、`import-modal.png`、`imported.png`、`present.png` 等 11 张）；`templates.png` 复用 `../docs/screenshots/06-templates.png`。

### 3. 生成音频

```powershell
node scripts/build-audio.mjs
```

- 读取 `timeline.json` 与 `assets/audio/vo/*.mp3`
- 纯 Node 合成 110 BPM 配乐与全部音效（不依赖任何外部音乐素材）
- 按旁白包络对 BGM ducking，软限幅后写 `out/audio/mix.wav`
- 调 ffmpeg 两遍 `loudnorm` 生成 `out/audio/mix-master.wav`（约 −14 LUFS / −1.5 dBTP）与 `out/audio/cues.json`

### 4. 抽帧预览（开发期自检）

```powershell
node scripts/preview.mjs xhs "3.3,10.5,20.9,35.5"
node scripts/preview.mjs github "3.3,20.9,42.9,57.5"
```

输出到 `out/preview/{format}-{t}.png`。

### 5. 渲染成片

```powershell
# 一键：时间轴 → 音频 → 双画幅渲染 → QA（完整流程约 15–20 分钟）
npm run render:all

# 分步 / 仅渲染（可复用已渲染帧，支持断点续渲）
node scripts/render.mjs --format both --crf 17
node scripts/render.mjs --format xhs --reuse
node scripts/render.mjs --format github --start 0 --end 30 --out-dir out/test-github --no-encode

# 自动验收
npm run qa
```

`render.mjs` 产物：

| 文件 | 说明 |
| --- | --- |
| `out/power-html-promo-xhs-3x4.mp4` | 1080×1440 小红书竖版 |
| `out/power-html-promo-github-16x9.mp4` | 1920×1080 GitHub 横版 |
| `out/cover-xhs-3x4.png` | 3:4 封面（取自尾帧干净收尾卡） |
| `out/poster-github-16x9.png` | 16:9 海报 |
| `out/qa/report.json` + `out/qa/{fmt}-*.png` | QA 报告与每幕抽帧 |

编码参数：`libx264 -preset slow -crf 17 -pix_fmt yuv420p -profile:v high -level 4.1 -r 30 -g 60 -keyint_min 30 -sc_threshold 0 -tune animation`，音频 `aac 192k 48kHz stereo`，`-movflags +faststart`。

## 说明

- 视频工程依赖 `playwright-core` 复用仓库根 `node_modules`，故 `video/` 不单独安装 Playwright 浏览器；仅需要系统已安装 Edge。
- `video/.tools/`（edge-tts 本地安装）、`out/frames-*/`、`out/preview/`、`out/test-*`、`out/audio/mix.wav` 为可再生中间产物，已在根 `.gitignore` 中忽略。
- 配乐、音效、旁白、画面、字幕均为本项目原创或程序化生成，无第三方版权素材；界面截图来自本项目真实产品。
- 完整分镜与逐句旁白见 [`docs/STORYBOARD.md`](docs/STORYBOARD.md)；发布文案与操作清单见 [`docs/PUBLISH.md`](docs/PUBLISH.md)。