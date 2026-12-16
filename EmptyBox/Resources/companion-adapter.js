/* Capacitor-web feature reuse, backed by the existing daily.v3 data and Swift services. */
(() => {
  'use strict';
  if (!location.pathname.includes('/Companion/')) return;
  if (window.IOSCompanion) return;
  window.__companionErrors=[];
  window.addEventListener('error',e=>window.__companionErrors.push(e.message));
  window.addEventListener('unhandledrejection',e=>window.__companionErrors.push(String(e.reason?.message||e.reason)));
  const rawGet = Storage.prototype.getItem, rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  const CANONICAL = 'emptybox.daily.v3';
  const IDS = {mizuhito:'mizuhito'};
  let pendingRoot=null;
  const read = () => { if(pendingRoot)return pendingRoot;try{return JSON.parse(rawGet.call(localStorage,CANONICAL)||'{}');}catch(_){return {};} };
  const session=window.__legacySeedSession||'browser-session';
  if (window.__legacySeed&&rawGet.call(sessionStorage,'emptybox.seed.session')!==session){
    rawSet.call(localStorage,CANONICAL,JSON.stringify(window.__legacySeed));
    rawSet.call(sessionStorage,'emptybox.seed.session',session);
  }
  function write(data) { try{rawSet.call(localStorage,CANONICAL,JSON.stringify(data));pendingRoot=null;}catch(error){pendingRoot=data;window.EmptyBoxPersistence?.report(error.message);throw error;} }
  function mapped(key) { return key.startsWith('eb_') || key.startsWith('emptybox_sleep'); }
  // Share display fields only: the opaque music frame never receives API credentials.
  function listeningProfile() {
    const settings=read().settings||{},p=settings.companionProfile||{},names=settings.profile?.names||{};
    return {name:p.name||names.mizuhito||'',avatar:p.avatar||'',
      names:Object.fromEntries(Object.entries(IDS).map(([id,daily])=>[id,names[daily]??p.names?.[id]??p.name??''])),
      charAvatars:Object.fromEntries(Object.entries(IDS).map(([id,daily])=>[id,p.charAvatars?.[id]??p.charAvatars?.[daily]??'']))};
  }
  function syncListeningProfile() {
    document.getElementById('listenFrame')?.contentWindow?.postMessage({type:'listen-profile',profile:listeningProfile()},'*');
  }
  function get(key) {
    const root=read(),settings=root.settings||{},extras=root.companion||{};
    if(key==='eb_profile_v1')return {...(settings.companionProfile||{}),...listeningProfile(),apiKey:settings.key||'',baseUrl:settings.base||'https://api.deepseek.com/v1',model:settings.model||'deepseek-chat',minimaxKey:Object.prototype.hasOwnProperty.call(settings,'minimaxKey')?settings.minimaxKey:(settings.companionProfile?.minimaxKey||''),voiceEnabled:Object.prototype.hasOwnProperty.call(settings,'voiceEnabled')?settings.voiceEnabled===true:settings.companionProfile?.voiceEnabled===true,minimaxRegion:settings.minimaxRegion||'cn',proactive:settings.proactive!==false,lockEnabled:false,lockApps:[],usageAccess:false};
    if(key==='eb_chats_v1')return Object.fromEntries(Object.entries(IDS).map(([id,old])=>[id,(root.chats?.[old]||[]).map(m=>({...m,role:m.role==='char'?'assistant':m.role}))]));
    if(key==='eb_memory_v1')return Object.fromEntries(Object.entries(IDS).map(([id,old])=>[id,{text:(root.memories?.[old]||[]).map(m=>m.t).join('\n')} ]));
    return extras[key]??null;
  }
  function set(key,value) {
    const root=read();root.settings ||= {};root.companion ||= {};
    if(value===null){delete root.companion[key];write(root);return;}
    if(key==='eb_profile_v1') {
      const {apiKey,baseUrl,model,minimaxKey,voiceEnabled,minimaxRegion,...profile}=value;
      profile.lockEnabled=false;profile.lockApps=[];profile.usageAccess=false;
      root.settings.companionProfile=profile;
      if(apiKey!==undefined)root.settings.key=apiKey;
      if(baseUrl!==undefined)root.settings.base=baseUrl;
      if(model!==undefined)root.settings.model=model;
      if(value.minimaxKey!==undefined)root.settings.minimaxKey=value.minimaxKey;
      if(value.voiceEnabled!==undefined)root.settings.voiceEnabled=value.voiceEnabled===true;
      if(value.minimaxRegion!==undefined)root.settings.minimaxRegion=value.minimaxRegion;
      if(value.proactive!==undefined)root.settings.proactive=value.proactive;
    }else if(key==='eb_chats_v1'){
      root.chats ||= {};
      for(const [id,old]of Object.entries(IDS))if(Array.isArray(value[id])){
        const previous=root.chats[old]||[],incoming=value[id].map(m=>({...m,role:m.role==='assistant'?'char':m.role}));
        const seen=new Map();
        for(const message of [...previous,...incoming])seen.set([message.role,message.ts,message.text,message.speaker||''].join('|'),message);
        root.chats[old]=[...seen.values()].sort((a,b)=>(a.ts||0)-(b.ts||0));
      }
    }else if(key==='eb_memory_v1'){
      root.memories ||= {};
      for(const [id,old]of Object.entries(IDS)){
        const previous=root.memories[old]||[],lines=String(value[id]?.text||'').split('\n').map(x=>x.trim()).filter(Boolean);
        root.memories[old]=lines.map(t=>previous.find(m=>m.t===t)||{t,ts:Date.now(),auto:false});
      }
    }else root.companion[key]=value;
    write(root);
    if(key==='eb_profile_v1')syncListeningProfile();
  }
  Storage.prototype.getItem=function(key){if(this===localStorage&&mapped(String(key))){const value=get(String(key));return value==null?null:JSON.stringify(value);}return rawGet.call(this,key);};
  Storage.prototype.setItem=function(key,value){if(this===localStorage&&mapped(String(key))){set(String(key),JSON.parse(value));return;}const result=rawSet.call(this,key,value);if(this===localStorage&&key===CANONICAL)syncListeningProfile();return result;};
  Storage.prototype.removeItem=function(key){if(this===localStorage&&mapped(String(key))){set(String(key),null);return;}return rawRemove.call(this,key);};

  // file:// frames have opaque origins on real WKWebView. Never read parent properties.
  const frameCalls=new Map();let frameSerial=0;
  const frameRequest=(action,args)=>new Promise((resolve,reject)=>{
    const id='listen-'+(++frameSerial),timer=setTimeout(()=>{frameCalls.delete(id);reject(new Error('原生请求超时，请返回后重试'));},action==='netease.login'?900000:190000);
    frameCalls.set(id,{resolve,reject,timer});window.parent.postMessage({type:'emptybox-native-request',id,action,args},'*');
  });
  window.addEventListener('message',async event=>{
    const message=event.data;if(!message||typeof message!=='object')return;
    if(message.type==='emptybox-native-result'&&event.source===window.parent){
      const pending=frameCalls.get(message.id);if(!pending)return;frameCalls.delete(message.id);clearTimeout(pending.timer);
      if(message.error)pending.reject(new Error(message.error));else pending.resolve(message.value);return;
    }
    const frame=document.getElementById('listenFrame');
    if(message.type==='listen-profile-request'&&frame&&event.source===frame.contentWindow){syncListeningProfile();return;}
    if(message.type!=='emptybox-native-request'||!frame||event.source!==frame.contentWindow)return;
    const allowed=['netease.login','netease.account','netease.favorites','netease.logout','netease.play','media.import','media.command','media.state','http.request','idle'];
    if(!allowed.includes(message.action))return;
    try{const value=await window.IOSBridge.request(message.action,message.args||{});event.source.postMessage({type:'emptybox-native-result',id:message.id,value},'*');}
    catch(error){event.source.postMessage({type:'emptybox-native-result',id:message.id,error:error.message},'*');}
  });
  function bridge(){return window.IOSBridge||(window.parent!==window?{request:frameRequest}:null);}
  const request=(action,args={})=>bridge()?.request(action,args)||Promise.reject(new Error('iOS 原生服务尚未就绪'));
  const base64=bytes=>{let result='';for(let i=0;i<bytes.length;i+=32768)result+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(result);};
  const originalFetch=window.fetch.bind(window);
  window.fetch=async function(url,init={}){
    const address=typeof url==='string'?url:url.url;
    if(!/^https?:\/\//i.test(address))return originalFetch(url,init);
    if(init.signal?.aborted)throw new DOMException('Aborted','AbortError');
    const req=new Request(url,init),headers=Object.fromEntries(req.headers.entries());
    const data=req.method==='GET'||req.method==='HEAD'?new Uint8Array():new Uint8Array(await req.arrayBuffer());
    const response=await request('http.request',{url:req.url,method:req.method,headers,bodyBase64:base64(data)});
    if(init.signal?.aborted)throw new DOMException('Aborted','AbortError');
    const binary=Uint8Array.from(atob(response.bodyBase64||''),c=>c.charCodeAt(0));
    return new Response([204,205,304].includes(response.status)?null:binary,{status:response.status,headers:response.headers||{}});
  };
  window.IOSCompanion={
    request,readCanonical:read,flush:()=>write(read()),retrySave:()=>write(read()),
    clearChat(character){const root=read();root.chats ||= {};root.chats[IDS[character]||character]=[];write(root);},
    async close(){write(read());await window.EmptyBoxPersistence?.whenSaved();await request('companion.close',{state:read()});},
    async openSettings(){write(read());await window.EmptyBoxPersistence?.whenSaved();await request('companion.close',{state:read(),openSettings:true});},
    async recordStart(){return request('record.start');},
    async recordStop(){const result=await request('record.stop');return new Blob([Uint8Array.from(atob(result.data),c=>c.charCodeAt(0))],{type:'audio/wav'});},
    async recordLevel(){return Number(await request('record.level'));},
    async speechAuthorize(){return !!(await request('speech.authorize'));},
    async recordTranscribe(){const result=await request('record.transcribe');return String(result.text||'').trim();},
    async recordCancel(){return request('record.cancel');},
    async idle(active){return request('idle',{active:!!active});}
  };
  let nativeAudio=null;
  window.__iosNativeAudio=state=>{
    const frame=document.getElementById('listenFrame');
    if(frame?.contentWindow){frame.contentWindow.postMessage({type:'ios-audio-state',state},'*');return;}
    if(!nativeAudio)return;
    const wasPaused=nativeAudio.state.paused;Object.assign(nativeAudio.state,state);
    if(state.error){nativeAudio.element.dispatchEvent(new CustomEvent('native-error',{detail:state.error}));return;}
    if(wasPaused!==state.paused)nativeAudio.element.dispatchEvent(new Event(state.paused?'pause':'play'));
    nativeAudio.element.dispatchEvent(new Event(state.event||'timeupdate'));
  };
  window.CompanionLocalReply=async(character,text)=>{
    const result=await request('local.reply',{character,text});
    return '[emotion:'+String(result.emotion||'normal')+']'+String(result.text||'');
  };
  window.Capacitor={getPlatform:()=> 'ios',isNativePlatform:()=>true,Plugins:{
    StatusBar:{hide:()=>request('statusbar',{hidden:true}),show:()=>request('statusbar',{hidden:false})},
    ScreenOrientation:{lock:()=>request('orientation',{landscape:true}),unlock:()=>request('orientation',{landscape:false})},
    LocalNotifications:{
      async checkPermissions(){const allowed=await request('notifications.status');return{display:allowed?'granted':'prompt'};},
      async requestPermissions(){const allowed=await request('notifications.request');return{display:allowed?'granted':'denied'};},
      async schedule(options){return request('notifications.schedule',JSON.parse(JSON.stringify(options)));},
      async cancel(options){return request('notifications.cancel',options);}
    },
    BackgroundRunner:{async dispatchEvent(options){
      if(options.event==='emptyboxSave')return request('companion.background',{config:options.details||{}});
      if(options.event==='emptyboxRead')return request('companion.pending');
      throw new Error('未支持的后台事件');
    }}
  }};
  let fullHeight=0,keyboard=0;
  window.__iosKeyboard=snapshot=>{
    fullHeight=Number(snapshot.layoutHeight)||fullHeight||window.innerHeight;keyboard=Number(snapshot.height)||0;
    document.documentElement.style.setProperty('--companion-height',fullHeight+'px');
    document.documentElement.style.setProperty('--companion-visible',Math.max(120,fullHeight-keyboard)+'px');
    document.documentElement.classList.toggle('companion-keyboard',keyboard>0);document.body?.classList.toggle('companion-keyboard',keyboard>0);
  };
  document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea'))request('keyboard.focus',{focused:true}).catch(()=>{});});
  document.addEventListener('focusout',e=>{if(e.target.matches('input,textarea'))request('keyboard.focus',{focused:false}).catch(()=>{});});
  document.addEventListener('DOMContentLoaded',()=>{
    const characterImage=document.getElementById('sprite'),characterName=document.getElementById('chatName');
    if(characterImage&&characterName){
      const labelCharacter=()=>{characterImage.alt=characterName.textContent.trim()+'立绘';};
      new MutationObserver(labelCharacter).observe(characterName,{childList:true,subtree:true,characterData:true});labelCharacter();
    }
    if(window.__UNIFIED_COMPANION_HOST__&&document.getElementById('input')){
      const done=document.createElement('button');done.id='companion-keyboard-done';done.type='button';done.textContent='完成';done.setAttribute('aria-label','收起聊天键盘');
      done.addEventListener('pointerdown',event=>event.preventDefault());done.onclick=()=>document.activeElement?.blur();
      document.querySelector('.topbar .top-actions')?.prepend(done);
    }
    // Keep the original BGM controls, but own playback in a dedicated native player.
    const bgm=document.getElementById('bgm');
    if(bgm&&window.IOSBridge){
      // The HTML element is only the existing UI facade, never a second audible player.
      const htmlPause=HTMLMediaElement.prototype.pause;htmlPause.call(bgm);bgm.muted=true;
      const state={duration:0,elapsed:0,paused:true,volume:bgm.volume,loop:bgm.loop};
      let queue=Promise.resolve(),revision=0,pending=false;
      const apply=value=>{if(!value||typeof value!=='object')return;const paused=state.paused,previousDuration=state.duration;Object.assign(state,value);
        if(value.error){bgm.dispatchEvent(new CustomEvent('native-error',{detail:value.error}));return;}
        if(state.duration&&state.duration!==previousDuration)bgm.dispatchEvent(new Event('loadedmetadata'));
        if(paused!==state.paused)bgm.dispatchEvent(new Event(state.paused?'pause':'play'));
        bgm.dispatchEvent(new Event('timeupdate'));};
      const send=(action,args)=>{const token=++revision;pending=true;
        const result=queue.then(()=>request(action,args));queue=result.catch(()=>{});
        return result.then(value=>{if(token===revision){pending=false;apply(value);}return value;},error=>{if(token===revision){pending=false;bgm.dispatchEvent(new CustomEvent('native-error',{detail:error.message}));}throw error;});};
      window.__iosBgmState=value=>{if(!pending)apply(value);};
      for(const key of ['duration','paused','readyState','ended'])Object.defineProperty(bgm,key,{configurable:true,get:()=>key==='readyState'?(state.duration?4:0):key==='ended'?false:state[key]});
      Object.defineProperty(bgm,'currentTime',{configurable:true,get:()=>state.elapsed,set:time=>send('bgm.command',{command:'seek',time:Number(time)||0}).catch(()=>{})});
      Object.defineProperty(bgm,'volume',{configurable:true,get:()=>state.volume,set:volume=>{state.volume=Math.max(0,Math.min(1,Number(volume)||0));send('bgm.command',{command:'volume',volume:state.volume}).catch(()=>{});}});
      Object.defineProperty(bgm,'loop',{configurable:true,get:()=>state.loop,set:enabled=>{state.loop=!!enabled;send('bgm.command',{command:'loop',enabled:state.loop}).catch(()=>{});}});
      bgm.play=()=>{htmlPause.call(bgm);const file=decodeURIComponent(new URL(bgm.getAttribute('src')||'',location.href).pathname.split('/').pop());apply({paused:false});return send('bgm.play',{file,volume:state.volume,loop:state.loop}).catch(error=>{apply({paused:true});throw error;});};
      bgm.pause=()=>{htmlPause.call(bgm);apply({paused:true});send('bgm.command',{command:'pause'}).catch(()=>{});};
      window.addEventListener('pagehide',()=>bgm.pause());
    }
    const listeningFrame=document.getElementById('listenFrame');
    if(listeningFrame){
      listeningFrame.addEventListener('load',syncListeningProfile);syncListeningProfile();
      window.addEventListener('storage',e=>{if(e.key===CANONICAL||e.key===null)syncListeningProfile();});
      window.addEventListener('focus',syncListeningProfile);
      window.addEventListener('pageshow',syncListeningProfile);
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncListeningProfile();});
    }
    const unified=!!window.__UNIFIED_COMPANION_HOST__;document.documentElement.classList.toggle('unified-route',unified);document.body.classList.toggle('unified-route',unified);
    const appearance=read().settings||{},dark=appearance.appearance!=='light';
    document.documentElement.dataset.theme=appearance.appearance==='system'?(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'):(dark?'dark':'light');
    document.documentElement.style.setProperty('--text-scale',String(appearance.textScale||1));
    window.__iosAppearance=snapshot=>document.documentElement.style.setProperty('--text-scale',String((appearance.textScale||1)*(snapshot.textScale||1)));
    document.querySelectorAll('button.iconbtn').forEach(b=>{if(!b.hasAttribute('aria-label'))b.setAttribute('aria-label',b.title||b.textContent.trim());});


    const importedAudio=document.getElementById('audio');
    if(importedAudio&&location.pathname.endsWith('/listen.html')){
      const state={duration:0,elapsed:0,paused:true,loop:false};nativeAudio={element:importedAudio,state};
      for(const key of ['duration','paused','ended','readyState'])Object.defineProperty(importedAudio,key,{configurable:true,get:()=>key==='ended'?false:key==='readyState'?(state.duration?4:0):state[key]});
      Object.defineProperty(importedAudio,'currentTime',{configurable:true,get:()=>state.elapsed,set:value=>request('media.command',{command:'seek',time:Number(value)||0}).catch(()=>{})});
      Object.defineProperty(importedAudio,'loop',{configurable:true,get:()=>state.loop,set:value=>{state.loop=!!value;request('media.command',{command:'loop',enabled:!!value}).catch(()=>{});}});
      importedAudio.play=async()=>{await request('media.command',{command:'play'});state.paused=false;importedAudio.dispatchEvent(new Event('play'));};
      importedAudio.pause=()=>{state.paused=true;request('media.command',{command:'pause'}).catch(()=>{});importedAudio.dispatchEvent(new Event('pause'));};
      IOSCompanion.loadNetEase=async(id,title)=>{const result=await request('netease.play',{id:String(id),title});state.elapsed=0;state.paused=false;importedAudio.dispatchEvent(new Event('play'));return result;};
      IOSCompanion.loadAudio=async bytes=>{
        const result=await request('media.import',{data:base64(bytes)});state.duration=result.duration;state.elapsed=0;state.paused=true;
        importedAudio.dispatchEvent(new Event('loadedmetadata'));return result;
      };
    }
    if(window.top===window){
      const close=document.createElement('button');close.id='ios-return-daily';close.className='ios-return-daily';close.textContent='‹ 主页';close.setAttribute('aria-label','返回主页');
      close.onclick=()=>IOSCompanion.close().catch(e=>alert(e.message));document.body.prepend(close);
    }
    if(!fullHeight)__iosKeyboard({layoutHeight:window.innerHeight,height:0});
    let lastMedia=0;
    document.querySelectorAll('audio').forEach(audio=>{
      if(audio.id==='bgm')return; // Native BGM state is not listening-room metadata.
      const report=()=>{
        if(Date.now()-lastMedia<900&&!audio.paused)return;lastMedia=Date.now();
        const title=document.getElementById('songTitle')?.textContent||document.getElementById('musicNow')?.textContent||'瑞人伴侣音乐';
        request('media.state',{title,character:document.getElementById('whoName')?.textContent||document.getElementById('chatName')?.textContent||'',playing:!audio.paused,elapsed:audio.currentTime||0,duration:Number.isFinite(audio.duration)?audio.duration:0}).catch(()=>{});
      };
      for(const event of ['play','pause','timeupdate','loadedmetadata'])audio.addEventListener(event,report);
    });
    if(document.getElementById('room')&&location.pathname.includes('sleep')){
      document.getElementById('enter')?.addEventListener('click',()=>IOSCompanion.idle(true).catch(()=>{}));
      document.getElementById('exit')?.addEventListener('click',()=>IOSCompanion.idle(false).catch(()=>{}));
    }
  });
  window.__iosMediaControl=action=>{
    const frame=document.getElementById('listenFrame');
    if(frame?.contentWindow){frame.contentWindow.postMessage({type:'ios-media',action},'*');return;}
    const audio=document.querySelector('audio');if(!audio)return;
    if(action==='pause')audio.pause();
    else if(action==='play')audio.play().catch(()=>{});
    else if(action==='toggle')audio.paused?audio.play().catch(()=>{}):audio.pause();
    else if(action==='next')document.getElementById('next')?.click();
    else if(action==='previous')document.getElementById('prev')?.click();
  };
  window.addEventListener('message',event=>{if(event.source===window.parent&&event.data?.type==='ios-media')window.__iosMediaControl(event.data.action);});
  window.addEventListener('message',event=>{if(event.source===window.parent&&event.data?.type==='ios-audio-state')window.__iosNativeAudio(event.data.state);});
  window.addEventListener('pagehide',()=>IOSCompanion.idle(false).catch(()=>{}));
})();
