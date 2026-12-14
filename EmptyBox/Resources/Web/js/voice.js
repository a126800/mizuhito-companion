const Voice={speak:(c,t)=>Store.settings().voiceEnabled?GameAudio.speak(t):false,stop:()=>GameAudio.stop(),available:()=>true,mode:()=>Store.settings().voiceEnabled?'original':'off'};
