/* Original expression layers and two original mouth crops, not fabricated lip sync. */
(() => {
  'use strict';
  let outfit='kimono',emotion='normal',frame=0,timer=null;const reasons=new Set(),cached=new Set();
  const img=()=>document.getElementById('sprite');
  const root=()=>location.pathname.includes('/Companion/')?'../GamePrivate/':'GamePrivate/';
  const base=()=>root()+'sprites/'+outfit+'/'+emotion+'.webp';
  function url(n){return root()+'mouth/'+outfit+'/'+emotion+'_'+n+'.webp';}
  function draw(){const el=img();if(!el)return;const src=url(frame);el.dataset.mouthFrame=String(frame);if(cached.has(src)){el.src=src;el.style.opacity='1';}frame=1-frame;}
  function preload(){for(const n of[0,1]){const src=url(n);if(cached.has(src))continue;const im=new Image();im.onload=()=>cached.add(src);im.src=src;}}
  function start(reason='audio'){reasons.add(reason);preload();if(!timer){frame=1;draw();timer=setInterval(draw,180);}}
  function stop(reason='audio'){reasons.delete(reason);if(reasons.size)return;clearInterval(timer);timer=null;const el=img();if(el){el.src=base();delete el.dataset.mouthFrame;}}
  function set(o,e){outfit=['kimono','haori','tuxedo','cat'].includes(o)?o:'kimono';const aliases={neutral:'normal',worried:'worry',serious:'think',loving:'smile',thinking:'think',surprised:'eye'};emotion=aliases[e]||e||'normal';if(!['normal','smile','happy','worry','sad','angry','eye','think','shy','okfine','cute','shy2','fun','eye_smile'].includes(emotion))emotion='normal';preload();}
  document.addEventListener('game-voice-state',e=>e.detail.paused?stop('audio'):start('audio'));
  window.addEventListener('pagehide',()=>{reasons.clear();stop('audio');});
  window.MizuhitoPortrait={set,start,stop,snapshot:()=>({outfit,emotion,active:!!timer,frame})};
})();
