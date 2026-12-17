# 发布指南 · PUBLISH

## 一、文件清单

| 平台 | 上传文件 | 备注 |
| --- | --- | --- |
| 小红书 | `out/power-html-promo-xhs-3x4.mp4` + 封面 `out/cover-xhs-3x4.png` | 3:4 竖版 1080×1440，上传时选择该封面 |
| GitHub README | `out/power-html-promo-github-16x9.mp4` + 海报 `out/poster-github-16x9.png` | 建议在 README 顶部放海报并链接到 MP4；若希望自动播放可另转 GIF（体积较大，非必须） |
| B 站 / 视频号 / 官网 | `out/power-html-promo-github-16x9.mp4` | 横版 1080p，同一支片子直接复用 |

> 两个 MP4 均已做 `faststart`，GitHub 网页点击即可边下边播；单个文件建议 < 50 MB 以便直接托管在仓库 `video/out/` 下。

---

## 二、小红书发布文案

### 标题（任选其一，≤20 字）

1. 你还在用 PPT 做 PPT 吗？我已经用 HTML 了
2. 开源了一个 HTML 原生 PPT 工作台，像 PPT 一样好改
3. 把每一页做成作品｜开源 Power HTML 演示工作台

### 正文

> 你还在用 PPT 做 PPT 吗？
> 我做了一个开源工具 **Power HTML**：用 HTML 做 PPT，但像 PPT 一样好上手 👇
>
> ✦ **像 PPT 一样编辑**：点选、拖动、吸附、双击改字、属性面板、撤销重做
> ✦ **像网页一样自由**：直接改 HTML / CSS，每页独立隔离，不受模板限制
> ✦ **8 套主题 · 15 种版式 · 26 种元素动画**，一键编排，F5 直接放映
> ✦ **内置 AI 创作台**：11 个工具直接改稿、项目记忆、按消息回滚；没有 API Key 也能用离线模板引擎生成整套演示
> ✦ **HTML 导入**：已有网页演示直接导入，自动按页切分，保留原样式，继续编辑
> ✦ **导出单个 HTML**：样式/脚本/动画全部内联，断网双击就能放
> ✦ Windows 桌面版 + 本地浏览器版 + MIT 开源
>
> 代码已开源 👉 GitHub 搜 **Power HTML** 或仓库 `YureWright/PHT`
> 觉得有用的话求个 Star ⭐ 也欢迎在评论区告诉我你想用它做什么演示～
>
> #AI工具 #效率工具 #PPT #开源项目 #HTML #前端开发 #独立开发 #办公效率 #设计工具

### 置顶评论

> 仓库地址：https://github.com/YureWright/PHT （MIT 协议，Windows 免安装版与本地浏览器版都在 README 里）有任何功能建议/踩坑欢迎直接提 Issue，都会看 ✦

### 备选短文案（适合视频号/抖音同发）

> 用 HTML 做 PPT，是什么体验？点选、拖动、双击改字都行，还能直接改代码、用 AI 改稿、把已有 HTML 按页切分导入，最后导出单文件断网放映。开源项目 Power HTML，GitHub 搜名字就能找到。

---

## 三、GitHub 仓库发布建议

### 1. 视频文件入库

本仓库已把成片放在 `video/out/`，并在根 `README.md` 顶部加入视频与封面区块。首次推送后可在 GitHub 查看：

- `video/out/power-html-promo-github-16x9.mp4`
- `video/out/power-html-promo-xhs-3x4.mp4`
- `video/out/poster-github-16x9.png`、`video/out/cover-xhs-3x4.png`

### 2. Release（建议）

Tag：`v1.0.0`，标题：`Power HTML v1.0 — HTML 原生演示工作台（含 HTML 导入）`

Release 正文可直接用：

```markdown
## Power HTML v1.0

HTML 原生演示工作台：像 PPT 一样可视化编辑，也像网页一样自由改 HTML/CSS。

### Highlights
- 页面级可视化编辑：选中 / 拖动 / 吸附 / 八向缩放 / 双击改字 / 多选分布
- 8 套主题、15 种版式、26 种元素动画、7 种页面切换，F5 放映与演讲者辅助
- AI 创作台：11 工具多轮调用、项目记忆、按消息回滚、离线模板引擎（0 API Key）
- HTML 文件导入：自动 / 自定义选择器按页切分，保留原样式与本地素材，导入后可继续编辑
- 导出单个离线 HTML（全部内联，零外链），编辑器内演示与导出运行时同源
- Windows 桌面版（Electron）+ 本地浏览器版（Node + Vite + Express）

### 演示视频
- 16:9 横版：[video/out/power-html-promo-github-16x9.mp4](video/out/power-html-promo-github-16x9.mp4)
- 3:4 小红书版：[video/out/power-html-promo-xhs-3x4.mp4](video/out/power-html-promo-xhs-3x4.mp4)

### 运行
见 README「立即开始」；仓库体积限制不包含 `release/` 打包产物（约 152 MB），可按 README 的 `npm run package:win` 本地一键打包。
```

### 3. Topics 建议（仓库右上角 About → Settings）

`html-presentation` `powerpoint-alternative` `slides` `presentation-tool` `ai-agent` `editor` `electron` `react` `vite` `open-source`

---

## 四、发布前检查清单

- [ ] 小红书：上传 3:4 MP4 + 选择 `cover-xhs-3x4.png` 为封面；播放一遍确认声音与字幕正常
- [ ] GitHub：确认 `video/out/*.mp4`、封面、README 视频区已推送；仓库首页能直接点开播放
- [ ] Release 创建 `v1.0.0` 并附上说明
- [ ] 若需要 Windows 安装包下载，将本地 `release/PowerHTML-Windows-x64.zip` 上传到 Release Assets（不进入 git 历史）
- [ ] 转发到朋友圈/群聊时使用 16:9 横版或小红书链接