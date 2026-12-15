# 验证状态 · 2026-12-15

> 当前交付为独立版 1.0 / build32，Bundle ID 为 `com.lily.mizuhito.companion`；最新完整验收、SHA-256 与私有 Release 见 `BUILD32.md`。下文保留 build31 崩溃修复的历史记录，不代表当前身份和发布版本。

- 现有 UIKit + Swift + WKWebView 架构保留，Bundle ID 保留 `com.lily.emptybox.ios21`。
- 本地归档读取：data.xp3 5927 条、patchfont.xp3 1 条；逐文件 Adler32 校验。
- 瑞人私有包：56 张立绘（4 套服装 × 14 种表情）、6 个场景、13 首背景音乐、291 条脚本关联配音、4 条附赠系统语音。
- 场景身份由 `main/envinit.tjs` 映射，人物和服装由 `fgimage/04_野宮瑞人/瑞人1.txt` 与 `瑞人1_info.txt` 映射。
- 配音身份与台词由 `scenario/mizuhito_*.txt` 的 `voice=mizuhitoNNNN` 和说话人「瑞人」关联；对应原声优先播放，未匹配的新句子走 MiniMax 中国大陆 `speech-02-hd` 预设 `Japanese_GentleButler`，不是从声优录音克隆。
- 已完成本地图片合成查看、音频解码及代表性浏览器播放/暂停/继续检查；日语人工逐条试听未完成。
- `unified.css` 已对瑞人聊天页做排版整理：桌面双栏比例、角色舞台与对话面板分层、手机端自适应舞台高度、紧凑窄屏操作按钮；紫灰主题与全屏立绘模式保留。
- 旧聊天和记忆完整封存于导出存档的 `legacyArchive.data`；瑞人活动数据使用独立 `mizuhito` 键，不会将旧聊天改名迁入。
- 私有 Actions run `49416896293`：资源注入 370 项、浏览器回归 10 项通过、XCTest 13 项 0 失败、UI 测试 1 项通过。测试模拟器运行 iOS 26.5；尚未在用户的 iOS 16.6 真机上运行。
- 用户提供的 `EmptyBox-2026-12-15-063114.ips` 确认闪退发生在 `dyld` 启动阶段：iOS 16.6 / build 20G75 报 `EXC_CRASH / SIGABRT`、namespace `DYLD`、`Symbol missing`。缺失符号为 `_$sSS10FoundationE4data5using20allowLossyConversionAA4DataVSgSSAAE8EncodingV_SbtF`；报告注明进程是“built for iOS 26.5.2 which is newer than running OS”。这不是 WebView 页面错误。
- 根因已定位为旧包最低系统设成 iOS 26.5.2，并在启动二进制中引用 iOS 16.6 Foundation 不提供的 `String.data(using:allowLossyConversion:)`。修复：最低系统下调至 iOS 16.6；UTF-8 编码/解码改为 `Data(string.utf8)` / `String(decoding:as:)`；构建号升至 31；IPA 验证器额外拒绝该缺失符号残留。
- 旧版 build30 / 私有 Release `ipa-9` 与 iOS 16.6 不兼容，请勿再安装。修复版 build31 已发布至私有 Release `ipa-11`，IPA SHA-256 为 `87e1f80aeecd507c6be0984a5bb27d33badba59dbb9c0263f58344087d135e1c`，大小 116,541,908 bytes；本机复验为 ARM64、最低系统 16.6.0、iOS SDK 26.5.0、370 项私有资源完整，且旧 Foundation 缺失符号不再导入。设备启动还未实测。

## 系统与安装支持的区别

构建机器使用 Xcode 26.6 / iOS SDK 26.5。build31 的 Mach-O 最低系统字段为 iOS 16.6.0，与用户的 iOS 16.6 相符；iOS16.6 真机启动尚未验证。TrollStore 上游支持范围包含 iOS 16.6。

TrollStore 上游 README 列出的范围包含 iOS 14.0 beta 2–16.6.1。用户的 iOS 16.6 落在该范围内；先前无法启动的直接原因是安装包最低系统要求过高，而非 TrollStore 本身无法覆盖该版本。

构建输出仍使用 Ad-hoc 签名结构；TrollStore 设备启动情况需由修复版实测确认。

IPA 以 `codesign --sign -` 生成 ad-hoc 签名结构并通过构建机 `codesign --verify`；离线检查确认 Mach-O `LC_CODE_SIGNATURE` 存在。无需开发者账号或 provisioning profile，不代表目标设备安装兼容性已验证。

参考来源（2026-12-15 核对）：
- Apple Xcode 支持矩阵：`https://developer.apple.com/support/xcode/`
- GitHub macOS 26 runner 镜像清单：`https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md`
- TrollStore 官方范围：`https://github.com/opa334/TrollStore#readme`

## 未验证
iOS 16.6 真机启动/播放、真实 MiniMax API Key 的响应与听感、后台定时可靠性、291 条配音逐条人工听校。
