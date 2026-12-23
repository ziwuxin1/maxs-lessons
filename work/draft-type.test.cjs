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
