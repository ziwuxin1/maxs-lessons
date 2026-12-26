const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
const teacher='测试老师', start=Date.parse('2025-01-06T04:00:00Z');
const fake={teacher,name:'测试甲',status:'draft',id:'d1',start,updated:3,course:'项目一',progress:'10%',type:'',minutes:60,content:'内容',homework:'作业'};
function open(t,drafts=[],history=[]){
 const dom=new JSDOM('<body><div class="topbar"><span class="who">'+teacher+'</span></div></body>',{url:'https://test.invalid/#/lesson',pretendToBeVisual:true,runScripts:'outside-only'});
 t.after(()=>dom.window.close());
 const w=dom.window;
 let store=JSON.stringify({history,events:[],drafts,prefs:{}});
 w.matchMedia=()=>({matches:false,addEventListener(){}});
 w.GM_getValue=(key,f)=>key.endsWith(':workspace')?store:f;
 w.GM_setValue=(key,val)=>{if(key.endsWith(':workspace'))store=val};
 w.GM_registerMenuCommand=()=>{};
 w.GM_xmlhttpRequest=()=>assert.fail('禁止联网');
 const expose=`
 owner=Portal.teacher();load();
 window.api={action:draftAction,field:editField,load,save,draft:draftBy,edit:editDraft,create:blankDraft,
 make:e=>transaction(s=>Sync.make(s,e)),blocked:blocker,restore:restoreDrafts,all:()=>state.drafts,
 review:id=>{selection=new Set([id]);reviewBatch();recheck(reviewQueue[0]);return $('#pop').textContent},
 taskUI:({collect,submit})=>{
    tab='draft';bucket='draft';render();
    // Keep the actual task dialog and worker lifecycle, stub the portal boundary only.
    exclusive=async fn=>fn();waitForPortal=async()=>document;
    HistoryScan.collect=collect;
    Portal.fill=async q=>({...q,student:q.name+' · DEMO-01'});
    Portal.submit=submit;
    return {$,dispatch,scan:scanAll,trial:id=>trial(draftBy(id)),batch:()=>{
      draftAction('select-ready');reviewBatch();return processBatch(reviewQueue)
    }}
 },
 batch:async found=>{
    tab='draft';bucket='draft';render();
    const sent=[];frame=async()=>document;exclusive=async fn=>fn();
    HistoryScan.collect=async()=>sent.length&&found?[{...sent[0],student:''}]:[];
    Portal.fill=async q=>({...q,student:q.name+' · DEMO-01'});
    Portal.submit=async (q,doc,sig,beforeClick)=>{
      beforeClick();sent.push(q);
      if(sent.length===1)throw Object.assign(new Error('回执不一致'),{verifyHistory:true});
      return {record:q}
    };
    draftAction('select-ready');reviewBatch();
    const confirmation=$('#pop [data-do="commit"]').textContent;
    await processBatch(reviewQueue);
    return {confirmation,log:$('#joblog').textContent,selected:$$('input[data-check]:checked').map(el=>el.dataset.check),count:sent.length}
 },
 capture:d=>{Portal.read=()=>d;capture()}};
 `;
 w.eval(src.slice(0,src.lastIndexOf('})();'))+expose+'})();');
 const api=w.api;
 api.set=(k,v)=>{const el=api.field(k);el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}))};
 return api;
}
test('手动新建、日历新建在还没有课程或进度时即显示电子游戏',t=>{
 const a=open(t);
 a.action('new');assert.equal(a.field('type').value,'电子游戏');
 const d=a.make({key:'google:mock',name:fake.name,start,minutes:60});a.edit(d);
 assert.equal(a.field('type').value,'电子游戏');
 a.set('course','单项目');a.set('progress','100%');a.action('save-draft');a.load();
 assert.equal(a.draft(d.id).type,'电子游戏');
 assert.match(a.review(d.id),/电子游戏/);
});
test('旧草稿和恢复的草稿在立项结项处补空，已有选择和锁定记录不变',t=>{
 const rows=['项目一','项目二','项目三','项目四','单项目'].map((course,i)=>({...fake,id:'p'+i,course,progress:i%2?'100%':'10%',start:start+i*3600000}));
 const keep=[{type:'桌面游戏'},{type:'N/A'},{status:'done'},{status:'submitting'},{status:'unknown'},{course:'作业辅导'},{progress:'90%'},{progress:'N/A'}].map((x,i)=>({...fake,id:'k'+i,start:start-(i+1)*3600000,...x}));
 const a=open(t,[...rows,...keep]);
 for(const r of rows){const d=a.draft(r.id);assert.equal(d.type,'电子游戏');assert.equal(a.blocked(d),'')}
 for(const r of keep)assert.equal(a.draft(r.id).type,r.type);
 a.edit(a.draft('k2'));assert.equal(a.field('type').value,'');assert.ok(a.field('type').disabled);
 a.restore(JSON.stringify({format:'maxs-drafts-1',teacher,drafts:[{...fake,name:'测试乙'}]}));
 const restored=a.all().at(-1);assert.equal(restored.type,'电子游戏');assert.ok(a.blocked(restored));
});
test('沿用与复制只取课程进度，默认值不被历史的空值、桌游或 N/A 覆盖',t=>{
 for(const type of ['','桌面游戏','N/A']){
  const a=open(t,[{...fake,type,course:'单项目',status:'done'}],[{...fake,type,course:'项目三',progress:'100%',start:start-3600000}]);
  a.action('duplicate',fake.id);assert.equal(a.field('type').value,'电子游戏');
  a.action('reference');assert.equal(a.field('course').value,'项目三');assert.equal(a.field('progress').value,'100%');
  assert.equal(a.field('type').value,'电子游戏');
  a.set('type','桌面游戏');a.action('reference');assert.equal(a.field('type').value,'桌面游戏');
 }
});
test('普通进度不带类型，重新立项自动选中，手动改选后保存重开仍有效',t=>{
 const a=open(t,[{...fake,progress:'40%'}]);a.action('edit',fake.id);
 a.set('course','基础课（游戏设计）');assert.equal(a.field('type').value,'');
 a.set('course','项目二');a.action('save-draft');a.load();assert.equal(a.draft(fake.id).type,'');
 a.action('edit',fake.id);a.set('progress','10%');assert.equal(a.field('type').value,'电子游戏');
 a.set('type','桌面游戏');a.action('save-draft');a.load();a.action('edit',fake.id);
 assert.equal(a.field('type').value,'桌面游戏');
});
test('从教务表单存稿也补全空类型',t=>{
 const a=open(t);a.capture({...fake,progress:'100%'});assert.equal(a.all()[0].type,'电子游戏');
});
for(const found of [true,false]){
 test('真实草稿箱界面同一学生两个日期，'+(found?'核实后自动继续':'暂停后保留第二条勾选'),async t=>{
  const a=open(t,[{...fake,id:'later',start:start+86400000},fake]);
  const r=await a.batch(found);
  assert.equal(r.confirmation,'确认提交 2 条');
  assert.equal(r.count,found?2:1);
  assert.deepEqual([...r.selected],found?[]:['later']);
  assert.match(r.log,found?/已确认 2.*未处理 0/:/待查证 1.*未处理 1/);
  assert.equal(a.draft(fake.id).status,found?'done':'unknown');
 })
}

