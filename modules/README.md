# 个人 Shadowrocket 模块

本目录在 `tailscale` 分支维护。仓库的自动同步只生成根目录的两份 `_tailscale.conf`，不会改写本目录。

| 内容 | 维护位置 |
| --- | --- |
| 小红书（RedNote）修复版 | [`RedNote.sgmodule`](RedNote.sgmodule) |
| 微博去广告（独立版） | [`Weibo.sgmodule`](Weibo.sgmodule) |
| 去广告传输兼容（QUIC 回退） | [`AdBlock-Transport.sgmodule`](AdBlock-Transport.sgmodule) |
| HTTPDNS 拦截器 | [`HTTPDNS.sgmodule`](HTTPDNS.sgmodule) |
| 闲鱼修复版 | [`FleaMarket.sgmodule`](FleaMarket.sgmodule) |
| 米家去广告 | [`MiHome.sgmodule`](MiHome.sgmodule) |
| 大众点评开屏去广告 | [`Dianping.sgmodule`](Dianping.sgmodule) |
| 百度网盘去广告修复版 | [`BaiduNetDisk.sgmodule`](BaiduNetDisk.sgmodule) |
| 豆瓣去广告 | [`Douban.sgmodule`](Douban.sgmodule) |
| 哔哩哔哩修复版 | [`Bilibili.sgmodule`](Bilibili.sgmodule) |
| 高德地图修复版 | [`Amap.sgmodule`](Amap.sgmodule) |
| Apple 天气增强修复版 | [`AppleWeather.sgmodule`](AppleWeather.sgmodule) |
| 网易云音乐修复版 | [`NeteaseCloudMusic.sgmodule`](NeteaseCloudMusic.sgmodule) |
| 爱奇艺规则修复版 | [`Iqiyi.sgmodule`](Iqiyi.sgmodule) |
| 腾讯视频首页广告修复版 | [`TencentVideo.sgmodule`](TencentVideo.sgmodule) |
| 微信公众号文章广告修复版 | [`WeChatOfficialAccounts.sgmodule`](WeChatOfficialAccounts.sgmodule) |
| 微信小程序规则与依赖修复版 | [`WeChatMiniPrograms.sgmodule`](WeChatMiniPrograms.sgmodule) |
| DNS 旧模块（已并入白名单，无需启用） | [`DNS.sgmodule`](DNS.sgmodule) |
| MITM Keep Enabled 通用参数模板 | [`MITM-Keep-Enabled.sgmodule`](MITM-Keep-Enabled.sgmodule) |
| Script Hub Beta | 官方仓库，见下方依赖说明 |

## 导入与更新

模块地址为 `https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/<文件名>`。已订阅的模块沿原地址更新；脚本由模块自动加载。相同 App 的旧 Script Hub 模块与本仓库版本只启用一个。

将 HTTPDNS 模块置于模块列表顶部，原有独立广告平台模块继续按需启用。去广告传输兼容模块设置 `block-quic = all` 并拦截 UDP 443，使 QUIC 回退到 TCP；若语音等功能受影响，可停用该模块。

## DNS 与场景配置

[白名单配置](../sr_top500_whitelist_ad_tailscale.conf)已内置经代理的加密 DNS，并使用 AliDNS 解析代理节点。[直连配置](../sr_direct_banad_tailscale.conf)使用系统 DNS。通过场景切换这两份配置时，独立 DNS 模块保持关闭。

## 小红书

[`RedNote.sgmodule`](RedNote.sgmodule) 设置 `h2=false`，影响全部 MITM 连接。[`experimental/RedNote-H2.sgmodule`](experimental/RedNote-H2.sgmodule) 通过脚本处理并保留 H2。两版只启用一个。

20261230.1 沿用原订阅地址。更新已启用的版本后，重新连接 Shadowrocket 并重开小红书。评论区水印素材使用带固定版本号的地址，两个版本都在本地返回透明 PNG。评论列表、回复和预加载的图片沿用原图链接。若同一张评论图片仍带水印，可在小红书内清一次缓存，再打开原评论重新保存。

开屏配置、开屏广告决策和视频广告信息请求在本地返回空结果。发现页保留服务器返回的列表和分页信息，只移除带广告标记的卡片。日志中的 `RedNote config` 和 `RedNote overlay` 分别记录水印地址处理与素材替换，`RedNote ads` 记录广告接口名称或发现页移除数量。核验时以相册中新保存的图片及刷新后的实际页面为准。

## 微博

首次使用时，复制[微博独立版订阅地址](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/Weibo.sgmodule)到 Shadowrocket 的「配置 → 模块」。停用原来的微博去广告模块，启用「微博去广告（独立版）」，重连 Shadowrocket 后重新打开微博。回退时停用独立版，再启用旧版。沿用原配置的 HTTPS 解密和证书，模块不改全局 HTTP/2 设置。

20261230.1 由[本仓库的脚本](../scripts/weibo-ads.js)处理热评、混合评论、楼中楼、转发、时间线和开屏配置。根据 `commentAdType`、`adType` 等标记过滤广告，保留正常视频、图片、热评标记、分页和长数字 ID。常规视频播放请求不参与改写。旧版的头像装饰和界面精简功能不在本版范围内。

