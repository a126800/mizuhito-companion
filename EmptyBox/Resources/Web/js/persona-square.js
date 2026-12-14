(function () {
  'use strict';
  const library=window.PersonaLibrary,$=id=>document.getElementById(id);
  if(!library||!$('persona-square-entry'))return;
  const dialog=document.createElement('dialog');
  dialog.id='persona-square';dialog.setAttribute('aria-labelledby','ps-title');
  dialog.innerHTML='<header class="ps-header"><button id="ps-back" class="ps-nav-back" type="button">返回</button><h2 id="ps-title">人设广场</h2><button id="ps-new" class="ps-nav-create" type="button">创建</button></header><p id="ps-status" class="ps-status" role="status" aria-live="polite"></p><div id="ps-body" class="ps-body"></div><footer id="ps-footer" class="ps-footer" hidden></footer>';
  document.body.appendChild(dialog);
  let tab='hot',query='',sort='updated',view='list',editing='',cover='',dirty=false,origin=null;
  const labels=library.names;
  function node(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!=null)el.textContent=text;return el;}
  function button(text,run,className=''){const el=node('button',className,text);el.type='button';el.onclick=()=>{try{const task=run();if(task?.catch)task.catch(error=>status(error.message,true));}catch(error){status(error.message,true);}};return el;}
  function status(text='',error=false){$('ps-status').textContent=text;$('ps-status').dataset.error=String(error);}
  function body(){const target=$('ps-body');target.replaceChildren();const box=node('div','ps-container');target.appendChild(box);target.scrollTop=0;$('ps-footer').replaceChildren();$('ps-footer').hidden=true;dialog.dataset.view=view;status();return box;}
  function heading(text){$('ps-title').textContent=text;$('ps-new').hidden=view==='editor';}
  function discard(){return !dirty||confirm('放弃尚未保存的人设修改？');}
  function close(){if(!discard())return;dirty=false;document.activeElement?.blur();dialog.close();window.HomeCardVideos?.setCovered(!document.querySelector('#screen-home.active'));origin?.focus();}
  function back(){if(view==='list'){close();return;}if(!discard())return;dirty=false;document.activeElement?.blur();view='list';renderList();}
  function open(){if(dialog.open)return;origin=document.activeElement;view='list';dirty=false;window.UnifiedUI?.stopSpeech();dialog.showModal();window.HomeCardVideos?.setCovered(true);renderList();$('ps-back').focus();}
  function activePanel(box){
    const panel=node('details','ps-active ps-current'),summary=node('summary','ps-current-summary');
    summary.append(node('span','','当前角色人设'),node('small','',Object.keys(labels).filter(cid=>library.current(cid)).length+' / 3 已自定义'));panel.appendChild(summary);panel.id='ps-current';
    for(const cid of Object.keys(labels)){
      const card=library.current(cid),row=node('div','ps-active-row'),copy=node('span','ps-active-copy');
      copy.append(node('strong','',labels[cid]),node('small','',card?card.title:'原版人设'));row.appendChild(copy);
      if(card)row.appendChild(button('恢复原版',()=>{library.reset([cid]);renderList();$('ps-current').open=true;status(labels[cid]+' 已恢复原版，记忆保持不变');},'ps-text-button'));
      else row.appendChild(node('span','ps-original','原版'));panel.appendChild(row);
    }
    panel.appendChild(node('p','ps-muted','人设与长期记忆分别保存。更换人设不会删除记忆或聊天。'));box.appendChild(panel);
  }
  function renderList(){
    view='list';heading('人设广场');const box=body(),intro=node('section','ps-intro');
    intro.append(node('p','ps-eyebrow','角色 · 灵感 · 陪伴'),node('h1','','给熟悉的他，新的故事'),node('p','ps-muted','挑选一份人设，或写下你心中的他。'));box.appendChild(intro);
    const tabs=node('div','ps-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','人设分类');
    for(const [id,title]of [['hot','热门'],['mine','我的人设']]){
      const b=button(title,()=>{tab=id;query='';renderList();$('ps-tab-'+id).focus();});b.id='ps-tab-'+id;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(tab===id));b.setAttribute('aria-controls','ps-grid');b.tabIndex=tab===id?0:-1;
      b.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'hot':event.key==='End'?'mine':tab==='hot'?'mine':'hot';$('ps-tab-'+next).click();};tabs.appendChild(b);
    }
    box.appendChild(tabs);
    const toolbar=node('div','ps-toolbar'),searchWrap=node('div','ps-search-wrap'),search=node('input');search.type='search';search.id='ps-search';search.placeholder='搜索名称、角色或关键词';search.setAttribute('aria-label','搜索人设');search.value=query;searchWrap.appendChild(search);toolbar.append(searchWrap,button('导入文件',()=>$('ps-import').click(),'ps-secondary'));box.appendChild(toolbar);
    const importInput=node('input');importInput.id='ps-import';importInput.type='file';importInput.accept='.json,application/json';importInput.hidden=true;
    importInput.onchange=async()=>{try{const file=importInput.files?.[0];if(!file)return;if(file.size>350000)throw new Error('文件过大，请选择单份人设 JSON');const card=library.importCard(await file.text());tab='mine';detail(card.id);status('已导入到本机，还未应用到任何角色');}catch(error){status(error.message,true);}finally{importInput.value='';}};box.appendChild(importInput);
    const controls=node('div','ps-list-meta'),note=node('p','ps-muted',tab==='hot'?'为每一位，保留独有的性格。':'你创建或导入的人设，只保存在本机。'),order=node('select');order.setAttribute('aria-label','人设排序');
    for(const [value,text]of [['updated','最近修改'],['title','名称排序']])order.appendChild(new Option(text,value));order.value=sort;order.onchange=()=>{sort=order.value;renderCards();};controls.append(note,order);box.appendChild(controls);
    const grid=node('div','ps-grid');grid.id='ps-grid';grid.setAttribute('role','tabpanel');grid.setAttribute('aria-labelledby','ps-tab-'+tab);box.appendChild(grid);search.oninput=()=>{query=search.value;renderCards();};renderCards();activePanel(box);
  }
  function renderCards(){
    const grid=$('ps-grid');if(!grid)return;grid.replaceChildren();const words=query.trim().toLocaleLowerCase();
    const cards=library.all().filter(c=>c.source===(tab==='hot'?'hot':'mine')).filter(c=>[c.title,c.description,c.content,c.author,...c.characters.map(id=>labels[id])].join(' ').toLocaleLowerCase().includes(words));cards.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title,'zh-CN'):(b.updatedAt||0)-(a.updatedAt||0));
    for(const card of cards){
      const b=button('',()=>detail(card.id),'ps-card'),art=node('span','ps-card-art');
      if(card.cover){const img=node('img');img.src=card.cover;img.alt='';img.loading='lazy';art.appendChild(img);}else art.appendChild(node('span','ps-cover-empty',card.title.slice(0,1)));
      const copy=node('span','ps-card-copy'),roles=node('span','ps-card-roles');for(const cid of card.characters)roles.appendChild(node('span','ps-role-tag',labels[cid]));
      copy.append(roles,node('strong','',card.title),node('small','ps-excerpt',card.description||card.content));const applied=card.characters.filter(cid=>library.current(cid)?.id===card.id);if(applied.length)copy.appendChild(node('small','ps-applied','已应用 · '+applied.map(id=>labels[id]).join('、')));
      const arrow=node('span','ps-card-chevron','›');arrow.setAttribute('aria-hidden','true');b.append(art,copy,arrow);grid.appendChild(b);
    }
    if(!cards.length){const empty=node('div','ps-empty');empty.append(node('h3','',words?'没有找到匹配的人设':tab==='hot'?'精选人设待加入':'把你心中的他，写下来'),node('p','',words?'试试其他名称或关键词。':tab==='hot'?'提供的固定人设会加入这里。也可以先创建自己的内容。':'支持直接粘贴完整人设，再选择角色和封面。'));empty.appendChild(button(words?'清空搜索':'创建人设',()=>{if(words){query='';renderList();}else editor();},'ps-primary'));grid.appendChild(empty);}
  }
  function detail(id){
    const card=library.find(id);if(!card){renderList();status('这份人设已不存在',true);return;}view='detail';heading('人设详情');const box=body(),hero=node('section','ps-detail-hero');
    if(card.cover){const image=node('img','ps-cover');image.src=card.cover;image.alt=card.title+'封面';hero.appendChild(image);}
    const copy=node('div','ps-detail-copy');copy.append(node('p','ps-eyebrow',card.source==='hot'?'热门人设':'我的人设'),node('h1','ps-detail-title',card.title));if(card.description)copy.appendChild(node('p','ps-detail-description',card.description));if(card.author)copy.appendChild(node('p','ps-muted','作者：'+card.author));hero.appendChild(copy);box.appendChild(hero);
    const apply=node('section','ps-active ps-apply');apply.append(node('h3','','应用到角色'),node('p','ps-muted','只改变所选角色的人设，长期记忆与已有聊天保持不变。'));const checks=node('div','ps-checks');
    for(const cid of card.characters){const label=node('label','ps-check'),input=node('input');input.type='checkbox';input.value=cid;input.name='ps-apply';input.checked=library.current(cid)?.id===id;if(card.characters.length===1)input.checked=true;label.append(input,document.createTextNode(labels[cid]));checks.appendChild(label);}apply.append(checks,button('应用所选角色',()=>{const ids=[...checks.querySelectorAll('input:checked')].map(el=>el.value);library.apply(id,ids);status('已应用到 '+ids.map(cid=>labels[cid]).join('、')+'；记忆未改动');},'ps-primary'));box.appendChild(apply);
    const content=node('section','ps-content-panel'),contentHead=node('div','ps-section-heading');contentHead.append(node('h3','','完整人设'),button('复制全文',()=>copyText(card.content),'ps-text-button'));content.append(contentHead,node('div','ps-prose',card.content));box.appendChild(content);
    const actions=node('div','ps-actions');actions.appendChild(button('导出分享',()=>share(card.id)));if(card.source==='mine')actions.append(button('编辑',()=>editor(card.id)),button('删除',()=>{if(confirm('删除“'+card.title+'”？应用中的角色将恢复原版，聊天和记忆保留。')){library.remove(id);renderList();status('人设已删除，记忆和聊天保持不变');}},'ps-danger'));else actions.appendChild(button('复制后编辑',()=>editor(null,card)));box.appendChild(actions);
  }
  async function copyText(text){
    if(window.webkit?.messageHandlers?.emptybox&&window.IOSBridge)await IOSBridge.request('clipboard',{text});
    else if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
    else {const input=node('textarea','ps-copy-buffer');input.value=text;dialog.appendChild(input);input.select();const copied=document.execCommand('copy');input.remove();if(!copied)throw new Error('复制未完成，请长按正文选择并复制');}
    status('人设全文已复制，可粘贴到自定义人设正文');
  }
  async function share(id){
    status('正在准备人设文件…');const text=library.exportCard(id);if(window.webkit?.messageHandlers?.emptybox&&window.IOSBridge){const result=await IOSBridge.request('persona.export',{text});status(result?.shared?'已完成分享':'分享已关闭；人设仍保存在本机');return;}
    const blob=new Blob([text],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='EmptyBox-persona.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);status('人设文件已导出');
  }
  function editor(id=null,copy=null){
    view='editor';editing=id;const card=id?library.find(id):copy;cover=card?.cover||'';dirty=false;heading(id?'编辑人设':'创建人设');const box=body(),intro=node('div','ps-editor-intro');intro.append(node('h1','',id?'继续完善他的故事':'写下你心中的他'),node('p','ps-muted','直接粘贴人设正文，也可以从头写起。保存后再选择是否应用。'));box.appendChild(intro);
    const form=node('form');form.id='ps-form';form.noValidate=true;
    function inputField(parent,label,id,max,value,multiline=false){const wrap=node('div','ps-field'),labelNode=node('label','ps-field-title',label),input=node(multiline?'textarea':'input');input.id=id;input.maxLength=max;input.value=value||'';if(!multiline)input.type='text';labelNode.htmlFor=id;wrap.append(labelNode,input);parent.appendChild(wrap);input.oninput=()=>{dirty=true;if(id==='ps-content')$('ps-content-count').textContent=input.value.length+' / '+max;};return input;}
    inputField(form,'人设名称 · 必填','ps-name',50,card?.title).placeholder='给这份人设起个名字';
    const text=inputField(form,'人设正文 · 必填','ps-content',20000,card?.content,true);text.placeholder='在这里长按 → 粘贴完整人设。可以包含身份、性格、背景、互动方式和说话风格。';text.spellcheck=false;text.setAttribute('autocapitalize','off');text.setAttribute('aria-describedby','ps-content-help ps-content-count');
    const hint=node('div','ps-content-help');hint.append(node('span','','支持直接粘贴，保留原文和换行'),node('small','ps-count',(card?.content.length||0)+' / 20000'));hint.id='ps-content-help';hint.lastChild.id='ps-content-count';form.appendChild(hint);
    text.addEventListener('paste',event=>{if(!event.clipboardData)return;const pasted=event.clipboardData.getData('text/plain');if(!pasted)return;const nextLength=text.value.length-(text.selectionEnd-text.selectionStart)+pasted.length;if(nextLength>20000){event.preventDefault();status('正文最多 20000 字，本次未粘贴；原内容已保留',true);return;}event.preventDefault();text.setRangeText(pasted,text.selectionStart,text.selectionEnd,'end');text.dispatchEvent(new Event('input',{bubbles:true}));});
    const target=node('fieldset','ps-targets');target.append(node('legend','ps-field-title','适用角色'),node('p','ps-muted','可选一位或多位；保存不会自动应用。'));const checks=node('div','ps-checks');for(const cid of Object.keys(labels)){const label=node('label','ps-check'),input=node('input');input.type='checkbox';input.name='ps-character';input.value=cid;input.checked=card?card.characters.includes(cid):true;input.onchange=()=>dirty=true;label.append(input,document.createTextNode(labels[cid]));checks.appendChild(label);}target.appendChild(checks);form.appendChild(target);
    const extras=node('details','ps-optional');extras.appendChild(node('summary','','简介与署名 · 选填'));inputField(extras,'一句话简介','ps-description',240,card?.description);inputField(extras,'作者署名','ps-author',40,card?.author);form.appendChild(extras);
    const coverSection=node('section','ps-cover-editor');coverSection.append(node('h3','','封面 · 选填'),node('p','ps-muted','一张你喜欢的图片，用作人设卡片封面。'));const coverRow=node('div','ps-cover-row'),preview=node('img','ps-preview');preview.id='ps-cover-preview';preview.alt='人设封面预览';preview.hidden=!cover;if(cover)preview.src=cover;
    const coverActions=node('div','ps-cover-actions'),coverLabel=node('label','ps-file-label','上传一张封面'),coverInput=node('input','ps-file');coverInput.id='ps-cover-file';coverInput.type='file';coverInput.accept='image/jpeg,image/png,image/webp';coverLabel.appendChild(coverInput);const clear=button('移除封面',()=>{cover='';dirty=true;preview.hidden=true;preview.removeAttribute('src');clear.hidden=true;},'ps-text-button');clear.hidden=!cover;coverActions.append(coverLabel,clear);coverRow.append(preview,coverActions);coverSection.appendChild(coverRow);form.appendChild(coverSection);
    coverInput.onchange=async()=>{const save=$('ps-save');save.disabled=true;try{const file=coverInput.files?.[0];if(!file)return;const image=await window.UnifiedUI.compressImage(file);if(image.length>180000)throw new Error('封面压缩后仍较大，请使用尺寸更小的图片');cover=image;dirty=true;preview.src=cover;preview.hidden=false;clear.hidden=false;status('封面已准备，保存后生效');}catch(error){status(error.message,true);}finally{save.disabled=false;coverInput.value='';}};
    form.appendChild(node('p','ps-note','人设仅保存到本机，可导出分享。长期记忆仍在设置中管理；离线固定台词与已写好的剧情保持原样。'));
    const footerRow=node('div','ps-footer-inner'),done=button('收起键盘',()=>document.activeElement?.blur(),'ps-text-button'),save=button('保存人设',()=>{},'ps-primary');done.id='ps-keyboard-done';done.onpointerdown=event=>event.preventDefault();save.id='ps-save';save.type='submit';save.setAttribute('form','ps-form');footerRow.append(done,save);$('ps-footer').appendChild(footerRow);$('ps-footer').hidden=false;dialog.classList.remove('ps-input-focused');
    const focusState=()=>dialog.classList.toggle('ps-input-focused',form.contains(document.activeElement)&&document.activeElement.matches('input:not([type=checkbox]):not([type=file]),textarea'));form.addEventListener('focusin',focusState);form.addEventListener('focusout',()=>queueMicrotask(focusState));
    form.onsubmit=event=>{event.preventDefault();try{const card=library.save({title:$('ps-name').value,description:$('ps-description').value,author:$('ps-author').value,content:$('ps-content').value,cover,characters:[...form.querySelectorAll('[name=ps-character]:checked')].map(n=>n.value)},editing);dirty=false;document.activeElement?.blur();tab='mine';detail(card.id);status('已保存到我的人设；应用到角色后生效');}catch(error){status(error.message,true);}};box.appendChild(form);
  }
  $('ps-back').onclick=back;$('ps-new').onclick=()=>{if(discard())editor();};dialog.addEventListener('cancel',event=>{event.preventDefault();back();});$('persona-square-entry').onclick=open;
  const group=document.createElement('section');group.className='group';group.innerHTML='<h3>角色人设</h3><p class="hint">独立于长期记忆，分别管理三个角色的人设。</p>';const settingsButton=button('打开人设广场',open,'btn ps-settings-row');settingsButton.id='settings-persona-square';group.appendChild(settingsButton);$('unified-settings-body')?.insertBefore(group,$('unified-settings-body').firstChild);
  function installBack(){const previousBack=window.__backHandler;window.__backHandler=()=>{if(dialog.open){back();return true;}return previousBack?.();};}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installBack);else installBack();
  window.PersonaSquare=Object.freeze({open,close});
})();
