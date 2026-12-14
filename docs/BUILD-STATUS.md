# 验证状态 · 2026-12-14

- 现有 UIKit + Swift + WKWebView 架构保留，Bundle ID 保留 `com.lily.emptybox.ios21`。
- 本地归档读取：data.xp3 5927 条、patchfont.xp3 1 条；逐文件 Adler32 校验。
- 瑞人私有包：56 张立绘（4 套服装 × 14 种表情）、6 个场景、13 首背景音乐、291 条脚本关联配音、4 条附赠系统语音。
- 场景身份由 `main/envinit.tjs` 映射，人物和服装由 `fgimage/04_野宮瑞人/瑞人1.txt` 与 `瑞人1_info.txt` 映射。
- 配音身份与台词由 `scenario/mizuhito_*.txt` 的 `voice=mizuhitoNNNN` 和说话人「瑞人」关联；音频不是 AI 合成，也不是 AI 新句子的通用配音。
- 已完成本地图片合成查看、音频解码及代表性浏览器播放/暂停/继续检查；日语人工逐条试听未完成。
- 旧聊天和记忆完整封存于导出存档的 `legacyArchive.data`；瑞人活动数据使用独立 `mizuhito` 键，不会将旧聊天改名迁入。
- 当前浏览器 9 项验收通过；原生 XCTest、UI 测试和 IPA 构建状态以私有 Actions 为准。

## 系统与安装支持的区别

请求的最低版本配置为 iOS 26.5.2，构建采用 Xcode 26.6；这只是构建设置，只有实际编译与模拟器结果才是验证证据。

TrollStore 上游 README 列出的范围是 iOS 14.0 beta 2–16.6.1、16.7 RC (20H18)、17.0。**不支持将 iOS 26.5.2 宣称为 TrollStore 可安装系统。**

IPA 以 `codesign --sign -` 生成 ad-hoc 签名结构，再检查 Mach-O 的 `LC_CODE_SIGNATURE`。不需要 Apple 开发者账号或 provisioning profile，但也不等于没有签名结构，更不等于目标系统已有可用安装漏洞。

参考来源（2026-12-14 抓取）：
- Apple Xcode 支持矩阵：`https://developer.apple.com/support/xcode/`
- GitHub macOS 26 runner 镜像清单：`https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md`
- TrollStore 官方范围：`https://github.com/opa334/TrollStore#readme`

## 未验证
真机安装、iOS 26.5.2 TrollStore 安装、真实模型 Key 的响应、后台定时可靠性、291 条配音逐条人工听校。未验证的项目不写为已支持。