评论及转发列表请求使用 gzip，响应脚本上限为 4 MiB。核验时查看新加载的评论页与展开的回复。日志中 `Weibo ads 20261230.1` 后的 `rows` 和 `removed` 分别是检查和移除的条目数，脚本不记录链接、评论内容或账号信息。运行 `node tests/test_weibo.cjs` 可核对匹配范围和模拟响应。

## MITM Keep Enabled

导入 [`MITM-Keep-Enabled.sgmodule`](MITM-Keep-Enabled.sgmodule) 后，先填写以下参数，再将“启用”设为 `true`：

- **证书内容**：当前配置“HTTPS 解密”中复制的 Base64 PKCS#12 证书。
- **证书密码**：该证书的实际密码。
- **启用**：默认为 `false`。

参数保存在同名 `.meta` 文件中，其中包含证书私密信息。一个模块使用一份 CA，并覆盖当前配置的 CA；不会随场景自动选择证书。Apple Watch 需要信任手机实际使用的同一份 CA。

## Script Hub Beta

使用[官方模块](https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/modules/script-hub.beta.rocket.module)，负责前端以及模块、重写、规则集和脚本转换。本仓库直接托管的模块及配置同步不依赖转换服务。转换用法见[官方说明](https://github.com/Script-Hub-Org/Script-Hub#loon-script-v2-跨端转换beta)。

## 来源与许可

各模块的作者和来源保留在文件头。以下为本地脚本所用的主要上游：

- 小红书：RuCu6、fmz200；[固定版本源码](https://github.com/fmz200/wool_scripts/blob/5d5f63fcf98bc69d5f8f1b1bae6f86a01ee4bb97/Scripts/xiaohongshu/xiaohongshu.js)。
- 微博的接口和字段参考了 [RuCu6、zmqcherish 与可莉的公开存档](https://github.com/bunizao/Mirrored/blob/f6cb46c809adb63e8b5a0332d9f577f51115236d/Chores/js/Weibo_remove_ads.js#L1065-L1120)、[fmz200](https://github.com/fmz200/wool_scripts/blob/20ffaf000b6b452db93423a4ae25b9aea929d5d5/Scripts/weibo/weibo_ads.js#L162-L175) 和 [WeiboPure v28](https://github.com/Hey-sayiwanna/Surge-Modules/blob/29c6c7ca1b7fe1f349aa9ce7368b6067bf4b78e9/Weibo/WeiboPure.v28.js#L714-L755)。独立版不下载这些脚本。
- 大众点评：[zirawell/R-Store](https://github.com/zirawell/R-Store/blob/cb61657d11df96473c8cf6188e695fe867357349/Res/Scripts/AntiAd/dianping.js)，许可见 [`dianping-splash-request.LICENSE`](../scripts/dianping-splash-request.LICENSE)。
- 哔哩哔哩：[kokoryh/Sparkle](https://github.com/kokoryh/Sparkle/blob/290bcbdd2f158cdd8f7db9c996e90fe63490e16f/src/script/bilibili/json/handler.ts)，许可见 [`bilibili-splash-response.LICENSE`](../scripts/bilibili-splash-response.LICENSE)。
- 米家：[luoxmc/loon](https://github.com/luoxmc/loon/blob/main/surge/Plugins/MiJia.sgmoudle)。
- 豆瓣：[fmz200/wool_scripts](https://github.com/fmz200/wool_scripts/blob/334390b79f16ca8d11c0086128190acfdec4838c/Shadowrocket/module/split/partD/Douban.srmodule) 与 [zirawell/R-Store](https://github.com/zirawell/R-Store/blob/069786488c64265db1aac0793d39b92ecb31f216/Rule/Surge/Adblock/App/D/%E8%B1%86%E7%93%A3/douban.sgmodule)。
- 微信：可莉、RuCu6 的[模块存档](https://github.com/mihoyo-typ/KeleeOne/blob/ab6c3182fb2b09bcc34456f496282ec0b8e9217b/Plugin/WexinMiniPrograms_Remove_ads.lpx)、[NobyDa](https://github.com/NobyDa/Script/blob/0b8d083d444f4476700cb9d5d059c07b42da85eb/QuantumultX/File/Wechat.js) 与 [qDonl 丰巢插件](https://github.com/qDonl/loon-plugin/blob/c8d3a63653fb2163e6b811eb2f262eb08d071ec4/fengchao/fengchao.plugin)。
- HTTPDNS：[VirgilClyne/GetSomeFries](https://github.com/VirgilClyne/GetSomeFries/blob/b4aa767bcbc4d39bea5b549a3277a00517891d1e/sgmodule/HTTPDNS.Block.sgmodule) 与 [blackmatrix7/ios_rule_script](https://github.com/blackmatrix7/ios_rule_script/blob/master/rewrite/Shadowrocket/BlockHTTPDNS/BlockHTTPDNS.sgmodule)。
- Apple 天气：iRingo WeatherKit v3.3.2。

2026-11-18 从 [fmz200 / wool_scripts](https://github.com/fmz200/wool_scripts/tree/eca3853dfed0f2db829408a81b98ff279bcfe8f9/Shadowrocket/module) 核对并补入的域名和接口覆盖小红书、高德、爱奇艺、米家、闲鱼、网易云音乐、微信小程序和 HTTPDNS 模块。美团点单小程序广告接口来自上游的大众点评分项。
