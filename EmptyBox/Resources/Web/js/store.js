/* 本地存储：设置、聊天记录、到访次数、长期记忆 */
const Store = (() => {
  const KEY = 'emptybox.daily.v3';
  
  const defaults = () => ({
    settings: {
      base: 'https://api.deepseek.com/v1',
      key: '',
      model: 'deepseek-flash',
      minimaxKey: '',
      voiceEnabled: false,
      showChips: true,
      autoMemory: true,
      handoff: true,
      proactive: true,
      shareUsage: true,
      profile: { onboarded: false, names: {}, prefs: [], ai: false },
      loadSeesAll: true
    },
    chats: {},     // { charId: [ {role:'user'|'char', text, emotion, ts} ] }
    memories: {},  // { charId: [ {t, ts, auto} ] }
    misses: [],    // [{ cid, picked, actual, ts }]
    notes: {},     // AI 写过的字条缓存
    visits: {},    // { charId: count }
    createdAt: Date.now(),
    day: { key: '', index: 1, night: {} },
    anger: 0,
    intimacy: {},
    afterglow: {},
    intimacyLog: [],
    loadKnowsTs: 0,
    customCG: { mizuhito: [] },
    lastIntimate: 0,
    lastIntervene: 0
  });

  let state;
  try {
    state = window.MizuhitoMigration.migrate(JSON.parse(localStorage.getItem(KEY) || 'null') || {});
  } catch (e) {
    state = defaults();
  }
  // Preserve credentials entered in 2.2.0's former companion settings.
  state.settings ||= {};
  const oldVoice=state.settings.companionProfile||{};
  if(!Object.prototype.hasOwnProperty.call(state.settings,'minimaxKey'))state.settings.minimaxKey=oldVoice.minimaxKey||'';
  if(!Object.prototype.hasOwnProperty.call(state.settings,'voiceEnabled'))state.settings.voiceEnabled=oldVoice.voiceEnabled===true;
  state.settings = Object.assign(defaults().settings, state.settings || {});
  state.chats = state.chats || {};
  state.memories = state.memories || {};
  state.misses = state.misses || [];
  state.notes = state.notes || {};
  state.visits = state.visits || {};
  state.day = Object.assign({ key: '', index: 1, night: {} }, state.day || {});

  let timer = null, retry = 0;
  function failure(error) {
    if(window.EmptyBoxPersistence)window.EmptyBoxPersistence.report(error.message);
    else window.IOSBridge?.toast('存档未完成：'+error.message+'，当前内容仍保留，请重试保存');
  }
  function flush() {
    clearTimeout(timer);
    timer = null;
    if(window.__companionOwnsState)return false;
    try { localStorage.setItem(KEY, JSON.stringify(state));retry=0;return !window.EmptyBoxPersistence?.snapshot().pending; }
    catch(error){failure(error);if(retry<3){retry++;timer=setTimeout(()=>{try{flush();}catch(_){}},retry*1500);}throw error;}
  }
  function persist(immediate=false) {
    clearTimeout(timer);
    if(immediate){try{flush();}catch(_){}return;}
    timer=setTimeout(()=>{try{flush();}catch(_){}},120);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){try{flush();}catch(_){}}});
  window.addEventListener('pagehide',()=>{try{flush();}catch(_){}});

  const norm = (s) => String(s || '').replace(/[\s，。！？、,.!?~…·"'“”‘’]/g, '');

  return {
    get state() { return state; },
    flush,
    touch() { persist(); },
    settings() { return state.settings; },
    saveSettings(patch) { Object.assign(state.settings, patch); persist(); },
    profile() { return state.settings.profile || (state.settings.profile = { onboarded: false, names: {}, prefs: [], ai: false }); },
    chat(id) { return state.chats[id] || (state.chats[id] = []); },
    push(id, msg) { state.chats[id] = state.chats[id] || []; state.chats[id].push(msg); persist(true); },
    setChat(id, list) { state.chats[id] = list; persist(true); },
    count(id) { return (state.chats[id] || []).length; },
    clearAll() { state.chats = {}; state.visits = {}; persist(); },
    clearChat(id) { state.chats[id] = []; persist(); },
    visit(id) { state.visits[id] = (state.visits[id] || 0) + 1; persist(); return state.visits[id]; },
    visits(id) { return state.visits[id] || 0; },
    last(id) {
      const c = state.chats[id] || [];
      return c.length ? c[c.length - 1] : null;
    },

    /* ---- 长期记忆 ---- */
    memories(id) { return state.memories[id] || (state.memories[id] = []); },
    addMemories(id, list) {
      const arr = state.memories[id] || (state.memories[id] = []);
      const seen = new Set(arr.map(m => norm(m.t)));
      let added = 0;
      for (const raw of list) {
        const t = String(raw || '').trim().replace(/^[-•\s]+/, '');
        if (!t || t.length > 60) continue;
        const k = norm(t);
        if (!k || seen.has(k)) continue;
        seen.add(k);
        arr.push({ t, ts: Date.now(), auto: true });
        added++;
      }
      if (added) persist(true);
      return added;
    },
    removeMemory(id, index) {
      const arr = state.memories[id];
      if (arr && index >= 0 && index < arr.length) { arr.splice(index, 1); persist(); }
    },
    clearMemories(id) { state.memories[id] = []; persist(); },

    /* ---- 去找他但没找到 ---- */
    miss(cid, picked, actual) {
      state.misses.push({ cid, picked, actual, ts: Date.now() });
      if (state.misses.length > 40) state.misses.shift();
      persist();
    },
    noteCache(key) { return state.notes[key] || ''; },
    setNoteCache(key, text) { state.notes[key] = text; persist(); },

    takeMisses(cid) {
      const mine = state.misses.filter(m => m.cid === cid);
      state.misses = state.misses.filter(m => m.cid !== cid);
      persist();
      return mine;
    },

    /* ---- 真实世界日期 ---- */
    todayKey() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },
    ensureDay() {
      const k = this.todayKey();
      if (state.day.key !== k) {
        const first = !state.day.key;
        state.day.key = k;
        if (!first) state.day.index = (state.day.index || 1) + 1;
        state.day.night = {};
        persist();
        return !first;
      }
      return false;
    },
    dayIndex() { return state.day.index || 1; },
    nightDone(id) { return state.day.night[id] === state.day.key; },
    markNight(id) { state.day.night[id] = state.day.key; persist(); }
  };
})();
