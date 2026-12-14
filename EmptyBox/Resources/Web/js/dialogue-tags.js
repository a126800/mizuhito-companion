/* Direction tags are not dialogue. Original saves and user text stay untouched. */
window.DialogueTags=Object.freeze({
  clean(value){return String(value??'').replace(/\[(?:emotion|action)\s*[:：]\s*[^\]\r\n]*\]/gi,'').replace(/<(emotion|action)\b[^>]*>[\s\S]*?<\/\1>/gi,'').trim();},
  emotion(value){const match=String(value??'').match(/\[emotion\s*[:：]\s*([^\]\r\n]+)\]/i);return match?match[1].trim().toLowerCase():'';}
});
