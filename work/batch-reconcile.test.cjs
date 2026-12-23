// In-memory regression tests for the real reviewBatch → processBatch → readAll path.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name+'.js'),'utf8');
const source=[read('project'),read('base'),read('board'),read('core').split('const media=')[0],read('tasks')].join('\n');
const run=new Function('scenario',source+`
  let stored='',reviews=0,scans=0,stopped='';
  const GM_getValue=()=>stored,GM_setValue=(_,value)=>{stored=value};
  const root={querySelector:()=>null},fills=[],clicks=[],trace=[],logs=[];
  owner='模拟教师';
  const start=Date.parse('2025-06-03T04:00:00Z');
  const first=blankDraft({id:'a',name:'同学甲',start,course:'项目一',progress:'10%',
    type:'电子游戏',content:'立项反馈',homework:'完成原型',minutes:60,updated:1,err:''});
  const second=blankDraft({id:'b',name:'同学乙',start:start+7200000,course:'单项目',progress:'100%',
    type:'电子游戏',content:'结项反馈',homework:'整理作品',minutes:90,updated:2,err:''});
  state.drafts.push(first,second);
  function historyRow({name,start,teacher,course,progress,type,content,homework,minutes}){
    return {name,start,teacher,course,progress,type,content,homework,minutes,
      durationRaw:minutes+'分钟',student:'',last:'',next:'',note:''}
  }
  const old=historyRow({...first,name:'另一位同学',start:start-86400000});
  function editElsewhere(index){
    const saved=JSON.parse(stored);
    Object.assign(saved.drafts[index],{updated:99,content:'未经此次核对的修改'});
    stored=JSON.stringify(saved);
  }
  const HistoryScan={collect:async(doc,progress,signal)=>{
    if(doc.route!=='my'||signal!==task.signal)throw Error('模拟历史页错误');
    scans++;trace.push('scan');progress(0,1);
    if(!clicks.length||scenario==='missing')return [{...old}];
    if(scenario==='scan-failure')throw Error('模拟读取失败');
    if(scenario==='abort-scan')task.abort();
    if(scenario==='edit-first')editElsewhere(0);
    if(scenario==='edit-next')editElsewhere(1);
    const row=historyRow(first);
    if(scenario==='type')row.type='桌面游戏';
    if(scenario==='homework')row.homework='其他作业';
    if(scenario==='teacher')row.teacher='另一位教师';
    if(scenario==='content')row.content='其他内容';
    if(scenario==='duplicate')return [{...old},row,{...row}];
    return [{...old},row];
  }};
  const Portal={
    teacher:()=>owner,
    fill:async(q,doc,signal)=>{
      if(doc.route!=='lesson'||signal!==task.signal)throw Error('模拟表单错误');
      fills.push(q.id);trace.push('fill '+q.id);
      return {...q,student:q.name+' · S'+q.id+' · 测试班'};
    },
    submit:async(q,doc,signal,beforeClick)=>{
      if(doc.route!=='lesson'||signal.aborted)throw Error('不应在此处提交');
      beforeClick();
      clicks.push(q.id);trace.push('click '+q.id);
      if(q.id==='a'&&scenario!=='normal'){
        if(scenario==='abort-click')task.abort();
        throw Object.assign(Error('已出现回执，但与当前记录不一致'),{verifyHistory:true});
      }
      return {record:historyRow(q)};
    }
  };
  pop=(_,html,kind)=>{popup=kind;if(kind==='review')reviews++};
  stage=()=>{};noteTask=message=>logs.push(message);
  frame=async route=>({route});
  runTask=async(_,fn)=>{
    task=new AbortController();
    try{await fn()}catch(e){stopped=e.message}
    finally{task=null}
  };
  save();
  selection=new Set(['b','a']);
  reviewBatch();
  return processBatch(reviewQueue).then(()=>{
    load();
    return {reviews,scans,fills,clicks,trace,stopped,logs,history:state.history,
      first:draftBy('a'),second:draftBy('b'),originalSecond:second}
  });
`);

function bothDone(r){
  assert.equal(r.reviews,1);
  assert.equal(r.stopped,'');
  assert.deepEqual(r.fills,['a','b']);
  assert.deepEqual(r.clicks,['a','b']);
  assert.deepEqual([r.first.status,r.second.status],['done','done']);
  assert.ok(!r.first.err&&!r.second.err);
  for(const d of [r.first,r.second]){
    const rows=r.history.filter(row=>row.start===d.start&&row.name===d.name);
    assert.equal(rows.length,1);
    assert.equal(rows[0].type,'电子游戏');
  }
}
test('一次确认按课时顺序提交两条，正常回执无需额外同步',async()=>{
  const r=await run('normal');
  bothDone(r);
  assert.equal(r.scans,1);
});
test('第一条回执不一致，唯一历史匹配后自动继续第二条，未重发第一条',async()=>{
  const r=await run('match');
  bothDone(r);
  assert.ok(r.trace.indexOf('click a')<r.trace.lastIndexOf('scan'));
  assert.ok(r.trace.lastIndexOf('scan')<r.trace.indexOf('fill b'));
});
for(const [scenario,label] of Object.entries({
  missing:'无此课时',duplicate:'有两条相同课时',type:'项目类型冲突',homework:'作业冲突',
  teacher:'教师冲突',content:'内容冲突', 'scan-failure':'同步失败',
  'edit-first':'核实中第一条草稿被改动','abort-click':'点击后立即停止','abort-scan':'核实期间停止'
})){
  test('回执不一致且'+label+'，暂停并原样保留第二条',async()=>{
    const r=await run(scenario);
    assert.equal(r.reviews,1);
    assert.deepEqual(r.fills,['a']);
    assert.deepEqual(r.clicks,['a']);
    if(scenario!=='abort-click')assert.ok(r.scans>=2,'未再次读取历史记录核对第一条');
    assert.equal(r.first.status,'unknown');
    if(scenario==='edit-first')assert.equal(r.first.content,'未经此次核对的修改');
    assert.deepEqual(r.second,r.originalSecond);
  });
}
test('第一条已核实但第二条在确认后另有修改，保留修改且不提交',async()=>{
  const r=await run('edit-next');
  assert.equal(r.first.status,'done');
  assert.deepEqual(r.fills,['a']);
  assert.deepEqual(r.clicks,['a']);
  assert.equal(r.second.status,'draft');
  assert.equal(r.second.updated,99);
  assert.equal(r.second.content,'未经此次核对的修改');
});
