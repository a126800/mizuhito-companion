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
- IPA 构建通过：Xcode 26.6、iOS SDK 26.5.0、ARM64、最低系统 26.5.2；签名结构与 IPA 内 370 个私有资源的完整性校验通过。SHA-256：`74b938630a1ae4b3a1ccb20a28ed31ff18232b037e15ca4cd6284cd93de6afb3`，大小 116,535,239 bytes。真机安装未测试。
- IPA 和 SHA256SUMS 已放入私有 Release `ipa-9`。Actions artifact 因 GitHub 存储配额满而未上传；私有 Release 已验证可下载。IPA 已下载到 `dist/Mizuhito-2.2.2-build30-iOS26.5.2.ipa` 并在本机复验。

## 系统与安装支持的区别

构建机器报告 Xcode 26.6；IPA Mach-O 记录 iOS SDK 26.5.0、最低系统 26.5.2。实际编译成功，但 runner 没有可用 iPhone Simulator，且没有真机安装；因此仅验证了可编译产物的最低系统字段，不宣称设备运行范围。

TrollStore 上游 README 列出的范围是 iOS 14.0 beta 2–16.6.1、16.7 RC (20H18)、17.0。**不支持将 iOS 26.5.2 宣称为 TrollStore 可安装系统。**

全能签官方页面列出 iOS 12+ 设备支持与 IPA 证书签名能力，但这不是对本次 IPA 在 iOS 26.5.2 上安装成功的验证。本 IPA 是 Ad-hoc 签名输出，正常侧载需用有效且适配设备的证书/配置文件重签；没有目标设备实测。

IPA 以 `codesign --sign -` 生成 ad-hoc 签名结构并通过构建机 `codesign --verify`；离线检查确认 Mach-O `LC_CODE_SIGNATURE` 存在。无需开发者账号或 provisioning profile，不代表目标设备安装兼容性已验证。

参考来源（2026-12-15 核对）：
- Apple Xcode 支持矩阵：`https://developer.apple.com/support/xcode/`
- GitHub macOS 26 runner 镜像清单：`https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md`
- TrollStore 官方范围：`https://github.com/opa334/TrollStore#readme`

## 未验证
模拟器测试（runner 无 iPhone Simulator）、真机安装、iOS 26.5.2 全能签/TrollStore 安装、真实 MiniMax API Key 的响应与听感、后台定时可靠性、291 条配音逐条人工听校。TrollStore 上游范围不包含 iOS 26.5.2。未验证的项目不写为已支持。
