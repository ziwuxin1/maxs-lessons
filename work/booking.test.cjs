'use strict';
// Exercise the bundled workspace through its UI with a fixed clock and isolated GM storage.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
const teacher='模拟教师甲',other='模拟教师乙';
const boundary=Date.parse('2026-07-01T04:00:00Z'); // 07/01 12:00 Beijing, 06/30 21:00 Los Angeles.
const events=[
  {key:'early',name:'跨月预约',start:Date.parse('2026-07-01T05:20Z')},
  {key:'late',name:'次日预约',start:Date.parse('2026-07-01T07:05Z')}
].map(e=>({...e,title:'一对一 '+e.name,minutes:60,source:'file'}));
const history=[{teacher,name:'模拟学生',course:'项目二',start:Date.parse('2026-07-01T03:35Z'),minutes:60,progress:'70%',content:'场景构图',homework:'优化构图'}];
const initial=JSON.stringify({events,drafts:[],history,prefs:{}});
const key=name=>'krecord-v1:'+encodeURIComponent(name)+':workspace';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function open(t,{storage=new Map(),name=teacher,now=boundary,phoneFetch}={}){
  const dom=new JSDOM('<body><div id="app"><div class="topbar"><span class="who">'+name+'</span></div></div></body>',{
    url:'https://example.invalid/#/my',pretendToBeVisual:true,runScripts:'outside-only'
  });
  const w=dom.window,doc=w.document,unexpected=[];
  t.after(()=>{w.close();assert.deepEqual(unexpected,[])});
  if(!storage.has(key(teacher)))storage.set(key(teacher),initial);
  w.Date.now=()=>now;
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.GM_getValue=(k,f)=>storage.has(k)?storage.get(k):f;
  w.GM_setValue=(k,v)=>storage.set(k,v);
  w.GM_registerMenuCommand=()=>{};
  w.fetch=w.GM_xmlhttpRequest=()=>{unexpected.push('联网');throw Error('测试禁止联网')};
  if(phoneFetch)w.fetch=phoneFetch;
  doc.addEventListener('submit',e=>{e.preventDefault();unexpected.push('提交')});
  w.addEventListener('error',e=>unexpected.push(e.message));
  // jsdom clicks cannot be trusted events. Patch only the in-memory test copy.
  w.eval(source.replace('watch();setInterval(watch,1800)', 'window.timer=watch;window.setMocks=hooks=>{readAll=hooks.read;frame=hooks.frame;Portal.fill=hooks.fill;Portal.submit=hooks.submit};watch()').replace(/!\w+\.isTrusted\b/g,'false'));
  const root=doc.querySelector('#maxs-workbench-v1').shadowRoot;
  const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  function click(s){
    const el=$(s);assert.ok(el&&!el.disabled,'应可点击 '+s);el.click();
  }
  const tab=k=>click('.rail [data-do="tab"][data-v="'+k+'"]');
  const active=()=>$('.roof [data-zone][aria-pressed="true"]')?.dataset.zone;
  const zone=z=>{click('.roof [data-zone="'+z+'"]');assert.equal(active(),z)};
  const state=()=>JSON.parse(storage.get(key(teacher)));
  return {doc,w,$,all,tab,click,active,zone,state,storage};
}

const bookingColor=(app,id)=>{
 const el=app.$('[data-do="event"][data-v="'+id+'"]');
 assert.ok(el,'预约应可见 '+id);
 const hue=el.style.getPropertyValue('--student-hue');
 assert.match(hue,/^\d+(\.\d+)?$/,'应使用学生颜色 '+id);
 return hue
};
const colorLesson=(key,name,date,extra={})=>({key,name,title:'课题',source:'manual',course:'单项目',
  start:Date.parse('2026-'+date+':00+08:00'),minutes:60,...extra});