test('进度条无默认值，允许保存未完成草稿，立项和结项动态标注项目类型',t=>{
 const a=open(t,[{...fake,progress:''}]);
 a.edit(a.draft('d1'));
 const form=a.field('name').closest('#edit-fields'),range=form.querySelector('#draft-range');
 const status=()=>form.querySelector('output').textContent;
 const step=n=>form.querySelector('[data-step="'+n+'"]').click();
 assert.equal(form.querySelectorAll('.requiredStar').length,7);
 assert.equal(status(),'未选择');
 assert.equal(a.blocked(a.draft('d1')),'缺少项目进度');
 step(10);
 assert.equal(a.field('type').getAttribute('aria-required'),'true');
 assert.equal(form.querySelectorAll('.requiredStar').length,8);
 range.value='60';range.dispatchEvent(new range.ownerDocument.defaultView.Event('input',{bubbles:true}));
 assert.equal(a.field('progress').value,'60%');assert.equal(status(),'60%');
 assert.equal(form.querySelectorAll('.requiredStar').length,7);
 step(100);assert.equal(a.field('type').getAttribute('aria-required'),'true');
 a.set('course','作业辅导');assert.equal(a.field('type').getAttribute('aria-required'),'false');
 form.querySelector('.skipProgress').click();assert.equal(a.field('progress').value,'N/A');
 step(0);assert.equal(a.field('progress').value,'');
 a.action('save-draft');a.load();assert.equal(a.draft('d1').progress,'');
 a.edit(a.draft('d1'));a.field('name').closest('#edit-fields').querySelector('.skipProgress').click();
 a.action('save-draft');a.load();assert.equal(a.draft('d1').progress,'N/A');
});
test('进度条跟随历史引用，查看已提交记录时锁定所有进度操作',t=>{
 const a=open(t,[{...fake,status:'done',progress:'100%'}],[{...fake,start:start-3600000,progress:'30%'}]);
 a.edit(a.draft('d1'));
 const form=a.field('name').closest('#edit-fields');
 assert.equal(form.querySelector('#draft-range').value,'100');
 assert.equal(form.querySelectorAll('.requiredStar').length,0);
 assert.ok([...form.querySelectorAll('.progressPicker input,.progressPicker button')].every(el=>el.disabled));
 a.action('duplicate',fake.id);a.action('reference');
 assert.equal(a.field('name').closest('#edit-fields').querySelector('#draft-range').value,'30');
});


