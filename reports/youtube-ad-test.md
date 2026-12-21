# YouTube 广告屏蔽实测与方案对比

2026-12-21 UTC · YouTube 标签页录音 0.9.0 · macOS / Chrome 159

**结论**　两处有明确广告安排的边界均顺畅通过，3 次站内换片成功。3 条主动探测被客户端阻止，未在捕获的自然请求里找到这 3 条规则的命中证据。播放前数据过滤有直接证据，网络层实际减少了多少广告尚不能量化。

本轮观察使用当前 Chrome 的正式扩展。未安装其他软件、未注入替代过滤器、未使用调试协议模拟网络拦截。测试页已关闭，未修改扩展代码。[脱敏采样与请求记录](./youtube-ad-evidence.json) 可按 A–F 的会话标识核对。视频链接只标识样本，重复访问可能收到不同广告。

## 如何判断

- 页面初始脚本文本用于确认是否包含广告配置。读取播放器对象中的 `adPlacements`、`playerAds` 和 `adSlots`，对照页面原始字段。该对照不能证明某项请求被 Chrome 阻断。
- 网页真实请求来自播放、页面加载及站内导航。按主机、路径、状态和错误类型归类。单独标记人为发出的 HEAD 请求。没有将广告相关域名、广告位、脚本中的广告对象或点击次数当成实际展示量。
- 仅在测试标签页观察 DOM 与媒体事件。约每 200 毫秒采样播放器广告标记、暂停、静音、倍速、滤镜、加载状态等，状态变化时记录，稳定时约每 5 秒保留一行。采样从页面加载后开始，不能排除极短的状态或采样前的事件。切换视频时 URL 会先于媒体更新，使用 `playing` 和进度一起判断。
- Chrome 网络面板工具只保留最近 300 条，分阶段取快照并合并，证据只留相关主机和路径类别，去除查询参数。资源时间轴作补充。不能由缺失记录推断全程从未发出某请求。
- [YouTube 官方说明](https://support.google.com/youtube/answer/6175006?hl=en) 指出，符合条件的创收视频达到 8 分钟后可启用中插，安排广告位也不保证实际投放。第 8 分钟、整分位置和任意拖动点均不能当成确定的广告点。

## 站内换片和正常播放

| 会话 | 视频及条件 | 观察结果 |
|---|---|---|
| A | [25 分 41 秒视频](https://www.youtube.com/watch?v=0e3GPea1Tyg&t=450s)，从 7:30 打开 | 采样从 7:48.32 开始，正常跨过 8:00。到 8:32.81 主动暂停，约 6.6 秒内保持暂停，主动恢复后继续播放 |
| A | 依次点击推荐视频 [念念於你](https://www.youtube.com/watch?v=M4UIIL0FzVc)、[雪愛](https://www.youtube.com/watch?v=bYgero72SXw)、[粤语合辑](https://www.youtube.com/watch?v=eKDz52TVyg8) | 同一文档完成 3 次换片，3 次 `get_watch` 均返回 200。媒体从 waiting 到 playing 分别约 0.16、0.32、4.26 秒。第三次出现可感知等待，未确定原因 |
| A | 合辑定位到 14:50 | 约 0.13 秒后重新播放，连续到 15:10。站内换片后不以旧页面初始数据判断新视频广告安排 |
| B | [长安十二时辰第 45 集](https://www.youtube.com/watch?v=0FF0Pp9YTIs&t=580s) | 9:41.28 至 10:01.28 连续播放，未确认该区间有广告安排 |
| C | [12 分 32 秒视频](https://www.youtube.com/watch?v=e3ygHmKREnk) | 从片头定位到 5:59，约 0.67 秒后恢复，播放到 6:14。未确认此处有广告安排 |
| D | 重开 A 的首条视频 | 仅记录到恢复进度 8:17.66 的短样本，不计为连续播放验证 |
| E | [Despacito](https://www.youtube.com/watch?v=kJQP7kiw5Fk) | 原始数据包含插播广告渲染器和三个广告字段，读取时三个字段均已移除。约页面第 5.25 秒开始播放，采样到正片约第 10 秒。该视频不足 8 分钟，只作片头样本 |

## 最有价值的中插样本

会话 F 直接打开[同一条 98 分 39 秒合辑](https://www.youtube.com/watch?v=eKDz52TVyg8)，从 Chrome 恢复的播放进度继续。原始页面有 `instreamVideoAdRenderer`，还有 22 个 `AD_PLACEMENT_KIND_MILLISECONDS` 范围，详见证据中的 `F.metadata.rangesMs`。页面主环境的过滤器标记存在，此时播放器对象已没有三个广告字段。

| 位置 | 操作 | 证据 |
|---|---|---|
| 15:55.259 | 从约 14:55.65 连续正常播放至 16:00.66，中间未拖动 | 这是第 3 与第 4 个范围的交界。播放器进度 950.66 → 955.66 → 960.66 秒，墙钟等间隔 5 秒，无广告标记或暂停 |
| 3:26.829 | 主动回到 3:17，约 0.21 秒后恢复播放，自然跨过第一个范围起点 | 进度 201.97 → 206.97 → 211.97 → 216.97 秒，无广告标记、变速、静音或意外暂停。见会话 F 的 seeking、seeked、playing 和后续采样。定位动作单独计算，不把跳过的时间算作连续观察时长 |

两次都验证了经过已知广告安排边界时的播放表现。范围边界不代表精确投放时刻。无法判断在同一会话、同一时刻关闭扩展后是否会收到广告，也不能把 22 个范围算作 22 条已拦截广告。

## 网络证据

**自然请求**　取样覆盖约 19:17:49 至 19:22:40 UTC。记录中有 Google 和 DoubleClick 的广告相关流量，例如 `googleads.g.doubleclick.net/pagead/id` 返回 200，`www.google.com/pagead/1p-user-list/…` 返回 302。这些是其他主机上的广告服务相关请求，不能据此推断广告视频下载或播放。三个过滤路径限定 YouTube 域名。没有捕获到自然发起、与这些路径匹配且被客户端阻止的请求。正常的 `/youtubei/v1/player/heartbeat` 也不属于目标路径。

**主动探测**　观察结束后约 19:22:41 UTC，单独从 YouTube 页面向同源发出 HEAD 请求，附 `yt_tab_audio_check` 标记，禁用缓存且不携带凭据。证据文件中 `network` 仅含自然流量摘要，`probe.logs` 中的 `blocked: true` 对应浏览器日志 `net::ERR_BLOCKED_BY_CLIENT`。

| 对应配置 | 主动请求路径 | 浏览器结果 |
|---|---|---|
| 810 | `/pagead/yt-tab-audio-check` | 客户端阻止 |
| 811 | `/get_midroll_info` | 客户端阻止 |
| 812 | `/youtubei/v1/player/ad_break` | 客户端阻止 |
| 正常对照 | `/robots.txt` | HTTP 200 |

规则编号来自 [项目配置](../extension/ad-settings.mjs)。本轮未关闭扩展做 A/B，也未读取 Chrome 的规则级调试事件。错误码能证明客户端拦截，不能单独归因到某个扩展或规则 ID。探测不计入真实广告。

## 项目验证

`npm run check` 通过，`npm test` 48 项通过。正式扩展版本按项目清单和上轮重载记录标识，本轮通过 DOM 和播放器对象确认过滤器存在。记录中的 `origin` 为页面时间原点，事件与采样用相对秒。脚本 SHA-256 前 12 位为 `ad-block.js e740b4dda9c0`、`ad-filter.js 5c8f9bd99e44`、`ad-settings.mjs 9caf8b561caa`。

## 同类项目的取舍

| 方案与公开资料 | 与本项目的关系 | 适用性 |
|---|---|---|
| [uBlock Origin Lite](https://github.com/uBlockOrigin/uBOL-home) 和 [官方 FAQ](https://github.com/uBlockOrigin/uBOL-home/wiki/Frequently-asked-questions-%28FAQ%29) 通过编译规则集、浏览器声明式过滤和内容脚本配合 | 本项目只对三个 YouTube 路径配置动态规则，再由脚本处理页面 | 借鉴按站点分组和回归测试。通用列表覆盖面更广，也带来权限、兼容性与维护成本。当前证据不足以支持批量屏蔽第三方域名 |
| [AdGuard Scriptlets](https://github.com/AdguardTeam/Scriptlets/blob/master/wiki/about-scriptlets.md#json-prune-fetch-response) 可按请求和属性路径裁剪 JSON，也有 XHR 与 JSON 解析脚本 | 当前项目在页面主环境处理初始响应、JSON.parse 和 Response.json。后者限定同源播放器路径，JSON.parse 包装作用于整页 | 最值得借鉴。限制对象结构、适用路径和必要字段，同时保留站内换片样本，避免误伤其他页面数据。过滤发生在收到数据之后 |
| [SponsorBlock](https://github.com/ajayyy/SponsorBlock) 按社区提交的时间段跳过创作者内置赞助 | 适用于正片内口播，处理对象不同于 YouTube 动态插播 | 对录音场景，自动跳段可能破坏连续性，还会引入外部数据依赖。若未来支持，宜作为单独选项 |

以上是公开资料和本项目代码的比较，没有安装或实测这些产品。没有跨产品拦截率或性能排名。

## 未验证与建议

没有同一广告分配下的关闭对照，无法估算拦截率。未完整播放全部视频，未覆盖直播、Shorts、移动端、Music、后台标签页、服务器合流广告、不同账号或地区。观察的是媒体元素状态，未录音或检查扬声器输出，不能据此确认录音绝无静音、漏音或剪切。未专门触发漏网广告后的自动续播。

优先保留按视频结构过滤和短时兜底，增加可选的本地诊断计数，分别统计字段过滤、浏览器规则命中与播放后兜底。后续可在不保留完整 URL 的前提下，使用多次自然播放和开关对照验证。若需直接归因到动态规则 ID，可参考 [Chrome DNR 文档](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) 检查调试事件的权限和未打包扩展限制。
