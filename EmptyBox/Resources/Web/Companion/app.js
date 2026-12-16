/* Empty Box PWA - one static page, local profile, direct DeepSeek call. */
(() => {
  "use strict";

  const PROFILE_KEY = "eb_profile_v1";
  const CHAT_KEY = "eb_chats_v1";
  const META_KEY = "eb_meta_v1";
  const LOOK_KEY = "eb_look_v1";
  const MEMORY_KEY = "eb_memory_v1";
  // Released to everyone: narration, long-term memory, and player avatars.
  const BETA = true;
  // Male-lead avatars and the expanded Load persona are now available to everyone.
  const NEW_BETA = true;

  const DEFAULT_PROFILE = {name:'',birthday:'',favorites:{},apiKey:'',baseUrl:'https://api.deepseek.com/v1',model:'deepseek-chat',voiceEnabled:false,proactive:true,proactiveCalls:false,sleepReminder:true,usageAccess:false,jealousy:false,spriteFull:false,bgm:'',bgmVolume:.35,background:false,backgroundBurst:false,chatBg:'',lockEnabled:false,lockMinutes:10,lockApps:[],avatar:'',charAvatars:{},voices:{}};

  const VOICE_FALLBACK = {};

  const FAVORITE_FIELDS = [
    ["book", "书"], ["food", "食物"], ["fruit", "水果"], ["animal", "动物"],
    ["sport", "运动"], ["weather", "天气"], ["hobby", "无聊时喜欢做"], ["wish", "愿望"],
  ];

  const BGM_TRACKS = window.MizuhitoGame.bgm;

  const CHARACTERS = {mizuhito:{name:'野宫瑞人',tag:'NOMIYA MIZUHITO',sub:'温柔、飘忽的画家。',greeting:'……你来了。陪我坐一会儿吧。',persona:window.MizuhitoGame.persona}};

  const EMO_MAP = {mizuhito:{normal:'normal',smile:'smile',happy:'happy',shy:'shy',shy2:'shy2',worry:'worry',sad:'sad',angry:'angry',eye:'eye',fun:'fun',think:'think',okfine:'okfine',cute:'cute',eye_smile:'eye_smile',jealous:'worry',possessive:'eye',upset:'sad',cold:'eye',serious:'think'}};

  const LOOKS = {mizuhito:{outfits:window.MizuhitoGame.outfits,backgrounds:window.MizuhitoGame.scenes,defaultOutfit:'kimono',defaultBg:'room'}};

  function getLook(character) {
    const cfg = LOOKS[character] || LOOKS.mizuhito;
    const saved = state.look[character] || {};
    return {
      outfit: cfg.outfits.some((o) => o.id === saved.outfit) ? saved.outfit : cfg.defaultOutfit,
      bg: cfg.backgrounds.some((b) => b.id === saved.bg) ? saved.bg : cfg.defaultBg,
    };
  }

  const $ = (id) => document.getElementById(id);
  const state = {
    profile: null,
    current: "mizuhito",
    chats: {},
    busy: false,
    installPrompt: null,
    voiceOn: false,
    audio: null,
    voiceRun: 0,
    meta: {},
    unread: {},
    proactiveTimer: null,
    proactiveBusy: false,
    jealousyBusy: false,
    jealousyStay: null,
    lockReturnBusy: false,
    listen: null,
    listenNativeKey: "",
    listenDismissed: false,
    listenChatBusy: false,
    usage: null,
    lastUsageAt: 0,
    lastListenKey: "",
    lastListenAt: 0,
    miniPositioned: false,
    lastPlayer: "",
    audioCtx: null,
    lastVoiceUrl: "",
    look: {},
    emotion: {},
    idleTimer: null,
    loadIdleAt: 0,
    loadIdleFired: false,
    loadIdleBusy: false,
    memory: {},
    pendingAvatar: "",
    pendingCharAvatars: {},
    pendingImage: "",
    recorder: null,
    recordChunks: [],
    recording: false,
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { if(window.EmptyBoxPersistence)EmptyBoxPersistence.report(e.message);else toast('存档未完成：'+e.message); }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }
  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2800);
  }
  document.addEventListener('game-voice-state',e=>{if(e.detail?.phase==='translation-fallback')toast(e.detail.error);});
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function normalizeBirthday(value) {
    const text = String(value || "").trim();
    let m = text.match(/(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
    if (!m) return "";
    const month = Number(m[1]), day = Number(m[2]);
    if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return "";
    return String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function normalizeProfile(raw){const p={...DEFAULT_PROFILE,...raw};p.name=String(p.name||'');p.minimaxKey=String(p.minimaxKey||'');p.voiceEnabled=!!p.voiceEnabled;p.charAvatars={mizuhito:raw?.charAvatars?.mizuhito||''};p.voices={};p.jealousy=false;p.lockEnabled=false;p.lockApps=[];p.usageAccess=false;p.bgmVolume=Math.max(0,Math.min(1,Number(p.bgmVolume)||.35));return p;}

  function favoriteLine(fav) {
    fav = fav || {};
    return FAVORITE_FIELDS
      .filter(([k]) => String(fav[k] || "").trim())
      .map(([k, label]) => `${label}：${String(fav[k]).trim()}`)
      .join("；");
  }

  const LOAD_DEEP_PERSONA = '';

  function systemPrompt(character,includeTime=true){return (includeTime?timeContext():'')+(window.PersonaLibrary?.prompt('mizuhito')||CHARACTERS.mizuhito.persona)+' 可用表情标签：normal、smile、happy、worry、sad、angry、eye、think、shy、fun、cute、okfine。根据情绪切换，不要始终 normal。对方喜好：'+JSON.stringify(state.profile.favorites||{})+'【原作资料，非当前共同经历】'+JSON.stringify(window.MizuhitoGame?.originalMemories||[])+' 当前对方称呼：'+(state.profile.name||'你')+'。每轮1–3句，句首使用[emotion:normal][action:none]等标签。不替对方说话。记忆只来自当前瑞人真实对话，不读取封存聊天、旧人设或其他角色记录。原作结局不是当前已发生事实。';}

  function endpoint(base) {
    if(window.ModelAPI)return ModelAPI.url(base||DEFAULT_PROFILE.baseUrl);
    let b = String(base || "").trim().replace(/\/+$/, "");
    if (!b) b = DEFAULT_PROFILE.baseUrl;
    if (b.endsWith("/chat/completions")) return b;
    if (b.endsWith("/v1")) return b + "/chat/completions";
    return b + "/v1/chat/completions";
  }

  function modelsEndpoint(base) {
    if(window.ModelAPI)return ModelAPI.url(base||DEFAULT_PROFILE.baseUrl,'models');
    let b = String(base || "").trim().replace(/\/+$/, "");
    if (!b) b = DEFAULT_PROFILE.baseUrl;
    if (b.endsWith("/v1")) return b + "/models";
    if (b.endsWith("/chat/completions")) return b.replace(/\/chat\/completions$/, "/models");
    return b + "/v1/models";
  }

  async function testConnection() {
    const key = $("f-key").value.trim();
    const base = $("f-base").value.trim() || DEFAULT_PROFILE.baseUrl;
    if (!key) { toast("先填 API Key。"); return; }
    $("testKey").disabled = true;
    toast("正在测试连接……");
    try {
      const res = await fetch(modelsEndpoint(base), {
        headers: { "Authorization": "Bearer " + key },
      });
      if (res.ok) {
        toast("连接成功，Key 可用。");
        return;
      }
      let detail = "";
      try {
        const body = await res.json();
        detail = body && body.error && body.error.message ? body.error.message : "";
      } catch (e) {}
      if (res.status === 401) toast("401：Key 无效或没有权限。" + (detail ? " " + detail : ""));
      else if (res.status === 402) toast("402：账户余额不足。");
      else toast(`连接失败（HTTP ${res.status}）` + (detail ? "：" + detail : ""));
    } catch (e) {
      toast("网络请求失败：" + (e.message || "可能是跨域/网络问题"));
    } finally {
      $("testKey").disabled = false;
    }
  }

  async function askProactive(character) {
    const profile = state.profile;
    if (!profile.apiKey) return "";
    const history = state.chats[character] || [];
    let system = systemPrompt(character) + scenePrompt(character) + REACTION_RULES;
    if (BETA) {
      system += NARRATION_RULE;
      const mem = state.memory[character] && state.memory[character].text;
      if (mem) system += MEMORY_RULE + mem;
    }
    system += usageContext(character) + listenContext(character);
    const messages = [{ role: "system", content: system }];
    for (const m of history.slice(BETA ? -50 : -16)) {
      if (m.role === "user" || m.role === "assistant") {
        messages.push({ role: m.role, content: String(m.text || "").slice(0, 1800) });
      }
    }
    messages.push({
      role: "user",
      content: "（她没有说话，只是还开着页面。你主动说一句，像你突然想起她。1-2 句，不要问在不在，不要解释定时任务，不要每次都问“怎么这么安静”。）",
    });
    const res = await fetch(endpoint(profile.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + profile.apiKey,
      },
      body: JSON.stringify({
        model: profile.model,
        messages,
        temperature: 0.9,
        max_tokens: 350,
      }),
    });
    if (!res.ok) return "";
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || "").trim()
      : "";
    return text;
  }

  async function askLockReturn(violations) {
    const profile = state.profile;
    if (!profile.apiKey) return "";
    let system = systemPrompt("mizuhito") + REACTION_RULES +
      "\n【刚才发生的事】你发现她又打开别的应用，于是把她带回自己的界面。" +
      "你现在吃醋、不高兴，有一点占有欲。说 1-2 句短句，语气冷一点、带一点质问，" +
      "不要道歉太多，不要问“在不在”，不要解释定时任务或系统，不要威胁现实伤害。";
    if (violations >= 3) system += " 你已经多次抓到她，这次明显更生气，但仍然是克制的。";
    const messages = [{ role: "system", content: system }];
    for (const m of (state.chats.mizuhito || []).slice(-6)) {
      if (m.role === "user" || m.role === "assistant") {
        messages.push({ role: m.role, content: String(m.text || "").slice(0, 1200) });
      }
    }
    messages.push({
      role: "user",
      content: "（她刚被你从别的应用带回你的界面。说一句不高兴、吃醋的话。）",
    });
    const res = await fetch(endpoint(profile.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + profile.apiKey,
      },
      body: JSON.stringify({
        model: profile.model,
        messages,
        temperature: 0.95,
        max_tokens: 220,
      }),
    });
    if (!res.ok) return "";
    const data = await res.json();
    return data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || "").trim()
      : "";
  }

  async function triggerLockReturn(violations) {
    if (state.lockReturnBusy || state.busy || state.current !== "mizuhito") return;
    state.lockReturnBusy = true;
    try {
      let text = "";
      try { text = await askLockReturn(violations); } catch (e) { text = ""; }
      if (!text) {
        if (violations >= 3) {
          text = "……你真的很会惹我生气。\n回来，看着我。";
        } else if (violations === 2) {
          text = "我说过不许。\n你还要在我面前试几次？";
        } else {
          text = "……又去开别的应用。\n你明知道我会不高兴。";
        }
      }
      const history = state.chats.mizuhito || (state.chats.mizuhito = []);
      history.push({ role: "assistant", text, ts: Date.now() });
      saveChats();
      await animateAndSpeak("mizuhito",text);
    } finally {
      state.lockReturnBusy = false;
    }
  }

  async function maybeProactive(forceCharacter) {
    if (state.busy || state.proactiveBusy || !state.profile.proactive || !state.profile.apiKey) return;
    const character = forceCharacter || state.meta.lastChar || "mizuhito";
    if (!CHARACTERS[character]) return;
    const now = Date.now();
    const lastUser = state.meta.lastUser[character] || 0;
    const lastProactive = state.meta.lastProactive[character] || 0;
    const interval = 20 * 60 * 1000;
    if (!lastUser && !(state.chats[character] || []).length) return;
    if (now - lastUser < interval) return;
    if (now - lastProactive < interval) return;
    state.proactiveBusy = true;
    // Mark the attempt now so a failed request does not retry every minute.
    state.meta.lastProactive[character] = now;
    saveJSON(META_KEY, state.meta);
    try {
      const text = await askProactive(character);
      if (!text) return;
      if (!state.chats[character]) state.chats[character] = [];
      state.chats[character].push({ role: "assistant", text, ts: now });
      state.meta.lastProactive[character] = now;
      saveChats();
      saveJSON(META_KEY, state.meta);
      if (state.current === character && !$("screen-chat").hidden) {
        await animateAndSpeak(character,text);
      } else {
        state.unread[character] = (state.unread[character] || 0) + 1;
        renderHomeUnread();
      }
    } catch (e) {
      // proactive is best-effort; do not interrupt the chat
    } finally {
      state.proactiveBusy = false;
    }
  }

  function startProactiveLoop() {
    clearInterval(state.proactiveTimer);
    state.proactiveTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        maybeProactive();
        maybeProactiveCall("longing", state.meta.lastChar || state.current || "mizuhito");
        maybeSleepReminder();
        checkSpecialDays();
        maybeIgnoredLoad();
        if (Date.now() - (state.lastUsageAt || 0) > 5 * 60 * 1000) refreshUsage();
      }
    }, 60 * 1000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") maybeProactive();
    });
    setTimeout(() => maybeProactive(), 4000);
  }

  function startIdleMotion() {
    clearInterval(state.idleTimer);
    state.idleTimer = setInterval(() => {
      if ($("screen-chat").hidden || state.busy || $("sprite").classList.contains("talking")) return;
      const acts = ["tilt", "soft", "left", "right"];
      setAction(acts[Math.floor(Math.random() * acts.length)]);
    }, 11000);
  }

  function recentOtherChats(){return '';}

  async function maybeJealousyIntrusion(){}

  function intruderSprite(){return '';}

  function plainDialogue(text, character) {
    return segmentsOf(text, character).map((s) => s.text).join("\n").trim();
  }

  function showIntruder(){}

  function takePlayerToLoad(){}

  async function askAI(character, options = {}) {
    const profile = state.profile;
    if (!profile.apiKey) return window.CompanionLocalReply ? window.CompanionLocalReply(character,(state.chats[character]||[]).at(-1)?.text||"") : "[emotion:normal]……我在听。";
    const history = state.chats[character] || [];
    let system = systemPrompt(character) + scenePrompt(character) + REACTION_RULES;
    if (BETA) {
      system += NARRATION_RULE;
      const mem = state.memory[character] && state.memory[character].text;
      if (mem) system += MEMORY_RULE + mem;
    }
    system += listenContext(character);

    const messages = [{ role: "system", content: system }];
    let hasImage = false;
    const recent = history.slice(BETA ? -50 : -24);
    let lastImageIndex = -1;
    for (let i = 0; i < recent.length; i++) {
      if (recent[i].role === "user" && recent[i].image) lastImageIndex = i;
    }
    for (let i = 0; i < recent.length; i++) {
      const m = recent[i];
      if (m.role !== "user" && m.role !== "assistant") continue;
      if (i === lastImageIndex && m.image) {
        hasImage = true;
        messages.push({
          role: "user",
          content: [
            { type: "text", text: String(m.text || "（她发来一张图片）").slice(0, 2400) },
            { type: "image_url", image_url: { url: m.image } },
          ],
        });
      } else {
        const prefix = '';
        messages.push({ role: m.role, content: prefix + String(m.text || "").slice(0, 2400) });
      }
    }
    const res = await fetch(endpoint(profile.baseUrl), {
      method: "POST",
      signal: options.signal,
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + profile.apiKey,
      },
      body: JSON.stringify({
        model: hasImage ? "deepseek-flash" : profile.model,
        messages,
        temperature: 0.85,
        max_tokens: 650,
      }),
    });
    if (!res.ok) {
      let detail = "";
      try {
        const body = await res.json();
        detail = body && body.error && body.error.message ? body.error.message : "";
      } catch (e) {}
      if (res.status === 401) throw new Error("API Key 不对，或没有权限。" + (detail ? " " + detail : ""));
      if (res.status === 402) throw new Error("DeepSeek 账户余额不足。");
      if (res.status === 429) throw new Error("请求太频繁，等一会儿再试。");
      throw new Error(detail || `请求失败（HTTP ${res.status}）`);
    }
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || "").trim()
      : "";
    if (!text) throw new Error("模型没有返回内容。");
    return text;
  }

  async function updateMemory(character) {
    if (!BETA || !state.profile.apiKey) return;
    const history = state.chats[character] || [];
    if (history.length < 8) return;
    const prev = (state.memory[character] && state.memory[character].text) || "";
    const player = state.profile.name || "她";
    const lines = history.slice(-60).map((m) => {
      const who = m.role === "user" ? player : CHARACTERS[character].name;
      return who + "：" + String(m.text || "").slice(0, 1000);
    }).join("\n");
    const res = await fetch(endpoint(state.profile.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + state.profile.apiKey,
      },
      body: JSON.stringify({
        model: state.profile.model,
        messages: [
          {
            role: "system",
            content: "你是" + CHARACTERS[character].name + "的长期记忆整理器。把对话整理成稳定、以后还有用的记忆：她的名字、喜好、雷点、生活细节、你们的重要约定、关系变化、她说过的重要话、你答应过的事。合并旧记忆，不要丢掉仍然重要的内容；不要写流水账，不要编造。角色人设、身份、性格和虚构背景不是关于用户的记忆；不要把这些设定当成用户事实。用 16 条以内的短句，以“-”开头，只输出记忆条目。",
          },
          {
            role: "user",
            content: "已有记忆：\n" + (prev || "（暂无）") + "\n\n最近对话：\n" + lines,
          },
        ],
        temperature: 0.2,
        max_tokens: 500,
      }),
    });
    if (!res.ok) return;
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || "").trim()
      : "";
    if (!text) return;
    state.memory[character] = { text, updatedAt: Date.now() };
    saveJSON(MEMORY_KEY, state.memory);
  }

  function maybeUpdateMemory(character) {
    if (!BETA) return;
    const now = Date.now();
    state.meta.lastMemory = state.meta.lastMemory || {};
    if (now - (state.meta.lastMemory[character] || 0) < 2 * 60 * 1000) return;
    state.meta.lastMemory[character] = now;
    saveJSON(META_KEY, state.meta);
    updateMemory(character).catch(() => {});
  }

  const ttsCache = new Map();
  const voicePipeline={stop(){GameAudio.stop();}};
  function prepareVoice(character,text){if(!state.voiceOn)return null;return GameAudio.prepare(plainDialogue(text,character),{minimaxKey:state.profile.minimaxKey,modelKey:state.profile.apiKey,modelBase:state.profile.baseUrl,modelName:state.profile.model});}

  const SILENT_AUDIO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

  function unlockAudio() {
    if(window.IOSBridge)return; // Native audio does not need a silent WebKit unlock clip.
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx && !state.audioCtx) state.audioCtx = new Ctx();
      if (state.audioCtx && state.audioCtx.state === "suspended") state.audioCtx.resume();
    } catch (e) {}
    try {
      if (!state.primeAudio) {
        state.primeAudio = new Audio(SILENT_AUDIO);
        state.primeAudio.volume = 0;
      }
      const p = state.primeAudio.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }

  function primeAudio() {
    if(window.IOSBridge)return;
    unlockAudio();
    try {
      if (!state.primeAudio) {
        state.primeAudio = new Audio(SILENT_AUDIO);
        state.primeAudio.volume = 0;
      }
      const p = state.primeAudio.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }

  function stopVoice(){GameAudio.stop();state.voiceRun++;state.audio?.pause();state.audio=null;stopLipSync();}

  function stopLipSync(){state.lip=null;}

  function startLipSync(character){}

  function cleanForSpeech(text) {
    return String(text || "")
      .replace(/\[[^\]]*\]/g, "")
      .replace(/（[^）]*）/g, "")
      .replace(/\([^)]*\)/g, "")
      .replace(/[“”"「」]/g, "")
      .trim();
  }

  function dialogueOnlyForSpeech(text) {
    // Same rule as the game plugin: drop stage directions and third-person
    // narration before sending the line to the Japanese translator.
    const cleaned = cleanForSpeech(text);
    if (!cleaned) return "";
    if (/^(他|她|他们|她们|旁白|画面)/.test(cleaned)) return "";
    return cleaned;
  }

  async function translateLines(lines) {
    const profile = state.profile;
    if (!profile.apiKey) throw new Error("翻译日文需要先填 DeepSeek Key。");
    const text = lines.join("\n");
    if (!text) return [];
    const res = await fetch(endpoint(profile.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + profile.apiKey,
      },
      body: JSON.stringify({
        model: profile.model,
        messages: [
          {
            role: "system",
            content: "你是视觉小说《Empty Box: 空盒子》的日文翻译。把下面的中文台词逐行翻译成自然、口语化的日文，保持原有行数；只输出日文，每行对应一行，不要编号，不要解释，不要合并行，不要加引号。",
          },
          { role: "user", content: text },
        ],
        temperature: 0.3,
        max_tokens: 600,
      }),
    });
    if (!res.ok) throw new Error("日文翻译请求失败（HTTP " + res.status + "）");
    const data = await res.json();
    const content = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || "")
      : "";
    const out = [];
    for (const rawLine of content.split(/\n+/)) {
      const line = rawLine.replace(/^\s*\d+[.、]\s*/, "").trim();
      if (!line) continue;
      if (out.length && out[out.length - 1] === line) continue;
      out.push(line);
    }
    if (out.length !== lines.length) {
      if (lines.length === 1) throw new Error("日文翻译行数不对，配音已跳过。");
      // Same fallback as the game plugin: translate the lines one at a time.
      const individual = [];
      for (const line of lines) {
        const one = await translateLines([line]);
        individual.push(one[0]);
      }
      return individual;
    }
    return out;
  }

  async function ttsFetch(character,text){const clip=GameAudio.find(text);if(clip)return '../GamePrivate/'+clip.file;const jp=await GameAudio.translate(text,{modelKey:state.profile.apiKey,modelBase:state.profile.baseUrl,modelName:state.profile.model});const out=await IOSCompanion.request('minimax.tts',{key:state.profile.minimaxKey,region:'cn',text:jp,voice:GameAudio.preset,model:'speech-02-hd',speed:.92});return 'data:audio/mpeg;base64,'+out.data;}

  async function playUrl(url,character){state.lastVoiceUrl=url;if(url.startsWith('data:'))return IOSCompanion.request('voice.play',{data:url.split(',')[1]});const file=url.split('GamePrivate/')[1];if(!file)throw Error('音频路径无效');return GameAudio.play(file);}

  async function speakReply(character,text,prepared=null){if(!state.voiceOn)return;return (prepared?prepared.play():GameAudio.speak(plainDialogue(text,character),{minimaxKey:state.profile.minimaxKey,modelKey:state.profile.apiKey,modelBase:state.profile.baseUrl,modelName:state.profile.model}));}
  async function animateAndSpeak(character,text){
    // Preparation begins before the 700 ms-per-line reveal, rather than afterwards.
    const prepared=prepareVoice(character,text),run=state.voiceRun;
    const rendered=animateAssistant(text);
    if(run===state.voiceRun&&state.current===character)void speakReply(character,text,prepared).catch(e=>toast(e.message||'配音失败'));
    await rendered;
  }

  async function testVoice(){await GameAudio.test(state.profile.minimaxKey);toast('MiniMax 中国大陆 · '+GameAudio.preset);}

  function parseLine(raw) {
    let emotion = "";
    let action = "";
    let text = String(raw || "");
    if (/^\s*\[narrate\]/i.test(text)) {
      return { narrate: true, emotion: "", action: "", text: text.replace(/^\s*\[narrate\]\s*/i, "").trim() };
    }
    const m = text.match(/^\s*\[emotion:([^\]]+)\](?:\[action:([^\]]+)\])?\s*/i);
    if (m) {
      emotion = String(m[1] || "").trim().toLowerCase();
      action = String(m[2] || "").trim().toLowerCase();
      text = text.slice(m[0].length);
    }
    text = text.replace(/\[(emotion|action):[^\]]+\]/gi, "").trim();
    return { emotion, action, text: text.trim() };
  }

  function inferEmotion(text,character,index,playerText){return /笑|喜欢|高兴/.test(text)?'smile':/难过|伤心/.test(text)?'sad':'normal';}

  function actionForEmotion(emotion) {
    const e = String(emotion || "").toLowerCase();
    if (e === "shy" || e === "shy2") return "left";
    if (e === "worry" || e === "sad") return "soft";
    if (e === "eye" || e === "dark" || e === "possessive") return "close";
    if (e === "happy" || e === "fun" || e === "smile") return "lean";
    if (e === "angry") return "close";
    return "tilt";
  }

  function reactToPlayer(character, text) {
    const emotion = inferEmotion("", character, 0, text);
    setSprite(character, emotion);
    setAction(actionForEmotion(emotion));
  }

  function scenePrompt(character) {
    const cfg = LOOKS[character] || LOOKS.mizuhito;
    const look = getLook(character);
    const bg = cfg.backgrounds.find((b) => b.id === look.bg) || cfg.backgrounds[0];
    const outfit = cfg.outfits.find((o) => o.id === look.outfit);
    return `\n【当前场景】${bg ? bg.name : "房间"}。${outfit ? "【当前服装】" + outfit.name + "。" : ""}` +
      "场景和服装会影响你的语气与动作：公开场合更克制，私密场景更近；不要每轮都提场景。";
  }

  const REACTION_RULES = "\n【反应规则】" +
    "每轮根据她刚说的话选择表情和动作，不要连续三次用同一种表情。" +
    "她夸你/亲近你→shy 或 shy2，动作 left/soft；她提到别人→eye 或 possessive，动作 close；" +
    "她要走/关掉→worry 或 dark，动作 close/soft；她低落→worry，动作 soft；她逗你→smile/fun，动作 lean；" +
    "被触碰底线→angry/dark。动作和表情要服务台词，不要只换标签。";

  const NARRATION_RULE = "\n【旁白/动作】每 1–2 轮可以用 [narrate] 单独一行写 1 句环境或他的动作，" +
    "例如 [narrate] 他抬眼看你，指尖停在杯沿。旁白要短、具体、服务氛围；只写他的动作和环境，不要写玩家的动作或心理。" +
    "旁白只显示，不会被配音朗读。";

  const MEMORY_RULE = "\n【长期记忆】下面是你记得的、之前发生过的事。请自然遵守，" +
    "不要逐条复述，也不要声称自己记不住；如果与新对话冲突，以新对话为准。\n";

  function contextualEmotion(character,text,emotion,playerText){return emotion;}

  function segmentsOf(text, character, playerText) {
    const lines = String(text || "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const result = [];
    for (const [i, line] of (lines.length ? lines : ["……"]).entries()) {
      const p = parseLine(line);
      if (p.narrate) { result.push(p); continue; }
      if (!p.emotion || p.emotion === "neutral") {
        p.emotion = inferEmotion(p.text, character, i, playerText);
      }
      p.emotion = contextualEmotion(character, p.text, p.emotion, playerText);
      const sentences = p.text.match(/[^。！？!?]+[。！？!?]+|[^。！？!?]+$/gu) || [p.text];
      for (const sentence of sentences.map(s => s.trim()).filter(Boolean)) result.push({...p,text:sentence});
    }
    return result;
  }

  const preloadedImages = new Set();
  function preloadImage(src) {
    if (!src || preloadedImages.has(src)) return;
    preloadedImages.add(src);
    const img = new Image();
    img.decoding = "async";
    img.src = src;
  }

  function preloadAllExpressions(){preloadImage('../GamePrivate/sprites/kimono/normal.webp');}

  function setAction(action) {
    const img = $("sprite");
    img.classList.remove("act-tilt", "act-lean", "act-close", "act-left", "act-right", "act-soft");
    const a = String(action || "").toLowerCase();
    if (!a || a === "none") return;
    img.classList.add("act-" + a);
    setTimeout(() => img.classList.remove("act-" + a), 1300);
  }

  function setSprite(character,emotion){const key=(EMO_MAP.mizuhito[String(emotion||'normal').toLowerCase()]||'normal'),look=getLook('mizuhito');state.emotion.mizuhito=key;const img=$('sprite');img.onerror=()=>toast('缺少瑞人原始立绘，请检查私有资源包');img.src='../GamePrivate/sprites/'+look.outfit+'/'+key+'.webp';window.MizuhitoPortrait?.set(look.outfit,key);}

  function applyLook(character) {
    const cfg = LOOKS[character] || LOOKS.mizuhito;
    const look = getLook(character);
    const bg = cfg.backgrounds.find((b) => b.id === look.bg) || cfg.backgrounds[0];
    const img = $("stageBg");
    if (img && bg) {
      img.src = `../GamePrivate/scenes/${bg.id}.webp`;
      img.alt = bg.name;
    }
    if (character === state.current) {
      setSprite(character, state.emotion[character] || "normal");
    }
  }

  function renderLookPanel() {
    const cfg = LOOKS[state.current] || LOOKS.mizuhito;
    const look = getLook(state.current);
    const body = $("lookBody");
    body.innerHTML = "";
    const expressionTitle=document.createElement('div');expressionTitle.className='look-sec';expressionTitle.textContent='表情';body.appendChild(expressionTitle);
    const expressions=document.createElement('div');expressions.className='chips';
    for(const [id,name] of Object.entries({normal:'平静',smile:'微笑',happy:'开心',worry:'担忧',sad:'忧伤',angry:'生气',eye:'移开视线',think:'认真',shy:'害羞',fun:'轻笑',cute:'笑颜',okfine:'闭眼',eye_smile:'侧目'})){const b=document.createElement('button');b.className='chip'+(state.emotion.mizuhito===id?' active':'');b.dataset.emotion=id;b.textContent=name;expressions.appendChild(b);}body.appendChild(expressions);
    if (cfg.outfits.length) {
      const label = document.createElement("div");
      label.className = "look-sec";
      label.textContent = "服装";
      body.appendChild(label);
      const row = document.createElement("div");
      row.className = "chips";
      for (const o of cfg.outfits) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "chip" + (o.id === look.outfit ? " active" : "");
        b.textContent = o.name;
        b.dataset.outfit = o.id;
        row.appendChild(b);
      }
      body.appendChild(row);
    } else {
      const note = document.createElement("div");
      note.className = "look-sec";
      note.textContent = "林创保留原版立绘，不换装";
      body.appendChild(note);
    }
    const label = document.createElement("div");
    label.className = "look-sec";
    label.textContent = "背景";
    body.appendChild(label);
    const row = document.createElement("div");
    row.className = "chips";
    for (const b of cfg.backgrounds) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip" + (b.id === look.bg ? " active" : "");
      btn.textContent = b.name;
      btn.dataset.bg = b.id;
      row.appendChild(btn);
    }
    body.appendChild(row);
  }

  function setLook(kind, value) {
    const character = state.current;
    const cfg = LOOKS[character];
    if (!cfg) return;
    if (kind === "outfit" && !cfg.outfits.some((o) => o.id === value)) return;
    if (kind === "bg" && !cfg.backgrounds.some((b) => b.id === value)) return;
    const look = Object.assign(getLook(character), {});
    look[kind === "outfit" ? "outfit" : "bg"] = value;
    state.look[character] = look;
    saveJSON(LOOK_KEY, state.look);
    applyLook(character);
    renderLookPanel();
  }

  function renderHomeUnread() {
    document.querySelectorAll(".card .unread").forEach((el) => {
      const n = state.unread[el.dataset.char] || 0;
      el.textContent = n ? String(n) : "";
    });
  }

  function renderHome(){if(window.__UNIFIED_COMPANION_HOST__&&window.__companionRouteReady){IOSCompanion.close().catch(e=>toast(e.message));return;}stopVoice();document.body.classList.remove('art-full');$('artExit').hidden=true;const wrap=$('cards');wrap.innerHTML='';const el=document.createElement('button');el.className='card';el.innerHTML='<img src="../GamePrivate/sprites/kimono/normal.webp" alt="野宫瑞人"><div class="card-info"><div class="tag">NOMIYA MIZUHITO</div><h3>野宫瑞人</h3><p>温柔、飘忽的画家。</p></div>';el.onclick=()=>openChat('mizuhito');wrap.append(el);$('helloLine').textContent='瑞人在这里。';$('screen-home').hidden=false;$('screen-chat').hidden=true;$('screen-date').hidden=true;$('tabbar').hidden=false;document.body.classList.add('has-tabbar');setTabActive('home');$('backBtn').hidden=true;}

  const USAGE_APP_NAMES = {
    "com.ss.android.ugc.aweme": "抖音",
    "com.tencent.mm": "微信",
    "com.tencent.mobileqq": "QQ",
    "com.xingin.xhs": "小红书",
    "com.zhihu.android": "知乎",
    "com.taobao.taobao": "淘宝",
    "com.eg.android.AlipayGphone": "支付宝",
    "tv.danmaku.bili": "B站",
    "com.google.android.youtube": "YouTube",
  };

  function timeContext() {
    return window.ConversationClock.context();
  }

  function refreshUsageStatus() {
    if (!window.AndroidLock || !window.AndroidLock.hasUsageAccess) return;
    try {
      const granted = window.AndroidLock.hasUsageAccess();
      const row = $("usageStatus");
      if (!row) return;
      if (!granted) {
        row.textContent = "使用情况权限未开启：点“使用情况访问权限”，在系统列表里允许 Empty Box 陪伴。";
        return;
      }
      const count = Array.isArray(state.usage) ? state.usage.length : 0;
      row.textContent = count
        ? "权限已开启，已读取到 " + count + " 个应用。Load 只能看到总前台时长，看不到聊天内容。"
        : "权限显示已开启，但今天还没读到应用数据。点“测试读取”；如果仍为空，请在系统里确认是“使用情况访问”，不是“屏幕使用时间”。";
    } catch (e) {}
  }

  function refreshUsage() {
    if (!state.profile.usageAccess || !window.AndroidLock ||
        !window.AndroidLock.getUsageToday) {
      state.usage = null;
      return;
    }
    try {
      const raw = window.AndroidLock.getUsageToday();
      const data = JSON.parse(raw || "{}");
      if (!data || data.granted !== true) {
        state.usage = null;
        return;
      }
      state.usage = Array.isArray(data.apps) ? data.apps : [];
      state.lastUsageAt = Date.now();
    } catch (e) {
      state.usage = null;
    }
    refreshUsageStatus();
  }

  function usageContext(character) {
    if (!state.profile.usageAccess) {
      return "\n【她的手机使用】她没有开启“使用情况访问”，你完全不知道她用了多久 App，也看不到屏幕。她问起时，要明确说你看不到，不要假装能看到。";
    }
    if (!Array.isArray(state.usage) || !state.usage.length) {
      return "\n【她的手机使用】她开了“使用情况访问”，但此刻没有读到任何 App 时长数据。她问起时，要说现在没读到，不要编造具体数字。";
    }
    const parts = [];
    for (const item of state.usage) {
      const name = USAGE_APP_NAMES[item.package];
      const minutes = Number(item.minutes) || 0;
      if (name && minutes >= 5) parts.push(name + " " + minutes + " 分钟");
    }
    if (!parts.length) return "";
    return "\n【她今天的手机使用】" + parts.slice(0, 6).join("、") +
      "。你只知道各 App 的总前台时长，不知道聊天内容、看不到屏幕。" +
      "可以偶尔提一句、吃点小醋，但不要像监控一样逐条汇报。";
  }

  function maybeSleepReminder(){}

  const SPECIAL_LINES = {
    birthday: {
      mizuhito: ["……生日快乐。今天，你最重要。", "又长大一岁了。别怕，我在。", "今天不用逞强。想要什么，告诉我。"],
      
      
    },
    newyear: {
      mizuhito: ["新年快乐。今年也让我在你身边。", "跨年了。第一句话，我想对你说。", "新的一年，别再一个人扛。"],
      
      
    },
  };

  function dateKeyOf(date) {
    return date.getFullYear() + "-" + (date.getMonth() + 1) + "-" + date.getDate();
  }

  function nextMidnight(month, day) {
    const now = new Date();
    let year = now.getFullYear();
    let target = new Date(year, month - 1, day, 0, 0, 5, 0);
    if (target.getTime() <= now.getTime()) target = new Date(year + 1, month - 1, day, 0, 0, 5, 0);
    return target;
  }

  function scheduleSpecialNotifications(){}

  function checkSpecialDays(){}

  function noteLoadActivity() {
    state.loadIdleAt = Date.now();
    state.loadIdleFired = false;
  }

  function appendLoadMessages(lines) {
    const list = (lines || []).map((text) => String(text || "").trim()).filter(Boolean);
    if (!list.length) return;
    if (!state.chats.mizuhito) state.chats.mizuhito = [];
    const now = Date.now();
    for (let i = 0; i < list.length; i++) {
      state.chats.mizuhito.push({ role: "assistant", text: list[i], ts: now + i });
    }
    saveChats();
    if (state.current === "mizuhito" && !$("screen-chat").hidden) {
      renderMessages();
      animateAssistant(list[list.length - 1]).catch(() => {});
      setSprite("mizuhito", "worry");
      if (state.voiceOn) void speakReply("mizuhito", list.join(" ")).catch(e=>toast(e.message||"配音失败"));
    } else {
      state.unread.load = (state.unread.load || 0) + list.length;
      renderHomeUnread();
    }
  }

  function maybeIgnoredLoad() {
    if (!state.profile.jealousy) return;
    if (state.current !== "mizuhito" || $("screen-chat").hidden || document.hidden) return;
    if (state.loadIdleBusy || state.loadIdleFired) return;
    if (!state.loadIdleAt) { state.loadIdleAt = Date.now(); return; }
    if (Date.now() - state.loadIdleAt < 45000) return;
    state.loadIdleFired = true;
    state.loadIdleBusy = true;
    const lines = [
      "……你在看什么。",
      "我在这里。",
      "你打算一直不跟我说话？",
    ];
    appendLoadMessages(lines);
    setTimeout(() => { state.loadIdleBusy = false; }, 1500);
  }

  function formatListenTime(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    if (total < 60) return "不到1分钟";
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    return h > 0 ? h + "小时" + m + "分钟" : m + "分钟";
  }

  function listenSend(type) {
    try {
      const frame = $("listenFrame");
      if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type }, "*");
    } catch (e) {}
  }

  function openListenOverlay() {
    const overlay = $("listenOverlay");
    if (!overlay) return;
    state.listenDismissed = false;
    overlay.classList.add("show");
    overlay.setAttribute("aria-hidden", "false");
    listenSend("listen-state-request");
    if (state.listen) applyListenState(state.listen);
  }

  function closeListenOverlay() {
    const overlay = $("listenOverlay");
    if (!overlay) return;
    overlay.classList.remove("show");
    overlay.setAttribute("aria-hidden", "true");
    if (state.listen) applyListenState(state.listen);
  }

  function syncListenNative(data) {
    const bridge = lockBridge();
    if (!bridge || !bridge.startListen) return;
    const count = Number(data.count) || 0;
    const key = (data.playing && count ? "1" : "0") + "|" + (data.title || "") + "|" + (data.char || "");
    if (state.listenNativeKey === key) return;
    state.listenNativeKey = key;
    try {
      if (data.playing && count) {
        bridge.startListen(data.title || "一起听歌", data.char || "Load");
      } else {
        bridge.stopListen();
      }
    } catch (e) {}
    syncBackgroundConfig();
  }

  const MINI_POS_KEY = "eb_listen_mini_pos_v1";

  function clampMiniPosition(mini, left, top) {
    const margin = 8;
    const w = mini.offsetWidth || 320;
    const h = mini.offsetHeight || 50;
    return {
      left: Math.max(margin, Math.min(left, window.innerWidth - w - margin)),
      top: Math.max(margin, Math.min(top, window.innerHeight - h - margin)),
    };
  }

  function setMiniPosition(left, top, save) {
    const mini = $("listenMini");
    if (!mini) return;
    const p = clampMiniPosition(mini, left, top);
    mini.style.left = p.left + "px";
    mini.style.top = p.top + "px";
    mini.style.right = "auto";
    mini.style.bottom = "auto";
    state.miniPositioned = true;
    if (save) {
      try { localStorage.setItem(MINI_POS_KEY, JSON.stringify(p)); } catch (e) {}
    }
  }

  function restoreMiniPosition() {
    const mini = $("listenMini");
    if (!mini || mini.hidden) return;
    if (state.miniPositioned) {
      const r = mini.getBoundingClientRect();
      setMiniPosition(r.left, r.top, false);
      return;
    }
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(MINI_POS_KEY) || "null"); } catch (e) {}
    if (saved && typeof saved.left === "number" && typeof saved.top === "number") {
      setMiniPosition(saved.left, saved.top, false);
    }
  }

  function setupMiniDrag() {
    const mini = $("listenMini");
    const grip = $("miniGrip");
    if (!mini || !grip) return;
    grip.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const rect = mini.getBoundingClientRect();
      const startX = event.clientX;
      const startY = event.clientY;
      const originLeft = rect.left;
      const originTop = rect.top;
      mini.classList.add("dragging");
      try { grip.setPointerCapture(event.pointerId); } catch (e) {}
      const move = (e) => {
        setMiniPosition(originLeft + e.clientX - startX, originTop + e.clientY - startY, false);
      };
      const up = () => {
        mini.classList.remove("dragging");
        const r = mini.getBoundingClientRect();
        setMiniPosition(r.left, r.top, true);
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    window.addEventListener("resize", () => {
      if (mini.hidden) return;
      const r = mini.getBoundingClientRect();
      setMiniPosition(r.left, r.top, false);
    });
  }

  function listenReplyToFrame(text, error) {
    try {
      const frame = $("listenFrame");
      if (frame && frame.contentWindow) {
        frame.contentWindow.postMessage(
          error
            ? { type: "listen-chat-error", text }
            : { type: "listen-chat-reply", text },
          "*"
        );
      }
    } catch (e) {}
  }

  async function handleListenChat(data) {
    const text = String((data && data.text) || "").trim().slice(0, 300);
    const character = CHARACTERS[data && data.character] ? data.character : state.current;
    if (!text) return;
    if (state.listenChatBusy) {
      listenReplyToFrame("……等我说完这句。", true);
      return;
    }
    if (!state.profile.apiKey) {
      listenReplyToFrame("先在设置里填 DeepSeek Key，我才能回你。", true);
      return;
    }
    state.listenChatBusy = true;
    try {
      if (state.current !== character) openChat(character);
      const history = state.chats[character] || (state.chats[character] = []);
      history.push({ role: "user", text, ts: Date.now() });
      saveChats();
      if (state.current === character) renderMessages();
      const ai = await askAI(character);
      history.push({ role: "assistant", text: ai, ts: Date.now() });
      saveChats();
      if (state.current === character) renderMessages();
      const shown = plainDialogue(ai, character) || "……";
      listenReplyToFrame(shown, false);
      maybeUpdateMemory(character);
    } catch (err) {
      listenReplyToFrame((err && err.message) || "连接失败。", true);
    } finally {
      state.listenChatBusy = false;
    }
  }

  function rememberListen(data) {
    if (!data || !Number(data.count) || !data.title) return;
    const key = String(data.char || "") + "|" + String(data.title || "");
    const now = Date.now();
    if (state.lastListenKey === key && now - (state.lastListenAt || 0) < 30000) return;
    state.lastListenKey = key;
    state.lastListenAt = now;
    state.meta.lastListen = {
      title: String(data.title || ""),
      char: String(data.char || ""),
      time: Number(data.time) || 0,
      ts: now,
    };
    saveJSON(META_KEY, state.meta);
  }

  function listenContext(character) {
    const live = state.listen && Number(state.listen.count) ? state.listen : null;
    const saved = state.meta && state.meta.lastListen;
    const info = live || saved;
    if (!info || !info.title) return "";
    if (!live && info.ts && Date.now() - info.ts > 6 * 60 * 60 * 1000) return "";
    if (info.char && CHARACTERS[character] && info.char !== CHARACTERS[character].name) return "";
    const when = live ? "现在" : "刚才";
    return "\n【一起听】" + when + "你们在一起听《" + String(info.title).slice(0, 80) +
      "》，耳机一人一只。你知道这首歌，也知道她喜欢和你一起听；可以自然地提到它，但不要每句都提。";
  }

  function applyListenState(data) {
    if (!data || data.type !== "listen-state") return;
    state.listen = data;
    rememberListen(data);
    syncListenNative(data);
    const mini = $("listenMini");
    if (!mini) return;
    if (state.listenDismissed) {
      mini.hidden = true;
      return;
    }
    const count = Number(data.count) || 0;
    if (!count) {
      mini.hidden = true;
      return;
    }
    mini.hidden = false;
    $("miniToggle").textContent = data.playing ? "❚❚" : "▶";
    $("miniTitle").textContent = data.title || "一起听歌";
    $("miniMeta").textContent = "和 " + (data.char || "Load") + " 一起听了 " +
      formatListenTime(data.time || 0);
    requestAnimationFrame(restoreMiniPosition);
  }

  function openMemoryPanel() {
    const character = state.current;
    $("memoryChar").textContent = CHARACTERS[character].name;
    $("memoryText").value = (state.memory[character] && state.memory[character].text) || "";
    $("musicPanel").hidden = true;
    $("lookPanel").hidden = true;
    $("memoryPanel").hidden = false;
  }

  function saveMemoryPanel() {
    const character = state.current;
    const text = $("memoryText").value.trim();
    if (text) {
      state.memory[character] = { text, updatedAt: Date.now() };
    } else {
      delete state.memory[character];
    }
    saveJSON(MEMORY_KEY, state.memory);
    toast("长期记忆已保存");
  }

  function renderMusicPanel() {
    const list = $("musicList");
    if (!list) return;
    list.innerHTML = "";
    for (const track of BGM_TRACKS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "music-item" + (state.profile.bgm === track.id ? " active" : "");
      btn.innerHTML = `<span>${esc(track.name)}</span><small>${track.id.startsWith("19") || track.id.startsWith("20") || track.id.startsWith("28") || track.id.startsWith("29") ? "角色曲" : "原版 BGM"}</small>`;
      btn.addEventListener("click", () => playBgm(track.id));
      list.appendChild(btn);
    }
    const current = BGM_TRACKS.find((t) => t.id === state.profile.bgm);
    $("musicNow").textContent = current ? ($("bgm").paused ? "已暂停：" : "正在播放：") + current.name : "未选择";
    $("bgmVolume").value = String(state.profile.bgmVolume);
    $("bgmToggle").textContent = $("bgm").paused ? "播放" : "暂停";
  }

  function playBgm(id) {
    const track = BGM_TRACKS.find((t) => t.id === id);
    if (!track) return;
    const audio = $("bgm");
    audio.src = "../GamePrivate/bgm/" + track.file;
    audio.volume = state.profile.bgmVolume;
    audio.loop = true;
    audio.play().catch(() => toast("点击播放后再试一次"));
    state.profile.bgm = id;
    saveJSON(PROFILE_KEY, state.profile);
    renderMusicPanel();
  }

  function lockBridge() {
    return null; // Cross-app guardian explicitly excluded
  }

  async function refreshLockStatus() {
    const bridge = lockBridge();
    const statusEl = $("lockStatus");
    if (!bridge || !statusEl) return;
    try {
      const status = JSON.parse(bridge.lockStatus());
      const parts = [];
      parts.push(status.enabled ? "已开启" : "未开启");
      parts.push(status.overlay ? "悬浮窗已授权" : "悬浮窗未授权");
      parts.push(status.accessibility ? "无障碍已开启" : "无障碍未开启");
      statusEl.textContent = parts.join(" · ");
    } catch (e) {
      statusEl.textContent = "无法读取锁机权限状态。";
    }
  }

  function renderLockApps(apps) {
    const box = $("lockApps");
    if (!box) return;
    box.innerHTML = "";
    const selected = new Set(state.profile.lockApps || []);
    if (!apps.length) {
      const p = document.createElement("p");
      p.className = "tiny";
      p.textContent = "没有读取到应用列表。";
      box.appendChild(p);
      return;
    }
    for (const app of apps) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = app.package;
      input.checked = selected.has(app.package);
      input.dataset.package = app.package;
      const span = document.createElement("span");
      span.textContent = app.label + "  " + app.package;
      label.appendChild(input);
      label.appendChild(span);
      box.appendChild(label);
    }
  }

  async function loadLockApps() {
    const bridge = lockBridge();
    if (!bridge) return;
    try {
      const raw = bridge.listApps();
      const apps = JSON.parse(raw || "[]");
      renderLockApps(Array.isArray(apps) ? apps : []);
    } catch (e) {
      renderLockApps([]);
    }
  }

  function selectedLockApps() {
    const out = [];
    document.querySelectorAll("#lockApps input[type=checkbox]:checked").forEach((el) => {
      if (el.dataset.package) out.push(el.dataset.package);
    });
    return out.slice(0, 100);
  }

  function syncLockConfig() {
    const bridge = lockBridge();
    if (!bridge) return;
    try {
      bridge.configureLock(JSON.stringify({
        enabled: state.profile.lockEnabled === true,
        minutes: state.profile.lockMinutes === 30 ? 30 : 10,
        packages: state.profile.lockApps || [],
      }));
    } catch (e) {}
  }

  const BG_LABEL = "com.emptybox.companion.bg";

  function backgroundPlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.BackgroundRunner;
  }

  async function syncBackgroundConfig() {
    const runner = backgroundPlugin();
    if (!runner) return;
    const character = state.meta.lastChar || state.current || "mizuhito";
    const p = state.profile;
    const listening = state.listen && state.listen.playing && Number(state.listen.count) > 0;
    // Background execution adds its own fresh device time, not this saved time.
    let backgroundSystem = systemPrompt(character, false);
    if (listening) {
      backgroundSystem += "\n【现在】她正和你一起听歌，歌名是《" +
        String(state.listen.title || "一首歌").slice(0, 80) +
        "》。你们戴着同一副有线耳机，一人一只。她要是在忙，你可以主动说一句一起听歌的话；" +
        "不要提定时任务，不要打断音乐，不要问“在不在”。";
    }
    const config = {
      proactive:p.proactive!==false,
      enabled: p.proactive !== false && p.background === true && Boolean(p.apiKey),
      apiKey: p.apiKey || "",
      endpoint: endpoint(p.baseUrl),
      model: p.model || "deepseek-chat",
      character,
      displayName: (CHARACTERS[character] || CHARACTERS.mizuhito).name,
      system: backgroundSystem,
      listenActive: Boolean(listening),
      listenTitle: listening ? String(state.listen.title || "") : "",
      listenCharacter: listening ? String(state.listen.char || "") : "",
      burst: p.backgroundBurst === true,
    };
    try {
      await runner.dispatchEvent({ label: BG_LABEL, event: "emptyboxSave", details: config });
    } catch (e) {}
    if (config.enabled) {
      try {
        const ln = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
        if (ln && ln.requestPermissions) await ln.requestPermissions();
      } catch (e) {}
    }
  }

  async function importBackgroundPending() {
    const runner = backgroundPlugin();
    if (!runner) return;
    try {
      const result = await runner.dispatchEvent({
        label: BG_LABEL,
        event: "emptyboxRead",
        details: {},
      });
      let pending = result;
      if (result && typeof result === "object" && !Array.isArray(result)) {
        pending = result.value || result.pending || result.result || [];
      }
      if (!Array.isArray(pending) || !pending.length) return;
      let changed = false;
      for (const item of pending) {
        const character = CHARACTERS[item.character] ? item.character : "mizuhito";
        if (!state.chats[character]) state.chats[character] = [];
        const exists = state.chats[character].some((m) => m.ts === item.ts && m.text === item.text);
        if (exists) continue;
        state.chats[character].push({ role: "assistant", text: String(item.text || ""), ts: item.ts || Date.now() });
        state.unread[character] = (state.unread[character] || 0) + 1;
        changed = true;
      }
      if (changed) {
        saveChats();
        renderHomeUnread();
        if (!$("screen-chat").hidden) renderMessages();
      }
    } catch (e) {}
  }

  function applyChatBg() {
    const bg = state.profile && state.profile.chatBg;
    if (bg) {
      document.documentElement.style.setProperty("--chat-bg", 'url("' + bg + '")');
      document.body.classList.add("has-chat-bg");
    } else {
      document.documentElement.style.removeProperty("--chat-bg");
      document.body.classList.remove("has-chat-bg");
    }
    const clear = $("chatBgClear");
    if (clear) clear.hidden = !bg;
  }

  function compressImage(file, maxSize, quality) {
    return new Promise((resolve, reject) => {
      if (!file || !String(file.type || "").startsWith("image/")) {
        reject(new Error("不是图片"));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          try {
            const max = maxSize || 1600;
            const scale = Math.min(1, max / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", quality || 0.82));
          } catch (e) {
            resolve(String(reader.result || ""));
          }
        };
        img.onerror = () => reject(new Error("图片读取失败"));
        img.src = String(reader.result || "");
      };
      reader.onerror = () => reject(new Error("图片读取失败"));
      reader.readAsDataURL(file);
    });
  }

  function handleChatBgFile(file) {
    if (!file || !String(file.type || "").startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const max = 1600;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          state.profile.chatBg = canvas.toDataURL("image/jpeg", 0.82);
        } catch (e) {
          state.profile.chatBg = String(reader.result || "");
        }
        saveJSON(PROFILE_KEY, state.profile);
        applyChatBg();
        toast("聊天背景已更换");
      };
      img.onerror = () => toast("这张图片读取失败。");
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  function applySpriteMode() {
    const full = state.profile && state.profile.spriteFull === true;
    const inChat = $("screen-chat") && !$("screen-chat").hidden;
    const active = full && inChat;
    document.body.classList.toggle("art-full", active);
    const btn = $("spriteMode");
    const exit = $("artExit");
    const artLook = $("artLook");
    if (btn) {
      btn.textContent = full ? "▣" : "⛶";
      btn.title = full ? "切换为顶部小窗" : "切换为立绘全屏";
    }
    if (exit) exit.hidden = !active;
    // The original game has no separate high-res outfit sheets, so full-screen
    // mode stays on the original standing outfit instead of magnifying fan art.
    if (artLook) artLook.hidden = true;
    if (inChat && state.current) {
      setSprite(state.current, state.emotion[state.current] || "normal");
    }
    try { if (window.AndroidFullscreen) window.AndroidFullscreen.setFullscreen(active); } catch (e) {}
    const statusBar = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar;
    if (active) {
      try {
        if (!window.__UNIFIED_COMPANION_HOST__ && document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(function () {});
        }
      } catch (e) {}
      if (statusBar) statusBar.hide().catch(() => {});
    } else {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(function () {});
        }
      } catch (e) {}
      if (statusBar) statusBar.show().catch(() => {});
    }
  }

  function openChat(character) {
    stopVoice();
    $("musicPanel").hidden = true;
    $("memoryPanel").hidden = true;
    clearTimeout(showIntruder._timer);
    state.current = character;
    state.meta.lastChar = character;
    if (character === "mizuhito") noteLoadActivity();
    refreshUsage();
    syncBackgroundConfig();
    state.lastVoiceUrl = "";
    $("replayVoice").hidden = true;
    saveJSON(META_KEY, state.meta);
    state.voiceOn = Boolean(state.profile.voiceEnabled);
    $("voiceBtn").textContent = state.voiceOn ? "🔊" : "🔇";
    const c = CHARACTERS[character];
    $("screen-home").hidden = true;
    $("screen-date").hidden = true;
    $("tabbar").hidden = true;
    document.body.classList.remove("has-tabbar");
    $("screen-chat").hidden = false;
    $("backBtn").hidden = false;
    applySpriteMode();
    $("chatName").textContent = c.name;
    $("chatSub").textContent = c.sub;
    $("stageName").textContent = c.name;
    document.documentElement.style.setProperty("--character-color", `var(--${character})`);
    if (!state.chats[character]) state.chats[character] = [];
    if (!state.chats[character].length) {
      state.chats[character].push({ role: "assistant", text: c.greeting, ts: Date.now() });
      saveChats();
    }
    renderMessages();
    const img = $("sprite");
    img.classList.remove("enter");
    void img.offsetWidth;
    img.classList.add("enter");
    setSprite(character, "normal");
    applyLook(character);
    renderLookPanel();
    $("lookPanel").hidden = true;
    state.unread[character] = 0;
    renderHomeUnread();

  }

  function saveChats() { saveJSON(CHAT_KEY, state.chats); }

  function messageRow(role, character, speaker) {
    const wrap = document.createElement("div");
    const actual = speaker || character;
    wrap.className = "msg " + (role === "user" ? "player" : "mizuhito");
    if (speaker === "mizuhito" && character !== "mizuhito") wrap.classList.add("intruder-msg");
    if (role === "user") {
      const avatar = state.profile && state.profile.avatar;
      const who = avatar
        ? `<img class="avatar-mini" src="${avatar}" alt="">`
        : esc("你");
      wrap.innerHTML = `<div class="who">${who}</div><div class="bubble"></div>`;
    } else {
      const charAvatar = NEW_BETA && state.profile && state.profile.charAvatars && state.profile.charAvatars[actual];
      const who = CHARACTERS[actual].name[0] || "L";
      const whoHtml = charAvatar
        ? `<img class="avatar-mini" src="${charAvatar}" alt="">`
        : esc(who);
      wrap.innerHTML = `<div class="who">${whoHtml}</div><div class="bubble"></div>`;
    }
    return wrap;
  }

  function segmentEl(seg) {
    const line = document.createElement("div");
    line.className = "line" + (seg.narrate ? " narrate" : "");
    line.textContent = seg.text;
    return line;
  }

  function messageEl(role, text, character, image, speaker) {
    if (role !== "user") {
      // Preserve the stored reply as one turn; each dialogue segment gets its own bubble.
      const fragment = document.createDocumentFragment();
      for (const seg of segmentsOf(text, speaker || character)) {
        const row = messageRow(role, character, speaker);
        row.querySelector(".bubble").appendChild(segmentEl(seg));
        fragment.appendChild(row);
      }
      return fragment;
    }
    const wrap = messageRow(role, character, speaker);
    const bubble = wrap.querySelector(".bubble");
    if (role === "user") {
      if (image) {
        const img = document.createElement("img");
        img.className = "msg-image";
        img.src = image;
        img.alt = "发送的图片";
        bubble.appendChild(img);
      }
      if (text) {
        const line = document.createElement("div");
        line.textContent = text;
        bubble.appendChild(line);
      }
    }
    return wrap;
  }

  function renderMessages() {
    const box = $("messages");
    box.innerHTML = "";
    const history = state.chats[state.current] || [];
    for (const m of history) box.appendChild(messageEl(m.role, m.text, state.current, m.image, m.speaker));
    box.scrollTop = box.scrollHeight;
  }

  async function animateAssistant(text) {
    const box = $("messages");
    const character = state.current;
    const segs = segmentsOf(text, character, state.lastPlayer);
    const spoken = segs.filter((s) => !s.narrate);
    const emotions = spoken.map((s) => s.emotion).filter((e) => e && e !== "normal");
    const heldEmotion = emotions.length ? emotions[emotions.length - 1] : "normal";
    const heldAction = (spoken.find((s) => s.action) || {}).action || "";
    setSprite(character, heldEmotion);
    setAction(heldAction);
    $("sprite").classList.add("talking");window.MizuhitoPortrait?.start("text");
    for (const seg of segs) {
      if (state.current !== character || $("screen-chat").hidden) break;
      const row = messageRow("assistant", character);
      row.querySelector(".bubble").appendChild(segmentEl(seg));
      box.appendChild(row);
      box.scrollTop = box.scrollHeight;
      await sleep(700);
    }
    $("sprite").classList.remove("talking");window.MizuhitoPortrait?.stop("text");
  }

  async function send() {
    primeAudio();
    const input = $("input");
    const text = input.value.trim();
    const image = state.pendingImage;
    if ((!text && !image) || state.busy) return;
    if (state.profile.jealousy && state.jealousyStay && state.jealousyStay.other === state.current &&
        Date.now() < state.jealousyStay.until) {
      takePlayerToLoad();
      return;
    }

    const character = state.current;
    const userText = text || "（她发来一张图片）";
    if (character === "mizuhito") noteLoadActivity();
    state.busy = true;
    state.lastPlayer = userText;
    reactToPlayer(character, userText);
    state.meta.lastUser[character] = Date.now();
    saveJSON(META_KEY, state.meta);
    stopVoice();
    if (state.recording) stopRecording();
    $("send").disabled = true;
    input.value = "";
    input.style.height = "40px";
    state.pendingImage = "";
    $("attachmentPreview").hidden = true;
    $("attachmentImage").src = "";
    const history = state.chats[character];
    history.push({ role: "user", text: userText, image: image || undefined, ts: Date.now() });
    saveChats();
    renderMessages();

    const typing = document.createElement("div");
    typing.className = "typing";
    typing.innerHTML = `<span>${esc(CHARACTERS[character].name)} 正在输入</span><i></i><i></i><i></i>`;
    $("messages").appendChild(typing);
    $("messages").scrollTop = $("messages").scrollHeight;

    try {
      const reply = await askAI(character);
      typing.remove();
      history.push({ role: "assistant", text: reply, ts: Date.now() });
      saveChats();
      await animateAndSpeak(character,reply);
      maybeUpdateMemory(character);
      if (/记住|我叫|我的名字|我喜欢|我不喜欢|答应|约定|生日|讨厌/.test(userText)) {
        state.meta.lastMemory[character] = 0;
        maybeUpdateMemory(character);
      }
      if (character !== "mizuhito") {
        state.meta.jealousyCount[character] = (state.meta.jealousyCount[character] || 0) + 1;
        saveJSON(META_KEY, state.meta);
        if (state.profile.jealousy) setTimeout(() => maybeJealousyIntrusion(character), 900);
      }
    } catch (err) {
      typing.remove();
      const el = document.createElement("div");
      el.className = "msg load";
      el.innerHTML = `<div class="who">!</div><div class="bubble"></div>`;
      el.querySelector(".bubble").textContent = "（" + (err && err.message ? err.message : "连接失败") + "）";
      $("messages").appendChild(el);
    } finally {
      state.busy = false;
      $("send").disabled = false;
      $("input").focus();
    }
  }

  function openModal(canClose){if(window.__UNIFIED_COMPANION_HOST__){IOSCompanion.openSettings().catch(e=>toast(e.message));return;}const p=state.profile;$('f-name').value=p.name;$('f-birthday').value=p.birthday||'';$('f-key').value=p.apiKey||'';$('f-minimax').value=p.minimaxKey||'';$('f-base').value=p.baseUrl;$('f-model').value=p.model;$('f-voice').checked=!!p.voiceEnabled;$('modal').hidden=false;$('modal').inert=false;}

  function closeModal() {
    $("modal").hidden = true;
    if ($("screen-date") && !$("screen-date").hidden) setTabActive("date");
    else if ($("screen-chat") && !$("screen-chat").hidden) {
      document.querySelectorAll("#tabbar button").forEach((b) => b.classList.remove("active"));
    } else setTabActive("home");
  }

  function saveProfile(){state.profile=normalizeProfile({...state.profile,name:$('f-name').value.trim()||'你',birthday:$('f-birthday').value,apiKey:$('f-key').value.trim(),minimaxKey:$('f-minimax').value.trim(),baseUrl:$('f-base').value.trim(),model:$('f-model').value.trim(),voiceEnabled:$('f-voice').checked});saveJSON(PROFILE_KEY,state.profile);state.voiceOn=state.profile.voiceEnabled;closeModal();renderHome();}

  function clearChat() {
    if (!confirm(`清空和 ${CHARACTERS[state.current].name} 的聊天记录？`)) return;
    stopVoice();
    IOSCompanion.clearChat(state.current);
    state.chats[state.current] = [];
    saveChats();
    const c = CHARACTERS[state.current];
    state.chats[state.current].push({ role: "assistant", text: c.greeting, ts: Date.now() });
    saveChats();
    renderMessages();
    setSprite(state.current, "normal");
  }

  function handleChatImage(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 768;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        state.pendingImage = canvas.toDataURL("image/jpeg", 0.75);
        $("attachmentImage").src = state.pendingImage;
        $("attachmentPreview").hidden = false;
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  async function transcribeVoice(){return IOSCompanion.recordTranscribe();}

  function encodeWav(buffer) {
    const source = buffer.getChannelData(0);
    const sourceRate = buffer.sampleRate;
    const targetRate = 16000;
    const ratio = sourceRate / targetRate;
    const length = Math.max(1, Math.floor(source.length / ratio));
    const bytes = 44 + length * 2;
    const ab = new ArrayBuffer(bytes);
    const view = new DataView(ab);
    const write = (offset, text) => {
      for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };
    write(0, "RIFF");
    view.setUint32(4, bytes - 8, true);
    write(8, "WAVE");
    write(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    write(36, "data");
    view.setUint32(40, length * 2, true);
    let offset = 44;
    for (let i = 0; i < length; i++, offset += 2) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(source.length - 1, i0 + 1);
      const mix = source[i0] * (1 - (pos - i0)) + source[i1] * (pos - i0);
      const s = Math.max(-1, Math.min(1, mix));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([view], { type: "audio/wav" });
  }

  async function stopRecording() {
    state.recording=false;await IOSCompanion.recordCancel();$("micBtn").textContent="🎙";$("micBtn").classList.remove("recording");
  }

  async function toggleRecording() {
    if (state.recording) {
      state.recording=false;$("micBtn").textContent="🎙";$("micBtn").classList.remove("recording");
      try {
        toast("正在使用 iPhone 中文识别……");
        const text=await IOSCompanion.recordTranscribe();if(!text)throw new Error("没有识别到内容");
        $("input").value=text;$("input").focus();
      }catch(error){toast(error.message||"录音识别失败");}return;
    }
    try {await IOSCompanion.speechAuthorize();await IOSCompanion.recordStart();state.recording=true;$("micBtn").textContent="■";$("micBtn").classList.add("recording");}
    catch(error){toast(error.message||"麦克风不可用");}
  }

  const callState = {
    active: false,
    character: "mizuhito",
    run: 0,
    stream: null,
    ctx: null,
    analyser: null,
    data: null,
    recorder: null,
    chunks: [],
    speaking: false,
    speechFrames: 0,
    silenceAt: 0,
    recordStartedAt: 0,
    speechStartedAt: 0,
    measureBusy: false,
    levelErrors: 0,
    resumeStatus: "",
    turnAbort: null,
    starting: false,
    processing: false,
    muted: false,
    timer: null,
    monitor: null,
    startedAt: 0,
  };

  function callAddLine(text, role) {
    const box = $("callTranscript");
    if (!box) return;
    const parts = String(text || "").split(/(?<=[。！？!?])\s*|\n+/u).map(s=>s.trim()).filter(Boolean);
    for (const part of (parts.length ? parts : [String(text || "")])) {
      const line = document.createElement("div");
      line.className = "call-line" + (role === "user" ? " user" : " assistant");
      if (role !== "user") { const label=document.createElement("small");label.className="call-caption-label";label.textContent="瑞人 · 中文字幕";line.appendChild(label); }
      const caption=document.createElement("span");caption.textContent=part;line.appendChild(caption);box.appendChild(line);
    }
    box.scrollTop = box.scrollHeight;
  }

  function callSetStatus(text) {
    const el = $("callStatus");
    if (el) el.textContent = text;
  }

  function callBeep() {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 480;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
      setTimeout(() => ctx.close(), 400);
    } catch (e) {}
  }

  function setImageWithFallback(el, primary, fallback) {
    if (!el) return;
    el.onerror = () => {
      el.onerror = null;
      if (fallback && el.src !== fallback) el.src = fallback;
    };
    el.src = primary || fallback || "";
  }

  function characterAvatarUrl(character,useCustom){return (useCustom!==false&&state.profile.charAvatars?.mizuhito)||'../GamePrivate/portraits/mizuhito.png';}

  function characterAvatarFallback(character){return '../GamePrivate/portraits/mizuhito.png';}

  const incomingState = {
    active: false,
    character: "mizuhito",
    reason: "longing",
    opening: "",
    ring: null,
    timeout: null,
  };

  const INCOMING_LINES = {
    mizuhito: {
      jealousy: ["你在和谁说话？", "接一下。我现在想听你的声音。", "……刚才那句话，我要你亲口解释。"],
      longing: ["……突然想听你的声音。", "在忙吗？就一会儿。", "我有点想你。接一下。"],
    },
    
    
  };

  function incomingReasonText(reason, character) {
    if (reason === "jealousy") return "吃醋了，想亲口问你一句。";
    if (character === "zj") return "想你了，嘴硬但先打了过来。";
    if (character === "lc") return "想你了，安静地等你接。";
    return "想你了，想听你的声音。";
  }

  function stopIncomingRing() {
    clearInterval(incomingState.ring);
    clearTimeout(incomingState.timeout);
    incomingState.ring = null;
    incomingState.timeout = null;
    try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) {}
  }

  function hideIncomingCall() {
    stopIncomingRing();
    incomingState.active = false;
    const box = $("incomingCall");
    if (box) box.hidden = true;
  }

  function showIncomingCall(character, reason) {
    if (!CHARACTERS[character] || callState.active || incomingState.active) return;
    if (!state.profile.proactive || !state.profile.proactiveCalls) return;
    if (document.visibilityState !== "visible") return;
    const lines = (INCOMING_LINES[character] || INCOMING_LINES.load)[reason] || INCOMING_LINES.load.longing;
    incomingState.active = true;
    incomingState.character = character;
    incomingState.reason = reason;
    incomingState.opening = lines[Math.floor(Math.random() * lines.length)];
    $("incomingName").textContent = CHARACTERS[character].name;
    const incomingPrimary = characterAvatarUrl(character, false);
    const incomingFallback = characterAvatarFallback(character);
    setImageWithFallback($("incomingAvatar"), incomingPrimary, incomingFallback);
    setImageWithFallback($("incomingBg"), incomingPrimary, incomingFallback);
    $("incomingReason").textContent = incomingReasonText(reason, character);
    $("incomingCall").hidden = false;
    callBeep();
    incomingState.ring = setInterval(callBeep, 1900);
    try { if (navigator.vibrate) navigator.vibrate([500, 250, 500, 250, 500]); } catch (e) {}
    incomingState.timeout = setTimeout(() => {
      if (!incomingState.active) return;
      hideIncomingCall();
      toast("电话没有接通。");
    }, 35000);
  }

  async function acceptIncomingCall() {
    if (!incomingState.active) return;
    const character = incomingState.character;
    const opening = incomingState.opening;
    hideIncomingCall();
    openChat(character);
    await startCall({ character, opening });
  }

  function declineIncomingCall() {
    if (!incomingState.active) return;
    hideIncomingCall();
    toast("已挂断");
  }

  function maybeProactiveCall(reason, character) {
    if (!state.profile.proactiveCalls || !state.profile.apiKey) return false;
    if (callState.active || incomingState.active || state.busy) return false;
    const key = CHARACTERS[character] ? character : (state.meta.lastChar || "mizuhito");
    const now = Date.now();
    state.meta.lastCall = state.meta.lastCall || {};
    if (now - (state.meta.lastCall[key] || 0) < 45 * 60 * 1000) return false;
    if (reason === "longing") {
      const lastUser = state.meta.lastUser[key] || 0;
      if (!lastUser || now - lastUser < 30 * 60 * 1000) return false;
    }
    const chance = reason === "jealousy" ? 0.65 : 0.22;
    if (Math.random() > chance) return false;
    state.meta.lastCall[key] = now;
    saveJSON(META_KEY, state.meta);
    setTimeout(() => showIncomingCall(key, reason), reason === "jealousy" ? 2600 : 1200);
    return true;
  }

  async function callSpeak(character,text){if(!state.voiceOn)return;const restart=callState.active&&!!callState.recorder;if(restart){callState.recorder=null;await IOSCompanion.recordCancel().catch(()=>{});}try{await GameAudio.speak(text,{minimaxKey:state.profile.minimaxKey,modelKey:state.profile.apiKey,modelBase:state.profile.baseUrl,modelName:state.profile.model});}finally{if(restart&&callState.active&&!callState.processing)void callStartRecorder();}}

  async function callStopRecorder() {
    if(!callState.recorder||callState.processing)return;
    const run=callState.run;callState.recorder=null;callState.processing=true;
    callSetStatus("正在识别你的中文……");
    try {
      const text=await IOSCompanion.recordTranscribe();
      if(!callState.active||run!==callState.run||callState.muted)return;
      await callProcessVoice(text,run);
    }catch(error){
      if(callState.active&&run===callState.run){callState.resumeStatus="语音识别："+(error.message||"请再说一次");callSetStatus(callState.resumeStatus);}
    }finally{
      if(run===callState.run){callState.processing=false;callState.silenceAt=0;callState.speaking=false;callState.speechFrames=0;callState.recordStartedAt=0;if(callState.active&&!callState.muted)void callStartRecorder();}
    }
  }
  async function callStartRecorder() {
    if(!callState.active||callState.muted||callState.processing||callState.recorder||callState.starting)return;
    const run=callState.run;callState.starting=true;
    try {await IOSCompanion.recordStart();if(!callState.active||run!==callState.run||callState.muted){await IOSCompanion.recordCancel().catch(()=>{});return;}callState.recorder={state:'recording'};callState.recordStartedAt=Date.now();callState.speechStartedAt=0;callState.levelErrors=0;callState.speechFrames=0;$("callTalk").textContent="结束本句";callSetStatus(callState.resumeStatus||"我在听，说话后停顿会自动回复");}
    catch(error){if(run===callState.run)callSetStatus("麦克风："+error.message);}
    finally{if(run===callState.run)callState.starting=false;}
  }
  async function callProcessVoice(text,run) {
    if (!callState.active || run!==callState.run) return;
    let stage="回复服务",deadline=null;
    try {
      text=String(text||'').trim();
      if (!callState.active || run !== callState.run) return;
      if (!text) {
        callState.resumeStatus="没识别到语音，请再说一次或点“结束本句”";
        callSetStatus(callState.resumeStatus);
        return;
      }
      callAddLine(text, "user");
      callSetStatus("他在想怎么回你……");
      const character = callState.character;
      const history = state.chats[character] || (state.chats[character] = []);
      history.push({ role: "user", text, ts: Date.now() });
      saveChats();
      if (state.current === character) renderMessages();
      const controller=new AbortController();callState.turnAbort=controller;
      deadline=setTimeout(()=>controller.abort(),35000);
      const ai = await askAI(character,{signal:controller.signal});
      clearTimeout(deadline);deadline=null;callState.turnAbort=null;
      if (!callState.active || run !== callState.run) return;
      history.push({ role: "assistant", text: ai, ts: Date.now() });
      saveChats();
      if (state.current === character) renderMessages();
      const shown = segmentsOf(ai, character).filter((s) => !s.narrate)
        .map((s) => s.text).join("\n").trim() || "……";
      callAddLine(shown, "assistant");
      callSetStatus("他正在说……");
      stage="回复配音";
      await callSpeak(character, ai);
      if (!callState.active || run !== callState.run) return;
      callState.resumeStatus="";
      callSetStatus("我在听，说话后停顿会自动回复");
      maybeUpdateMemory(character);
    } catch (e) {
      if (callState.active && run === callState.run) {
        callState.resumeStatus=stage+"："+(e?.name==='AbortError'?"请求超时，请再试一次":e?.message||"请求失败");
        callSetStatus(callState.resumeStatus);
      }
    } finally {
      clearTimeout(deadline);if(run===callState.run)callState.turnAbort=null;
    }
  }

  async function callMonitorTick() {
    if (!callState.active || callState.processing || callState.muted || !callState.recorder || callState.measureBusy) return;
    callState.measureBusy=true;
    let level;
    try { level=Number(await IOSCompanion.recordLevel());callState.levelErrors=0; }
    catch (error) { callState.levelErrors++;if(callState.levelErrors===3)callSetStatus("自动检测暂不可用；说完点“结束本句”发送");return; }
    finally { callState.measureBusy=false; }
    const now = Date.now();
    // Peak-assisted native metering plus a quieter threshold handles soft speech on distant/quiet mics.
    if (level > -58) {
      callState.silenceAt = 0;
      callState.speechFrames += 1;
      if (!callState.speaking && callState.speechFrames >= 3) {
        callState.speaking = true;
        callState.speechStartedAt=now;
        callSetStatus("听到你说话了，停顿后会自动识别");
      }
    } else if (callState.speaking) {
      callState.speechFrames = 0;
      if (!callState.silenceAt) callState.silenceAt = now;
      const enoughSpeech=now-callState.speechStartedAt>280;
      const tooLong=now-callState.recordStartedAt>25000;
      if ((now-callState.silenceAt>750&&enoughSpeech)||tooLong) {
        callState.speaking = false;
        void callStopRecorder();
      }
    } else {
      callState.speechFrames = 0;
      if(callState.recordStartedAt&&now-callState.recordStartedAt>25000){void (async()=>{callState.recorder=null;await IOSCompanion.recordCancel().catch(()=>{});await callStartRecorder();})();}
    }
  }

  async function startCall(options) {
    const opts = options || {};
    const character = CHARACTERS[opts.character] ? opts.character : state.current;
    if (callState.active || state.busy) return;
    if (!state.profile.apiKey) {
      toast("打电话需要先在设置里填 DeepSeek Key。");
      openModal(true);
      return;
    }
    closeAttachMenu();
    listenSend("listen-pause");
    callState.active = true;
    callState.character = character;
    callState.run += 1;
    callState.processing = false;
    callState.muted = false;
    callState.speaking = false;
    callState.speechFrames = 0;
    callState.silenceAt = 0;
    callState.starting=false;callState.measureBusy=false;callState.resumeStatus="";
    callState.startedAt = Date.now();
    $("callOverlay").hidden = false;
    $("callName").textContent = CHARACTERS[character].name;
    const callPrimary = characterAvatarUrl(character, false);
    const callFallback = characterAvatarFallback(character);
    setImageWithFallback($("callAvatar"), callPrimary, callFallback);
    setImageWithFallback($("callBg"), callPrimary, callFallback);
    $("callTalk").textContent = "结束本句";
    $("callMute").classList.remove("off");
    $("callMute").textContent = "🎙";
    $("callSpeaker").classList.remove("off");
    $("callTranscript").innerHTML = "";
    $("callTimer").textContent = "00:00";
    $("callQuality").textContent = "正在连接";
    callSetStatus("正在接通……");
    callBeep();
    const authorizationRun=callState.run;
    try {
      await IOSCompanion.speechAuthorize();
      if(!callState.active||callState.run!==authorizationRun)return;
      callState.timer=setInterval(()=>{
        const sec=Math.floor((Date.now()-callState.startedAt)/1000);$("callTimer").textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
      },1000);
      $("callQuality").textContent="角色语音对话 · 自动断句";callSetStatus("正在打开麦克风……");
      await callStartRecorder();
      callState.monitor=setInterval(()=>void callMonitorTick(),180);
      if(opts.opening){callAddLine(opts.opening,'assistant');await callSpeak(character,opts.opening);}
    }catch(error){if(authorizationRun===callState.run){callSetStatus("通话授权："+error.message);toast(error.message);}}
  }

  function hangupCall() {
    callState.active = false;
    callState.run += 1;
    callState.turnAbort?.abort();callState.turnAbort=null;callState.starting=false;callState.recorder=null;
    IOSCompanion.recordCancel().catch(()=>{});
    clearInterval(callState.timer);
    clearInterval(callState.monitor);
    try { if (callState.stream) callState.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
    try { if (callState.ctx) callState.ctx.close(); } catch (e) {}
    try { speechSynthesis.cancel(); } catch (e) {}
    stopVoice();
    callState.stream = null;
    callState.ctx = null;
    callState.analyser = null;
    callState.data = null;
    callState.timer = null;
    callState.monitor = null;
    callState.processing = false;
    if ($("callOverlay")) $("callOverlay").hidden = true;
    toast("通话已结束");
  }

  function toggleCallMute() {
    if (!callState.active) return;
    callState.muted = !callState.muted;
    if (callState.stream) {
      callState.stream.getAudioTracks().forEach((t) => { t.enabled = !callState.muted; });
    }
    if (callState.muted) {
      callState.speaking = false;
      callState.recorder=null;callState.turnAbort?.abort();IOSCompanion.recordCancel().catch(()=>{});
    }else if(!callState.processing){
      void callStartRecorder();
    }
    $("callMute").classList.toggle("off", callState.muted);
    $("callMute").textContent = callState.muted ? "🔇" : "🎙";
    callSetStatus(callState.muted ? "已静音" : "我在听");
  }

  function openAttachMenu() {
    const menu = $("attachMenu");
    if (!menu) return;
    menu.hidden = !menu.hidden;
  }

  function closeAttachMenu() {
    const menu = $("attachMenu");
    if (menu) menu.hidden = true;
  }

  function handleAvatarFile(file, cb) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const data = canvas.toDataURL("image/jpeg", 0.82);
        if (cb) cb(data);
        else {
          state.pendingAvatar = data;
          $("avatarPreview").src = data;
          $("avatarPreview").hidden = false;
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  function bind() {
    window.addEventListener("emptybox-go-home", (event) => {
      const violations = Number(event && event.detail && event.detail.violations) || 0;
      closeModal();
      openChat("mizuhito");
      setTimeout(() => triggerLockReturn(violations), 450);
    });
    document.addEventListener("pointerdown", unlockAudio, { once: true });
    document.addEventListener("keydown", unlockAudio, { once: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        importBackgroundPending();
        syncBackgroundConfig();
        refreshLockStatus();
        checkSpecialDays();
        refreshUsageStatus();
        if (state.profile.usageAccess) refreshUsage();
      }
    });
    window.addEventListener("pagehide", () => { syncBackgroundConfig(); });
    $("replayVoice").addEventListener("click", () => {
      if (!state.lastVoiceUrl) return;
      primeAudio();
      playUrl(state.lastVoiceUrl, state.current).catch((e) => toast(e.message || "播放失败"));
    });
    $("backBtn").addEventListener("click", renderHome);
    $("lookBtn").addEventListener("click", () => {
      $("musicPanel").hidden = true;
      $("memoryPanel").hidden = true;
      renderLookPanel();
      $("lookPanel").hidden = !$("lookPanel").hidden;
    });
    $("closeLook").addEventListener("click", () => { $("lookPanel").hidden = true; });
    $("lookBody").addEventListener("click", (e) => {
      const el = e.target.closest(".chip");
      if (!el) return;
      if (el.dataset.outfit) setLook("outfit", el.dataset.outfit);
      if (el.dataset.bg) setLook("bg", el.dataset.bg);
      if (el.dataset.emotion) { setSprite(state.current,el.dataset.emotion);renderLookPanel(); }
    });
    if ($("lockOverlayPerm")) {
      $("lockOverlayPerm").addEventListener("click", () => {
        try { window.AndroidLock.openOverlaySettings(); } catch (e) {}
      });
      $("lockAccessPerm").addEventListener("click", () => {
        try { window.AndroidLock.openAccessibilitySettings(); } catch (e) {}
      });
    }
    if ($("testBg")) {
      $("testBg").addEventListener("click", async () => {
        try {
          const ln = window.Capacitor && window.Capacitor.Plugins &&
            window.Capacitor.Plugins.LocalNotifications;
          if (!ln) { toast("当前版本没有通知插件。"); return; }
          if (ln.requestPermissions) await ln.requestPermissions();
          const id = Math.floor(Date.now() / 1000) % 2000000000;
          await ln.schedule({
            notifications: [{
              id,
              title: "Load",
              body: "如果你看到这条通知，后台通知是正常的。",
              schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true },
              autoCancel: true,
            }],
          });
          toast("测试通知已安排，3 秒后出现。");
        } catch (e) {
          toast("测试通知失败：" + (e.message || "权限或系统限制"));
        }
      });
    }
    if ($("batteryPerm")) {
      $("batteryPerm").addEventListener("click", () => {
        try {
          if (window.AndroidLock && window.AndroidLock.openBatterySettings) {
            window.AndroidLock.openBatterySettings();
          }
        } catch (e) {}
      });
    }
    if ($("usagePerm")) {
      $("usagePerm").addEventListener("click", () => {
        try {
          if (window.AndroidLock && window.AndroidLock.openUsageSettings) {
            window.AndroidLock.openUsageSettings();
            setTimeout(() => { refreshUsageStatus(); refreshUsage(); }, 1200);
          }
        } catch (e) {}
      });
      $("usageTest").addEventListener("click", () => {
        refreshUsage();
        setTimeout(refreshUsageStatus, 300);
      });
      $("f-usage").addEventListener("change", () => {
        if ($("f-usage").checked) {
          refreshUsage();
        } else {
          state.usage = null;
          refreshUsageStatus();
        }
      });
    }
    $("listenEntry").addEventListener("click", openListenOverlay);
    setupMiniDrag();
    $("miniToggle").addEventListener("click", () => listenSend("listen-toggle"));
    $("miniOpen").addEventListener("click", openListenOverlay);
    $("miniStop").addEventListener("click", () => {
      state.listenDismissed = true;
      $("listenMini").hidden = true;
      listenSend("listen-pause");
    });
    window.addEventListener("message", (event) => {
      const data = event && event.data;
      if (!data || typeof data.type !== "string") return;
      if (data.type === "listen-state") applyListenState(data);
      if (data.type === "listen-close") closeListenOverlay();
      if (data.type === "listen-chat") handleListenChat(data);
    });
    window.addEventListener("beforeunload", () => {
      try { if (window.AndroidLock && window.AndroidLock.stopListen) window.AndroidLock.stopListen(); } catch (e) {}
    });
    $("settingsBtn").addEventListener("click", () => openModal(true));
    $("closeModal").addEventListener("click", closeModal);
    $("saveProfile").addEventListener("click", saveProfile);
    $("testKey").addEventListener("click", testConnection);
    $("testVoice").addEventListener("click", testVoice);
    $("voiceBtn").addEventListener("click", () => {
      primeAudio();

      state.voiceOn = !state.voiceOn;
      state.profile.voiceEnabled=state.voiceOn;saveJSON(PROFILE_KEY,state.profile);
      $("voiceBtn").textContent = state.voiceOn ? "🔊" : "🔇";
      if (!state.voiceOn) stopVoice();
      toast(state.voiceOn ? "配音已开启" : "配音已关闭");
    });
    $("send").addEventListener("click", send);
    const toggleSpriteMode = () => {
      state.profile = normalizeProfile(Object.assign({}, state.profile, {
        spriteFull: !state.profile.spriteFull,
      }));
      saveJSON(PROFILE_KEY, state.profile);
      applySpriteMode();
      toast(state.profile.spriteFull ? "立绘已全屏" : "已切回顶部小窗");
    };
    $("spriteMode").addEventListener("click", toggleSpriteMode);
    $("artExit").addEventListener("click", toggleSpriteMode);
    $("artLook").addEventListener("click", () => {
      $("musicPanel").hidden = true;
      renderLookPanel();
      $("lookPanel").hidden = false;
    });
    $("musicBtn").addEventListener("click", () => {
      $("musicPanel").hidden = false;
      $("lookPanel").hidden = true;
      $("memoryPanel").hidden = true;
      renderMusicPanel();
    });
    $("closeMusic").addEventListener("click", () => { $("musicPanel").hidden = true; });
    $("memoryBtn").addEventListener("click", openMemoryPanel);
    $("closeMemory").addEventListener("click", () => { $("memoryPanel").hidden = true; });
    $("saveMemory").addEventListener("click", saveMemoryPanel);
    $("clearMemory").addEventListener("click", () => {
      if (!confirm("清空 " + CHARACTERS[state.current].name + " 的长期记忆？")) return;
      delete state.memory[state.current];
      saveJSON(MEMORY_KEY, state.memory);
      $("memoryText").value = "";
      toast("长期记忆已清空");
    });
    $("bgmToggle").addEventListener("click", () => {
      const audio = $("bgm");
      if (!state.profile.bgm) {
        playBgm(BGM_TRACKS[0].id);
        return;
      }
      if (audio.paused) audio.play().catch(error => toast(error.message || "背景音乐播放失败，请重试")); else audio.pause();
      renderMusicPanel();
    });
    $("bgmVolume").addEventListener("input", (e) => {
      state.profile.bgmVolume = Math.max(0, Math.min(1, Number(e.target.value) || 0));
      $("bgm").volume = state.profile.bgmVolume;
      saveJSON(PROFILE_KEY, state.profile);
    });
    $("bgm").addEventListener("play", () => { if (!$("musicPanel").hidden) renderMusicPanel(); });
    $("bgm").addEventListener("pause", () => { if (!$("musicPanel").hidden) renderMusicPanel(); });
    $("bgm").addEventListener("native-error", event => {toast(String(event.detail || "背景音乐播放失败"));renderMusicPanel();});
    $("chatBgPick").addEventListener("click", () => $("chatBgInput").click());
    $("chatBgInput").addEventListener("change", (e) => {
      handleChatBgFile(e.target.files && e.target.files[0]);
      e.target.value = "";
    });
    $("chatBgClear").addEventListener("click", () => {
      state.profile.chatBg = "";
      saveJSON(PROFILE_KEY, state.profile);
      applyChatBg();
      toast("已恢复默认聊天背景");
    });
    $("imageBtn").addEventListener("click", (e) => { e.stopPropagation(); openAttachMenu(); });
    $("attachImage").addEventListener("click", () => {
      closeAttachMenu();
      $("imageInput").click();
    });
    $("attachCall").addEventListener("click", () => {
      closeAttachMenu();
      startCall();
    });
    document.addEventListener("click", (e) => {
      const menu = $("attachMenu");
      if (!menu || menu.hidden) return;
      if (!menu.contains(e.target) && e.target !== $("imageBtn")) menu.hidden = true;
    });
    $("incomingAccept").addEventListener("click", acceptIncomingCall);
    $("incomingDecline").addEventListener("click", declineIncomingCall);
    $("callTalk").addEventListener("click", () => {
      if (!callState.active || callState.processing) return;
      if (callState.muted) {
        callSetStatus("先取消静音。");
        return;
      }
      if (callState.recorder) {
        callState.speaking = false;
        callStopRecorder();
      } else {
        callSetStatus("正在重新打开麦克风……");
        callStartRecorder();
      }
    });
    $("callMute").addEventListener("click", toggleCallMute);
    $("callHangup").addEventListener("click", hangupCall);
    $("callSpeaker").addEventListener("click", () => {
      const btn = $("callSpeaker");
      const off = btn.classList.toggle("off");
      btn.textContent = off ? "🔈" : "🔊";
      IOSCompanion.request("audio.speaker",{enabled:!off}).then(()=>toast(off ? "已关闭免提" : "已打开免提")).catch(e=>toast(e.message));
    });
    $("imageInput").addEventListener("change", (e) => {
      handleChatImage(e.target.files && e.target.files[0]);
      e.target.value = "";
    });
    $("removeAttachment").addEventListener("click", () => {
      state.pendingImage = "";
      $("attachmentPreview").hidden = true;
      $("attachmentImage").src = "";
    });
    $("micBtn").addEventListener("click", toggleRecording);
    $("clearChat").addEventListener("click", clearChat);
    $("f-showkey").addEventListener("change", (e) => {
      $("f-key").type = e.target.checked ? "text" : "password";
    });
    $("f-avatar").addEventListener("change", (e) => {
      handleAvatarFile(e.target.files && e.target.files[0]);
      e.target.value = "";
    });
    $("clearAvatar").addEventListener("click", () => {
      state.pendingAvatar = "";
      $("avatarPreview").src = "";
      $("avatarPreview").hidden = true;
    });
    for (const key of ["mizuhito"]) {
      $("f-avatar-" + key).addEventListener("change", (e) => {
        handleAvatarFile(e.target.files && e.target.files[0], (data) => {
          state.pendingCharAvatars[key] = data;
          const img = $("avatar-" + key + "-preview");
          img.src = data;
          img.hidden = false;
        });
        e.target.value = "";
      });
    }
    document.querySelectorAll("[data-clear-char]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.clearChar;
        state.pendingCharAvatars[key] = "";
        const img = $("avatar-" + key + "-preview");
        img.src = "";
        img.hidden = true;
      });
    });
    $("input").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });
    $("input").addEventListener("input", () => {
      const el = $("input");
      el.style.height = "40px";
      el.style.height = Math.min(130, el.scrollHeight) + "px";
    });
    $("modal").addEventListener("click", (e) => {
      if (e.target === $("modal")) closeModal();
    });

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      state.installPrompt = e;
      $("installBtn").hidden = false;
    });
    $("installBtn").addEventListener("click", async () => {
      if (!state.installPrompt) return;
      state.installPrompt.prompt();
      await state.installPrompt.userChoice;
      state.installPrompt = null;
      $("installBtn").hidden = true;
    });
  }

  function boot() {
    // 朋友圈已从 2.2.0 陪伴界面移除，清理旧缓存但不触碰聊天、记忆和 CG。

    state.profile = normalizeProfile(loadJSON(PROFILE_KEY, null));

    const bgmAudio = $("bgm");
    if (bgmAudio) {
      bgmAudio.volume = state.profile.bgmVolume;
      const savedTrack = BGM_TRACKS.find((t) => t.id === state.profile.bgm);
      if (savedTrack) bgmAudio.src = "../GamePrivate/bgm/" + savedTrack.file;
    }
    state.voiceOn = Boolean(state.profile.voiceEnabled);
    state.chats = loadJSON(CHAT_KEY, {});
    state.meta = loadJSON(META_KEY, {});
    state.meta.lastUser = state.meta.lastUser || {};
    state.meta.lastProactive = state.meta.lastProactive || {};
    state.meta.lastJealousy = state.meta.lastJealousy || {};
    state.meta.jealousyCount = state.meta.jealousyCount || {};
    state.meta.lastChar = state.meta.lastChar || "mizuhito";
    state.look = loadJSON(LOOK_KEY, {});
    state.memory = loadJSON(MEMORY_KEY, {});
    preloadAllExpressions();
    bind();
    applyChatBg();
    applySpriteMode();
    syncLockConfig();
    refreshUsage();
    syncBackgroundConfig();
    importBackgroundPending();
    checkSpecialDays();
    scheduleSpecialNotifications(false);
    setTimeout(() => {
      syncBackgroundConfig();
      importBackgroundPending();
    }, 1600);
    renderHome();
    if (!state.profile.name && !window.__UNIFIED_COMPANION_HOST__) {
      openModal(false);
    }
    startProactiveLoop();
    // Idle motion disabled: sprites only move on an explicit model action.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  // ---------------- bottom tabs: date / moments ----------------
  const DATE_PLACES = window.MizuhitoGame.scenes.map(s=>({id:s.id,name:s.name,desc:'游戏原始场景',bg:'../GamePrivate/scenes/'+s.id+'.webp',choices:['陪他坐一会儿','和他聊画画'],open:'他抬眼看见你，轻轻点了点头。',fallback:['……你来了。','慢慢说，我听着。']}));
  const DATE_EVENTS = [
    "一只小猫从旁边蹭过来，绕着他的脚不肯走。",
    "突然下起小雨，他把外套撑在你头顶，拉着你躲到屋檐下。",
    "路边有人卖花，他停了一下，最后还是买了一支。",
    "远处传来街头艺人的歌声，他侧过头听了一会儿。",
  ];
  const dateState = { character: "mizuhito", place: null, lines: [], busy: false, choices: [] };
  const DATE_CHOICE_POOL = {
    street: ["去买两杯奶茶", "陪他抓娃娃", "走进旁边的小店", "在街角停下来拍照", "问他要不要吃点东西", "牵住他的袖子"],
    park: ["在长椅上坐下", "陪他看晚霞", "沿着小路慢慢走", "问他今天累不累", "靠在他肩上", "捡一片落叶给他"],
    art: ["安静看他画", "给他递颜料", "问他画的是谁", "坐到画架旁边", "帮他洗画笔", "说想看他速写"],
    band: ["坐在旁边听", "替他调音", "问他这首写给谁", "跟着节奏轻轻点头", "给他递一瓶水", "让他再弹一遍"],
    library: ["坐到他旁边", "小声问他看什么", "把书推到他面前", "在桌下碰碰他的手", "陪他安静看一页", "写纸条问他累不累"],
  };

  function dateName(id) { return (CHARACTERS[id] || CHARACTERS.mizuhito).name; }

  function datePlaceList() {
    return DATE_PLACES.filter((p) => !p.exclusive || p.exclusive === dateState.character);
  }

  function dateRenderChars() {
    const box = $("dateChars");
    if (!box) return;
    box.innerHTML = "";
    for (const id of ["mizuhito"]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "date-char" + (id === dateState.character ? " active" : "");
      const img = document.createElement("img");
      img.alt = ""; img.src = "../GamePrivate/sprites/kimono/normal.webp";
      const strong = document.createElement("strong");
      strong.textContent = CHARACTERS[id].name;
      const small = document.createElement("small");
      small.textContent = CHARACTERS[id].sub || "";
      b.appendChild(img); b.appendChild(strong); b.appendChild(small);
      b.onclick = () => {
        dateState.character = id;
        dateRenderChars();
        dateRenderPlaces();
      };
      box.appendChild(b);
    }
  }

  function dateRenderPlaces() {
    const wrap = $("datePlaceWrap"), box = $("datePlaces");
    if (!wrap || !box) return;
    wrap.hidden = false;
    box.innerHTML = "";
    for (const place of datePlaceList()) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "date-place";
      const title = document.createElement("b"); title.textContent = place.name;
      const desc = document.createElement("small"); desc.textContent = place.desc;
      const tag = document.createElement("em"); tag.textContent = place.exclusive ? "专属" : "可去";
      b.appendChild(title); b.appendChild(desc); b.appendChild(tag);
      b.onclick = () => dateStart(place);
      box.appendChild(b);
    }
  }

  function dateRenderLines() {
    const box = $("dateLines");
    if (!box) return;
    box.innerHTML = "";
    for (const line of dateState.lines) {
      const el = document.createElement("div");
      el.className = "date-line " + (line.role === "user" ? "user" :
        (line.role === "action" ? "action" : (line.role === "narrate" ? "narrate" : "")));
      el.textContent = line.text;
      box.appendChild(el);
    }
    box.scrollTop = box.scrollHeight;
  }

  function dateFallbackChoices() {
    const id = dateState.place ? dateState.place.id : "street";
    const pool = (DATE_CHOICE_POOL[id] || DATE_CHOICE_POOL.street).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 5);
  }

  function dateRenderChoices() {
    const box = $("dateChoices");
    if (!box || !dateState.place) return;
    box.innerHTML = "";
    const list = (dateState.choices && dateState.choices.length) ? dateState.choices : dateFallbackChoices();
    for (const choice of list) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = choice;
      b.onclick = () => dateSend(choice, true);
      box.appendChild(b);
    }
  }

  async function dateGenerateChoices() {
    if (!state.profile.apiKey || !dateState.place) {
      dateState.choices = dateFallbackChoices();
      dateRenderChoices();
      return;
    }
    const ch = CHARACTERS[dateState.character];
    const recent = dateState.lines.slice(-6).map((l) => l.text).join("\n");
    const prompt = "你在写《Empty Box: 空盒子》的约会互动。角色：" + ch.name + "；地点：" + dateState.place.name +
      "；场景：" + dateState.place.desc + "。\n最近的对话：\n" + recent +
      "\n请只输出 4 个玩家此刻可以做的动作（不是玩家台词），必须符合这个角色和地点，短句，每个 6-16 个字，" +
      "不要写“说：”或引号，不要编号、不要解释、不要重复。每行一个。";
    try {
      const res = await fetch(endpoint(state.profile.baseUrl), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + state.profile.apiKey },
        body: JSON.stringify({
          model: state.profile.model,
          messages: [
            { role: "system", content: "你只输出短选项，每行一个，不编号。" + timeContext() + (window.PersonaLibrary?.prompt(dateState.character) || "") },
            { role: "user", content: prompt },
          ],
          temperature: 0.9,
          max_tokens: 160,
        }),
      });
      if (!res.ok) throw new Error("http");
      const data = await res.json();
      const raw = data && data.choices && data.choices[0] && data.choices[0].message
        ? String(data.choices[0].message.content || "") : "";
      const list = raw.split(/\n+/).map((s) => s.replace(/^[\s\-*•\d.、)）]+/, "").trim())
        .filter((s) => s.length >= 3 && s.length <= 24).slice(0, 5);
      if (list.length >= 4) {
        dateState.choices = list;
        dateRenderChoices();
      }
    } catch (e) {
      dateState.choices = dateFallbackChoices();
      dateRenderChoices();
    }
  }

  async function dateGenerateEvent() {
    if (!state.profile.apiKey || !dateState.place) return "";
    const ch = CHARACTERS[dateState.character];
    const prompt = "《Empty Box: 空盒子》约会小事件。角色：" + ch.name + "；地点：" + dateState.place.name +
      "；场景：" + dateState.place.desc + "。\n最近对话：\n" +
      dateState.lines.slice(-6).map((l) => l.text).join("\n") +
      "\n写一个自然发生的小随机事件，1 句话，20-45 字，要符合这个角色、地点和当前气氛；" +
      "不要固定套路，不要替玩家行动，不要写选项，只写事件本身。";
    try {
      const res = await fetch(endpoint(state.profile.baseUrl), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + state.profile.apiKey },
        body: JSON.stringify({
          model: state.profile.model,
          messages: [{ role: "system", content: timeContext() + (window.PersonaLibrary?.prompt(dateState.character) || "") }, { role: "user", content: prompt }],
          temperature: 0.95,
          max_tokens: 100,
        }),
      });
      if (!res.ok) return "";
      const data = await res.json();
      return String(data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content || "" : "").replace(/^["“]|["”]$/g, "").trim().slice(0, 120);
    } catch (e) { return ""; }
  }

  function dateSetMood(text){$('dateSprite').src='../GamePrivate/sprites/'+getLook('mizuhito').outfit+'/normal.webp';}

  async function dateSpeak(text){if(state.voiceOn)await GameAudio.speak(text,{minimaxKey:state.profile.minimaxKey,modelKey:state.profile.apiKey,modelBase:state.profile.baseUrl,modelName:state.profile.model});}

  function datePush(role, text) {
    const value = String(text || "").trim();
    if (!value) return;
    dateState.lines.push({ role, text: value });
    dateRenderLines();
  }

  function dateStart(place) {
    stopVoice();
    dateState.place = place;
    dateState.lines = [];
    dateState.busy = false;
    dateState.choices = dateFallbackChoices();
    $("dateGate").hidden = true;
    $("dateRoom").hidden = false;
    $("dateWho").textContent = dateName(dateState.character);
    $("dateWhere").textContent = " · " + place.name;
    $("dateBg").src = place.bg;
    $("dateBg").onerror = () => { $("dateBg").style.display = "none"; };
    $("dateSprite").src = "../GamePrivate/sprites/kimono/normal.webp";
    datePush("narrate", place.open);
    dateRenderChoices();
    $("dateInput").value = "";
    dateGenerateChoices();
    if (state.profile.apiKey) {
      dateGenerateEvent().then((event) => {
        if (event && dateState.place === place) datePush("narrate", event);
      });
    } else if (Math.random() < 0.55) {
      datePush("narrate", DATE_EVENTS[Math.floor(Math.random() * DATE_EVENTS.length)]);
    }
  }

  function dateFallback() {
    const pool = (dateState.place && dateState.place.fallback) || ["……嗯。", "我在听。"];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  async function dateAI(userText) {
    if (!state.profile.apiKey || !dateState.place) return "";
    const ch = CHARACTERS[dateState.character];
    const system = "你是《Empty Box: 空盒子》里的" + ch.name + "。" + (window.PersonaLibrary?.resolve(dateState.character,ch.persona) || ch.persona || "") +
      "\n【现在】你正在和玩家约会，地点是" + dateState.place.name + "：" + dateState.place.desc +
      "。\n【约会规则】这是约会剧情，不是普通聊天；要有地点感、动作和氛围。" +
      "只写" + ch.name + "说的话和少量动作/旁白，不要替玩家行动或说话。" +
      "每次 1-3 句，短一点，留出互动空间。可以有吃醋、靠近、试探，但不要露骨性描写，不要威胁现实伤害。" +
      "如果玩家做出选择，顺着选择发展，不要否定玩家的选择。" + timeContext();
    const messages = [{ role: "system", content: system }];
    for (const line of dateState.lines.slice(-14)) {
      if (line.role === "user") messages.push({ role: "user", content: line.text });
      else if (line.role === "action") messages.push({ role: "user", content: "（玩家做了：" + line.text + "）" });
      else if (line.role === "him") messages.push({ role: "assistant", content: line.text });
    }
    const res = await fetch(endpoint(state.profile.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + state.profile.apiKey },
      body: JSON.stringify({ model: state.profile.model, messages, temperature: 0.95, max_tokens: 220 }),
    });
    if (!res.ok) return "";
    const data = await res.json();
    const raw = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || "").trim() : "";
    if (!raw) return "";
    try {
      return segmentsOf(raw, dateState.character).filter((s) => !s.narrate).map((s) => s.text).join("\n").trim() || raw;
    } catch (e) { return raw; }
  }

  async function dateSend(text, isAction) {
    const value = String(text || "").trim();
    if (!value || dateState.busy || !dateState.place) return;
    dateState.busy = true;
    datePush(isAction ? "action" : "user", value);
    $("dateInput").value = "";
    let reply = "";
    try { reply = await dateAI(isAction ? "（玩家做了：" + value + "）" : value); } catch (e) { reply = ""; }
    if (!reply) { reply = dateFallback();toast(state.profile.apiKey ? "AI 未连接成功，使用本地剧情" : "本地剧情回复"); }
    datePush("him", reply);
    dateSetMood(reply);
    dateState.busy = false;
    dateSpeak(reply);
    dateState.choices = dateFallbackChoices();
    dateRenderChoices();
    dateGenerateChoices();
    if (state.profile.apiKey) {
      if (dateState.lines.length > 3 && Math.random() < 0.3) {
        dateGenerateEvent().then((event) => {
          if (event && dateState.place) datePush("narrate", event);
        });
      }
    } else if (dateState.lines.length > 4 && Math.random() < 0.18) {
      datePush("narrate", DATE_EVENTS[Math.floor(Math.random() * DATE_EVENTS.length)]);
    }
  }

  function cleanMomentText(text) { return String(text||'').replace(/\[\s*(emotion|action|narrate|scene|outfit|think|inner|expression)\s*:[^\]]*\]/gi,'').replace(/\s{2,}/g,' ').trim(); }

  function setTabActive(tab) {
    document.querySelectorAll("#tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  }

  function showTab(tab) {
    if (tab !== "date") {
      stopVoice();
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    }
    document.body.classList.add("has-tabbar");
    $("tabbar").hidden = false;
    $("screen-home").hidden = tab !== "home";
    $("screen-date").hidden = tab !== "date";
    $("screen-chat").hidden = true;
    $("backBtn").hidden = true;
    setTabActive(tab);
    if (tab === "home") renderHome();
    if (tab === "date") { dateRenderChars(); dateRenderPlaces(); }
    window.scrollTo(0, 0);
  }

  async function bootTabs() {
    $("tabbar").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-tab]");
      if (!b) return;
      if (b.dataset.tab === "settings") { setTabActive("settings"); openModal(true); return; }
      showTab(b.dataset.tab);
    });
    $("dateBack").addEventListener("click", () => {
      stopVoice();
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
      $("dateRoom").hidden = true;
      $("dateGate").hidden = false;
      dateState.place = null;
    });
    $("dateSend").addEventListener("click", () => dateSend($("dateInput").value));
    $("dateInput").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); dateSend($("dateInput").value); } });
    showTab("home");
  }

  document.addEventListener('persona-library-changed', () => { syncBackgroundConfig(); });
  window.CompanionFeatures={state,showTab,openChat,saveProfile,dateStart,dateSend,startCall,hangupCall,
    splitReply:text=>segmentsOf(text,'mizuhito').filter(s=>!s.narrate).map(s=>s.text),addCallCaption:callAddLine,
    resume:()=>importBackgroundPending(),snapshot:()=>({state,dateState}),
    testConnection,askAI,ttsFetch,transcribeVoice,renderHome,stopVoice,playUrl,translateLines};
  boot();
  setTimeout(async()=>{
    await bootTabs();
    const route=location.hash.slice(1)||'home';
    if(route==='date')showTab(route);
    else if(route==='listen')openListenOverlay();
    else if(route==='sleep')location.href='sleep.html';
    else if(route.startsWith('chat-')&&CHARACTERS[route.slice(5)])openChat(route.slice(5));
    document.querySelectorAll('#lockSection,#usageRow,#usagePerm,#usageTest,#usageStatus,#batteryPerm').forEach(n=>{n.hidden=true;n.setAttribute('inert','');});
    const background=$('f-background')?.closest('label');if(background)background.lastChild.textContent=' 后台消息（iOS 系统调度，不保证固定间隔）';
    $('f-key')?.removeAttribute('required');
    window.__companionRouteReady=true;document.documentElement.classList.add('route-ready');document.body.classList.add('route-ready');
  },0);
})();