const sampleHistory=()=>Array.from({length:200},(_,i)=>({...fake,start:start-(i+1)*3600000}));
function runningTask(ui){
 const {$}=ui,bar=$('#task-progress'),worker=$('iframe');
 assert.equal(bar.localName,'progress');assert.equal(bar.max,100);
 assert.equal(bar.hasAttribute('value'),false);
 assert.ok($('#jobend [data-do="stop"]'));
 assert.equal($('#pop iframe'),null);
 assert.equal(worker.getAttribute('aria-hidden'),'true');assert.equal(worker.tabIndex,-1);
}
function finishedTask(ui,success=true){
 const {$}=ui;
 assert.equal($('iframe'),null);
 assert.ok($('#jobend [data-do="close"]'));assert.equal($('#jobend [data-do="stop"]'),null);
 assert.equal($('#task-progress').value===100,success);
 return $('#joblog').textContent
}
test('批量进度将历史核对和每条提交分开，最后一条收到回执才到 100%',async t=>{
 const a=open(t,[fake,{...fake,id:'later',start:start+86400000}]);
 const phases=[],observe=()=>phases.push({text:ui.$('#stage').textContent,value:ui.$('#task-progress').value});
 const ui=a.taskUI({
   collect:async(doc,report)=>{report(40,200);observe();report(200,200);observe();return sampleHistory()},
   submit:async(q,doc,signal,beforeClick)=>{beforeClick();observe();return {record:q}}
 });
 const pending=ui.batch();
 runningTask(ui);
 await pending;
 assert.match(finishedTask(ui),/已确认 2/);
 assert.equal(phases.length,4);
 const [partial,checked,first,last]=phases;
 assert.match(partial.text,/40\s*\/\s*200/);
 assert.ok(partial.value>0&&partial.value<checked.value);
 assert.ok(checked.value<=first.value&&first.value<last.value&&last.value<100);
 assert.notEqual(first.text,last.text);
 assert.ok(a.all().every(d=>d.status==='done'));
});
test('单独同步按记录数推进，处理中不可关闭，完成后可关闭',async t=>{
 const values=[];
 const ui=open(t).taskUI({collect:async(doc,report)=>{
   await ui.dispatch('close');
   for(const i of [40,100]){report(i,200);values.push(ui.$('#task-progress').value)}
   report(200,200);
   return sampleHistory()
 }});
 const pending=ui.scan();
 runningTask(ui);
 await pending;
 assert.match(finishedTask(ui),/200/);
 assert.deepEqual(values,[20,50]);
 assert.equal(ui.$('#pop').hidden,false);
 await ui.dispatch('close');
 assert.equal(ui.$('#pop').hidden,true);
});
test('中途停止同步不会显示完成进度，仍可查看原因',async t=>{
 let aborted=false;
 const ui=open(t).taskUI({collect:async(doc,report,signal)=>{
   report(40,200);await ui.dispatch('stop');aborted=signal.aborted;return []
 }});
 await ui.scan();
 assert.equal(aborted,true);
 assert.match(finishedTask(ui,false)+ui.$('#stage').textContent,/停止/);
});
test('试填使用同一进度条，完成后保留草稿且不提交',async t=>{
 const a=open(t,[fake]);let sent=0;
 const ui=a.taskUI({submit:async()=>{sent++}});
 const pending=ui.trial(fake.id);
 runningTask(ui);
 await pending;
 assert.match(finishedTask(ui),/DEMO-01/);
 assert.equal(sent,0);assert.equal(a.draft(fake.id).status,'draft');
});
