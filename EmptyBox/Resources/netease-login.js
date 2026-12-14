/* Layout adapter for the official page only. No form values or cookies are read. */
(() => {
  if(location.hostname==='dl.reg.163.com'){
    const fit=()=>{
      if(!document.head||document.getElementById('emptybox-phone-layout'))return;
      let viewport=document.querySelector('meta[name=viewport]');
      if(!viewport){viewport=document.createElement('meta');viewport.name='viewport';document.head.append(viewport);}
      viewport.content='width=device-width, initial-scale=1';
      const style=document.createElement('style');style.id='emptybox-phone-layout';
      style.textContent='html,body{margin:0!important;padding:0!important}html,body,.g-bd,#cnt-box,#cnt-box-parent,.m-cnt{width:100%!important;max-width:100vw!important;min-width:0!important}#login-form{width:calc(100vw - 32px)!important;max-width:320px!important;margin:0 auto!important}.m-cnt .m-container{width:100%!important;margin:0!important}.m-cnt .inputbox{width:100%!important;box-sizing:border-box!important}.m-cnt input{font-size:16px!important}.m-cnt .u-loginbtn{width:100%!important;box-sizing:border-box!important}';
      document.head.append(style);
    };
    if(document.head)fit();else document.addEventListener('DOMContentLoaded',fit,{once:true});
    return;
  }
  if(location.hostname!=='music.163.com')return;
  const install=()=>{
    if(!document.head)return;
    if(document.getElementById('emptybox-login-layout'))return;
    let viewport=document.querySelector('meta[name=viewport]');
    if(!viewport){viewport=document.createElement('meta');viewport.name='viewport';document.head.append(viewport);}
    viewport.content='width=device-width, initial-scale=1';
    const style=document.createElement('style');style.id='emptybox-login-layout';
    style.textContent='[role="dialog"].mrc-modal-container{width:calc(100vw - 24px)!important;max-width:530px!important;max-height:calc(100dvh - 24px)!important;max-height:calc(100vh - 24px);overflow:auto!important;position:fixed!important;left:50%!important;top:50%!important;transform:translate(-50%,-50%)!important;margin:0!important;box-sizing:border-box!important}'+
      '@media(max-width:560px){[role="dialog"] section,[role="dialog"] iframe{width:100%!important;max-width:100%!important;box-sizing:border-box!important}[role="dialog"] ._2t0Z3pyt,[role="dialog"] .c_qBu3OE,[role="dialog"] ._2unbCaee{width:100%!important;height:auto!important;min-width:0!important}[role="dialog"] ._2X-_U3Yk{display:flex!important;flex-direction:column!important;align-items:center!important}[role="dialog"] ._3Cb44UQT{border:0!important;padding:12px!important;box-sizing:border-box!important;width:100%!important}[role="dialog"] ._3Cb44UQT>img{max-height:70px!important;width:auto!important}[role="dialog"] ._3x8w3YCi{width:100%!important;margin:0!important;padding:0 20px!important;box-sizing:border-box!important}[role="dialog"] ._3x8w3YCi ul{display:grid!important;grid-template-columns:1fr 1fr!important;gap:12px!important}[role="dialog"] ._3-y6k5jE{width:auto!important;margin:18px 16px!important;line-height:1.8!important}[role="dialog"] input{font-size:16px!important}}';
    document.head.append(style);
  };
  let opened=false,stopped=false;
  const open=()=>{
    install();if(opened||stopped)return;
    const login=document.querySelector('.m-tophead [data-action="login"]');
    if(login){opened=true;login.click();observer.disconnect();clearTimeout(expiry);}
  };
  const observer=new MutationObserver(open);
  observer.observe(document,{childList:true,subtree:true});
  const expiry=setTimeout(()=>{stopped=true;observer.disconnect();},90000);
  open();
})();
