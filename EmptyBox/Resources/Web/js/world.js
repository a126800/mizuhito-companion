/* 世界状态：他们有自己的日程，不一定在原地等你。
   规则：任意时段，三个人里至少有一个「在家」。 */
const World = (() => {
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function slotOf(h) {
    if (h >= 5 && h < 11) return 0;
    if (h >= 11 && h < 17) return 1;
    if (h >= 17 && h < 22) return 2;
    return 3;
  }

  function rawSchedule(cid) {
    const c = window.CHARACTERS[cid];
    if (!c || !c.places || !c.places.length) return ['home', 'home', 'home', 'home'];
    const r = rng(hash(dateKey() + '|' + cid + '|v3'));
    const total = c.places.reduce((a, p) => a + (p.weight || 1), 0);
    const out = [];
    for (let i = 0; i < 4; i++) {
      let x = r() * total;
      let pick = c.places[c.places.length - 1];
      for (const p of c.places) {
        x -= (p.weight || 1);
        if (x <= 0) { pick = p; break; }
      }
      out.push(pick.id);
    }
    return out;
  }

  let cache = { key: '', table: null };

  function table() {
    const k = dateKey();
    if (cache.key === k && cache.table) return cache.table;
    const ids = Object.keys(window.CHARACTERS);
    const t = {};
    ids.forEach(id => { t[id] = rawSchedule(id); });

    cache = { key: k, table: t };
    return t;
  }

  function schedule(cid) {
    return (table()[cid] || ['home', 'home', 'home', 'home']).slice();
  }

  function place(cid, id) {
    const c = window.CHARACTERS[cid];
    return (c.places || []).find(p => p.id === id) || (c.places || [])[0];
  }

  function currentPlace(cid) {
    const s = schedule(cid);
    const id = s[slotOf(new Date().getHours())] || 'home';
    return place(cid, id);
  }

  function placesOf(cid) {
    const c = window.CHARACTERS[cid];
    return c.places || [];
  }

  return { schedule, currentPlace, place, placesOf, dateKey, slotOf };
})();
