/* Single home/settings owner, reusing existing daily Store and companion services. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),request=(action,args={})=>IOSBridge.request(action,args);
  const characterIDs={mizuhito:'mizuhito'},voices={mizuhito:'original-game'};
  const favorites=[['book','书'],['food','食物'],['fruit','水果'],['animal','动物'],['sport','运动'],['weather','天气'],['hobby','无聊时喜欢做'],['wish','愿望']];
  const profile=()=>Store.settings().companionProfile||{};
  let generation=0,lastTest=0;
  function save(){if(IOSBridge.flush()===false)throw new Error('存档尚未成功，请使用提示中的重试，不要退出当前页面');}
  function openRoute(route){save();return request('companion.open',{route}).catch(e=>IOSBridge.toast(e.message));}
  function openChat(cid){return openRoute('chat-mizuhito');}
  function cleanKey(value){return ModelAPI.cleanKey(value);}
  const prefs=()=>Store.settings();
  function applyAppearance(){
    const p=prefs(),systemDark=window.matchMedia('(prefers-color-scheme:dark)').matches;
    const dark=(p.appearance||'dark')==='system'?systemDark:p.appearance!=='light';
    document.documentElement.dataset.theme=dark?'dark':'light';
    request('appearance',{dark}).catch(()=>{});
    const native=Number(window.__iosTextScale)||1,manual=Number(p.textScale)||1;
    document.documentElement.style.setProperty('--text-scale',String(Math.max(.9,Math.min(1.8,native*manual))));
  }
  function refreshSettings(){const p=profile();$('profile-name-mizuhito').value=Store.profile().names?.mizuhito||'';$('profile-birthday').value=p.birthday||'';for(const key of ['sleepReminder','spriteFull','background'])$('profile-'+key).checked=!!p[key];$('ui-appearance').value=prefs().appearance||'dark';$('ui-text-size').value=String(prefs().textScale||1);$('profile-avatar-preview').src=p.avatar||'icons/icon-192.png';$('set-voice').checked=!!prefs().voiceEnabled;$('set-minimax').value=prefs().minimaxKey||'';}
  function savePreferences(){const name=$('profile-name-mizuhito').value.trim()||'你',birthday=$('profile-birthday').value.trim();if(birthday&&!/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(birthday))throw Error('生日请填写 MM-DD');const cp={...profile(),name,birthday};for(const key of ['sleepReminder','spriteFull','background'])cp[key]=$('profile-'+key).checked;Store.saveSettings({base:$('set-base').value.trim(),key:cleanKey($('set-key').value),minimaxKey:cleanKey($('set-minimax').value),minimaxRegion:'cn',model:$('set-model').value.trim(),voiceEnabled:$('set-voice').checked,profile:{...Store.profile(),names:{mizuhito:name}},companionProfile:cp});PLAYER.names={mizuhito:name};CHARACTERS.mizuhito.callUser=name;save();$('settings-save-status').textContent='已保存。MiniMax 中国大陆预设：'+GameAudio.preset;return true;}
  function buildSettings(){
const body=$('unified-settings-body'),personal=document.createElement('section');personal.className='group';
personal.innerHTML='<h3>个人资料与称呼</h3><label>瑞人对你的称呼<input id="profile-name-mizuhito" maxlength="40"></label><label>生日（MM-DD）<input id="profile-birthday" maxlength="5"></label><div class="avatar-editor"><img id="profile-avatar-preview" alt="我的头像"><label class="btn">选择头像<input type="file" id="profile-avatar" accept="image/*" hidden></label></div>';body.prepend(personal);
$('profile-avatar').onchange=async e=>{if(!e.target.files[0])return;try{const avatar=await compressImage(e.target.files[0]);Store.saveSettings({companionProfile:{...profile(),avatar}});save();refreshSettings();}catch(error){IOSBridge.toast(error.message);}};
const behavior=document.createElement('section');behavior.className='group';behavior.innerHTML='<h3>聊天与陪伴</h3>'+[['sleepReminder','睡眠提醒'],['spriteFull','聊天立绘全屏'],['background','后台消息（iOS 调度）']].map(([k,v])=>'<label class="toggle-row"><span>'+v+'</span><input type="checkbox" id="profile-'+k+'"></label>').join('');body.append(behavior);
const appearance=document.createElement('section');appearance.className='group';appearance.innerHTML='<h3>显示与阅读</h3><label>外观<select id="ui-appearance"><option value="dark">深色 · 原版氛围</option><option value="light">浅色</option><option value="system">跟随系统</option></select></label><label>文字大小<select id="ui-text-size"><option value="1">标准</option><option value="1.15">较大</option><option value="1.3">更大</option></select></label>';body.append(appearance);
$('ui-appearance').onchange=()=>{Store.saveSettings({appearance:$('ui-appearance').value});applyAppearance();save();};$('ui-text-size').onchange=()=>{Store.saveSettings({textScale:Number($('ui-text-size').value)});applyAppearance();save();};
const storage=document.createElement('section');storage.className='group';storage.innerHTML='<h3>本机存档</h3><p class="hint">旧聊天完整封存在备份内，不参与瑞人对话和记忆。</p><div class="row"><button class="btn" id="retry-local-save">立即保存</button><button class="btn" id="export-local-save">导出存档备份</button></div><p id="local-save-status" role="status"></p>';body.append(storage);
$('retry-local-save').onclick=async()=>{try{Store.flush();await window.EmptyBoxPersistence?.whenSaved();$('local-save-status').textContent='已保存';}catch(e){$('local-save-status').textContent=e.message;}};
$('export-local-save').onclick=async()=>{try{Store.flush();await window.EmptyBoxPersistence?.whenSaved();await request('state.export');}catch(e){$('local-save-status').textContent=e.message;}};
const foot=document.createElement('div');foot.className='settings-save';foot.innerHTML='<p id="settings-save-status" role="status"></p><button class="btn primary" id="save-unified-settings">保存设置</button>';body.append(foot);$('save-unified-settings').onclick=()=>{try{savePreferences();}catch(e){$('settings-save-status').textContent=e.message;}};
$('btn-stop-voice').onclick=()=>{stopSpeech();$('voice-status').textContent='已停止';};refreshSettings();}
  function compressImage(file){return new Promise((resolve,reject)=>{if(file.size>20_000_000){reject(new Error('图片超过20MB，请选择较小的图片'));return;}const reader=new FileReader();reader.onerror=()=>reject(new Error('图片读取失败，请重新选择'));reader.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('不是可读取的图片'));img.onload=()=>{const canvas=document.createElement('canvas'),scale=Math.min(1,400/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',.85));};img.src=reader.result;};reader.readAsDataURL(file);});}
  async function testVoice(){const key=cleanKey($('set-minimax').value);Store.saveSettings({minimaxKey:key,minimaxRegion:'cn'});save();await GameAudio.test(key);}
  function stopSpeech(){GameAudio.stop();}
  function storyMode(){return prefs().voiceEnabled?'original':'off';}
  async function playStoryLine(line){if(prefs().voiceEnabled)await (line.prepared?line.prepared.play():GameAudio.speak(line.text,{minimaxKey:prefs().minimaxKey,modelKey:prefs().key,modelBase:prefs().base,modelName:prefs().model}));}
  const speechServices={translate:async t=>t,synthesize:async(cid,text)=>{const clip=GameAudio.find(text);if(!clip)throw Error('当前台词没有匹配原声');return {file:clip.file};}};
  const storyPipeline={stop:()=>GameAudio.stop()};
  function prepareStoryLine(line){if(!prefs().voiceEnabled)return null;return GameAudio.prepare(line.text,{minimaxKey:prefs().minimaxKey,modelKey:prefs().key,modelBase:prefs().base,modelName:prefs().model});}
  async function speak(cid,text){if(prefs().voiceEnabled)await GameAudio.speak(text,{minimaxKey:prefs().minimaxKey,modelKey:prefs().key,modelBase:prefs().base,modelName:prefs().model});}

  window.UnifiedUI={speechServices,openRoute,openChat,refreshSettings,savePreferences,testVoice,speak,stopSpeech,storyMode,playStoryLine,prepareStoryLine,applyAppearance,compressImage};
  $('activity-grid').addEventListener('click',e=>{const b=e.target.closest('[data-route]');if(b)openRoute(b.dataset.route);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSpeech();});
  window.matchMedia('(prefers-color-scheme:dark)').addEventListener('change',applyAppearance);
  window.__iosAppearance=snapshot=>{window.__iosTextScale=snapshot.textScale||1;applyAppearance();};
  buildSettings();applyAppearance();
})();