test('手动课表按全月份首次预约分色，月历、列表与登记状态保持一致',t=>{
 const events=[
   colorLesson('c','同学丙','07-07T11:00'),
   colorLesson('a2','同学甲','07-13T10:00',{series:'repeat',course:'项目二'}),
   colorLesson('a3','同学甲','08-03T10:00',{cancelled:true}),
   colorLesson('b','同学乙','07-07T10:00'),
   colorLesson('a','同学甲','07-06T10:00',{series:'repeat'}),
   colorLesson('external','其他同学','07-01T10:00',{source:'file'})
 ];
 const source={events,history:[events[4]],drafts:[{eventKey:'a2',status:'draft',name:'同学甲'}],prefs:{}};
 const storage=new Map([[key(teacher),JSON.stringify(source)]]);
 const app=open(t,{storage,now:Date.parse('2026-08-01T03:00Z')});
 const before=app.state();app.tab('calendar');
 assert.equal(bookingColor(app,'a3'),'55');
 assert.ok(app.$('.teacherBooking.skipped'));
 app.click('[data-do=prev]');
 assert.deepEqual(['a','b','c','a2'].map(k=>bookingColor(app,k)),['55','145','295','55']);
 assert.match(app.$('.teacherBooking.sent').textContent,/已登记/);
 assert.match(app.$('.teacherBooking.held').textContent,/有草稿/);
 assert.ok(!app.$('.keyDots'));
 app.click('[data-do=agenda-mode][data-v=list]');
 assert.deepEqual(['a','b','c','a2'].map(k=>bookingColor(app,k)),['55','145','295','55']);
 assert.equal(app.$('.agendaItem.sent .agendaState').textContent,'已登记');
 app.click('.agendaSwitch [data-v=imports]');app.click('[data-do=prev]');
 assert.equal(app.$('[data-v=external]').style.getPropertyValue('--student-hue'),'');
 assert.deepEqual(app.state(),before)
});
test('课表分色不因新生插入、跨月改期、重载或账号切换而重排',t=>{
 const data={events:[colorLesson('a','同学甲','07-06T10:00'),colorLesson('b','同学乙','07-07T10:00')],history:[],drafts:[],prefs:{}};
 const storage=new Map([[key(teacher),JSON.stringify(data)]]);
 const a=open(t,{storage});a.tab('calendar');
 const first=bookingColor(a,'a'),second=bookingColor(a,'b');
 data.events[0].start+=35*86400000;data.events.unshift(colorLesson('c','同学丙','07-01T10:00'));
 storage.set(key(teacher),JSON.stringify(data));
 const b=open(t,{storage});b.tab('calendar');
 assert.equal(bookingColor(b,'b'),second);
 assert.equal(new Set([first,second,bookingColor(b,'c')]).size,3);
 b.click('[data-do=next]');assert.equal(bookingColor(b,'a'),first);
 storage.set(key(other),JSON.stringify(data));
 const c=open(t,{storage,name:other});c.tab('calendar');
 assert.equal(bookingColor(c,'c'),first)
});
test('同名不同学号分色，学生换班和姓名别名共用原色，超过基础色盘也不重复',t=>{
 const events=[
   colorLesson('a','同学甲','07-01T10:00',{student:'同学甲 · DEMO-01 · A班'}),
   colorLesson('a2','同学甲','07-02T10:00',{student:'同学甲 · DEMO-01 · B班'}),
   colorLesson('b','同学甲','07-03T10:00',{student:'同学甲 · DEMO-02 · B班'}),
   colorLesson('alias','甲同学','07-04T10:00'),
   ...Array.from({length:30},(_,i)=>colorLesson('extra'+i,'测试'+i,'07-05T10:00'))
 ];
 const storage=new Map([[key(teacher),JSON.stringify({events,history:[],drafts:[],prefs:{}})],
   [key(teacher).replace('workspace','enrollments'),JSON.stringify([{name:'甲同学',aliasOf:'同学甲'}])]]);
 const app=open(t,{storage});app.tab('calendar');
 assert.equal(bookingColor(app,'a'),bookingColor(app,'a2'));
 assert.equal(bookingColor(app,'a'),bookingColor(app,'alias'));
 assert.notEqual(bookingColor(app,'a'),bookingColor(app,'b'));
 assert.equal(new Set(events.map(e=>bookingColor(app,e.key))).size,32);
 assert.doesNotMatch(app.$('.agendaPanel').innerHTML,/DEMO-/)
});
function schedule(t,options={}){
 const env=open(t,options),{$,click,tab,state}=env;
 const hit=k=>click('[data-do="'+k+'"]');
 tab('calendar');hit('add-booking');
 $('#book-name').value='模拟学生';$('#book-course').value='项目二';
 click('[data-day="2"] [data-plan="edit"]');$('#weekday-rows [data-time]').value='990';$('#weekday-rows [data-time]').dispatchEvent(new env.w.Event('change',{bubbles:true}));$('#book-weeks').value='3';$('#book-note').value='私密内容';
 hit('save-booking');
 const rows=()=>state().events.filter(e=>e.source==='manual');
 assert.equal(rows().length,3,$('#toast').textContent);
 assert.equal(state().drafts.length,1);
 assert.equal(state().drafts[0].progress,'70%');assert.equal(state().drafts[0].course,'项目二');
 hit('close');
 function audit(time){
   tab('draft');hit('approval-open');
   assert.ok($('#approval-checked'),$('#toast').textContent);
   if(time){$('#approval-mode').value='time';$('#approval-at').value=time}
   $('#approval-checked').checked=true;hit('approval-confirm')
 }
 return {...env,hit,audit,rows}
}
test('老师固定课、预填、审核与单节改期撤销审核，取消未来并可恢复',t=>{
 const {hit,audit,state,rows,click,$,tab}=schedule(t);
 audit();assert.equal(state().drafts[0].approved.due,rows()[0].start+3600000);
 tab('calendar');click('.teacherBooking');hit('change-booking');
 $('#zone-input').value='2026-07-01T17:00';hit('save-booking');
 assert.equal(rows()[0].start,Date.parse('2026-07-01T09:00Z'));assert.equal(rows()[1].start,Date.parse('2026-07-08T08:30Z'));
 assert.equal(state().drafts[0].approved,undefined);assert.ok(state().drafts[0].issue);
 $('#book-scope').value='future';hit('cancel-booking');assert.ok(rows().every(r=>r.cancelled));hit('restore-booking');assert.equal(rows().filter(r=>!r.cancelled).length,1)
});
test('冲突回滚，指定审核时间，编辑后取消授权',async t=>{
 const {hit,state,audit,$,rows,click}=schedule(t);
 click('.teacherBooking');hit('change-booking');$('#book-scope').value='future';
 $('#zone-input').value='2026-07-01T13:30';hit('save-booking');await wait(5);
 assert.match($('#toast').textContent,/冲突/);assert.equal(rows()[0].start,Date.parse('2026-07-01T08:30Z'));
 hit('close');audit('2026-07-01T18:30');assert.equal(state().drafts[0].approved.due,Date.parse('2026-07-01T10:30Z'));
 hit('edit');hit('save-draft');assert.equal(state().drafts[0].approved,undefined)
});
const phoneBase='https://zejnnlgdqrfzwesfewwb.supabase.co/functions/v1/lesson-feed/';
const phoneKey=(name,field='phone')=>key(name).replace('workspace',field);
function bindPhone(storage,name=teacher){
 storage.set(phoneKey(name),JSON.stringify({teacher:name,write:(name===teacher?'a':'b').repeat(64),read:phoneBase+'mock.ics'}))
}
function phoneService(mode='private'){
 const modes=[],published=[];
 async function phoneFetch(url,opt){
   const token=opt.headers['x-lesson-key'];
   if(url===phoneBase+'mode'){
     modes.push({method:opt.method,token,body:opt.body});
     return {ok:true,text:async()=>typeof mode==='function'?mode(token):mode}
   }
   assert.equal(url,phoneBase+'publish');
   published.push({token,...JSON.parse(opt.body)});
   return {ok:true,text:async()=>'ok'}
 }
 return {modes,published,phoneFetch}
}
const flush=()=>new Promise(setImmediate);
test('手机订阅首次查询默认匿名，只含手动课时段及版本，取消后移除',async t=>{
 const {rows,w,storage,click,hit}=schedule(t);
 const {published:requests,modes,phoneFetch}=phoneService();
 bindPhone(storage);w.fetch=phoneFetch;
 click('.teacherBooking');hit('cancel-booking');await wait(10);
 assert.deepEqual(modes,[{method:'POST',token:'a'.repeat(64),body:undefined}]);
 assert.equal(requests[0].names,false);
 assert.equal(requests[0].items.length,2);
 assert.deepEqual(Object.keys(requests[0].items[0]).sort(),['id','minutes','seq','start','updated']);
 assert.doesNotMatch(JSON.stringify(requests),/模拟|私密|项目|预约/);
 hit('restore-booking');await wait(10);assert.equal(requests[1].items.length,3);
 assert.equal(requests[1].items[0].id,rows()[0].key.slice(7));assert.equal(modes.length,1)
});
test('手机订阅升级沿用服务器具名授权，已有回执也按原版本刷新，只发有效手动课姓名',async t=>{
 const {storage,state,rows}=schedule(t);
 const data=state(),first=rows()[0];
 Object.assign(data.events.find(e=>e.key===first.key),{name:'  模拟   甲 · S12345 · 班级',student:'模拟甲 · S12345 · 班级'});
 data.events.push({...first,key:'manual:skipped',name:'跳过',skipped:true},{...first,key:'manual:gone',missing:true},
   {...first,key:'google:private',source:'google',name:'外部'});
 storage.set(key(teacher),JSON.stringify(data));storage.set(phoneKey(teacher,'phoneAck'),data.phoneRevision);
 bindPhone(storage);
 const {published,modes,phoneFetch}=phoneService('named');
 const a=open(t,{storage,phoneFetch});await flush();
 assert.equal(a.state().phoneNames,true);
 assert.equal(published[0].revision,data.phoneRevision);
 assert.equal(a.state().phoneRevision,data.phoneRevision);
 assert.equal(published[0].names,true);
 assert.deepEqual(published[0].items.map(e=>e.name),['模拟 甲','模拟学生','模拟学生']);
 assert.deepEqual(Object.keys(published[0].items[0]).sort(),['id','minutes','name','seq','start','updated']);
 assert.doesNotMatch(JSON.stringify(published),/S12345|班级|私密内容|项目二|外部/);
 const b=open(t,{storage,phoneFetch});await flush();
 b.tab('calendar');b.click('[data-do="phone-open"]');
 assert.equal(b.$('[data-do=phone-names]').getAttribute('aria-checked'),'true');
 assert.equal(modes.length,1);assert.equal(published.length,1)
});
test('旧版标签页改期后只同步了时间，新版仍按原版本补发姓名',async t=>{
 const {storage,state}=schedule(t);
 bindPhone(storage);
 const {published,phoneFetch}=phoneService('named');
 open(t,{storage,phoneFetch});await flush();
 const changed=state();
 changed.events[0].start+=60000;
 changed.phoneRevision++;
 storage.set(key(teacher),JSON.stringify(changed));
 storage.set(phoneKey(teacher,'phoneAck'),changed.phoneRevision);
 open(t,{storage,phoneFetch});await flush();
 assert.equal(published.length,2);
 assert.equal(published[1].revision,changed.phoneRevision);
 assert.equal(published[1].items[0].name,'模拟学生')
});
test('手机订阅初始化时空设备与旧备份保留原始版本，避免覆盖云端新课表',async t=>{
 for(const revision of [undefined,boundary-86400000]){
   const storage=new Map([[key(teacher),JSON.stringify({...JSON.parse(initial),phoneRevision:revision})]]);
   bindPhone(storage);
   const {published,phoneFetch}=phoneService('named');
   const a=open(t,{storage,phoneFetch});await flush();
   assert.equal(a.state().phoneNames,true);
   assert.equal(a.state().phoneRevision,revision);
   assert.equal(published.length,1);assert.equal(published[0].revision,revision??1000000000001);
   assert.deepEqual(published[0].items,[])
 }
});
test('手机订阅开关立即更新已有预约，关闭清除姓名，另一标签重同步不再带姓名，也不改定时审核',async t=>{
 const {storage,audit,state}=schedule(t);audit();const original=state();
 bindPhone(storage);
 const {published,phoneFetch}=phoneService();
 const a=open(t,{storage,phoneFetch});await flush();
 a.tab('calendar');a.click('[data-do=phone-open]');
 assert.match(a.$('#pop').textContent,/彩色圆点和姓名/);
 assert.match(a.$('#pop').textContent,/持有.*链接/);
 a.click('[data-do=phone-names]');await flush();
 assert.equal(published[1].names,true);assert.equal(published[1].items[0].name,'模拟学生');
 const b=open(t,{storage,phoneFetch});await flush();b.tab('calendar');b.click('[data-do=phone-open]');
 a.click('[data-do=phone-names]');await flush();
 assert.ok(published[2].revision>published[1].revision&&published[1].revision>published[0].revision);
 b.click('[data-do=phone-sync]');await flush();
 assert.equal(published.length,4);
 for(const p of published.slice(2)){assert.equal(p.names,false);assert.ok(p.items.every(e=>!('name' in e)))}
 assert.equal(b.$('[data-do=phone-names]').getAttribute('aria-checked'),'false');
 assert.deepEqual(state().events,original.events);assert.deepEqual(state().drafts,original.drafts)
});
test('手机订阅模式查询失败时不发布或覆盖，手动重试成功后同步',async t=>{
 const {storage}=schedule(t);bindPhone(storage);
 let mode='bad';
 const {published,phoneFetch}=phoneService(()=>mode);
 const a=open(t,{storage,phoneFetch});await flush();
 assert.equal(a.state().phoneNames,undefined);assert.equal(published.length,0);
 a.tab('calendar');a.click('[data-do=phone-open]');
 assert.ok(a.$('[data-do=phone-names]').disabled);
 mode='named';a.click('[data-do=phone-sync]');await flush();
 assert.equal(published.length,1);assert.equal(published[0].names,true);
 assert.equal(a.$('[data-do=phone-names]').getAttribute('aria-checked'),'true')
});
test('手机订阅切换教师时，迟到的模式查询不会写入其他账号',async t=>{
 const {storage}=schedule(t);bindPhone(storage);bindPhone(storage,other);
 storage.set(key(other),initial);
 let release;const pending=new Promise(resolve=>{release=resolve});
 const {published,phoneFetch}=phoneService(token=>token.startsWith('a')?pending:'private');
 const a=open(t,{storage,phoneFetch});await flush();
 a.doc.querySelector('.who').textContent=other;a.w.timer();
 release('named');await flush();a.w.timer();await flush();
 assert.equal(a.state().phoneNames,undefined);
 assert.equal(JSON.parse(storage.get(key(other))).phoneNames,false);
 assert.deepEqual(published.map(p=>[p.token,p.names,p.items.length]),[['b'.repeat(64),false,0]])
});
test('定时到点只触发一次，未下课不提交，经过模拟回执转已提交',async t=>{
 const {audit,state,w,rows,$}=schedule(t);
 let submissions=0;
 Object.defineProperty(w.navigator,'locks',{value:{request:async(k,opts,fn)=>fn(true)}});
 w.setMocks({frame:async()=>({}),read:async()=>[],fill:async d=>d,submit:async(d,doc,sig,check)=>{check();submissions++;return {record:{...d}}}});
 audit();w.Date.now=()=>rows()[0].start+3500000;w.timer();await wait(25);assert.equal(submissions,0);
 w.Date.now=()=>rows()[0].start+3600000;w.timer();await wait(50);assert.equal(submissions,1,$('#toast').textContent+$('#pop').textContent);
 assert.equal(state().drafts[0].status,'done');assert.equal($('#pop').hidden,true);
 w.Date.now=()=>rows()[0].start+3700000;w.timer();await wait(10);assert.equal(submissions,1)
});

