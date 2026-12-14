# 验证状态 · 2026-12-15

- 现有 UIKit + Swift + WKWebView 架构保留，Bundle ID 保留 `com.lily.emptybox.ios21`。
- 本地归档读取：data.xp3 5927 条、patchfont.xp3 1 条；逐文件 Adler32 校验。
- 瑞人私有包：56 张立绘（4 套服装 × 14 种表情）、6 个场景、13 首背景音乐、291 条脚本关联配音、4 条附赠系统语音。
- 场景身份由 `main/envinit.tjs` 映射，人物和服装由 `fgimage/04_野宮瑞人/瑞人1.txt` 与 `瑞人1_info.txt` 映射。
- 配音身份与台词由 `scenario/mizuhito_*.txt` 的 `voice=mizuhitoNNNN` 和说话人「瑞人」关联；对应原声优先播放，未匹配的新句子走 MiniMax 中国大陆 `speech-02-hd` 预设 `Japanese_GentleButler`，不是从声优录音克隆。
- 已完成本地图片合成查看、音频解码及代表性浏览器播放/暂停/继续检查；日语人工逐条试听未完成。
- `unified.css` 已对瑞人聊天页做排版整理：桌面双栏比例、角色舞台与对话面板分层、手机端自适应舞台高度、紧凑窄屏操作按钮；紫灰主题与全屏立绘模式保留。
- 旧聊天和记忆完整封存于导出存档的 `legacyArchive.data`；瑞人活动数据使用独立 `mizuhito` 键，不会将旧聊天改名迁入。
- 私有 Actions run `49404144358`（UI 整理后）：资源注入 370 项、源码检查通过；浏览器 10 项全部通过，覆盖单人入口、存档迁移隔离、4 套服装/6 个场景、MiniMax 请求配置、原始配音控制、BGM 控制与无运行时错误。
- 原生 XCTest/UI 测试已尝试，但 runner 返回 `No available iPhone simulator`，没有测试用例在模拟器运行；该步骤失败后 workflow 继续完成 IPA 构建。
- 用户提供的 `EmptyBox-2026-12-15-063114.ips` 确认闪退发生在 `dyld` 启动阶段：iOS 16.6 / build 20G75 报 `EXC_CRASH / SIGABRT`、namespace `DYLD`、`Symbol missing`。缺失符号为 `_$sSS10FoundationE4data5using20allowLossyConversionAA4DataVSgSSAAE8EncodingV_SbtF`；报告注明进程是“built for iOS 26.5.2 which is newer than running OS”。这不是 WebView 页面错误。
- 根因已定位为旧包最低系统设成 iOS 26.5.2，并在启动二进制中引用 iOS 16.6 Foundation 不提供的 `String.data(using:allowLossyConversion:)`。修复：最低系统下调至 iOS 16.6；UTF-8 编码/解码改为 `Data(string.utf8)` / `String(decoding:as:)`；构建号升至 31；IPA 验证器额外拒绝该缺失符号残留。
- 旧版 build30 / 私有 Release `ipa-9` 与 iOS 16.6 不兼容，请勿再安装。build31 修复版正在重新编译及发布，完成后记录其实际哈希和启动验证情况。

## 系统与安装支持的区别

构建机器使用 Xcode 26.6。修复版目标最低 iOS 16.6，符合用户设备版本；TrollStore 上游支持版本范围包含 iOS 16.6。只有修复版构建检查通过并由用户在设备启动后，才能标记该设备已验证。

TrollStore 上游 README 列出的范围包含 iOS 14.0 beta 2–16.6.1。用户的 iOS 16.6 落在该范围内；先前无法启动的直接原因是安装包最低系统要求过高，而非 TrollStore 本身无法覆盖该版本。

构建输出仍使用 Ad-hoc 签名结构；TrollStore 设备启动情况需由修复版实测确认。

IPA 以 `codesign --sign -` 生成 ad-hoc 签名结构并通过构建机 `codesign --verify`；离线检查确认 Mach-O `LC_CODE_SIGNATURE` 存在。无需开发者账号或 provisioning profile，不代表目标设备安装兼容性已验证。

参考来源（2026-12-15 核对）：
- Apple Xcode 支持矩阵：`https://developer.apple.com/support/xcode/`
- GitHub macOS 26 runner 镜像清单：`https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md`
- TrollStore 官方范围：`https://github.com/opa334/TrollStore#readme`

## 未验证
修复版 build31 的最终构建、设备启动、XCTest/UI 测试、真实 MiniMax API Key 的响应与听感、后台定时可靠性、291 条配音逐条人工听校。
