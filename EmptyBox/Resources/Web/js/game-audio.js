/* Prepare speech during text rendering, cache repeat lines, and ignore superseded playback. */
(() => {
  'use strict';
  const PRESET='Japanese_GentleButler',cache=new Map();
  let run=0,currentAudio=null,currentURL='',nativePlaying=false,lastPrepared=null;
  const normalize=s=>String(s||'').replace(/\[[^\]]*\]|[\s「」『』，。！？、,.!?…]/g,'');
  const bridge=()=>window.IOSCompanion?.request?window.IOSCompanion:window.IOSBridge?.request?window.IOSBridge:null;
  const snapshot=()=>({paused:currentAudio?currentAudio.paused:!nativePlaying,url:currentURL});
  const emit=(error='',phase='')=>document.dispatchEvent(new CustomEvent('game-voice-state',{detail:{...snapshot(),error,phase}}));
  const base=()=>location.pathname.includes('/Companion/')?'../GamePrivate/':'GamePrivate/';
  const clean=t=>String(t||'').replace(/\[[^\]]*\]/g,'').trim();
  function chunks(jp){if(jp.length<=85)return [jp];const sentences=jp.match(/[^。！？!?]+[。！？!?]*/g)||[jp];const out=[];for(const sentence of sentences){if(out.length&&out[out.length-1].length+sentence.length<=85)out[out.length-1]+=sentence;else out.push(sentence);}return out;}
  function find(text){return window.MizuhitoGame?.voices.find(v=>normalize(v.text)===normalize(text));}
  function stop(){run++;if(currentAudio){currentAudio.pause();currentAudio.currentTime=0;currentAudio=null;}currentURL='';nativePlaying=false;bridge()?.request('voice.stop').catch(()=>{});emit();}
  async function playFile(file){
    stop();const token=run;
    const rel=file.includes('GamePrivate/')?file.split('GamePrivate/')[1]:file;
    if(!/^voice\/[A-Za-z0-9_-]+\.(?:m4a|wav)$/.test(rel))throw Error('游戏原声路径无效');
    currentURL=base()+rel;const audio=new Audio(currentURL);currentAudio=audio;audio.preload='auto';
    audio.onended=()=>{if(token===run)emit();};audio.onerror=()=>{if(token===run)emit('原声音频加载失败');};
    await audio.play();if(token===run)emit('','playing');return currentURL;
  }
  async function translate(text,opts={}){
    if(/[ぁ-んァ-ン]/.test(text))return text;
    if(!opts.modelKey)throw Error('日语配音需要填写模型 Key，用于翻译中文回复');
    const url=ModelAPI.url(opts.modelBase||'https://api.deepseek.com/v1');
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+opts.modelKey},body:JSON.stringify({model:opts.modelName||'deepseek-chat',messages:[{role:'system',content:'将野宫瑞人的中文对话翻译成自然、文雅、轻柔的日语口语。只输出日语译文，不加引号或解释。'},{role:'user',content:text}],temperature:.2,max_tokens:500})});
    if(!response.ok)throw Error('日语翻译失败（HTTP '+response.status+'）');const jp=(await response.json()).choices?.[0]?.message?.content?.trim();if(!jp)throw Error('翻译服务未返回日语');return jp;
  }
  function prepare(text,opts={}){
    text=clean(text);const clip=find(text);
    if(clip)return {ready:Promise.resolve(),play:()=>playFile(clip.file),source:'original'};
    // Cache is in-memory only and account/model scoped; failed requests are never cached permanently.
    const key=JSON.stringify([text,opts.minimaxKey,opts.modelKey,opts.modelBase,opts.modelName,PRESET]);
    let ready=cache.get(key);
    if(!ready){ready=(async()=>{if(!text)throw Error('配音文本为空');if(!opts.minimaxKey)throw Error('请填写 MiniMax 中国大陆 API Key');const b=bridge();if(!b)throw Error('原生配音服务未连接');const jp=await translate(text,opts);const queue=chunks(jp).map(sentence=>async()=>{const audio=await b.request('minimax.tts',{key:opts.minimaxKey,region:'cn',text:sentence,voice:PRESET,model:'speech-02-hd',speed:.92});return audio.data;});const first=queue[0]();first.catch(()=>{});return {queue,data:[first]};})();cache.set(key,ready);ready.catch(()=>{if(cache.get(key)===ready)cache.delete(key);});while(cache.size>24)cache.delete(cache.keys().next().value);}
    ready.catch(()=>{});
    const prepared={ready,source:'minimax',async play(){
      stop();const token=run;emit('','preparing');let prepared;
      try{prepared=await ready;}catch(error){if(token===run)emit(error.message);throw error;}
      const b=bridge();
      for(let i=0;i<prepared.queue.length;i++){
        if(token!==run)return false;
        try{
          const data=await prepared.data[i];if(token!==run)return false;
          // At most one segment lookahead: keep API concurrency bounded, never reorder speech.
          if(i+1<prepared.queue.length&&!prepared.data[i+1]){prepared.data[i+1]=prepared.queue[i+1]();prepared.data[i+1].catch(()=>{});}
          nativePlaying=true;emit('','playing');await b.request('voice.play',{data});
        }catch(error){cache.delete(key);if(token===run)emit(error.message);throw error;}
        finally{if(token===run){nativePlaying=false;emit();}}
      }
      return true;
    }};return prepared;
  }
  async function speak(text,opts={}){lastPrepared=prepare(text,opts);return lastPrepared.play();}
  async function toggle(){if(!currentAudio)return;if(currentAudio.paused)await currentAudio.play();else currentAudio.pause();emit();}
  async function replay(){if(currentURL)return playFile(currentURL);if(lastPrepared)return lastPrepared.play();}
  async function test(key){lastPrepared=prepare('来てくれたんだ。……ずっと待っていた。',{minimaxKey:key});await lastPrepared.play();return {preset:PRESET};}
  window.GameAudio={preset:PRESET,prepare,speak,find,translate,play:playFile,stop,test,toggle,replay,snapshot};
  window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
