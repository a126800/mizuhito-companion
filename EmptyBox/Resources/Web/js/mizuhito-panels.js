/* Popovers must not be clipped by the bounded conversation panel on iPhone. */
(() => {
  'use strict';
  function setup(){
    const panels=['lookPanel','musicPanel','memoryPanel'].map(id=>document.getElementById(id)).filter(Boolean);
    for(const p of panels){p.classList.add('mizuhito-modal-panel');document.body.appendChild(p);}
    const music=document.getElementById('musicPanel'),original=music?.querySelector('.original-voice-controls'),controls=music?.querySelector('.music-controls:not(.original-voice-controls)');if(controls&&original)music.insertBefore(controls,original);
    const memory=document.getElementById('memoryPanel');
    if(memory&&window.MizuhitoGame?.originalMemories?.length){const details=document.createElement('details');details.id='original-memory-reference';const title=document.createElement('summary');title.textContent='已收录的原作记忆资料（与聊天记忆分开）';details.appendChild(title);for(const m of MizuhitoGame.originalMemories){const line=document.createElement('p');line.className='tiny';line.textContent=m.title+' · '+m.source+'：'+m.text;details.appendChild(line);}memory.appendChild(details);}
    const bgm=document.getElementById('bgm'),now=document.getElementById('musicNow');
    bgm?.addEventListener('native-error',e=>{now.textContent='播放失败：'+e.detail;});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')for(const p of panels)p.hidden=true;});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();