// Exercise the actual review, task dialog and batch code without a portal connection.
async function submitDrafts(t,count,outcome='success'){
 const drafts=Array.from({length:count},(_,i)=>({...history[0],id:String(i),name:'模拟同学'+i,
   status:'draft',updated:1,start:boundary-(i+2)*3600000}));
 const storage=new Map([[key(teacher),JSON.stringify({events:[],history:[],drafts,prefs:{}})]]);
 const env=open(t,{storage}),{w,tab,click,$}=env;
 Object.defineProperty(w.navigator,'locks',{value:{request:async(k,opts,fn)=>fn(true)}});
 w.setMocks({frame:async()=>({}),read:async()=>[],fill:async d=>{
   if(outcome==='skip'&&d.id==='0')throw Error('课程已锁定');
   return d
 },submit:async(d,doc,signal,check)=>{
   check();
   if(outcome==='unknown')throw Error('没有回执');
   return {record:{...d}}
 }});
 t.mock.timers.enable({apis:['setTimeout']});
 tab('draft');
 click('[data-do="select-ready"]');click('[data-do="batch"]');click('[data-do="commit"]');
 await new Promise(setImmediate);
 assert.ok($('#jobend [data-do="close"]'),$('#pop').textContent);
 return env
}
for(const count of [1,2])test('提交 '+count+' 条全部成功后短暂显示结果，自动关闭并恢复工作台',async t=>{
 const {$,state}=await submitDrafts(t,count);
 assert.deepEqual(state().drafts.map(d=>d.status),Array(count).fill('done'));
 t.mock.timers.tick(1000);
 assert.equal($('#pop').hidden,false);
 t.mock.timers.tick(1000);
 assert.equal($('#pop').hidden,true);
 assert.equal($('#app').inert,false);
 assert.equal($('#pop').childElementCount,0)
});
for(const [reason,statuses] of [['skip',['draft','done']],['unknown',['draft','unknown']]]){
 test('保留有跳过或待查证记录的结果弹窗 '+reason,async t=>{
   const {$,state}=await submitDrafts(t,2,reason);
   assert.deepEqual(state().drafts.map(d=>d.status),statuses);
   t.mock.timers.tick(10000);
   assert.equal($('#pop').hidden,false);
   assert.ok($('#jobend [data-do="close"]'))
 })
}
test('手动关闭提交结果后，旧计时器不会关闭新的同步结果',async t=>{
 const {$,click,tab}=await submitDrafts(t,1);
 click('#jobend [data-do="close"]');tab('records');click('[data-do="scan"]');
 await new Promise(setImmediate);
 const result=$('#pop [role="dialog"]');
 assert.ok(result&&$('#jobend [data-do="close"]'));
 t.mock.timers.tick(10000);
 assert.equal($('#pop').hidden,false);
 assert.equal($('#pop [role="dialog"]'),result)
});
test('错过超过半小时的定时提交不补交',async t=>{
 const {audit,w,state,rows}=schedule(t);audit();
 w.Date.now=()=>rows()[0].start+6000000;w.timer();await wait(25);assert.equal(state().drafts[0].status,'draft')
});


