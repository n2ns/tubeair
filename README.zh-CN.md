# TubeAir

TubeAir 是一款适用于 **Chrome 116+** 的 YouTube 扩展。你可以在侧边栏录制视频中的一段声音，或从头录到结尾。广告屏蔽可单独开启，无需录音。

[![Release](https://img.shields.io/github/v/release/n2ns/tubeair?style=flat&label=Release&color=007ec6)](https://github.com/n2ns/tubeair/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/n2ns/tubeair/total?style=flat&label=Downloads&color=2ea44f)](https://github.com/n2ns/tubeair/releases)
[![License](https://img.shields.io/github/license/n2ns/tubeair?style=flat&label=License&color=64748b)](https://github.com/n2ns/tubeair/blob/main/LICENSE)
[![Stars](https://img.shields.io/github/stars/n2ns/tubeair?style=flat&label=Stars&color=e3b341&logo=github&cacheSeconds=300)](#-star-增长记录)

**[下载最新版](https://github.com/n2ns/tubeair/releases/latest)** · [安装说明](#安装与更新) · [录制片段](#录制片段) · [常见问题](#常见问题) · [English](README.md)

<p align="center">
  <img src="docs/images/recording.png" width="40%" alt="TubeAir 录音面板显示已录时长和停止并保存按钮">
  <img src="docs/images/history.png" width="40%" alt="录制历史列出文件格式、来源和在文件夹中显示的入口">
</p>

*扩展侧边栏预览，录音状态和历史记录使用示例数据。*

## 主要功能

| 功能 | 用法 |
| --- | --- |
| 片段录音 | 手动开始和停止，可选在录音开始时同步播放暂停的视频。 |
| 录完整首 | 从头播放普通视频，结束后自动保存。单次录音上限为 M4A 20 分钟、WAV 5 分钟，需为开始和结束预留 4.5 秒。 |
| 音频导出 | 选择 M4A 或 WAV，指定下载子目录，或每次保存时选择位置。 |
| 广告屏蔽 | 拦截部分广告请求，过滤播放器中的广告数据，隐藏常见页面广告位。 |
| 录制历史 | 查看最近 50 次保存记录，跳回原视频或在文件夹中查看录音。 |
| 界面语言 | 跟随 Chrome，或手动选择简体中文、繁體中文、English、日本語。 |

TubeAir 只录制所选标签页的播放声，不使用麦克风。录音由 Chrome 保存到本机，录制历史保存在当前 Chrome 配置中，扩展不会上传录音或历史。

## 安装与更新

1. 打开 [最新发布页](https://github.com/n2ns/tubeair/releases/latest)，在 **Assets** 中下载以 `TubeAir-v` 开头的 ZIP 安装包。请跳过 GitHub 自动生成的 `Source code` 压缩包。
2. 将 ZIP 解压到准备长期保留的文件夹。打开该文件夹应能直接看到 `manifest.json`。
3. 在 Chrome 地址栏输入 `chrome://extensions/`，打开右上角的「开发者模式」。
4. 点击「加载已解压的扩展程序」，选择上一步包含 `manifest.json` 的文件夹。
5. 刷新已打开的 YouTube 页面。可在 Chrome 的扩展程序菜单中固定 TubeAir，方便从工具栏打开。

**更新已安装的版本**时，先停止并保存录音。用新安装包的内容替换原安装目录中的文件，在 `chrome://extensions/` 找到 TubeAir，点击「重新加载」，再刷新 YouTube 页面。

如果你克隆了本仓库，安装时直接选择仓库下的 [extension](./extension) 目录。

## 使用方法

### 录制片段

1. 打开有权录制和使用其音频的 YouTube 视频，播放到想录制的位置。
2. 点击工具栏的青色声波图标打开侧边栏。也可使用默认快捷键 `Alt + Shift + Y`，macOS 下为 `Option + Shift + Y`。打开侧边栏不会自动开始录音。
3. 点击「开始录音」，在侧边栏查看状态和已录时长。
4. 点击「停止并保存」，到 Chrome 下载记录或 TubeAir 的「录制历史」中查看文件。

如需从暂停位置开始，在「设置 → 录音设置」开启「开始录音时同步播放」并保存。下次点击「开始录音」时，TubeAir 会先启动录音，再尝试播放视频。若播放未启动，请手动点击播放。

### 录完整首

在普通 YouTube 视频页点击「录完整首」。视频会回到开头，播放结束后自动保存。临时暂停或缓冲不会触发保存。

此模式不支持播放列表、直播、循环播放或 Shorts。请确认视频时长加上 4.5 秒的录制余量，不超过[所选格式的单次录音上限](#设置格式与保存位置)。

### 设置格式与保存位置

| 音轨格式 | 单次最长录音 | 适用场景 |
| --- | --- | --- |
| 自动（默认） | 取决于实际格式 | 优先 M4A，浏览器不支持时改用 WAV |
| M4A（AAC） | 20 分钟 | 文件较小，适合日常保存 |
| WAV（48 kHz、16 位） | 5 分钟 | 适合导入音频剪辑软件 |

「下载子文件夹」以 Chrome 默认下载目录为起点，可填写 `短视频/音轨`，留空则直接保存到下载目录。开启「每次询问保存位置」可在保存时更改文件名或位置。

点击「保存设置」后，录音和文件设置从下一次录音开始生效。界面语言与广告屏蔽开关会单独保存。

### 开启广告屏蔽

广告屏蔽默认关闭。在侧边栏「设置」中开启「屏蔽 YouTube 广告」，按 Chrome 提示允许访问 YouTube。开启后即使关闭侧边栏也会自动运行。已加载的视频可能需要刷新才能应用新设置。

授权范围包括 `youtube.com`、`www.youtube.com`、`m.youtube.com` 和 `music.youtube.com` 的顶层页面。关闭开关会移除请求规则、注销过滤脚本并撤销可选站点权限。

**效果与限制**　如果视频广告仍然出现，TubeAir 会尝试遮住画面、静音并点击跳过。部分广告仍需等待，录音中可能留下静音段。与正片合并的广告、创作者口播和网页改版后的新广告形式可能无法过滤。

<details>
<summary>广告过滤原理与测试证据</summary>

- [请求规则](./extension/ad-settings.mjs)使用 Chrome 的 `declarativeNetRequestWithHostAccess`，在已授权的 YouTube 站点拦截指定类型的 `/pagead/`、`/get_midroll_info` 和 `/youtubei/v1/player/ad_break` 请求。
- [播放前过滤](./extension/ad-filter.js)处理初始页面及站内换片时的播放器数据，移除已识别的 `adPlacements`、`playerAds` 和 `adSlots` 数组。这些数据可能已经下载。
- [播放中处理](./extension/ad-block.js)在跳过按钮无效、同一条短广告仍在播放时尝试以 8 倍速播放广告，随后恢复原倍速。切回正片后若发生意外暂停，满足条件时最多尝试续播一次。

[实测报告](./reports/youtube-ad-test.md) 和 [脱敏采样记录](./reports/youtube-ad-evidence.json) 分别记录了真实播放、站内换片、中插广告安排和主动网络探测。测试请求被拦截不代表每个广告位都会实际投放广告。

</details>

⭐ 如果 TubeAir 帮你保存了需要的音频片段，欢迎在 [GitHub 上给 TubeAir 点个 Star](https://github.com/n2ns/tubeair)。

## 常见问题

**侧边栏已经打开，为什么新标签页无法开始录音？**

切到要录制的 YouTube 视频页，再点一次工具栏上的 TubeAir 图标，授予该标签页录音所需的访问权限。

**录音过程中关闭视频页会怎样？**

关闭被录制的标签页或在该页离开当前视频时，TubeAir 会停止录音并尝试保存已有内容。建议先点「停止并保存」，确认下载完成后再关页。

**打开广告屏蔽后播放异常怎么办？**

关闭「屏蔽 YouTube 广告」并刷新视频页。录音功能可以独立使用。

## 开发与发布

使用 Node.js 24 运行与发布工作流相同的检查和单元测试，无需安装第三方 npm 依赖。

```sh
npm run check
npm test
```

<details>
<summary>可选的 Chrome 端到端测试</summary>

在独立的测试工具目录安装 `puppeteer-core@25.12.0`。将 `TEST_TOOLS` 设为该目录，`CHROME_FOR_TESTING` 设为测试浏览器可执行文件的路径，再从仓库根目录运行以下命令。

```sh
# 用本地合成音验证侧边栏、录音、保存与解码
HEADED=1 node tools/chrome-e2e.mjs

# 用模拟页面验证广告屏蔽开关，按提示允许访问 YouTube
HEADED=1 YT_AD_TEST=1 node tools/chrome-e2e.mjs

# 打开公开 YouTube 视频做短时录音测试
HEADED=1 YT_LIVE=1 node tools/chrome-e2e.mjs
```

可用 `YT_FORMAT`、`YT_FOLDER` 指定测试格式和下载子目录。

</details>

发布前确保 [package.json](./package.json) 与 [manifest.json](./extension/manifest.json) 的版本一致。提交并推送代码后，推送对应的 `v主版本.次版本.修订号` 标签。[发布工作流](./.github/workflows/release.yml) 会核对版本、执行检查和测试、打包扩展，并生成更新日志和 GitHub Release。该工作流不会上传到 Chrome 应用商店。

## N2NS Lab 的其他项目

- [WideMark](https://github.com/n2ns/chrome-widemark) — 在 Chrome 侧边栏搜索和整理书签。

## ⭐ Star 增长记录

<a href="https://www.star-history.com/#n2ns/tubeair&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=n2ns/tubeair&amp;type=Date&amp;theme=dark">
    <img src="https://api.star-history.com/svg?repos=n2ns/tubeair&amp;type=Date" alt="TubeAir Star 增长记录" width="100%">
  </picture>
</a>

## 许可证

本项目采用 [MIT 许可证](./LICENSE)。

---

由 [N2NS Lab](https://n2ns.com) 出品。
