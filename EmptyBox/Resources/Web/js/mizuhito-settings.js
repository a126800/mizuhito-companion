/* Extend the existing settings owner; API credentials stay in the device store. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),body=$('unified-settings-body');
  if(!body||!window.UnifiedUI)return;
  const fields=[['book','喜欢的书'],['food','喜欢的食物'],['fruit','喜欢的水果'],['animal','喜欢的动物'],['sport','喜欢的运动'],['weather','喜欢的天气'],['hobby','兴趣爱好'],['wish','愿望'],['other','其他喜好与不喜欢的事']];
  const group=document.createElement('section');group.className='group';group.id='mizuhito-personal-settings';
  group.innerHTML='<h3>瑞人的头像与我的喜好</h3><div class="avatar-editor"><img id="mizuhito-avatar-preview" alt="瑞人头像"><label class="btn">修改瑞人头像<input id="mizuhito-avatar-file" type="file" accept="image/*" hidden></label><button class="btn" id="mizuhito-avatar-reset" type="button">恢复原作头像</button></div>'+fields.map(([id,label])=>'<label>'+label+'<input id="favorite-'+id+'" maxlength="300" placeholder="告诉瑞人你的喜好"></label>').join('');
  body.insertBefore(group,body.children[1]||null);
  const get=()=>Store.settings().companionProfile||{};
  const refresh=UnifiedUI.refreshSettings;
  UnifiedUI.refreshSettings=function(){refresh();const p=get();for(const[id]of fields)$('favorite-'+id).value=p.favorites?.[id]||'';$('mizuhito-avatar-preview').src=p.charAvatars?.mizuhito||'GamePrivate/portraits/mizuhito.png';};
  const save=UnifiedUI.savePreferences;
  UnifiedUI.savePreferences=function(){
    const favorites=Object.fromEntries(fields.map(([id])=>[id,$('favorite-'+id).value.trim()]));
    // Original validation must succeed before storing additional user preferences.
    const result=save();Store.saveSettings({companionProfile:{...get(),favorites},profile:{...Store.profile(),prefs:fields.slice(0,8).map(([id])=>favorites[id])}});
    if(IOSBridge.flush()===false)throw Error('本机存档未写入，请重试保存');return result;
  };
  $('save-unified-settings').onclick=()=>{try{UnifiedUI.savePreferences();$('settings-save-status').textContent='设置、瑞人头像与个人喜好已保存';}catch(e){$('settings-save-status').textContent=e.message;}};
  $('mizuhito-avatar-file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const data=await UnifiedUI.compressImage(f);Store.saveSettings({companionProfile:{...get(),charAvatars:{mizuhito:data}}});IOSBridge.flush();UnifiedUI.refreshSettings();}catch(e){IOSBridge.toast(e.message);}};
  $('mizuhito-avatar-reset').onclick=()=>{Store.saveSettings({companionProfile:{...get(),charAvatars:{mizuhito:''}}});IOSBridge.flush();UnifiedUI.refreshSettings();};
  let requestID=0;
  $('btn-fetch-models').onclick=async()=>{
    const id=++requestID,button=$('btn-fetch-models'),status=$('relay-model-status');button.disabled=true;status.textContent='正在读取这个接口可用的模型…';
    try{
      const base=$('set-base').value.trim(),key=ModelAPI.cleanKey($('set-key').value),data=await ModelAPI.discover(base,key);
      if(id!==requestID)return;
      const sel=$('relay-model-select'),list=$('relay-model-ids');sel.replaceChildren();list.replaceChildren();
      for(const model of data.ids){sel.add(new Option(model,model));const o=document.createElement('option');o.value=model;list.appendChild(o);}
      const current=$('set-model').value.trim();sel.value=data.ids.includes(current)?current:data.ids[0];$('relay-model-label').hidden=false;
      $('set-model').value=sel.value;Store.saveSettings({base,key,model:sel.value});IOSBridge.flush();
      status.textContent='已读取 '+data.ids.length+' 个模型。请选择后测试连接；也可手动填写准确模型 ID。';
    }catch(e){if(id===requestID)status.textContent=e.message+'。截图中的 404 表示所填模型不存在或未开通，并非不支持中转站。';}
    finally{if(id===requestID)button.disabled=false;}
  };
  $('relay-model-select').onchange=()=>{$('set-model').value=$('relay-model-select').value;Store.saveSettings({model:$('set-model').value});IOSBridge.flush();};
  // About is deliberately last, including after dynamically generated settings groups.
  const about=body.querySelector('.about');if(about)body.appendChild(about);
  UnifiedUI.refreshSettings();
})();
