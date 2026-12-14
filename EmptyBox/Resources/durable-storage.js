/* Native quota-free canonical storage. Injected only into app-owned main frames. */
(()=>{
 'use strict';
 if(window.EmptyBoxPersistence||!window.__EMPTYBOX_DURABLE_STORAGE__)return;
 const KEY='emptybox.daily.v3',PREFIX='emptybox-state-v1:',proto=Storage.prototype;
 const raw={get:proto.getItem,set:proto.setItem,remove:proto.removeItem,clear:proto.clear};
 const nativePrompt=window.prompt.bind(window);let loaded=false,value=null,committed=null,revision='empty',blocked=false,lastError='',warning='',suspending=false,deferred=null,inFlight=null;const waiters=[];
 function settle(error){if(!error&&(inFlight||deferred!==null))return;for(const waiter of waiters.splice(0))error?waiter.reject(error):waiter.resolve();}
 function whenSaved(){if(lastError&&!inFlight)return Promise.reject(new Error(lastError));if(!inFlight&&deferred===null)return Promise.resolve();return new Promise((resolve,reject)=>waiters.push({resolve,reject}));}
 function report(message){lastError=String(message||'存档失败');if(document.readyState!=='loading')banner();}
 function banner(){
  let box=document.getElementById('emptybox-save-status');if(!lastError&&!warning){box?.remove();return;}
  if(!document.body)return;if(!box){box=document.createElement('aside');box.id='emptybox-save-status';box.setAttribute('role','alert');box.style.cssText='position:fixed;left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));z-index:20000;padding:12px;border:1px solid var(--accent-2,#b6a6ff);border-radius:14px;background:var(--ui-bg,#171320);color:var(--ui-text,#eee);font:14px/1.5 sans-serif;box-shadow:0 4px 20px #0005';document.body.append(box);}
  box.replaceChildren();const text=document.createElement('div');text.textContent=lastError?'存档未完成：'+lastError+' 当前内容未删除，请勿卸载应用。':warning;box.append(text);
  const retry=document.createElement('button');retry.type='button';retry.textContent=lastError?'重试保存/读取':'知道了';retry.style.cssText='min-height:44px;margin-top:6px;color:inherit;background:transparent;border:1px solid currentColor;border-radius:10px;padding:6px 12px';retry.onclick=()=>{if(!lastError){warning='';banner();return;}try{if(blocked){refresh();blocked=true;location.reload();}else if(typeof Store!=='undefined')Store.flush();else if(window.IOSCompanion)IOSCompanion.retrySave();}catch(error){report(error.message);}};box.append(retry);
 }
 function call(op,args={}){
  let reply;try{reply=JSON.parse(nativePrompt(PREFIX,JSON.stringify({op,key:KEY,...args})));}catch(_){throw new Error('原生存档服务未响应，尚未确认保存。');}
  if(!reply||reply.ok!==true)throw new Error(reply?.error||'原生存档服务未确认保存。');return reply;
 }
 function refresh(){try{const result=call('read');value=result.value;committed=value;revision=result.revision;loaded=true;blocked=false;if(result.recovered){warning='存档完整性异常，已从上一份恢复副本读取，请检查记录并导出备份。';banner();}return value;}catch(error){blocked=true;report(error.message);throw error;}}
 function get(){if(loaded)return value;const saved=refresh();if(saved!==null)return saved;
  const legacy=raw.get.call(localStorage,KEY);if(legacy!==null){try{const parsed=JSON.parse(legacy);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('invalid');}catch(_){blocked=true;report('旧存档格式损坏，已保留原文件并停止覆盖。');throw Error('旧存档无法解析');}value=legacy;try{write(legacy);}catch(error){report(error.message);}}return legacy;
 }
 function write(next){
  if(blocked)throw new Error('存档读取未完成，已停止写入以保护原文件。');if(!loaded)refresh();
  next=String(next);if(next===committed&&!inFlight&&deferred===null)return;
  if(suspending||inFlight){value=next;deferred=next;pump();return;}
  try{const reply=call('write',{value:next,expectedRevision:revision});value=next;committed=next;revision=reply.revision;loaded=true;deferred=null;lastError='';banner();
   // The compatibility mirror is optional: quota failure cannot invalidate a native commit.
   try{raw.set.call(localStorage,KEY,value);}catch(_){}
  }catch(error){report(error.message);throw error;}
 }
 // WebKit forbids prompt during pagehide: send the final dirty snapshot over the existing bridge.
 // Acknowledgements serialize revisions and coalesce later lifecycle writes without losing the last one.
 function pump(){
  if(inFlight||deferred===null||blocked)return;
  if(!window.IOSBridge){report('原生存档桥接尚未就绪，内容待保存。');return;}
  const next=deferred;deferred=null;
  inFlight=IOSBridge.request('state.flush',{key:KEY,value:next,expectedRevision:revision}).then(reply=>{
   committed=next;revision=reply.revision;lastError='';inFlight=null;banner();if(deferred!==null)pump();else settle();
  }).catch(error=>{inFlight=null;if(deferred===null)deferred=next;report(error.message);settle(error);});
 }
 proto.getItem=function(key){return this===localStorage&&String(key)===KEY?get():raw.get.call(this,key);};
 proto.setItem=function(key,next){if(this===localStorage&&String(key)===KEY){write(next);return;}return raw.set.call(this,key,next);};
 proto.removeItem=function(key){if(this===localStorage&&String(key)===KEY){write('{}');raw.remove.call(this,key);return;}return raw.remove.call(this,key);};
 proto.clear=function(){if(this===localStorage)write('{}');return raw.clear.call(this);};
 document.addEventListener('DOMContentLoaded',banner);
 document.addEventListener('visibilitychange',()=>{suspending=document.hidden;if(!suspending)pump();},true);
 window.addEventListener('pagehide',()=>{suspending=true;},true);
 window.EmptyBoxPersistence=Object.freeze({refresh,report,whenSaved,suspend:()=>{suspending=true;},resume:()=>{suspending=false;pump();},snapshot:()=>({native:true,blocked,pending:!!inFlight||deferred!==null,error:lastError,warning})});
})();
