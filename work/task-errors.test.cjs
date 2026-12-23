// Offline task-state tests. Keep the real submit() and its last pre-click checks.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name+'.js'),'utf8');
const adapter=read('portal').replace(/\n\s*return\s*\{\s*ready\b/, `
  teacher=()=>owner;
  ready=()=>true;
  verify=(doc,d)=>d;
  submitButton=doc=>doc.button;
  fill=async (d,doc)=>{
    fills++;
    if(opts.changeTab){
      const other=JSON.parse(stored);
      Object.assign(other.drafts[0],{updated:99,content:'另一标签页的修改',err:'另一标签页的提示'});
      stored=JSON.stringify(other);
    }
    if(opts.fillError)fail(opts.fillError);
    const checked={...d,student:d.name+' · DEMO-31 · 测试班'};
    prepared.set(doc,{...checked});
    return checked;
  };
  return {ready`);
const source=[read('project'),read('base'),read('board'),adapter,read('core').split('const media=')[0],read('tasks')].join('\n');
const run=new Function('opts',source+`
  let stored='',fills=0,stopped='',clicks=[],transitions=[];
  const GM_getValue=()=>stored;
  const GM_setValue=(k,v)=>{stored=v;transitions.push(JSON.parse(v).drafts[0].status)};
  const root={querySelector:()=>null};
  owner='模拟教师';popup='review';task=new AbortController();
  const data={name:'同学甲',start:Date.parse('2025-05-06T01:00:00Z'),course:'项目一',progress:'30%',updated:1,err:opts.err||''};
  state.drafts.push(blankDraft(data));
  if(opts.two)state.drafts.push(blankDraft({...data,name:'同学乙'}));
  save();
  const queue=structuredClone(state.drafts),blocked=blocker(queue[0]);
  runTask=async (_,fn)=>{try{await fn()}catch(e){stopped=e.message}};
  readAll=async()=>{};stage=noteTask=()=>{};
  frame=async()=>{
    let clicked=false;
    const notice={isConnected:true,closest:()=>null,checkVisibility:()=>true,textContent:'模拟回执异常'};
    return {
      querySelector:()=>null,
      querySelectorAll:s=>clicked&&s.includes('.el-message--error')?[notice]:[],
      button:{
        closest:()=>opts.disabled?{}:null,
        classList:{contains:()=>false},
        click(){clicks.push(JSON.parse(stored).drafts[0].status);clicked=true}
      }
    }
  };
  return (async()=>{
    if(opts.trial)await trial(queue[0]);else await processBatch(queue);
    load();
    return {blocked,fills,clicks,transitions,stopped,d:state.drafts[0],other:state.drafts[1],history:state.history,after:blocker(state.drafts[0])}
  })();
`);

test('有错误的草稿被 blocker 和批量复核拦下，不进入试填或提交',async()=>{
  const r=await run({err:'项目类型不可选择'});
  assert.ok(r.blocked);
  assert.equal(r.fills,0);
  assert.deepEqual(r.clicks,[]);
  assert.equal(r.d.status,'draft');
});
test('试填通过才清除旧错误，不发送记录',async()=>{
  const r=await run({trial:true,err:'项目类型不可选择'});
  assert.equal(r.fills,1);
  assert.equal(r.stopped,'');
  assert.ok(!r.d.err);
  assert.equal(r.after,'');
  assert.equal(r.d.status,'draft');
  assert.deepEqual(r.clicks,[]);
});
test('试填失败保留新的原因并阻止批量提交',async()=>{
  const r=await run({trial:true,err:'旧提示',fillError:'课程名称已锁定'});
  assert.equal(r.fills,1);
  assert.match(r.d.err,/课程名称已锁定/);
  assert.ok(r.after);
  assert.equal(r.d.status,'draft');
  assert.deepEqual(r.clicks,[]);
});
for(const fillError of ['', '模拟匹配失败']){
  test('试填'+(fillError?'失败':'成功')+'也不覆盖其他标签页后来修改的草稿',async()=>{
    const r=await run({trial:true,err:'旧提示',changeTab:true,fillError});
    assert.equal(r.fills,1);
    assert.equal(r.d.updated,99);
    assert.equal(r.d.content,'另一标签页的修改');
    assert.equal(r.d.err,'另一标签页的提示');
    assert.deepEqual(r.clicks,[]);
  });
}
test('最终按钮检查未通过时从未写入 submitting 或 unknown',async()=>{
  const r=await run({disabled:true});
  assert.equal(r.fills,1);
  assert.deepEqual(r.clicks,[]);
  assert.deepEqual([...new Set(r.transitions)],['draft']);
  assert.equal(r.d.status,'draft');
  assert.match(r.d.err,/按钮|不可用/);
  assert.ok(r.after);
  assert.deepEqual(r.history,[]);
});
test('点击前已同步标记 submitting，点击后回执异常转为 unknown 并停止后续队列',async()=>{
  const r=await run({two:true});
  assert.deepEqual(r.clicks,['submitting']);
  assert.equal(r.fills,1);
  assert.equal(r.d.status,'unknown');
  assert.match(r.d.err,/模拟回执异常/);
  assert.equal(r.other.status,'draft');
  assert.deepEqual(r.history,[]);
});
