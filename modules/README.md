# 个人 Shadowrocket 模块

本目录在 `tailscale` 分支维护。自动构建只更新 `groups/` 下的七份合并版，保留各应用的独立源文件。

## 推荐订阅

手机端使用七个合并版和六个独立版。下表中的链接直接指向订阅文件。同一应用只启用一份。组内各应用共用一个开关，切换前先核对组内应用。需要分别启停时，可用原有独立模块替换对应组。

| 合并订阅 | 对应的独立模块 |
| --- | --- |
| [通用广告拦截](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/groups/Common.sgmodule) | 广告平台、常用应用 |
| [电商购物去广告](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/groups/Shopping.sgmodule) | 京东、淘宝、拼多多、什么值得买 |
| [本地生活去广告](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/groups/LocalLife.sgmodule) | 盒马、叮咚买菜、大众点评 |
| [影音娱乐去广告](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/groups/Media.sgmodule) | 爱奇艺、优酷、腾讯视频、猫耳 FM |
| [资讯社区去广告](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/groups/Community.sgmodule) | 财新、风鸟、豆瓣、Reddit、Jump |
| [出行与工具去广告](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/groups/Tools.sgmodule) | 汽车之家、12306、百度网盘、米家 |
| [微信去广告](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/groups/WeChat.sgmodule) | 微信小程序、微信公众号 |

保留单独订阅的六个应用是[小红书 H2](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/experimental/RedNote-H2.sgmodule)、[微博](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/Weibo.sgmodule)、[哔哩哔哩](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/Bilibili.sgmodule)、[高德地图](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/Amap.sgmodule)、[闲鱼](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/FleaMarket.sgmodule)和[网易云音乐](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/NeteaseCloudMusic.sgmodule)。它们沿用各自的设置和更新地址。

### 合并版的范围

合并版配合本仓库的两份 Tailscale 主配置、通用广告拦截和 HTTPDNS 模块使用。停用通用组或 HTTPDNS 会同时停用由它们负责的共享域名拦截。请避免同时启用合并版和相应的单应用模块。

- 只在两份主配置都有对应拦截时省去该域名。任何一份主配置移除该条目后，下一次构建会自动补回缺失的覆盖。变更后请同步更新配置和模块。
- 相同的域名拒绝规则只保留一次。上级域名已覆盖的子域名也会省略。保留应用直连例外、脚本参数、响应处理次序和各组所需的解密域名。拼多多首页、开屏及微信小程序各有不同的接口。
- 闲鱼旧开屏交给闲鱼模块，淘宝模块保留自己的广告接口。米家 v1 横幅由出行与工具组清空列表，其他响应字段保留。通用组继续处理其他版本的横幅。
- 修改各应用的独立文件后，运行 `python3 scripts/build_ad_modules.py`，再运行 `python3 scripts/build_ad_modules.py --check` 和 `python3 -m unittest discover -s tests -v`。脚本写入 [groups](groups/)，只在内容变化时更新版本。GitHub Actions 在更新源模块和同步主配置时也会运行构建与检查。若新增全局设置、可编辑参数或重名脚本，构建会暂停并提示核对。
- [构建脚本](../scripts/build_ad_modules.py) 中的 `GROUPS` 记录各组来源，[测试](../tests/test_ad_groups.py) 核对覆盖范围和容易重叠的接口。独立版仍按下方说明维护。原署名和来源记录保留在对应文件内。

## 独立模块和基础功能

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
| 微信外部链接解锁（独立版） | [`WeChatLinks.sgmodule`](WeChatLinks.sgmodule) |
| DNS 旧模块（已并入白名单，无需启用） | [`DNS.sgmodule`](DNS.sgmodule) |
| MITM Keep Enabled 通用参数模板 | [`MITM-Keep-Enabled.sgmodule`](MITM-Keep-Enabled.sgmodule) |
| Script Hub Beta | 官方仓库，见下方依赖说明 |

## 独立去广告模块

下表按原模块名称查找对应文件。新模块可单独启停，订阅及脚本均由本仓库提供。首次切换时先保留并停用旧模块，再启用对应的独立版。若某个应用异常，只需切回该应用的旧模块。两个通用模块各自可选。广告平台模块按域名处理，常用应用模块按接口处理。

