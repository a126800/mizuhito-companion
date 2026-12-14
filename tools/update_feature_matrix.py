#!/usr/bin/env python3
import csv,json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];BASE='EmptyBox/Resources/Web/Companion/'
ROWS=[
('F01','原日常三人聊天、CG、日程','assets/www/js/app.js (previous APK)','EmptyBox/Resources/Web/js/app.js','已完整实现','保留原入口、原引擎和原存档，未推倒重写','legacy 32-case regression'),
('F02','新版主页与标签导航','index.html #screen-home #tabbar',BASE+'index.html','已实现，但存在差异','以增量陪伴入口接入旧主页，保留旧版界面','boot-shared-state'),
('F03','新版三角色对话及全屏小窗','app.js openChat/applySpriteMode',BASE+'app.js','已实现，但存在差异','复用 APK 视觉，复用既有 Swift 网络和离线引擎，非独立会话存储','three-enhanced-chats-offline'),
('F04','账号、登录、注册、退出','未发现独立账号接口，profile 为 localStorage','EmptyBox/Resources/companion-adapter.js','证据不足，待确认','保留本地资料和 Key 配置，不编造远程账号服务','static no independent login endpoint'),
('F05','名字生日喜好及 Key 设置','app.js normalizeProfile/saveProfile',BASE+'app.js','已实现，但存在差异','共享现有 base/key/model，新资料作为同一存档扩展字段，Key 可选以保留离线能力','profile-and-settings'),
('F06','头像与角色头像','index.html f-avatar/f-avatar-load/zj/lc',BASE+'app.js','部分实现','保留压缩图片/选取器流程，真机权限仍待验收','avatar-upload'),
('F07','场景、换装、聊天背景','app.js getLook/setLook/applyChatBg',BASE+'app.js','已实现，但存在差异','复用原资源，独立视觉状态存入 canonical.companion 不覆盖旧场景','outfits-background-and-memory'),
('F08','30首背景音乐','app.js BGM_TRACKS/playBgm; bgm/*.mp3',BASE+'bgm','已实现，但存在差异','原音频无损复用，iOS AudioSession 和锁屏控制增量桥接','30-real-bgm-tracks'),
('F09','三角色约会、地点和随机事件','app.js dateStart/dateSend/dateGenerateEvent',BASE+'app.js','已实现，但存在差异','复用原完整选择链路，本地模式与远程接口区分','dates-all-three-and-return'),
('F10','朋友圈发表、点赞、评论、回复','app.js publishMoment/renderMoments/momentAI',BASE+'app.js','已实现，但存在差异','原业务逻辑与本地数据复用，远程 AI 无 Key 时使用明确本地原语料','moments-publish-like-comment-persist'),
('F11','朋友圈配图、封面和图片描述','app.js compressImage/momentCaption',BASE+'app.js','部分实现','本地图片流程可运行，MiniMax VLM 真实账号未提供','image-and-cover-upload'),
('F12','三人群、定向消息、角色插话','app.js groupAI/groupFallback/groupSend',BASE+'app.js','已实现，但存在差异','复用角色顺序和记录格式，增加无 Key 原本地逻辑入口','group-targeting-offline'),
('F13','长期记忆编辑和自动摘要','app.js saveMemoryPanel/updateMemory','EmptyBox/Resources/companion-adapter.js','部分实现','与原 memories 双向映射，自动摘要真实接口待 Key 验证','canonical-round-trip-preserves-legacy'),
('F14','API 请求、401、超时及恢复','app.js askAI/testConnection/endpoint; MiniMax paths','EmptyBox/HTTPClient.swift','部分实现','复用同一 URLSession 层，新增通用方法及二进制 multipart 处理，夹具与生产分离','network-protocol-and-401-fixtures'),
('F15','图片聊天与多模态请求','app.js handleChatImage/askAI',BASE+'app.js','部分实现','复用原 image_url 负载，模型能力和用户权限不做成功承诺','image-message-payload'),
('F16','日语翻译、MiniMax配音和重播','app.js translateLines/ttsFetch/speakReply',BASE+'app.js','部分实现','真实接口、音色、hex 音频解码和错误路径保留，缺用户 Key','tts-response-fixture'),
('F17','语音输入与ASR','app.js toggleRecording/transcribeVoice','EmptyBox/RecordingService.swift','部分实现','本机用户授权录音 WAV，原 multipart ASR 调用，真实识别服务待验证','record-denied-recovery-fixture'),
('F18','角色通话、接听、挂断、静音、免提','app.js startCall/callProcessVoice','EmptyBox/RecordingService.swift + WebViewController.swift','部分实现','角色 AI 语音对话并非电话网通话，接通原生录音和音频路由，真机待测','call-permission-denial'),
('F19','角色主动消息与来电','app.js maybeProactive/maybeProactiveCall',BASE+'app.js','部分实现','页面内逻辑保留，iOS 后台唤醒与 Android 不等价','static+fixture only'),
('F20','后台消息、待收队列','background.js emptyboxSave/Read/Tick','EmptyBox/ProactiveService.swift','已实现，但存在差异','沿用已有唯一 BGAppRefreshTask，正确映射角色，不承诺每15分钟或高频常驻','background-protocol-fixture'),
('F21','生日跨年通知、点击返回','app.js scheduleSpecialNotifications/checkSpecialDays','EmptyBox/NotificationService.swift','部分实现','UNUserNotificationCenter 真通知模型与权限错误，不伪造送达','notification-permission-fixture'),
('F22','睡眠时钟、会话和累计计时','sleep.html / sleep-lite.html',BASE+'sleep.html','已实现，但存在差异','复用计时与切人逻辑，原生防锁屏、横屏请求；锁屏累计最终需真机','sleep-timer-and-switch-persist'),
('F23','睡眠壁纸、横屏和轻量入口','sleep.html lockLandscape; sleep-lite toggleLandscape',BASE+'sleep*.html','部分实现','复用备用布局，iOS 旋转锁定不能承诺强制旋转','sleep-landscape-and-wallpaper'),
('F24','一起听歌导入、IndexedDB、播放列表','listen.html addFiles/deleteTrack/playTrack',BASE+'listen.html','部分实现','保存音频字节，兼容 WebKit，原播放/暂停/顺序/循环/封面/删除链路','listen-import-indexeddb-native-playback-fixture'),
('F25','音乐迷你播放器、一起听时长和聊天','app.js applyListenState; listen.html postState',BASE+'listen.html','部分实现','保留 iframe 的业务消息协议，待真机后台验证','listen-mini-controls'),
('F26','锁屏控制与后台音乐','Android ListenForegroundService','EmptyBox/MediaPlaybackService.swift','部分实现','接 AudioSession / NowPlaying / RemoteCommand，iOS 后台持续播放真机待测','media-state-fixture'),
('F27','全机使用统计与应用列表','MainActivity AndroidLock.getUsageToday/listApps','不接入','已实现，但存在差异','保留前轮用户要求，不添加统计权限或伪造数据，界面不显示可授权假入口','excluded-system-capabilities'),
('F28','锁机、悬浮窗、无障碍守护','LockAccessibilityService/LockOverlayActivity','不接入','已实现，但存在差异','用户前轮明确要求删除，不能因新版 APK 再启用','guardian remains disabled'),
('F29','作者宣传与抖音跳转','previous APK index.html','旧主页及扩展页','已完整实现','继续保留用户要求的去宣传状态，不引入新跳转','legacy removal regression'),
('F30','旧记录、旧CG、偏好和API设置迁移','existing iOS emptybox.daily.v3','EmptyBox/Resources/companion-adapter.js','已实现，但存在差异','同一 canonical 数据；仅新增 companion 字段，不以页面名判断已有','canonical-round-trip-preserves-legacy'),
('F31','搜索筛选排序分页刷新下载分享','所有 HTML IDs 与 app.js 函数清单','见证据','证据不足，待确认','除音乐本地列表与朋友圈时间排序外未发现通用搜索/分页/账号下载模块，不凭空造页面','static inventory'),
('F32','三人物键盘与返回行为','previous device screenshot + latest APK input layouts','WebViewController + ios.css + ios-companion.css','已实现，但存在差异','保留旧键盘修复，新增页用同一原生键盘尺寸，实机第三方输入法待验收','three legacy keyboard UI tests + companion layout'),
]

