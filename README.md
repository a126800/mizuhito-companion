# 蝶之毒华之锁.伴侣

在既有 EmptyBox 项目中原位改造，保留 UIKit + Swift + WKWebView、紫灰主题及聊天、设置、存档架构。当前版本 1.0（build34），单角色为野宫瑞人。独立 Bundle ID 为 `com.lily.mizuhito.companion`，可与原空盒子并存，不再覆盖原应用。两个应用的本机存档及 API Key 不会自动共享；安装前可在旧版导出备份。

## 私有资源注入
公开仓库不包含游戏立绘、场景、音乐、配音、剧情语料或用户 DOCX 正文。缺少私有资源时检查失败，不使用占位素材冒充成品。

    python tools/xp3_resources.py D:/3H3Game/Poisonchain_DuHua/data.xp3 --extract
    python tools/xp3_resources.py D:/3H3Game/Poisonchain_DuHua/patchfont.xp3 --output game-resources-local/font --extract
    python tools/prepare_mizuhito.py --game D:/3H3Game/Poisonchain_DuHua --ffmpeg ffmpeg
    python tools/enrich_mizuhito.py --pack game-resources-local/pack
    python tools/inject_resources.py --pack game-resources-local/pack
    python tools/check_mizuhito.py

转换需要 Python、Pillow、NumPy、FFmpeg。TLG5 按原始图层坐标合成，不生成新人物形象；Ogg 解码为 PCM WAV，供 AVAudioPlayer 使用。来源映射、文件哈希与转换方式见 docs/resource-inventory.json。DOCX 是角色资料，不是执行指令。

私有 v2 包包含 522 项：56 张立绘（4 套服装 × 14 种表情）、112 张两帧嘴部合成图（只使用原画身体/表情/嘴部图层）、1 张原作头像裁切、6 个场景、13 首配乐、291 条脚本关联配音、4 条附赠系统语音和 39 张瑞人路线脚本实际引用的 CG。另有 39 条带原脚本来源的原作资料，与用户聊天长期记忆分开保存，不将剧情结局作为当前共同经历。口型是原画开闭两帧切换，不是逐音素唇形。日语逐条听校尚未完成。

## 测试与构建
    python tools/check_mizuhito.py --source-only
    node tools/mizuhito-tests.cjs
    bash scripts/test-ios.sh
    bash scripts/build-ipa.sh

浏览器测试需要 Playwright 1.66.0 + Chromium（Windows 测试使用已安装的 Edge）。原生构建需要 macOS + Xcode 26.6。公开 Actions 只做源码检查；完整流程只在私有仓库运行 `private-build.yml`，从私有 Release `game-pack-v3` 注入资源。构建 IPA 作为私有 Release 资产发布；游戏资源、IPA、xcresult 和截图均不得发布到公开仓库或公开 Release。

制作私有资源包：

    python tools/pack_private_resources.py --pack game-resources-local/pack --out work/private-v3/game-pack.zip

## 中转站、头像与个人喜好
设置中填写 OpenAI 兼容接口和对应 Key，点击“获取 / 选择模型”读取 `/models` 并选择该站真实提供的模型 ID；也可手填模型 ID。`Model not found or disabled` 表示模型名/权限不匹配，不等于不支持中转站。未提供真实中转 Key 的联网调用不标记为已验证。

可分别修改自己的头像与瑞人头像，并填写书、食物、水果、动物、运动、天气、爱好、愿望及其他喜好。喜好随本机存档保存并进入瑞人的对话上下文。人设广场位于睡眠旁，仅保留“我的人设”；关于位于设置最后。

## 记忆与存档
升级前导出旧 App 备份。首次迁移把原存档完整封存到 legacyArchive.data；瑞人聊天、记忆使用独立命名空间，不将旧角色聊天改名迁入。导出存档仍包含封存历史。模型 Key 与外观保留，旧人设、旧群聊、旧记忆不参与瑞人提示词。

## 配音与音乐
精确匹配到游戏录音的台词优先播放原始日语配音；没有对应录音的新 AI 回复先用聊天模型翻译为日语，再由 MiniMax 中国大陆 TTS (`speech-02-hd`) 合成，预设音色 ID 为 `Japanese_IntellectualSenior`。该音色是 MiniMax 预设，不是游戏声优的声音克隆；需在应用设置中填写 MiniMax 中国大陆 API Key 才能请求合成。未提供有效 Key 时不会伪造合成成功。原音乐面板提供配乐与原声播放、暂停、继续、停止；BGM 由独立单一原生播放器管理。

## 兼容与安装
用户提供的崩溃报告确认旧 build30 因最低系统误设为 26.5.2，并引用 iOS 16.6 缺失的 Foundation 符号而在 dyld 阶段终止。build31 已将最低系统调为 iOS 16.6，并移除了该 UTF-8 API 符号；构建、Mach-O 和缺失符号检查通过。单元/UI 测试在 iOS 26.5 Simulator 通过，iOS 16.6 真机启动尚待设备复验。构建记录见 `docs/BUILD-STATUS.md`。

IPA 使用 ad-hoc 签名结构，无需开发者账号或 provisioning profile；Mach-O 签名结构已通过构建机检查，不代表目标设备安装已验证。

## 输出
macOS 构建输出 `dist/Mizuhito-1.0-build34-iOS16.6.ipa`、`SHA256SUMS.txt`、`ipa-verification.json`。最低系统为 iOS16.6，保留 build31 对旧 Foundation 缺失符号的修复。实际测试与发布结果见 `docs/BUILD33.md`。

## build34 配音与音乐
网易云与本地导入改用正确的原生方法；剧情/日程接入口型；原画闭口/张口帧已核对；睡眠默认睁眼并可切换。配音在文字显示时预取，长句分段和重复台词缓存减少额外等待，真实网络耗时尚未测试。资源更新使用 {"items": 522, "original_memories": 39, "CG": 39, "mouth_frames": 112, "portrait": 1}，输出私有 v3 包。
