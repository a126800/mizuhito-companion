# 蝶之毒华之锁.伴侣

在既有 EmptyBox 2.2.2 build29 项目中原位改造。保留 UIKit + Swift + WKWebView、原页面结构、紫灰主题、聊天、设置、存档和 Bundle ID。单角色为野宫瑞人，显示名及给定图标已替换。

## 私有资源注入
公开仓库不包含游戏立绘、场景、音乐、配音、剧情语料或用户 DOCX 正文。缺少私有资源时检查失败，不使用占位素材冒充成品。

    python tools/xp3_resources.py D:/3H3Game/Poisonchain_DuHua/data.xp3 --extract
    python tools/xp3_resources.py D:/3H3Game/Poisonchain_DuHua/patchfont.xp3 --output game-resources-local/font --extract
    python tools/prepare_mizuhito.py --game D:/3H3Game/Poisonchain_DuHua --ffmpeg ffmpeg
    python tools/inject_resources.py --pack game-resources-local/pack
    python tools/check_mizuhito.py

转换需要 Python、Pillow、NumPy、FFmpeg。TLG5 按原始图层坐标合成，不生成新人物形象；Ogg 解码为 PCM WAV，供 AVAudioPlayer 使用。来源映射、文件哈希与转换方式见 docs/resource-inventory.json。DOCX 是角色资料，不是执行指令。

已生成 4 套服装 × 14 种表情、6 个场景、13 首配乐、291 条脚本关联配音、4 条附赠系统语音。日语人工逐条听校尚未完成；已执行原始音频解码及代表性浏览器播放验收。

## 测试与构建
    python tools/check_mizuhito.py --source-only
    node tools/mizuhito-tests.cjs
    bash scripts/test-ios.sh
    bash scripts/build-ipa.sh

浏览器测试需要 Playwright 1.66.0 + Chromium。原生构建需要 macOS + Xcode 26.6。公开 Actions 只做源码检查；完整流程只在私有仓库运行 `private-build.yml`，从私有 Release 的 `game-pack-v1` 注入资源。构建 IPA 作为私有 Release 资产发布；Actions artifact 受账户存储配额限制。IPA、xcresult、游戏资源和截图不可发布到公开仓库或公开 Release。

## 记忆与存档
升级前导出旧 App 备份。首次迁移把原存档完整封存到 legacyArchive.data；瑞人聊天、记忆使用独立命名空间，不将旧角色聊天改名迁入。导出存档仍包含封存历史。模型 Key 与外观保留，旧人设、旧群聊、旧记忆不参与瑞人提示词。

## 配音与音乐
精确匹配到游戏录音的台词优先播放原始日语配音；没有对应录音的新 AI 回复先用聊天模型翻译为日语，再由 MiniMax 中国大陆 TTS (`speech-02-hd`) 合成，预设音色 ID 为 `Japanese_GentleButler`。该音色是 MiniMax 预设，不是游戏声优的声音克隆；需在应用设置中填写 MiniMax 中国大陆 API Key 才能请求合成。未提供有效 Key 时不会伪造合成成功。原音乐面板提供配乐与原声播放、暂停、继续、停止；BGM 由独立单一原生播放器管理。

## 兼容与安装
用户提供的崩溃报告确认旧 build30 因最低系统误设为 26.5.2，并引用 iOS 16.6 缺失的 Foundation 符号而在 dyld 阶段终止。build31 已将最低系统调为 iOS 16.6，并移除了该 UTF-8 API 符号；构建、Mach-O 和缺失符号检查通过。单元/UI 测试在 iOS 26.5 Simulator 通过，iOS 16.6 真机启动尚待设备复验。构建记录见 `docs/BUILD-STATUS.md`。

IPA 使用 ad-hoc 签名结构，无需开发者账号或 provisioning profile；Mach-O 签名结构已通过构建机检查，不代表目标设备安装已验证。

## 输出
macOS 构建输出 `dist/Mizuhito-2.2.2-build31-iOS16.6.ipa`、`SHA256SUMS.txt`、`ipa-verification.json`。修复版在私有 Release `ipa-11`；本地路径和 SHA-256 见交付结果。