def main():
    out=ROOT/'analysis/v670';out.mkdir(exist_ok=True,parents=True)
    result=out/'browser-tests/results.json';tests=[]
    if result.exists():tests=json.loads(result.read_text(encoding='utf-8')).get('cases',[])
    records=[]
    for id,name,evidence,location,status,handling,acceptance in ROWS:
        matching=[t for t in tests if t['name'].endswith(':'+acceptance)]
        records.append({'id':id,'feature':name,'android_evidence':evidence,'android_confidence':'静态发现；未运行 Android APK','ios_location':location,'current_status':status,'handling':handling,'acceptance':acceptance,'executed_tests':[{'name':t['name'],'status':t['status']}for t in matching]})
    (out/'feature-matrix.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
    with (out/'feature-matrix.csv').open('w',encoding='utf-8-sig',newline='')as f:
        w=csv.writer(f);w.writerow(['功能编号','页面或功能','Android 证据','iOS 对应位置','当前状态','处理方式','验收方法','实际结果'])
        for row in records:w.writerow([row[k]for k in ['id','feature','android_evidence','ios_location','current_status','handling','acceptance']]+[json.dumps(row['executed_tests'],ensure_ascii=False)])
    lines=['冷咖啡：操，新版差异表按 32 项持续更新，完整机器表为 feature-matrix.json / CSV，Android 静态代码不当作 Android 运行确认。','']
    for row in records:
        tests='、'.join(t['name']+' '+t['status'] for t in row['executed_tests'])or'本批次尚无对应运行结论'
        lines.append('冷咖啡：'+('妈的'if len(lines)%2 else'操')+'，'+row['id']+' '+row['feature']+'｜'+row['current_status']+'｜'+row['handling']+'｜验收：'+tests+'。')
    (out/'差异清单.md').write_text('\n'.join(lines),encoding='utf-8')
    print('Feature matrix updated:',len(records),'rows; browser evidence',len(tests) if isinstance(tests,list) else len(records))

if __name__=='__main__':main()
