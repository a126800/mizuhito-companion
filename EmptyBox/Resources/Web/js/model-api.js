/* Shared by daily chat, companion chat, translation and settings. */
(() => {
  'use strict';
  function cleanKey(value){
    let key=String(value||'').trim().replace(/^["']|["']$/g,'').trim().replace(/^Bearer\s+/i,'').trim();
    if(/[\x00-\x1f\x7f]/.test(key))throw new Error('API Key 含换行或控制字符，请重新粘贴完整 Key');
    return key;
  }
  function url(base,resource='chat/completions'){
    let target;try{target=new URL(String(base||'').trim());}catch(_){throw new Error('请填写完整的 HTTP 或 HTTPS 接口地址');}
    if(!['http:','https:'].includes(target.protocol)||target.username||target.password)throw new Error('接口地址格式无效');
    let path=target.pathname.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)$/i,'');
    if(!path)path='/v1';
    target.pathname=path+'/'+resource;target.hash='';return target.href;
  }
  function models(value){
    const rows=Array.isArray(value)?value:Array.isArray(value?.data)?value.data:Array.isArray(value?.models)?value.models:null;
    if(!rows)throw new Error('接口未返回可识别的模型列表，仍可手动填写模型 ID');
    const ids=[...new Set(rows.map(item=>typeof item==='string'?item:(item?.id||item?.name)).filter(id=>typeof id==='string'&&id.trim()).map(id=>id.trim()))].sort((a,b)=>a.localeCompare(b));
    if(!ids.length)throw new Error('接口返回空模型列表，请确认该 Key 的模型权限或手动填写');return ids;
  }
  async function discover(base,key){
    const token=cleanKey(key);if(!token)throw new Error('先填写中转站 API Key');
    const endpoint=url(base,'models'),result=await IOSBridge.request('http.request',{url:endpoint,method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
    const text=typeof result.text==='string'?result.text:new TextDecoder().decode(Uint8Array.from(atob(result.bodyBase64||''),c=>c.charCodeAt(0)));
    let value;try{value=JSON.parse(text);}catch(_){throw new Error('模型列表返回了网页或非 JSON 内容，请检查接口地址');}
    if(result.status<200||result.status>=300){
      const reason=result.status===401||result.status===403?'Key 未获授权或无模型列表权限':result.status===404?'中转站未提供这个模型列表路径，可继续手动填写模型 ID':String(value?.error?.message||value?.message||'请求失败').slice(0,160);
      throw new Error('HTTP '+result.status+'：'+reason);
    }
    return{ids:models(value),url:endpoint};
  }
  window.ModelAPI={url,models,discover,cleanKey};
})();