test('我的课表、Google、文件按来源独立显示，分开切月、列表和建稿',t=>{
 const storage=new Map(), data=JSON.parse(initial);
 data.events.push({...events[1],name:'来自 Google',key:'google:example',source:'google',start:boundary+7*86400000});
 data.events.push({...events[1],name:'手动课程',key:'manual:example',source:'manual',start:boundary+14*86400000});
 storage.set(key(teacher),JSON.stringify(data));
 storage.set(key(teacher).replace('workspace','url'),'configured');
 const a=open(t,{storage});
 const items=()=>a.all('main [data-do="event"]').map(b=>b.dataset.v);
 a.tab('calendar');assert.deepEqual(items(),['manual:example']);
 assert.ok(a.$('[data-do="phone-open"]'));assert.equal(a.$('[data-do="sync"]'),null);
 a.click('[data-do="agenda-mode"][data-v="list"]');
 assert.deepEqual(items(),['manual:example']);
 a.click('[data-do="make-month"]');
 assert.deepEqual(a.state().drafts.map(d=>d.eventKey),['manual:example']);
 a.click('.agendaSwitch [data-v="google"]');assert.deepEqual(items(),['google:example']);
 assert.ok(a.$('[data-do="sync"]'));assert.equal(a.$('[data-do="phone-open"]'),null);
 assert.equal(a.$('[data-do="add-booking"]'),null);
 a.click('[data-do="make-month"]');
 assert.deepEqual(a.state().drafts.map(d=>d.eventKey),['manual:example','google:example']);
 a.click('[data-do="next"]');assert.deepEqual(items(),[]);
 a.click('.agendaSwitch [data-v="imports"]');assert.deepEqual(items(),['early','late']);
 a.click('.agendaSwitch [data-v="calendar"]');assert.ok(a.$('.agendaList'));assert.deepEqual(items(),['manual:example']);
 a.click('.agendaSwitch [data-v="google"]');assert.deepEqual(items(),[]);a.click('[data-do="today"]');
 assert.deepEqual(items(),['google:example']);assert.deepEqual(a.state().events,data.events)
});
test('没有文件时隐藏导入页，手动约课能识别另一页的 Google 冲突',async t=>{
 const data=JSON.parse(initial);data.events=data.events.map(e=>({...e,source:'google'}));
 const a=open(t,{storage:new Map([[key(teacher),JSON.stringify(data)]])});
 assert.equal(a.$('.rail [data-v="imports"]'),null);a.tab('calendar');assert.equal(a.$('.agendaSwitch [data-v="imports"]'),null);
 a.tab('calendar');assert.equal(a.all('.event').length,0);
 a.click('[data-do="add-booking"]');a.click('[name="plan-mode"][value="once"]');a.$('#zone-input').value='2026-07-01T13:30';a.$('#book-name').value='学生甲';
 a.click('[data-do="save-booking"]');await wait(10);
 assert.match(a.$('#toast').textContent,/冲突 · Google 日历/);
 assert.deepEqual(a.state().events,data.events);assert.equal(a.state().drafts.length,0)
});



