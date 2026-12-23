// Only the packaged script is evaluated, in an offline DOM with in-memory storage.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
const start=Date.parse('2025-01-06T04:00:00Z'),teacher='模拟教师';
const event={key:'google:demo',name:'模拟甲',title:'模拟预约',minutes:60,start,source:'google'};
const base={id:'d1',teacher,name:event.name,student:'模拟甲 · DEMO-41 · 测试班',eventKey:event.key,
  start,minutes:60,course:'项目一',type:'电子游戏',progress:'10%',content:'立项反馈',homework:'制作原型',
  last:'已完成',next:'继续制作',note:'课堂备注',issue:'',updated:3};
const other={...base,id:'d2',start:start+86400000,eventKey:'',status:'draft',err:''};
function open(t,status){
  const dom=new JSDOM('<body><div class="topbar"><span class="who">'+teacher+'</span></div></body>',
    {url:'https://test.invalid/#/lesson',pretendToBeVisual:true,runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const w=dom.window;
  const first={...base,status,err:status==='unknown'?'尚未核实回执':''};
  let store=JSON.stringify({events:[event],history:[{...base,start:start-86400000,eventKey:''}],
    drafts:[first,other],prefs:{}}),writes=0,locked=false;
  const read=()=>JSON.parse(store);
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.confirm=()=>false;
  w.GM_getValue=(k,fallback)=>k.endsWith(':workspace')?store:fallback;
  w.GM_setValue=(k,value)=>{assert.match(k,/:workspace$/);store=value;writes++};
  w.GM_registerMenuCommand=()=>{};
  w.GM_xmlhttpRequest=w.fetch=()=>assert.fail('禁止联网');
  Object.defineProperty(w.navigator,'locks',{value:{request:async (name,opts,fn)=>{
    const cb=fn||opts;
    return cb(locked?null:{name});
  }}});
  const expose=`
    owner=Portal.teacher();load();tab='draft';render();
    window.api={
      dispatch,$,load,
      blocked:id=>blocker(draftBy(id)),
      make:e=>Sync.make(state,e),
      merge:(e,reset)=>{
        if(reset)state.events=[];
        const stats=Sync.merge(state,[e],{source:'google',auto:true,from:e.start-60000,to:e.start+60000});
        return {count:state.drafts.length,created:stats.created}
      }
    };
  `;
  w.eval(src.slice(0,src.lastIndexOf('})();'))+expose+'})();');
  return {...w.api,read,writes:()=>writes,lock:()=>{locked=true},
    change:patch=>{const s=read();Object.assign(s.drafts[0],patch);store=JSON.stringify(s)},
    button:(action,id='d1')=>w.api.$('button[data-do="'+action+'"][data-v="'+id+'"]')};
}
async function guarded(a,action,id='d1'){
  try{await a.dispatch(action,id)}
  catch(e){assert.equal(e.name,'Error',e.stack)}
}
function assertUntouched(before,after){
  assert.deepEqual(after.events,before.events);
  assert.deepEqual(after.history,before.history);
  assert.equal(after.drafts.length,2);
  assert.deepEqual(after.drafts[1],other);
  for(const [key,value] of Object.entries(before.drafts[0])){
    if(key!=='updated'&&key!=='status')assert.deepEqual(after.drafts[0][key],value,key);
  }
}
for(const status of ['draft','unknown']){
  const label=status==='draft'?'草稿':'需查证记录';
  test(label+'的删除需确认，取消后不写入且不能沿用旧确认',async t=>{
    const a=open(t,status),before=a.read();
    await a.dispatch('bucket',status);
    assert.ok(a.button('remove'));
    await a.dispatch('remove','d1');
    assert.ok(a.button('trash-confirm'));
    assert.equal(a.$('#pop').hidden,false);
    assert.ok(a.$('#pop').textContent.includes(base.name));
    assert.equal(a.writes(),0);
    await a.dispatch('close');
    assert.equal(a.$('#pop').hidden,true);
    await guarded(a,'trash-confirm');
    assert.equal(a.writes(),0);
    assert.deepEqual(a.read(),before);
  });
  test(label+'移入回收站后可恢复原状态，日历、历史和另一草稿不变',async t=>{
    const a=open(t,status),before=a.read();
    await a.dispatch('bucket',status);
    await a.dispatch('remove','d1');
    await a.dispatch('trash-confirm','d1');
    const trashed=a.read();
    assert.equal(trashed.drafts[0].status,'trash');
    assert.equal(trashed.drafts[0].trashFrom,status);
    assertUntouched(before,trashed);
    a.load();
    await a.dispatch('bucket',status);
    assert.ok(!a.button('remove'));
    assert.ok(a.button('bucket','trash'));
    await a.dispatch('bucket','trash');
    assert.ok(a.button('trash-restore'));
    assert.ok(!a.button('remove')&&!a.button('duplicate')&&!a.button('trial'));
    assert.ok(a.blocked('d1'));
    await a.dispatch('trash-restore','d1');
    const restored=a.read();
    assert.equal(restored.drafts[0].status,status);
    assertUntouched(before,restored);
    a.load();
    if(status==='unknown')assert.ok(a.blocked('d1'));
    await a.dispatch('bucket',status);
    assert.ok(a.button('remove'));
  });
  test(label+'在回收站时按日历键和同人同分钟拦截重复建稿',async t=>{
    const a=open(t,status);
    await a.dispatch('bucket',status);
    await a.dispatch('remove','d1');
    await a.dispatch('trash-confirm','d1');
    a.load();
    assert.equal(a.read().drafts[0].status,'trash');
    assert.ok(!a.make(event));
    for(const item of [{...event,key:'demo',start:start+3600000},{...event,key:'new-key'}]){
      const result=a.merge(item,true);
      assert.equal(result.created,0);
      assert.equal(result.count,2);
    }
  });
}
for(const status of ['submitting','done']){
  test(status+' 行不提供删除，直接调用删除指令也不能改写记录',async t=>{
    const a=open(t,status),before=a.read();
    await a.dispatch('bucket',status==='submitting'?'unknown':'done');
    assert.ok(!a.button('remove'));
    await guarded(a,'remove');
    assert.ok(!a.button('trash-confirm'));
    await guarded(a,'trash-confirm');
    assert.deepEqual(a.read(),before);
    assert.equal(a.writes(),0);
  });
}
test('确认后不能改删另一条草稿',async t=>{
  const a=open(t,'draft'),before=a.read();
  await a.dispatch('remove','d1');
  assert.ok(a.button('trash-confirm'));
  await guarded(a,'trash-confirm','d2');
  assert.deepEqual(a.read(),before);
});
for(const patch of [{updated:99,content:'另一标签页修改'},{updated:99,status:'done'}]){
  test('确认期间记录'+(patch.status?'已提交':'已编辑')+'，过期确认不能覆盖新版本',async t=>{
    const a=open(t,'unknown');
    await a.dispatch('bucket','unknown');
    await a.dispatch('remove','d1');
    assert.ok(a.button('trash-confirm'));
    a.change(patch);
    const newer=a.read();
    await guarded(a,'trash-confirm');
    assert.deepEqual(a.read(),newer);
    assert.equal(a.writes(),0);
  });
}
test('其他标签页持有提交锁时不会删除',async t=>{
  const a=open(t,'draft'),before=a.read();
  await a.dispatch('remove','d1');
  assert.ok(a.button('trash-confirm'));
  a.lock();
  await guarded(a,'trash-confirm');
  assert.deepEqual(a.read(),before);
  assert.equal(a.writes(),0);
});
test('回收站打开后另一标签页已经恢复并修改，不会被旧恢复操作覆盖',async t=>{
  const a=open(t,'unknown');
  await a.dispatch('bucket','unknown');
  await a.dispatch('remove','d1');
  await a.dispatch('trash-confirm','d1');
  await a.dispatch('bucket','trash');
  assert.ok(a.button('trash-restore'));
  a.change({status:'unknown',trashFrom:undefined,updated:88,note:'已在其他页面恢复'});
  const newer=a.read(),writes=a.writes();
  await guarded(a,'trash-restore');
  assert.deepEqual(a.read(),newer);
  assert.equal(a.writes(),writes);
});
