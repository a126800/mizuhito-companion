/* Read the device clock for each request; never persist a prompt's current time. */
(function (root) {
  'use strict';
  function snapshot() {
    const now = new Date();
    const hour = now.getHours();
    const pad = value => String(value).padStart(2, '0');
    const minutes = -now.getTimezoneOffset();
    const offset = 'UTC' + (minutes >= 0 ? '+' : '-') +
      pad(Math.floor(Math.abs(minutes) / 60)) + ':' + pad(Math.abs(minutes) % 60);
    let zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) {}
    return {
      date: now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()),
      time: pad(hour) + ':' + pad(now.getMinutes()),
      weekday: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()],
      period: hour < 6 ? '凌晨' : hour < 12 ? '上午' : hour < 13 ? '中午' : hour < 18 ? '下午' : hour < 23 ? '晚上' : '深夜',
      hour, zone, offset
    };
  }
  function context(value) {
    const s = value || snapshot();
    return '\n【唯一当前时间基准｜设备本地时间】' + s.date + ' ' + s.weekday + ' ' + s.time +
      '（24小时制，' + s.period + '；' + (s.zone ? s.zone + '，' : '') + s.offset + '）。' +
      '这是本次请求时手机提供的真实日期和时间，适用于所有角色。当前几点、今天日期和上午/中午/下午/晚上的判断都必须以此为准；' +
      '聊天历史、长期记忆、角色设定、剧情中的时间和以前报错的时间都不是现在，不得据此另猜时刻或假设角色有不同时区。' +
      '用户问现在几点时直接按此时间回答；未问时不必主动报时。叙述过去或明确的虚构场景时可保留场景时间，但不得把它说成手机当前时间。';
  }
  root.ConversationClock = Object.freeze({ snapshot, context });
})(window);
