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
function open(t,{storage=new Map(),name=teacher,now=boundary}={}){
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
  doc.addEventListener('submit',e=>{e.preventDefault();unexpected.push('提交')});
  w.addEventListener('error',e=>unexpected.push(e.message));
  // jsdom clicks cannot be trusted events. Patch only the in-memory test copy.
  w.eval(source.replace(/!\w+\.isTrusted\b/g,'false'));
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
test('工作台页头切换更新当地日期、星期与上课明细的跨月筛选，原始记录不变',t=>{
  const a=open(t);
  const check=(z,label,month,date,time)=>{
    assert.equal(a.active(),z);
    assert.equal(a.$('.roof time').textContent.replace(/\s/g,''),label);
    assert.deepEqual(a.all('#period option').map(x=>x.value),['',month]);
    const cell=a.$('.lessonRows tbody tr td[data-column="date"]');
    assert.ok(cell.textContent.includes(date));
    assert.equal(cell.querySelector('.time').textContent,time);
    assert.equal(a.storage.get(key(teacher)),initial);
  };
  check('bj','2026年7月1日周三','2026-07','2026/07/01','11:35');
  const filter=a.$('#period');
  filter.value='2026-07';
  filter.dispatchEvent(new a.w.Event('change',{bubbles:true}));
  a.zone('la');
  check('la','2026年6月30日周二','2026-06','2026/06/30','20:35');
  assert.equal(a.$('#period').value,'','无对应月份时清除已失效的筛选');
  a.zone('bj');
  check('bj','2026年7月1日周三','2026-07','2026/07/01','11:35');
});
test('跨月约课跟随当地日期移动，本月、上月、下月及预约详情使用同一时区',t=>{
  const a=open(t);
  a.tab('calendar');a.click('.agendaSwitch [data-v="imports"]');
  const heading=()=>a.$('main .filters h3').textContent.replace(/\s/g,'');
  const slots=()=>a.all('.calendarGrid [data-do="event"]').map(el=>[el.closest('.day').dataset.date,el.textContent]);
  assert.equal(heading(),'2026年7月');
  assert.deepEqual(slots(),[['2026-07-01','13:20 跨月预约'],['2026-07-01','15:05 次日预约']]);
  a.zone('la');
  assert.equal(heading(),'2026年6月');
  assert.equal(a.$('.calendarGrid .today').dataset.date,'2026-06-30');
  assert.deepEqual(slots(),[['2026-06-30','22:20 跨月预约']]);
  a.click('.calendarGrid [data-do="event"][data-v="early"]');
  assert.match(a.$('#pop').textContent,/2026-06-30 22:20/);
  assert.match(a.$('#pop').textContent,/洛杉矶时间/);
  a.click('#pop [data-do="close"]');
  a.click('[data-do="next"]');
  assert.equal(heading(),'2026年7月');
  assert.deepEqual(slots(),[['2026-07-01','00:05 次日预约']]);
  a.click('[data-do="prev"]');
  assert.equal(heading(),'2026年6月');
  a.click('[data-do="prev"]');
  a.click('[data-do="today"]');
  assert.equal(heading(),'2026年6月');
  a.zone('bj');
  assert.equal(heading(),'2026年7月');
  assert.equal(a.storage.get(key(teacher)),initial);
});
test('按洛杉矶本月批量建稿只纳入当地月份内的预约，保持原始 UTC',t=>{
  const a=open(t);
  a.zone('la');a.tab('calendar');a.click('.agendaSwitch [data-v="imports"]');a.click('[data-do="make-month"]');
  const data=a.state();
  assert.deepEqual(data.events,events);
  assert.deepEqual(data.drafts.map(d=>[d.eventKey,d.start,d.status]),[['early',events[0].start,'draft']]);
  a.zone('bj');a.click('[data-do="make-month"]');
  assert.deepEqual(a.state().drafts.map(d=>[d.eventKey,d.start]),events.map(e=>[e.key,e.start]));
});
for(const [z,now,date,utc] of [
  ['bj',boundary,'2026-07-01','2026-07-01T02:00Z'],
  ['la',boundary,'2026-06-30','2026-06-30T17:00Z'],
  ['la',Date.parse('2027-01-01T04:00Z'),'2026-12-31','2026-12-31T18:00Z']
])test('日历 ＋ 新建 '+date+' '+z+' 当地上午十点，手动保存后时间正确',t=>{
  const a=open(t,{now});
  a.zone(z);a.tab('calendar');
  a.click('.calendarGrid [data-do="add-on"][data-v="'+date+'"]');
  assert.equal(a.$('#edit-fields [name="date"]').value,date+'T10:00');
  assert.equal(a.$('#edit-fields [data-zone][aria-pressed="true"]').dataset.zone,z);
  assert.equal(a.state().drafts.length,0);
  a.$('#edit-fields [name="name"]').value='模拟补课';
  a.click('#pop [data-do="save-draft"]');
  const saved=a.state().drafts;
  assert.equal(saved.length,1,a.$('#toast').textContent);
  assert.equal(saved[0].start,Date.parse(utc));
  assert.equal(saved[0].status,'draft');
  assert.deepEqual(a.state().events,events);
});
test('同一浏览器切换老师与重新进入页面时分别恢复时区，互不影响',async t=>{
  const a=open(t);
  a.zone('la');
  const who=a.doc.querySelector('.topbar .who');
  who.textContent=other;
  await wait(75);
  assert.equal(a.$('.profile strong').textContent,other);
  assert.equal(a.active(),'bj');
  assert.ok(!a.$('.lessonRows tbody tr'));
  a.zone('la');a.zone('bj');
  who.textContent=teacher;
  await wait(75);
  assert.equal(a.active(),'la');
  assert.equal(open(t,{storage:a.storage,name:teacher}).active(),'la');
  assert.equal(open(t,{storage:a.storage,name:other}).active(),'bj');
  assert.equal(a.storage.get(key(teacher)),initial);
  assert.equal(a.storage.has(key(other)),false);
});
test('设置页切换时区不丢失未保存的课程模板',t=>{
  const a=open(t);
  a.tab('settings');
  const field=a.$('main [name="content"]');
  field.value='仅在编辑框中保留的临时内容';
  a.zone('la');
  assert.equal(a.$('main [name="content"]'),field);
  assert.equal(field.value,'仅在编辑框中保留的临时内容');
  assert.equal(a.storage.get(key(teacher)),initial);
});
const autoSwitch='[data-do="auto-zone"]';
function changeSystem(a,id){
  const Real=Intl.DateTimeFormat;
  a.w.Intl.DateTimeFormat=function(locale,opts){
    return opts?.timeZone?new Real(locale,opts):{resolvedOptions:()=>({timeZone:id})}
  };
  a.w.dispatchEvent(new a.w.Event('focus'));
}
test('默认不跟随，开关按老师保存，关闭后恢复原手动时区，不影响正在填写的模板和课程',t=>{
  const a=open(t);
  a.tab('settings');
  const field=a.$('main [name="content"]');
  field.value='临时模板';
  changeSystem(a,'America/Los_Angeles');
  assert.equal(a.$(autoSwitch).getAttribute('aria-checked'),'false');
  assert.equal(a.active(),'bj');
  a.click(autoSwitch);
  assert.equal(a.active(),'la');
  assert.match(a.$('#zone-status').textContent,/自动.*洛杉矶/);
  assert.equal(a.$(autoSwitch).getAttribute('aria-checked'),'true');
  const b=open(t,{storage:a.storage});
  changeSystem(b,'America/Los_Angeles');
  assert.equal(b.active(),'la');
  const c=open(t,{storage:a.storage,name:other});
  changeSystem(c,'America/Los_Angeles');
  assert.equal(c.active(),'bj');
  a.click(autoSwitch);
  assert.equal(a.active(),'bj');
  assert.equal(a.$('main [name="content"]').value,'临时模板');
  assert.equal(a.storage.get(key(teacher)),initial);
});
test('自动模式随系统东八区、西海岸、美东跨月，手动切换会退出自动，识别失败回退',t=>{
  const a=open(t);
  changeSystem(a,'Asia/Shanghai');
  a.tab('settings');a.click(autoSwitch);a.tab('calendar');
  changeSystem(a,'America/Los_Angeles');
  assert.equal(a.$('.calendarGrid .today').dataset.date,'2026-06-30');
  changeSystem(a,'America/New_York');
  assert.equal(a.active(),'America/New_York');
  assert.equal(a.$('.calendarGrid .today').dataset.date,'2026-07-01');
  changeSystem(a,undefined);
  assert.equal(a.active(),'bj');
  a.tab('settings');
  assert.match(a.$('#zone-status').textContent,/未识别/);
  changeSystem(a,'Asia/Shanghai');
  a.zone('la');
  assert.equal(a.$(autoSwitch).getAttribute('aria-checked'),'false');
  changeSystem(a,'America/New_York');
  assert.equal(a.active(),'la');
  assert.equal(a.storage.get(key(teacher)),initial);
});
test('手动预约新表单跟随自动时区，编辑中保持时区，切换仅影响此表单',t=>{
  const a=open(t);
  changeSystem(a,'America/Los_Angeles');
  a.tab('settings');a.click(autoSwitch);a.tab('calendar');
  a.click('[data-do="add-booking"]');
  const zone=a.$('#plan-zone');
  assert.equal(zone.value,'la');
  changeSystem(a,'America/New_York');
  assert.equal(zone.value,'la');
  zone.value='bj';zone.dispatchEvent(new a.w.Event('change',{bubbles:true}));
  assert.equal(a.active(),'la');
  a.click('#pop [data-do="close"]');
  changeSystem(a,'America/New_York');
  a.click('[data-do="add-booking"]');
  assert.equal(a.$('#plan-zone').value,'America/New_York');
  assert.equal(a.storage.get(key(teacher)),initial);
});
