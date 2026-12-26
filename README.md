# TubeAir

Record a clip from a YouTube video in **Chrome 116+** or capture the audio from start to finish. Save it as M4A or WAV on your computer. You can also block ads without recording.

[![Release](https://img.shields.io/github/v/release/n2ns/tubeair?style=flat&label=Release&color=007ec6)](https://github.com/n2ns/tubeair/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/n2ns/tubeair/total?style=flat&label=Downloads&color=2ea44f)](https://github.com/n2ns/tubeair/releases)
[![License](https://img.shields.io/github/license/n2ns/tubeair?style=flat&label=License&color=64748b)](https://github.com/n2ns/tubeair/blob/main/LICENSE)
[![Stars](https://img.shields.io/github/stars/n2ns/tubeair?style=flat&label=Stars&color=e3b341&logo=github&cacheSeconds=300)](#-star-history)

**[Download the latest release](https://github.com/n2ns/tubeair/releases/latest)** · [Install](#install-and-update) · [Record a clip](#record-a-clip) · [FAQ](#faq) · [简体中文](README.zh-CN.md)

<p align="center">
  <img src="docs/images/recording.png" width="40%" alt="TubeAir recording panel with elapsed time and the Stop and save button">
  <img src="docs/images/history.png" width="40%" alt="Recording history with audio formats, video sources and Show in folder controls">
</p>

*The side panel previews use sample recording and history data.*

## Features

| Feature | How it works |
| --- | --- |
| Record a clip | Start and stop manually. TubeAir can resume a paused video when recording starts. |
| Record from start to finish | Restart a regular video and save automatically when it ends. Allow 4.5 seconds of extra time within the [recording limit](#choose-a-format-and-save-location). |
| Save audio | Choose M4A or WAV. Set a download subfolder or choose a location each time. |
| Block ads | Block selected ad requests, filter known ad data from the player and hide common ad placements. |
| History | Browse the last 50 saves. Reopen the source video or show the recording in its folder. |
| Language | Follow Chrome’s language or choose English, Simplified Chinese, Traditional Chinese or Japanese. |

TubeAir records audio from the selected tab. It never uses your microphone. Chrome saves the files on your computer and keeps the history in your current profile. TubeAir uploads neither the recordings nor their history.

## Install and update

1. Open the [latest release](https://github.com/n2ns/tubeair/releases/latest). Under **Assets**, download the ZIP whose name starts with `TubeAir-v`. Skip GitHub’s automatic **Source code** archives.
2. Extract the ZIP to a folder you plan to keep. You should see `manifest.json` directly inside it.
3. Open `chrome://extensions/` and turn on **Developer mode** in the upper right.
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Refresh any open YouTube tabs. Pin TubeAir in Chrome’s Extensions menu for quick access from the toolbar.

**To update**, stop and save any recording first. Replace the contents of the existing extension folder with the files from the new ZIP. Click **Reload** on the TubeAir card at `chrome://extensions/`, then refresh YouTube.

If you cloned this repository, select the [extension](./extension) directory at step 4.

## How to record

### Record a clip

1. Open a YouTube video whose audio you have permission to record and use. Seek to the part you want.
2. Click the teal waveform icon in the toolbar to open the side panel. The default shortcut is `Alt + Shift + Y` on Windows and Linux or `Option + Shift + Y` on macOS. Opening the panel leaves the recorder idle.
3. Click **Start recording**. The panel shows the recording status and elapsed time.
4. Click **Stop and save**. Find your file in Chrome’s Downloads or in TubeAir’s **History** tab.

To start at a paused frame, open **Settings → Recording settings**, turn on **Resume playback when recording starts** and click **Save settings**. Next time you click **Start recording**, TubeAir starts capturing audio before it tries to resume playback. If the video stays paused, press Play.

### Record from start to finish

On a regular YouTube video page, click **Record from start to finish**. TubeAir restarts the video and saves the recording when playback ends. Pausing or buffering does not trigger a save.

This mode excludes playlists, live streams, looping videos and Shorts. The video duration plus 4.5 seconds must fit within the [limit for your audio format](#choose-a-format-and-save-location).

### Choose a format and save location

| Audio format | Limit per recording | When to use it |
| --- | --- | --- |
| Auto (default) | Depends on the selected format | Prefers M4A and falls back to WAV if the browser lacks M4A support |
| M4A (AAC) | 20 minutes | Smaller files for everyday listening |
| WAV (48 kHz, 16-bit) | 5 minutes | Importing audio into an editor |

**Download subfolder** is relative to Chrome’s downloads folder. Enter a path such as `Videos/Audio` or leave it blank to use the downloads folder directly. Turn on **Ask where to save each time** to rename a file or choose another location before saving.

Click **Save settings** to apply recording and file preferences to your next recording. TubeAir saves the language and ad blocking preferences separately.

### Block YouTube ads

Ad blocking is off by default. In **Settings**, turn on **Block YouTube ads** and grant access to YouTube when Chrome prompts you. Blocking stays active when you close the side panel. You may need to refresh videos that were already open.

The permission covers top-level pages on `youtube.com`, `www.youtube.com`, `m.youtube.com` and `music.youtube.com`. Turning the switch off removes the request rules, unregisters the filtering scripts and revokes optional site access.

**Limitations** — If a video ad still plays, TubeAir tries to hide it, mute it and click Skip. You may have to wait for some ads to finish, leaving silence in the recording. Ads embedded in the video, sponsor segments and new ad formats may get through.

<details>
<summary>How ad filtering works and what the tests cover</summary>

- [Request rules](./extension/ad-settings.mjs) use Chrome’s `declarativeNetRequestWithHostAccess` to block selected request types for `/pagead/`, `/get_midroll_info` and `/youtubei/v1/player/ad_break` on authorized YouTube sites.
- [Before playback](./extension/ad-filter.js), TubeAir removes recognized `adPlacements`, `playerAds` and `adSlots` arrays from player data on initial load and when switching videos. The browser may already have downloaded that data.
- [During playback](./extension/ad-block.js), if Skip fails and the same short ad keeps playing, TubeAir tries to play it at 8× speed and then restores the original speed. If the video pauses unexpectedly when the ad ends, TubeAir may try once to resume it.

The [test report](./reports/youtube-ad-test.md) and [redacted samples](./reports/youtube-ad-evidence.json) cover live playback, switching videos, mid-roll scheduling and network probes. Blocking a test request does not establish that every ad slot would have served an ad.

</details>

⭐ If TubeAir helped you save a clip, [star TubeAir on GitHub](https://github.com/n2ns/tubeair).

## FAQ

**Why can’t I record a new tab when the side panel is already open?**

Switch to the YouTube tab you want to record. Click the TubeAir toolbar icon again to grant access to that tab.

**What happens if I close the video tab while recording?**

If you close the tab or navigate away from the current video, TubeAir stops recording and tries to save what it has captured. For a reliable save, click **Stop and save** and wait for the download to finish before closing the tab.

**What if ad blocking interferes with playback?**

Turn off **Block YouTube ads** and refresh the video. You can still record audio.

## Development and releases

Use Node.js 24 to run the same checks and unit tests as the release workflow. These commands require no third-party npm dependencies.

```sh
npm run check
npm test
```

<details>
<summary>Optional Chrome end-to-end tests</summary>

Install `puppeteer-core@25.12.0` in a separate test tools directory. Set `TEST_TOOLS` to that directory and `CHROME_FOR_TESTING` to the browser executable. Run these commands from the repository root.

```sh
# Test the side panel, recording, saving and decoding with a local synthetic tone
HEADED=1 node tools/chrome-e2e.mjs

# Test the ad blocking switch on a mock page. Allow YouTube access when prompted.
HEADED=1 YT_AD_TEST=1 node tools/chrome-e2e.mjs

# Run a short recording test on a public YouTube video
HEADED=1 YT_LIVE=1 node tools/chrome-e2e.mjs
```

Use `YT_FORMAT` and `YT_FOLDER` to set the test format and download subfolder.

</details>

Before releasing, match the versions in [package.json](./package.json) and [manifest.json](./extension/manifest.json). Commit and push the changes, then push the matching `vMAJOR.MINOR.PATCH` tag. The [release workflow](./.github/workflows/release.yml) verifies the version, runs checks and tests, packages the extension and creates a GitHub Release with release notes. It does not publish to the Chrome Web Store.

## More from N2NS Lab

- [WideMark](https://github.com/n2ns/chrome-widemark) — Search and organize bookmarks in Chrome’s side panel.

## ⭐ Star History

<a href="https://www.star-history.com/#n2ns/tubeair&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=n2ns/tubeair&amp;type=Date&amp;theme=dark">
    <img src="https://api.star-history.com/svg?repos=n2ns/tubeair&amp;type=Date" alt="TubeAir Star History" width="100%">
  </picture>
</a>

## License

TubeAir is available under the [MIT License](./LICENSE).

---

Built by [N2NS Lab](https://n2ns.com).