test('课表入口唯一，切换来源后保持标题和导航选中，时区切换独立',t=>{
 const a=open(t);
 a.tab('calendar');
 assert.equal(a.all('.rail [data-v="calendar"]').length,1);
 assert.equal(a.all('.rail [data-v="google"],.rail [data-v="imports"]').length,0);
 for(const id of ['google','imports','calendar']){
   a.click('.agendaSwitch [data-v="'+id+'"]');
   assert.equal(a.$('.rail [aria-current="page"]').dataset.v,'calendar');
   assert.equal(a.$('.agendaHead h2').textContent,'我的课表');
   a.zone('la');assert.equal(a.$('.agendaSwitch [aria-pressed=true]').dataset.v,id);
   a.zone('bj');assert.equal(a.$('.agendaSwitch [aria-pressed=true]').dataset.v,id)
 }
 assert.equal(a.storage.get(key(teacher)),initial)
});

test('范围排课、自定义结束、同日加课和跨星期复制，时段独立，每次建稿只关联一节',t=>{
 const a=open(t,{storage:new Map([[key(teacher),JSON.stringify({events:[],history,drafts:[],prefs:{}})]])});
 const {click,$,w,state}=a;
 a.tab('calendar');click('[data-do=add-booking]');$('#book-name').value='模拟学生';
 click('[data-duration="30"]');click('input[value=range]');$('#plan-to').value='2026-07-09';
 click('[data-day="2"] [data-plan=edit]');
 const change=(s,v)=>{$(s).value=v;$(s).dispatchEvent(new w.Event('change',{bubbles:true}))};
 change('[data-time="0"]','600');change('[data-end="0"]','645');click('[data-plan=more]');
 change('[data-time="1"]','840');click('[data-plan=ok]');
 click('[data-day="2"] [data-plan=clone]');click('[data-dest="3"]');click('[data-plan=copy]');
 click('[data-do=save-booking]');
 const rs=state().events;
 assert.equal(rs.length,8,$('#toast').textContent);assert.equal(new Set(rs.map(r=>r.series)).size,4);
 assert.deepEqual(rs.map(r=>r.minutes),[45,30,45,30,45,30,45,30]);
 assert.equal(rs.at(-1).start,Date.parse('2026-07-09T06:00Z'));
 assert.equal(rs[0].series,rs[4].series);assert.equal(rs[4].ordinal,1)
});
test('重叠时段和没有启用日的排课均不写入，编辑可还原',async t=>{
 const a=open(t),{click,$,w}=a;a.tab('calendar');click('[data-do=add-booking]');$('#book-name').value='甲';
 click('[data-day="2"] [data-plan=toggle]');click('[data-do=save-booking]');await wait(10);
 assert.match($('#toast').textContent,/至少开启/);
 click('[data-day="2"] [data-plan=toggle]');click('[data-plan=more]');
 $('[data-time="1"]').value=$('[data-time="0"]').value;$('[data-time="1"]').dispatchEvent(new w.Event('change',{bubbles:true}));
 click('[data-do=save-booking]');await wait(10);assert.match($('#toast').textContent,/重叠/);
 click('[data-plan=cancel]');click('[data-day="2"] [data-plan=edit]');
 assert.equal(a.all('[data-time]').length,1);assert.equal(a.storage.get(key(teacher)),initial)
});
test('每周课程跨夏令时，洛杉矶当地上课时间不变',t=>{
 const a=open(t,{now:Date.parse('2026-10-28T17:00Z')}),{click,$,w}=a;
 a.tab('calendar');click('[data-do=add-booking]');$('#book-name').value='甲';
 $('#plan-zone').value='la';$('#plan-zone').dispatchEvent(new w.Event('change',{bubbles:true}));
 $('#plan-from').value='2026-10-28';$('#plan-from').dispatchEvent(new w.Event('input',{bubbles:true}));$('#book-weeks').value='2';
 click('[data-day="2"] [data-plan=edit]');$('[data-time="0"]').value='600';$('[data-time="0"]').dispatchEvent(new w.Event('change',{bubbles:true}));click('[data-do=save-booking]');
 assert.deepEqual(a.state().events.filter(e=>e.source==='manual').map(e=>e.start),[Date.parse('2026-10-28T17:00Z'),Date.parse('2026-11-04T18:00Z')])
});