| 原模块 | 独立版文件 | 处理范围 |
| --- | --- | --- |
| 广告平台拦截器 | [`AdPlatforms.sgmodule`](AdPlatforms.sgmodule) | 拦截广告投放和统计域名，保留推送、验证码和普通商品图片。可单独启停。 |
| Jump去广告 | [`Jump.sgmodule`](Jump.sgmodule) | 过滤启动和推荐页广告，保留常规游戏与商品图片。 |
| Reddit去广告 | [`Reddit.sgmodule`](Reddit.sgmodule) | 去除信息流和评论广告，保留内容分级、偏好和折叠设置。 |
| 优酷视频去广告 | [`Youku.sgmodule`](Youku.sgmodule) | 处理播放配置中的广告和推送推广。保留播放器、弹幕和视频资源。 |
| 猫耳FM去广告 | [`MissEvan.sgmodule`](MissEvan.sgmodule) | 去除开屏、推荐横幅、推广弹窗及任务入口，保留内容保护设置。 |
| 可莉广告过滤器 | [`AppAds.sgmodule`](AppAds.sgmodule) | 按域名和接口过滤多款应用的启动广告、弹窗与横幅，搭配广告平台模块使用。 |
| 盒马去广告 | [`Hema.sgmodule`](Hema.sgmodule) | 清理首页、频道页和个人页的活动推广，保留购物车、选店与搜索。 |
| 叮咚买菜去广告 | [`Dingdong.sgmodule`](Dingdong.sgmodule) | 过滤开屏、首页活动浮层和订单页推荐，保留搜索、配送与下单功能。 |
| 什么值得买去广告 | [`SMZDM.sgmodule`](SMZDM.sgmodule) | 处理首页投放、搜索广告、会员横幅和文章底部推广，保留正常商品与优惠券。 |
| 风鸟去广告 | [`RiskBird.sgmodule`](RiskBird.sgmodule) | 广告横幅、热门企业推广和推荐人物，保留查询与企业详情。 |
| 财新去广告 | [`Caixin.sgmodule`](Caixin.sgmodule) | 处理开屏、信息流、文末与音频广告。保留原文、订阅状态及登录流程。 |
| 汽车之家去广告 | [`AutoHome.sgmodule`](AutoHome.sgmodule) | 处理社区横幅、开屏、直播浮窗和车主服务的推广入口。保留车辆、价格和服务数据。 |
| 京东去广告 | [`JD.sgmodule`](JD.sgmodule) | 过滤启动广告、浮层、我的页面与物流横幅，保留订单和物流进度。 |
| 淘宝去广告 | [`Taobao.sgmodule`](Taobao.sgmodule) | 过滤淘宝开屏、品牌活动浮层和指定广告位，不改普通商品图片及视频。 |
| 拼多多去广告 | [`Pinduoduo.sgmodule`](Pinduoduo.sgmodule) | 处理首页、个人页、订单与取件页面的营销位，保留搜索、订单、收件信息和取件码。 |
| 12306去广告 | [`Rail12306.sgmodule`](Rail12306.sgmodule) | 仅处理广告素材、活动横幅和支付完成后的营销入口。登录、车票查询、下单及支付原样通过。 |

高德地图、哔哩哔哩和小红书沿用原订阅文件。高德推广由 [amap-promotions.js](../scripts/amap-promotions.js) 处理，哔哩哔哩直播由 [bilibili-live.js](../scripts/bilibili-live.js) 处理，小红书的图文、实况照片、搜索和关注页由 [rednote-pages.js](../scripts/rednote-pages.js) 处理。两个小红书版本的模块号为 `20261230.2`，此前的水印、评论和首页处理脚本继续使用 `20261230.1`。原有的 fmz200 视频脚本和哔哩哔哩 Sparkle 等其他依赖不变。

### 维护和验证

模块仅处理广告和推广相关项目，没有照搬原模块的界面精简、内容分级调整或共享资源封锁。网址和字段参考源包括可莉、RuCu6 及 kokoryh 的接口规则和[历史存档](https://github.com/bunizao/Mirrored/tree/f6cb46c809adb63e8b5a0332d9f577f51115236d/Chores/js)。脚本均在仓库中单独维护，原作者信息保留在相应模块与来源说明中。

- 修改 `[Rule]`、`[Map Local]` 或 `[Body Rewrite]` 时，优先限定到具体广告域名、路径或字段，检查是否会影响正常的登录、订单和媒体请求。
- 京东、淘宝及拼多多使用 [storefront-ads.js](../scripts/storefront-ads.js)，12306 使用 [rail12306-banner.js](../scripts/rail12306-banner.js)。改脚本时同步调整关联模块的版本和 `script-path` 中的版本号。
- 在仓库根目录执行 `node tests/test_independent_modules.cjs`。该测试使用 Node 和 jq 核对规则、模拟响应、普通业务请求及运行时依赖。还需在手机上核对实际页面。

## 导入与更新

模块地址为 `https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/<文件名>`。已订阅的模块沿原地址更新；脚本由模块自动加载。相同 App 的旧 Script Hub 模块与本仓库版本只启用一个。

将 HTTPDNS 模块置于模块列表顶部，使用合并订阅时启用通用广告拦截，停用旧的广告平台和常用应用模块。去广告传输兼容模块设置 `block-quic = all` 并拦截 UDP 443，使 QUIC 回退到 TCP；若语音等功能受影响，可停用该模块。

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

## 微信外部链接

[订阅微信外部链接解锁（独立版）](https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/WeChatLinks.sgmodule)后，停用旧外链模块，保留「微信去广告」原有设置。这两个功能可分别开关。外链功能需要允许 Shadowrocket 发送通知，并沿用已配置的 HTTPS 解密。

[外链脚本](../scripts/wechat-links.js)只处理 `weixin110.qq.com` 和 `security.wechat.com` 的普通外链确认页。点通知可打开网页或支付宝二维码。通知预览只显示协议和域名，微信原页始终保留。脚本不强制跳转，不请求网页快照，遇到已拦截、明确风险提示或无法识别的页面时不发通知。可用 `node tests/test_wechat_links.cjs` 检查公开格式的模拟响应。

外链接口和页面字段参考[原模块存档](https://github.com/bunizao/Mirrored/blob/f6cb46c809adb63e8b5a0332d9f577f51115236d/Chores/sgmodule/Weixin_external_links_unlock.sgmodule)和[旧脚本的字段处理](https://github.com/bunizao/Mirrored/blob/f6cb46c809adb63e8b5a0332d9f577f51115236d/Chores/js/Weixin_external_links_unlock.js)。本仓库独立维护订阅和脚本。

## Script Hub Beta

使用[官方模块](https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/modules/script-hub.beta.rocket.module)，负责前端以及模块、重写、规则集和脚本转换。本仓库直接托管的模块及配置同步不依赖转换服务。转换用法见[官方说明](https://github.com/Script-Hub-Org/Script-Hub#loon-script-v2-跨端转换beta)。

安装或更新本目录的模块无需可莉插件中心。保留的作者署名和历史来源链接只供查阅。订阅、图标、主页和执行规则中的可莉链接由 `node tests/test_independent_modules.cjs` 一并检查。其他作者提供的脚本依赖仍按各模块说明保留。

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
