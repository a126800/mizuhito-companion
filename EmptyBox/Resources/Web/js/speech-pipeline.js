/* Prepare at most the current and next spoken line; playback always remains ordered. */
(() => {
  'use strict';
  function create({translate,synthesize,play,limit=24,resumable=false}){
    let active=null,configuration=null;const entries=new Map();
    const trim=()=>{if(entries.size<=limit)return;for(const [key,item] of entries){if(item.finished&&!active?.keys.has(key))entries.delete(key);if(entries.size<=limit)break;}};
    function prepare(character,lines,signature=''){
      if(configuration!==signature){entries.clear();configuration=signature;}
      const job={character,lines:lines.map(line=>String(line||'').trim()).filter(Boolean),keys:new Set(),playback:null,cursor:0};
      const keyFor=line=>character+'|'+line;
      job.lines.forEach(line=>job.keys.add(keyFor(line)));active=job;
      function schedule(index){
        const line=job.lines[index];if(!line)return Promise.resolve({cancelled:true});
        const key=keyFor(line);let item=entries.get(key);
        if(item)return item.promise;
        item={finished:false,promise:null};entries.set(key,item);
        const wanted=()=>configuration===signature&&!!active?.keys.has(key);
        item.promise=(async()=>{
          try{
            const japanese=await translate(line);
            if(!wanted())return {cancelled:true};
            const audio=await synthesize(character,japanese);
            if(!wanted())return {cancelled:true};
            return {audio};
          }catch(error){return {error};}
        })().then(result=>{item.finished=true;if((result.error||result.cancelled)&&entries.get(key)===item)entries.delete(key);trim();return result;});
        return item.promise;
      }
      schedule(0);schedule(1);
      job.play=()=>{
        if(job.playback)return job.playback;
        job.playback=(async()=>{
          for(let i=resumable?job.cursor:0;i<job.lines.length;i++){
            if(active!==job)return;
            const result=await schedule(i);if(active!==job||result.cancelled)return;
            if(result.error)throw result.error;
            schedule(i+1);
            await play(result.audio,character,job.lines[i],i);
            if(resumable)job.cursor=i+1;
          }
        })();if(resumable)job.playback=job.playback.catch(error=>{job.playback=null;throw error;});return job.playback;
      };
      job.cancel=()=>{if(active===job)active=null;};
      return job;
    }
    return Object.freeze({prepare,stop(){active=null;trim();},clear(){active=null;configuration=null;entries.clear();}});
  }
  window.SpeechPipeline=Object.freeze({create});
})();
