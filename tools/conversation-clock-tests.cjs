const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..'),web=path.join(root,'EmptyBox/Resources/Web');
const out=path.join(root,'analysis/fixes222/clock-build15');fs.mkdirSync(out,{recursive:true});
const cases=[];
async function test(name,fn){const detail=await fn();cases.push({name,status:'PASS',detail});console.log('PASS',name);}
const server=http.createServer((req,res)=>{const p=path.resolve(web,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(web+path.sep)){res.writeHead(403).end();return;}fs.readFile(p,(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':p.endsWith('.js')?'application/javascript':p.endsWith('.html')?'text/html;charset=utf-8':'application/octet-stream'});res.end(data);});});
function check(body,date='2026-12-04',time='11:05',period='上午',offset='UTC+08:00'){
 const system=body.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 assert.equal((system.match(/【唯一当前时间基准｜设备本地时间】/g)||[]).length,1,'Exactly one current clock per request');
 for(const part of [date,time,period,offset,'聊天历史','所有角色'])assert.ok(system.includes(part),part+' missing from '+system);
 return system.match(/【唯一当前时间基准｜设备本地时间】[^。]+。/)[0];
}
async function run(name,engine,base){
 const browser=await engine.launch({headless:true,...(name==='chromium'&&process.platform==='win32'?{channel:'msedge'}:{})});
 try{
 const context=await browser.newContext({viewport:{width:414,height:896},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai'});
 await context.addInitScript(()=>{
  const key='emptybox.daily.v3';if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({settings:{key:'clock-fixture',base:'https://clock.fixture.invalid/v1',model:'clock-fixture',proactive:false,homeVideos:false,voiceEnabled:false,profile:{onboarded:true,names:{load:'测试',zuo:'测试',lin:'测试'},prefs:[]},companionProfile:{voiceEnabled:false,proactive:false,proactiveCalls:false,sleepReminder:false,jealousy:false}},chats:{load:[],zuo:[],lin:[]},memories:{},day:{index:4,key:'2026-12-04',night:{}}}));
  window.__UNIFIED_COMPANION_HOST__=location.pathname.includes('/Companion/');window.__requests=[];window.__calls=[];
  window.webkit={messageHandlers:{emptybox:{postMessage(m){
   __calls.push(m);let value=true;
   if(m.action==='http'||m.action==='http.request'){
    const body=JSON.parse(m.action==='http'?m.args.body:decodeURIComponent(escape(atob(m.args.bodyBase64))));
    __requests.push(body);const system=String(body.messages?.[0]?.content||'');
    const content=system.includes('聊天群里')?'【Load】这是群聊夹具。\n【左见】这是另一条夹具。\n【林创】第三条夹具。':'[emotion:normal]这是协议夹具回复。';
    const text=JSON.stringify({choices:[{message:{content}}]});value=m.action==='http'?{status:200,text}:{status:200,headers:{'content-type':'application/json'},bodyBase64:btoa(unescape(encodeURIComponent(text)))};
   }
   if(m.action==='companion.pending')value=[];if(m.action==='notifications.status')value=false;
   setTimeout(()=>window.__iosReply?.({id:m.id,value,error:null}),1);
  }}}};
 });
 await context.addInitScript({path:path.join(root,'EmptyBox/Resources/ios-bridge.js')});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-12-04T03:05:00Z'));
 await page.goto(base+'/Companion/index.html#chat-load');await page.waitForFunction(()=>window.__companionRouteReady);
 await test(name+':three-characters-small-and-full-chat-send-fresh-morning-payload',async()=>{
  const contexts=[];
  for(const cid of ['load','zj','lc']){
   await page.evaluate(id=>{CompanionFeatures.openChat(id);CompanionFeatures.state.chats[id]=[{role:'assistant',text:'晚上九点了。',ts:Date.now()-86400000}];window.__requests=[];},cid);
   await page.fill('#input','现在是几点？');await page.press('#input','Enter');
   await page.waitForFunction(()=>!CompanionFeatures.state.busy&&__requests.length>0);
   let body=await page.evaluate(()=>__requests[0]);contexts.push(check(body));
   assert.ok(body.messages.some(m=>m.role==='assistant'&&m.content.includes('晚上九点')),'Preserve history rather than delete stored chats');
   for(const full of [false,true]){
    body=await page.evaluate(async enabled=>{CompanionFeatures.state.profile.spriteFull=enabled;window.__requests=[];await CompanionFeatures.askAI(CompanionFeatures.state.current);return __requests[0];},full);
    contexts.push(check(body));
   }
  }
  assert.equal(new Set(contexts).size,1);return {requests:contexts.length,clock:contexts[0],scope:'Actual UI sends with model protocol fixtures; model obedience not claimed'};
 });
 await test(name+':group-request-has-the-same-clock',async()=>{
  await page.evaluate(()=>{__requests=[];CompanionFeatures.openGroup();});await page.fill('#groupInput','现在几点？');await page.press('#groupInput','Enter');await page.waitForFunction(()=>__requests.length>0&&!document.getElementById('groupSend').disabled);return check(await page.evaluate(()=>__requests[0]));
 });
 await test(name+':three-date-replies-choices-and-events-use-the-current-clock',async()=>{
  const counts=[];await page.evaluate(()=>CompanionFeatures.showTab('date'));
  for(let i=0;i<3;i++){await page.evaluate(()=>window.__requests=[]);await page.evaluate(index=>document.querySelectorAll('#dateChars .date-char')[index].click(),i);await page.evaluate(()=>document.querySelector('#datePlaces .date-place').click());await page.waitForFunction(()=>__requests.length>=2);await page.evaluate(()=>CompanionFeatures.dateSend('现在几点？'));const bodies=await page.evaluate(()=>__requests);assert.ok(bodies.length>=4);for(const body of bodies)check(body);counts.push(bodies.length);await page.evaluate(()=>document.getElementById('dateBack').click());}
  return counts;
 });
 await test(name+':request-refreshes-at-afternoon-and-midnight-without-reload',async()=>{
  const clocks=[];for(const row of [
   ['2026-12-04T05:02:00Z','2026-12-04','13:02','下午'],
   ['2026-12-04T15:59:00Z','2026-12-04','23:59','深夜'],
   ['2026-12-04T16:00:00Z','2026-12-05','00:00','凌晨']
  ]){await page.clock.setFixedTime(new Date(row[0]));const body=await page.evaluate(async()=>{__requests=[];await CompanionFeatures.askAI('load');return __requests[0];});clocks.push(check(body,row[1],row[2],row[3]));}return clocks;
 });
 await page.clock.setFixedTime(new Date('2026-12-04T03:05:00Z'));
 await test(name+':story-three-characters-and-handoff-share-clock-without-stale-goodnight',async()=>{
  await page.goto(base+'/index.html');await page.waitForFunction(()=>window.UnifiedUI);
  const rows=await page.evaluate(async()=>{const out=[];for(const cid of ['load','zuo','lin']){Store.state.day.night[cid]=Store.state.day.key;__requests=[];await AI.chat(CHARACTERS[cid],'现在几点？');out.push({cid,body:__requests[0],handoff:AI.handoffPrompt(CHARACTERS[cid],'现在几点？')});}return out;});
  for(const row of rows){check(row.body);assert.ok(row.handoff.includes('11:05'));assert.ok(!row.body.messages[0].content.includes('现在她/他很困'));}return rows.map(r=>r.cid);
 });
 await test(name+':no-uncaught-errors',async()=>assert.deepEqual(errors,[]));await context.close();
 await test(name+':device-time-zones-offsets-day-boundary-and-dst',async()=>{
  const rows=[
   ['Asia/Shanghai','2026-12-04T03:05:00Z','2026-12-04','11:05','上午','UTC+08:00'],
   ['Asia/Tokyo','2026-12-04T03:05:00Z','2026-12-04','12:05','中午','UTC+09:00'],
   ['Asia/Kolkata','2026-12-04T18:35:00Z','2026-12-05','00:05','凌晨','UTC+05:30'],
   ['America/New_York','2026-11-01T05:30:00Z','2026-11-01','01:30','凌晨','UTC-04:00'],
   ['America/New_York','2026-11-01T06:30:00Z','2026-11-01','01:30','凌晨','UTC-05:00'],
   ['UTC','2026-12-04T15:05:00Z','2026-12-04','15:05','下午','UTC+00:00']
  ];
  for(const row of rows){const c=await browser.newContext({timezoneId:row[0]});const p=await c.newPage();await p.clock.setFixedTime(new Date(row[1]));await p.addScriptTag({path:path.join(web,'js/conversation-clock.js')});const s=await p.evaluate(()=>ConversationClock.snapshot());assert.equal(s.date,row[2]);assert.equal(s.time,row[3]);assert.equal(s.period,row[4]);assert.equal(s.offset,row[5]);await p.evaluate(()=>{Intl.DateTimeFormat=()=>{throw new Error('fixture unavailable zone name')};});const fallback=await p.evaluate(()=>ConversationClock.context());assert.ok(fallback.includes(row[3])&&fallback.includes(row[5]));await c.close();}return rows;
 });
 }finally{await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const base='http://127.0.0.1:'+server.address().port;if(process.env.TEST_ENGINE!=='chromium')await run('webkit',webkit,base);if(process.env.TEST_ENGINE!=='webkit')await run('chromium',chromium,base);}catch(e){console.error(e);cases.push({name:'suite-error',status:'FAIL',error:e.stack});process.exitCode=1;}finally{fs.writeFileSync(path.join(out,process.env.TEST_ENGINE?'results-'+process.env.TEST_ENGINE+'.json':'results.json'),JSON.stringify({executedAt:new Date().toISOString(),cases,modelResponses:'EXPLICIT FIXTURES; actual outgoing payloads checked',physicalIPhone:'NOT EXECUTED'},null,2));server.close();}})();
