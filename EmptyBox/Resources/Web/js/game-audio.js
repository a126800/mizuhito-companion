/* Original clips only; unmatched generated sentences remain text-only. */
(()=>{'use strict';let player=null,url='',serial=0,paused=true;
const normalize=s=>String(s||'').replace(/\[[^\]]*\]|[\s「」『』，。！？、,.!?…]/g,'');
const base=()=>location.pathname.includes('/Companion/')?'../GamePrivate/':'GamePrivate/';
function emit(error=''){document.dispatchEvent(new CustomEvent('game-voice-state',{detail:{paused,url,error}}));}
function stop(){serial++;if(player){player.pause();player.removeAttribute('src');player.load();player=null;}paused=true;emit();}
async function play(file){stop();const token=serial;url=base()+file;player=new Audio(url);player.preload='metadata';player.onended=()=>{if(token===serial){paused=true;emit();}};player.onerror=()=>{if(token===serial){paused=true;emit('原始语音解码或加载失败');}};await player.play();if(token===serial){paused=false;emit();}return url;}
function find(text){return window.MizuhitoGame?.voices.find(v=>normalize(v.text)===normalize(text));}
async function speak(text){const clip=find(text);if(!clip)return false;await play(clip.file);return true;}
async function toggle(){if(!player)return;if(player.paused){await player.play();paused=false;}else{player.pause();paused=true;}emit();}
window.GameAudio={play,speak,find,stop,toggle,replay:()=>url?play(url.split('GamePrivate/')[1]):Promise.resolve(),snapshot:()=>({paused,url})};
window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
