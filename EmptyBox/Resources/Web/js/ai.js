/* AI 自由对话：OpenAI 兼容接口 + 角色提示词 + 长期记忆 + 表情解析 */
const AI = (() => {
  const EMOTIONS = ['neutral', 'smile', 'happy', 'shy', 'sad', 'angry', 'worried', 'surprised', 'thinking', 'loving'];

  function playerCard(c){return '对方称呼：'+(Store.profile().names?.mizuhito||'你')+'。对方喜好：'+JSON.stringify(Store.settings().companionProfile?.favorites||{})+'。不要编造对方经历。';}

  function longTerm(c) {
    const mems = Store.memories(c.id);
    if (!mems.length) return '';
    return '\n【你记得的关于她的事（长期记忆，来自你们以前的聊天）】\n' +
      mems.slice(-24).map(m => '- ' + m.t).join('\n');
  }

  function timeBlock(c) {
    const now = window.ConversationClock.snapshot();
    const late = now.hour >= 23 || now.hour < 6;
    const night = Store.state.day.key === now.date && Store.nightDone(c.id);
    let s = window.ConversationClock.context(now) + `（相伴第 ${Store.dayIndex()} 天。）`;
    if (night && late) {
      s += '你们今天已经道过晚安了。现在她/他很困，回复要短、困倦，不要再重复说晚安。';
    } else if (late) {
      s += '已经很晚了，但不要主动说「晚安」「早点睡」「该睡了」——只有她先说要睡，你才可以回应。';
    } else {
      s += '现在是白天或尚未到深夜。不要把以前的晚安状态当成现在很困；不要说「晚安」「明天见」「该睡了」「去休息吧」这类收尾的话。';
    }
    return s;
  }

  let usageCache = { at: 0, text: '' };
  function usageBlock() {
    try {
      if (!Store.settings().shareUsage) return '';
      if (!window.NativeUsage || !window.NativeUsage.usageToday) return '';
      if (Date.now() - usageCache.at < 5 * 60 * 1000) return usageCache.text;
      const d = JSON.parse(window.NativeUsage.usageToday() || '{}');
      if (!d || !d.granted || !d.apps || !d.apps.length) {
        usageCache = { at: Date.now(), text: '' };
        return '';
      }
      const top = d.apps.slice(0, 5).map(a => a.name + ' ' + Math.round(a.min) + ' 分钟').join('、');
      usageCache = {
        at: Date.now(),
        text: `\n【她今天的手机使用（真实数据）】总共约 ${Math.round(d.total)} 分钟；${top}。你可以在合适的时候自然提起，关心为主，不要像查岗。`
      };
      return usageCache.text;
    } catch (e) {
      return '';
    }
  }

  function locationBlock(c) {
    try {
      if (!window.World) return '';
      const pl = World.currentPlace(c.id);
      let s = '\n【你现在的位置】' + pl.name + '。';
      if (window.__afterglow) {
        s += '\n【昨晚】你们很亲近（只写到拥抱/亲吻那一层）。今天你先开了口，语气要温柔、带一点私密感，不要露骨。';
      }
      if (window.__aftermath) {
        s += '\\n【刚才】你刚打断了她和别人的场景，她回头来找你。语气要克制但带酸，不要提系统。';
      }
      if (window.__missContext) {
        s += '\n【刚才】' + window.__missContext + '（已经解释过了，别整段重复，自然带过就行。）';
      }
      return s;
    } catch (e) {
      return '';
    }
  }

  function interventionBlock(){return '';}

  function prefsBlock(){return '';}

  function routeBlock(){return '';}

  function moodBlock(){return '';}

  function othersBlock(){return '';}

  function bigrams(str) {
    const t = String(str || '').replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
    const out = [];
    for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
    return out;
  }

  /* 从「他在游戏里说过的全部台词」里，捞出和当前话题最相关的几句 */
  function recall(c, text) {
    try {
      const corpus = (window.CORPUS && window.CORPUS[c.id]) || [];
      if (!corpus.length) return '';
      const q = new Set(bigrams(text));
      if (!q.size) return '';
      const scored = [];
      for (let i = 0; i < corpus.length; i++) {
        const line = corpus[i];
        let sc = 0;
        const lb = bigrams(line);
        for (let j = 0; j < lb.length; j++) if (q.has(lb[j])) sc++;
        if (sc > 0) scored.push([sc, line]);
      }
      if (!scored.length) return '';
      scored.sort((a, b) => b[0] - a[0]);
      const top = scored.slice(0, 6).map(x => '「' + x[1] + '」').join('\n');
      return '\n【你曾经说过的话（游戏原话，供你回忆事实与语气；可以自然呼应，不要照抄）】\n' + top;
    } catch (e) {
      return '';
    }
  }

  function systemPrompt(c,userText){return [window.PersonaLibrary?.prompt('mizuhito')||c.identity,timeBlock(c),locationBlock(c),longTerm(c),'【原作资料，非当前共同经历】'+(c.memories||[]).join('\n'),playerCard(c),'只根据当前瑞人对话整理记忆；旧聊天封存区、人设、剧情结局不是用户事实。回复1–3句，第一行使用 <emotion>smile</emotion> 等情绪标签，可用 normal、smile、happy、shy、sad、angry、worried、serious，根据真实情绪选择。'].join('\n');}

  function ownHistory(c, limit) {
    limit = limit || 18;
    return Store.chat(c.id)
      .filter(m => m.text && !m.local)
      .filter(m => m.role === 'user' || !m.who || m.who === c.name)
      .slice(-limit);
  }

  function historyMessages(id, limit = 18) {
    return Store.chat(id)
      .filter(m => m.text && !m.local)
      .slice(-limit)
      .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
  }

  function buildMessages(c, userText) {
    return [{ role: 'system', content: systemPrompt(c, userText) }, ...ownHistory(c, 18).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }))];
  }

  function endpoint() {
    const s = Store.settings();
    return window.ModelAPI.url(s.base);
  }

  function configured() {
    const s = Store.settings();
    return !!(s.key && s.key.trim() && s.base && s.base.trim());
  }

  function friendlyError(status, text) {
    if (status === 401) return 'Key 无效（复制不全，或已在平台上被删除/重置）';
    if (status === 402) return '余额不足，请到 platform.deepseek.com 充值';
    if (status === 429) return '请求太频繁，稍等一下再试';
    if (status >= 500) return '服务器繁忙（' + status + '），稍后再试';
    return 'HTTP ' + status + ': ' + String(text || '').slice(0, 80);
  }

  async function postJSON(url, headers, body) {
    // Android 原生桥：绕过 WebView 的跨域限制
    if (window.NativeHttp && typeof window.NativeHttp.post === 'function') {
      const raw = await window.NativeHttp.post(url, JSON.stringify(headers), JSON.stringify(body));
      let data;
      try { data = JSON.parse(raw); } catch (e) { throw new Error('返回格式异常'); }
      if (!data || data.error) {
        const msg = data && data.error && (data.error.message || data.error);
        const mstr = typeof msg === 'string' ? msg : JSON.stringify(msg);
        if (/Authentication Fails|invalid|Unauthorized|401/i.test(mstr)) throw new Error(friendlyError(401, mstr));
        if (/insufficient|balance|402/i.test(mstr)) throw new Error(friendlyError(402, mstr));
        throw new Error(mstr);
      }
      return data;
    }
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    if (!res.ok) {
      throw new Error(friendlyError(res.status, (data && data.error && (data.error.message || data.error)) || text));
    }
    return data;
  }

  async function complete(messages, opts) {
    const s = Store.settings();
    if (!configured()) throw new Error('NO_KEY');
    const body = Object.assign({
      model: (s.model || 'deepseek-flash').trim(),
      messages,
      temperature: 0.95,
      max_tokens: 320,
      presence_penalty: 0.35,
      frequency_penalty: 0.25,
      stream: false
    }, opts || {});
    // DeepSeek 关闭思考模式：更快、更省，避免推理占满 token 导致空回复
    if (/deepseek\.com/.test(endpoint())) {
      body.thinking = { type: 'disabled' };
    }
    const data = await postJSON(endpoint(), {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + s.key.trim()
    }, body);

    const content = data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content : '';
    if (!content) throw new Error('EMPTY');
    return content;
  }

  async function chat(c, userText) {
    const messages = buildMessages(c, userText);
    if (userText) messages.push({ role: 'user', content: userText });
    let r = parse(await complete(messages));
    // 空回复兜底：加大 token 再试一次
    for (let i = 0; i < 2 && (!r || !r.text); i++) {
      const retry = parse(await complete(messages, { max_tokens: 700, temperature: 0.8 }));
      if (retry && retry.text) { r = retry; break; }
    }
    return r || { text: '', emotion: 'neutral' };
  }

  /* 长期记忆：每聊几轮，把值得记住的事抽出来存到本地 */
  async function extractMemories(c) {
    const s = Store.settings();
    if (!configured() || !s.autoMemory) return 0;
    const recent = ownHistory(c, 12);
    if (recent.length < 6) return 0;
    const transcript = recent.map(m => (m.role === 'user' ? (c.callUser + '：') : (c.name + '：')) + m.text).join('\n');
    const known = Store.memories(c.id).slice(-20).map(m => m.t).join('；');

    const sys = [
      '你是长期记忆整理器。从对话里提取「关于对方（用户）」的、以后还用得上的稳定信息：喜好、经历、约定、称呼、重要日子、在意的事、情绪触发点。',
      '不要提取一次性的闲聊、天气、语气词。每条不超过 24 个字，最多 2 条。',
      '不要把角色人设、设定、虚构身份或角色的喜好写成关于用户的事实。用户明确纠正记忆时以纠正为准。',
      '只输出 JSON 数组，例如 ["她喜欢下雨天","她下周三有考试"]；没有新信息就输出 []。'
    ].join('\n');
    const usr = (known ? ('已知记忆：' + known + '\n\n') : '') + '对话：\n' + transcript;

    try {
      const content = await complete([
        { role: 'system', content: sys },
        { role: 'user', content: usr }
      ], { temperature: 0.2, max_tokens: 120, presence_penalty: 0, frequency_penalty: 0 });

      let txt = String(content).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      const a = txt.indexOf('['), b = txt.lastIndexOf(']');
      if (a < 0 || b < a) return 0;
      const arr = JSON.parse(txt.slice(a, b + 1));
      if (!Array.isArray(arr)) return 0;
      return Store.addMemories(c.id, arr.filter(x => typeof x === 'string'));
    } catch (e) {
      return 0;
    }
  }

  function normalizeEmotion(raw) {
    const e = String(raw || '').trim();
    if (EMOTIONS.indexOf(e) >= 0) return e;
    const low = e.toLowerCase();
    if (!e) return '';
    const rules = [
      [/smile|smiling|grin/, 'smile'],
      [/shy|blush|embarrass/, 'shy'],
      [/sad|cry|tear|down/, 'sad'],
      [/angry|mad|furious|annoy/, 'angry'],
      [/worry|concern|anxious|care/, 'worried'],
      [/love|gentle|tender|affection|warm/, 'loving'],
      [/surprise|shock|startle/, 'surprised'],
      [/think|ponder|consider/, 'thinking'],
      [/happy|glad|joy|cheer/, 'happy'],
      [/neutral|calm|plain|quiet/, 'neutral'],
      [/害羞|脸红/, 'shy'],
      [/温柔|心动|喜欢/, 'loving'],
      [/难过|悲伤/, 'sad'],
      [/生气|愤怒/, 'angry'],
      [/担心|担忧/, 'worried'],
      [/惊讶|吃惊/, 'surprised']
    ];
    for (const [re, v] of rules) if (re.test(e)) return v;
    return '';
  }

  function parse(content) {
    let text = String(content).trim();
    let emotion = null;
    let cg = false;
    if (/<cg[\s\S]*?<\/cg>/i.test(text) || /<cg\s*\/>/i.test(text)) {
      cg = true;
      text = text.replace(/<cg[^>]*>[\s\S]*?<\/cg>/ig, '').replace(/<cg\s*\/>/ig, '').trim();
    }
    const m = text.match(/^<emotion>\s*([a-z_]+)\s*<\/emotion>\s*/i);
    if (m) {
      emotion = m[1].toLowerCase();
      text = text.slice(m[0].length).trim();
    } else {
      const m2 = text.match(/^\[([a-z_]+)\]\s*/i);
      if (m2) { emotion = m2[1].toLowerCase(); text = text.slice(m2[0].length).trim(); }
    }
    const ALIAS = {
      温柔: 'loving', 爱: 'loving', 亲昵: 'loving', 害羞: 'shy', 羞: 'shy',
      笑: 'smile', 微笑: 'smile', 开心: 'happy', 高兴: 'happy',
      难过: 'sad', 悲伤: 'sad', 哭: 'sad', 生气: 'angry', 怒: 'angry',
      惊讶: 'surprised', 吃惊: 'surprised', 思考: 'thinking', 沉默: 'neutral',
      平静: 'neutral', 担心: 'worried', 忧虑: 'worried'
    };
    if (emotion && ALIAS[emotion]) emotion = ALIAS[emotion];
    emotion = emotion || window.DialogueTags?.emotion(text);
    text = window.DialogueTags ? DialogueTags.clean(text) : text;
    if (emotion) { const n = normalizeEmotion(emotion); if (n) emotion = n; }
    if (!emotion || EMOTIONS.indexOf(emotion) < 0) emotion = guessEmotion(text);
    return { text, emotion, cg };
  }

  function guessEmotion(text) {
    const t = text;
    if (/(喜欢|爱你|想你|想念|舍不得|属于我)/.test(t)) return 'loving';
    if (/(对不起|难过|抱歉|别走|不要走|害怕|怕你)/.test(t)) return 'sad';
    if (/(生气|讨厌|不许|胡闹|可恶)/.test(t)) return 'angry';
    if (/(担心|没事吧|小心|怎么了)/.test(t)) return 'worried';
    if (/(哈|笑|有趣|好玩|！)/.test(t)) return 'smile';
    if (/(嗯|好|知道了|我在)/.test(t)) return 'neutral';
    return 'smile';
  }

  async function test() {
    const c = await complete([
      { role: 'user', content: '只回复两个字：在的' }
    ], { max_tokens: 8, temperature: 0 });
    return c.trim();
  }

  /* DeepSeek 接力：把完整提示词拼好，交给手机上的 DeepSeek */
  function handoffPrompt(c,userText){return systemPrompt(c,userText);}

  return { chat, test, configured, systemPrompt, handoffPrompt, extractMemories, complete, EMOTIONS, parse };
})();
