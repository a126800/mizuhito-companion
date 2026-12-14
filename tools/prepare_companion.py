#!/usr/bin/env python3
"""Small documented integration patch over APK web resources; idempotent extraction output."""
from pathlib import Path
import argparse,hashlib,json,re,os,zipfile

def main():
    root=Path(__file__).resolve().parents[1];p=root/'EmptyBox/Resources/Web/Companion'
    ap=argparse.ArgumentParser();ap.add_argument('--apk',type=Path);a=ap.parse_args()
    if a.apk:
        with zipfile.ZipFile(a.apk)as z:
            for item in z.infolist():
                if item.filename.startswith('assets/public/') and not item.is_dir():
                    target=p/item.filename[14:];target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(z.read(item))
    def save(file,text):
        tmp=file.with_name(file.name+'.tmp');tmp.write_text(text,encoding='utf-8');os.replace(tmp,file)
    s=(p/'app.js').read_text(encoding='utf-8')
    if 'window.CompanionFeatures' not in s:
        # A single data store is provided by companion-adapter.js; no duplicate migration state.
        s=s.replace('if (!state.profile.name || !state.profile.apiKey) {','if (!state.profile.name) {')
        s=s.replace('    if (!key) { toast("DeepSeek API Key 要填。"); $("f-key").focus(); return; }','')
        s=s.replace('    p.lockEnabled = p.lockEnabled === true;','    p.lockEnabled = false;')
        s=s.replace('    p.lockApps = Array.isArray(p.lockApps)','    p.lockApps = false && Array.isArray(p.lockApps)')
        s=s.replace('    if (!profile.apiKey) throw new Error("请先在设置里填 DeepSeek API Key。");','    if (!profile.apiKey) return window.CompanionLocalReply ? window.CompanionLocalReply(character,(state.chats[character]||[]).at(-1)?.text||"") : "[emotion:normal]……我在听。";')
        for code in ['''    if (!state.profile.apiKey) {
      toast("先在设置里填 DeepSeek API Key。");
      openModal(true);
      return;
    }''','''    if (!state.profile.apiKey) {
      toast("三人群需要先填 DeepSeek Key。");
      openModal(true);
      return;
    }''']:
            s=s.replace(code,'')
        s=s.replace('    setTimeout(() => $("input").focus(), 120);','')
        # Native microphone works from bundled file URLs; do not depend on getUserMedia support.
        start=s.index('  async function toggleRecording() {');end=s.index('\n  const callState =',start)
        s=s[:start]+'''  async function toggleRecording() {
    if (state.recording) {
      state.recording=false;$("micBtn").textContent="🎙";$("micBtn").classList.remove("recording");
      try {
        const wav=await IOSCompanion.recordStop();toast("正在识别语音……");
        const text=await transcribeVoice(wav);if(!text)throw new Error("没有识别到内容");
        $("input").value=text;$("input").focus();
      }catch(error){toast(error.message||"录音识别失败");}return;
    }
    try {await IOSCompanion.recordStart();state.recording=true;$("micBtn").textContent="■";$("micBtn").classList.add("recording");}
    catch(error){toast(error.message||"麦克风不可用");}
  }
''' +s[end:]
        start=s.index('  function callStopRecorder() {');end=s.index('  async function callProcessVoice',start)
        s=s[:start]+'''  async function callStopRecorder() {
    if(!callState.recorder)return;callState.recorder=null;
    try {const wav=await IOSCompanion.recordStop();if(callState.active)await callProcessVoice(wav);}catch(error){if(callState.active)callSetStatus(error.message);}
  }
  async function callStartRecorder() {
    if(!callState.active||callState.processing||callState.recorder)return;
    try {await IOSCompanion.recordStart();callState.recorder={state:'recording'};$("callTalk").textContent="说完了";}
    catch(error){callSetStatus(error.message);}
  }
''' +s[end:]
        start=s.index('    try {\n      const stream = await navigator.mediaDevices.getUserMedia',s.index('  async function startCall'))
        end=s.index('\n  function hangupCall()',start)
        s=s[:start]+'''    try {
      await IOSCompanion.recordStart();await IOSCompanion.recordCancel();
      callState.timer=setInterval(()=>{
        const sec=Math.floor((Date.now()-callState.startedAt)/1000);$("callTimer").textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
      },1000);
      $("callQuality").textContent="角色语音对话";callSetStatus("点击说话，结束后点说完了");
      if(opts.opening){callAddLine(opts.opening,'assistant');await callSpeak(character,opts.opening);}
    }catch(error){callSetStatus(error.message);toast(error.message);setTimeout(hangupCall,1500);}
  }
''' +s[end:]
        s=s.replace('    callState.active = false;\n    callState.run += 1;','    IOSCompanion.recordCancel().catch(()=>{});\n    callState.active = false;\n    callState.run += 1;')
        s=s.replace('      toast(off ? "已关闭免提" : "已打开免提");','      IOSCompanion.request("audio.speaker",{enabled:!off}).then(()=>toast(off ? "已关闭免提" : "已打开免提")).catch(e=>toast(e.message));')
        # Expose actual existing functions, not fixture-only implementations.
        marker='  boot();\n  setTimeout(bootTabs, 0);'
        replacement='''  window.CompanionFeatures={state,showTab,openChat,openGroup,saveProfile,dateStart,dateSend,publishMoment,groupSend,
    resume:()=>importBackgroundPending(),snapshot:()=>({state,dateState,moments,groupChat}),
    testConnection,askAI,ttsFetch,transcribeVoice};
  boot();
  setTimeout(async()=>{
    await bootTabs();
    const route=location.hash.slice(1)||'home';
    if(route==='group')openGroup();
    else if(route==='date'||route==='moments')showTab(route);
    else if(route==='listen')openListenOverlay();
    else if(route==='sleep')location.href='sleep.html';
    else if(route.startsWith('chat-')&&CHARACTERS[route.slice(5)])openChat(route.slice(5));
    document.querySelectorAll('#lockSection,#usageRow,#usagePerm,#usageTest,#usageStatus,#batteryPerm').forEach(n=>{n.hidden=true;n.setAttribute('inert','');});
    const background=$('f-background')?.closest('label');if(background)background.lastChild.textContent=' 后台消息（iOS 系统调度，不保证固定间隔）';
    $('f-key')?.removeAttribute('required');
  },0);'''
        assert marker in s;s=s.replace(marker,replacement)
        save(p/'app.js',s)
    s=s.replace('return window.AndroidLock || null;','return null; // Cross-app guardian explicitly excluded')
    if 'IOSCompanion.clearChat(state.current)' not in s:
        s=s.replace('    state.chats[state.current] = [];','    IOSCompanion.clearChat(state.current);\n    state.chats[state.current] = [];')
    s=s.replace('    if (!reply) reply = dateFallback();','    if (!reply) { reply = dateFallback();toast(state.profile.apiKey ? "AI 未连接成功，使用本地剧情" : "本地剧情回复"); }')
    s=s.replace('    const list = replies.length ? replies : groupFallback(target);','    const list = replies.length ? replies : groupFallback(target);\n    if(!replies.length)toast(state.profile.apiKey ? "AI 未连接成功，使用本地群聊" : "本地群聊回复");')
    start=s.find('  async function stopRecording() {');end=s.find('  async function toggleRecording()',start)
    if start>=0 and end>start:
        s=s[:start]+'''  async function stopRecording() {
    state.recording=false;await IOSCompanion.recordCancel();$("micBtn").textContent="🎙";$("micBtn").classList.remove("recording");
  }

''' +s[end:]
    save(p/'app.js',s)
    for file in p.glob('*.html'):
        text=file.read_text(encoding='utf-8-sig')
        if file.name=='listen.html':
            text=text.replace('  function playTrack(index) {','  async function playTrack(index) {')
            text=text.replace('type: file.type, blob: file, ts: Date.now()','type: file.type, blob: await file.arrayBuffer(), ts: Date.now()')
            text=text.replace('URL.createObjectURL(tracks[index].blob)','URL.createObjectURL(tracks[index].blob instanceof Blob ? tracks[index].blob : new Blob([tracks[index].blob], {type:tracks[index].type||"audio/mpeg"}))')
            old='''  $("fileInput").addEventListener("change", (e) => {
    addFiles(Array.from(e.target.files || []));
    e.target.value = "";
  });'''
            new='''  $("fileInput").addEventListener("change", async (e) => {
    try {await addFiles(Array.from(e.target.files || []));}
    catch(error){setBubble("导入失败："+(error.message||"存储空间或文件不可用"));}
    finally{e.target.value="";}
  });'''
            text=text.replace(old,new)
            text=text.replace('tracks[current].cover = file;','tracks[current].cover = await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error("封面读取失败"));r.readAsDataURL(file);});')
            text=text.replace('coverUrl = URL.createObjectURL(track.cover);','coverUrl = typeof track.cover === "string" ? track.cover : URL.createObjectURL(track.cover);')
            # Data URLs avoid WebKit's Blob media-loader edge case; original bytes stay in IndexedDB.
            text=text.replace('currentUrl = URL.createObjectURL(tracks[index].blob instanceof Blob ? tracks[index].blob : new Blob([tracks[index].blob], {type:tracks[index].type||"audio/mpeg"}));','''const bytes=new Uint8Array(tracks[index].blob);
    let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
    currentUrl='data:'+(tracks[index].type||'audio/mpeg')+';base64,'+btoa(binary);''')
            start=text.find('    const bytes=new Uint8Array(tracks[index].blob);');end=text.find('    audio.volume',start)
            if end<0:end=text.find('    audio.play()',start)
            if start>=0 and end>start:
                text=text[:start]+'''    try {await IOSCompanion.loadAudio(new Uint8Array(tracks[index].blob));}
    catch(error){setBubble('播放失败：'+error.message);return;}
''' +text[end:]
        if 'ios-companion.css' not in text:text=text.replace('</head>','<link rel="stylesheet" href="ios-companion.css">\n</head>')
        text=text.replace('<script src="../../companion-adapter.js"></script>\n','')
        if file.name=='index.html':
            text=text.replace('id="f-key" type="password" placeholder="sk-..."','id="f-key" type="password" placeholder="可选，留空使用本地模式"')
            text=text.replace('DeepSeek API Key <span class="req">必填</span>','DeepSeek API Key（可选）')
            text=text.replace('Key 只存在这台设备的 localStorage 里，不会上传到任何服务器。请不要在公共设备上保存。','Key 仅保存在设备本机，调用服务时会发送给你配置的服务商。')
            # Keep hidden DOM nodes required by the vendor event bindings, but remove excluded controls after boot.
            text=text.replace('<div id="lockSection" hidden>','<div id="lockSection" hidden inert aria-hidden="true">')
        save(file,text)
    inventory=json.loads((root/'analysis/v670/asset-inventory.json').read_text(encoding='utf-8'));changes=[];same=0
    for item in inventory:
        if not item['path'].startswith('assets/public/'):continue
        file=p/item['path'][14:];now=hashlib.sha256(file.read_bytes()).hexdigest()
        if now==item['sha256']:same+=1
        else:changes.append({'path':file.relative_to(root).as_posix(),'original_sha256':item['sha256'],'ios_sha256':now})
    (root/'analysis/v670/port-diff.json').write_text(json.dumps({'unchanged':same,'modified':changes,'data':'canonical emptybox.daily.v3 with companion extras; no API keys logged'},indent=2),encoding='utf-8')
    print(json.dumps({'unchanged':same,'modified':[e['path']for e in changes]},indent=2))

if __name__=='__main__':main()
