/* Persona definitions have their own namespace. Never read/write them as memories. */
(function (root) {
  'use strict';
  const KEY = 'emptybox.daily.v3';
  const IDS = {mizuhito:'mizuhito'};
  const NAMES = {mizuhito:'野宫瑞人'};
  const MAX_ITEMS = 30, MAX_TOTAL = 2000000;
  const clone = value => JSON.parse(JSON.stringify(value));
  function canonical() {
    if (typeof Store !== 'undefined') return Store.state;
    if (root.IOSCompanion) return root.IOSCompanion.readCanonical();
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  }
  function read() {
    const value = canonical().personaLibrary;
    return value && value.version === 1 && Array.isArray(value.items) && value.active && typeof value.active==='object'
      ? clone(value) : {version:1,items:[],active:{}};
  }
  function write(value) {
    if (JSON.stringify(value).length > MAX_TOTAL) throw new Error('人设库已超过容量，请缩小封面或删除不再使用的人设');
    const state = canonical(), next = {...state,personaLibrary:value};
    try { localStorage.setItem(KEY,JSON.stringify(next)); }
    catch (_) { throw new Error('本机存储空间不足，人设未保存；原人设和记忆保持不变'); }
    if (typeof Store !== 'undefined') Store.state.personaLibrary = clone(value);
    document.dispatchEvent(new CustomEvent('persona-library-changed'));
  }
  function field(value, name, max, required=false) {
    if (value != null && typeof value !== 'string') throw new Error(name+'必须是文字');
    const text = String(value || '').trim();
    if (required && !text) throw new Error('请填写'+name);
    if (text.length > max) throw new Error(name+'最多 '+max+' 字');
    return text;
  }
  function normalize(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('人设文件格式不正确');
    const characters = [...new Set((Array.isArray(value.characters)?value.characters:[]).map(id=>IDS[id]).filter(Boolean))];
    if (!characters.length) throw new Error('请至少选择一个适用角色');
    const cover = field(value.cover,'封面',180000);
    if (cover && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(cover)) throw new Error('封面必须是本地 JPG、PNG 或 WebP 图片');
    return {title:field(value.title,'人设名称',50,true),description:field(value.description,'简介',240),
      author:field(value.author,'作者署名',40),content:field(value.content,'人设正文',20000,true),cover,characters};
  }
  function presets() {
    return (Array.isArray(root.PERSONA_PRESETS)?root.PERSONA_PRESETS:[]).map((card,index)=>{
      try {return {...normalize(card),id:'hot-'+String(card.id||index),source:'hot'};} catch (_) {return null;}
    }).filter(Boolean);
  }
  function all() { return [...presets(),...read().items.map(card=>({...card,source:'mine'}))]; }
  function find(id) { return all().find(card=>card.id===id) || null; }
  function current(cid) { const id=IDS[cid];return id?find(read().active[id]):null; }
  function save(input,id) {
    const card=normalize(input),data=read(),old=id?data.items.find(item=>item.id===id):null;
    if(id&&!old)throw new Error('这份人设不存在或不是你创建的');
    if(!old&&data.items.length>=MAX_ITEMS)throw new Error('最多保存 '+MAX_ITEMS+' 份人设，请先整理已有内容');
    const now=Date.now(),key=old?.id||'my-'+(root.crypto?.randomUUID?root.crypto.randomUUID():now+'-'+Math.random().toString(36).slice(2));
    const item={...card,id:key,createdAt:old?.createdAt||now,updatedAt:now};
    if(old)data.items[data.items.findIndex(x=>x.id===id)]=item;else data.items.push(item);
    for(const cid of Object.keys(data.active))if(data.active[cid]===key&&!item.characters.includes(cid))delete data.active[cid];
    write(data);return clone(item);
  }
  function apply(id,characters) {
    const card=find(id);if(!card)throw new Error('人设不存在，请重新选择');
    const targets=[...new Set((characters||[]).map(cid=>IDS[cid]).filter(Boolean))];
    if(!targets.length)throw new Error('请选择需要应用的角色');
    if(targets.some(cid=>!card.characters.includes(cid)))throw new Error('这份人设不适用于所选角色');
    const data=read();for(const cid of targets)data.active[cid]=id;write(data);return targets;
  }
  function reset(characters) {
    const data=read();for(const cid of characters||[])if(IDS[cid])delete data.active[IDS[cid]];write(data);
  }
  function remove(id) {
    const data=read();if(!data.items.some(x=>x.id===id))throw new Error('只能删除自己保存的人设');
    data.items=data.items.filter(x=>x.id!==id);for(const cid of Object.keys(data.active))if(data.active[cid]===id)delete data.active[cid];write(data);
  }
  function prompt(cid) {
    const card=current(cid);if(!card)return '';
    return '\n【自定义人设｜'+NAMES[IDS[cid]]+'】\n'+card.content+
      '\n【人设与记忆的边界】以上仅定义此角色的身份、性格和说话方式，不是关于用户的新事实或共同经历。长期记忆仍来自独立的记忆栏和真实聊天；不编造已发生的事。当前设备时间、回复格式、用户称呼及真实接口能力仍遵循应用提供的上下文。';
  }
  function resolve(cid,fallback) { return prompt(cid)||String(fallback||''); }
  function exportCard(id) {
    const card=find(id);if(!card)throw new Error('人设不存在');
    return JSON.stringify({format:'emptybox.persona',version:1,persona:normalize(card)},null,2);
  }
  function importCard(raw) {
    if(typeof raw!=='string'||raw.length>350000)throw new Error('文件过大，请导入单份人设 JSON');
    let data;try{data=JSON.parse(raw);}catch(_){throw new Error('文件不是有效的 JSON 人设');}
    if(!data||typeof data!=='object'||data.format!=='emptybox.persona'||data.version!==1)throw new Error('请选择空盒子导出的 v1 人设文件');
    return save(data.persona);
  }
  root.PersonaLibrary=Object.freeze({read,all,find,current,save,apply,reset,remove,prompt,resolve,exportCard,importCard,names:NAMES,ids:IDS});
})(window);
