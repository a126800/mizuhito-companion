/* Old conversations remain opaque and exportable, never relabeled as Mizuhito. */
(()=>{'use strict';const KEY='emptybox.daily.v3',VERSION='mizuhito-v1';
function migrate(root){if(root?.personaNamespace===VERSION)return root;
const original=JSON.parse(JSON.stringify(root||{})),old=root?.settings||{};
const settings={base:old.base,key:old.key,model:old.model,minimaxKey:old.minimaxKey||old.companionProfile?.minimaxKey||'',minimaxRegion:'cn',appearance:old.appearance,textScale:old.textScale,proactive:old.proactive,autoMemory:old.autoMemory,voiceEnabled:false,voiceMode:'off',storyVoiceMode:'off',homeVideos:false,shareUsage:false,handoff:false,profile:{onboarded:false,names:{},prefs:[],route:'野宫瑞人 · 陪伴'},companionProfile:{avatar:old.companionProfile?.avatar||'',birthday:old.companionProfile?.birthday||'',charAvatars:{},proactiveCalls:false}};
return {personaNamespace:VERSION,settings,chats:{mizuhito:[]},memories:{mizuhito:[]},companion:{},notes:{},visits:{},customCG:{mizuhito:[]},intimacy:{},afterglow:{},intimacyLog:[],misses:[],day:{key:'',index:1,night:{}},createdAt:Date.now(),legacyArchive:{version:1,archivedAt:Date.now(),reason:'原聊天完整封存，仅随存档导出，不参与瑞人提示词、记忆和主动消息',data:original}};}
window.MizuhitoMigration={migrate,version:VERSION};const previous=localStorage.getItem(KEY);if(previous){const old=JSON.parse(previous),next=migrate(old);if(next!==old)localStorage.setItem(KEY,JSON.stringify(next));}
})();