test('课程下拉可搜索和键盘选择，取消不丢失原值，自动预填尊重手动选择',t=>{
 const {w,$,all,click,tab}=open(t);
 tab('calendar');click('[data-do="add-booking"]');
 const field=$('#course-search'),student=$('#book-name');
 const key=k=>field.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,bubbles:true}));
 const search=q=>{field.value=q;field.dispatchEvent(new w.Event('input',{bubbles:true}))};
 const setStudent=v=>{student.value=v;student.dispatchEvent(new w.Event('change',{bubbles:true}))};
 setStudent('模拟学生');assert.equal(field.value,'项目二');
 assert.ok($('#book-course').hidden);click('#course-search');
 assert.equal(all('#course-list [role=option]').length,19);
 search('项目');key('ArrowDown');key('Enter');
 assert.equal(field.value,'项目三');assert.equal($('#book-course').value,'项目三');
 setStudent('模拟学生');assert.equal(field.value,'项目三');
 click('#course-search');search('找不到');assert.ok($('.courseEmpty'));key('Escape');
 assert.equal(field.value,'项目三');assert.equal(field.getAttribute('aria-expanded'),'false');
 click('#course-search');click('#course-item-0');setStudent('模拟学生');
 assert.equal(field.value,'一对一辅导');assert.equal($('#book-course').value,'')
});
