'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const load = name => fs.readFileSync(__dirname + '/' + name + '.js','utf8');
let serial = 0;
const template = fields => ({id:String(++serial), status:'draft', issue:'', content:'反馈', updated:10, ...fields});
const {Sync,Calendar} = Function('blankDraft', "'use strict';\n" + load('calendar') + '\n' + load('sync') + '\nreturn {Sync,Calendar};')(template);
const start = Date.parse('2026-12-17T04:00:00Z');
const base = {key:'uid', name:'方林', title:'一对一 w/ Lin Fang', start, minutes:60, cancelled:false};
const options = {source:'google', auto:true, from:start-86400000, to:start+86400000, now:19};
const empty = () => ({drafts:[], events:[], history:[]});
const seed = () => { const state = empty(); Sync.merge(state,[base],options); return state; };
test('仅第一次同步新约课建草稿，重复同步和主动删除不会自动重建',()=>{
  const state = seed();
  assert.equal(state.events[0].key,'google:uid');
  assert.equal(state.drafts.length,1);
  assert.equal(state.drafts[0].eventKey,'google:uid');
  assert.equal(Sync.merge(state,[base,base],options).created,0);
  assert.equal(Sync.make(state,state.events[0]),null);
  state.drafts = [];
  Sync.merge(state,[base],options);
  assert.equal(state.drafts.length,0);
  assert.equal(Sync.make(state,state.events[0]).name,'方林');
});
test('保留旧约的跳过状态，不因另一来源同名同分钟重复创建',()=>{
  const state = seed();
  state.events[0].skipped=true;
  state.drafts=[];
  Sync.merge(state,[base],options);
  Sync.merge(state,[{...base,start:start+4999}],{...options,source:'file'});
  assert.deepEqual(state.events.map(e=>e.key),['google:uid','file:uid']);
  assert.equal(state.events[0].skipped,true);
  assert.equal(Sync.make(state,state.events[0]),null);
  assert.equal(state.drafts.length,0);
});
test('不同来源隔离，已提交、待核实和在提交的记录保持原样',()=>{
  const state=seed();
  state.drafts[0].status='submitting';
  state.drafts.push(...['unknown','done'].map(status=>({...state.drafts[0],status})));
  const original=JSON.stringify(state.drafts);
  Sync.merge(state,[{...base,start:start+60000}],options);
  Sync.merge(state,[],{...options,source:'file'});
  assert.equal(JSON.stringify(state.drafts),original);
  assert.equal(state.events[0].missing,undefined);
  assert.equal(Sync.make(state,state.events[0]),null);
});
test('本地历史按学生及分钟或事件键拦截已完成记录',()=>{
  for(const entry of [{name:'方 林',start:start+59999},{name:'其他',start:1,eventKey:'google:uid'}]){
    const state=empty();state.history=[entry];
    Sync.merge(state,[base],options);
    assert.equal(state.drafts.length,0);
    assert.equal(Sync.make(state,state.events[0]),null);
  }
});
test('改期、换人、时长变更、取消、消失保留人工内容并提示',()=>{
  for(const [changed,pattern] of [
    [[{...base,start:start+60000}],/改期/], [[{...base,name:'张三'}],/学生/],
    [[{...base,minutes:30}],/时长/], [[{key:base.key,cancelled:true}],/取消/], [[],/未见/]
  ]){
    const state=seed();const draft=state.drafts[0];
    Object.assign(draft,{content:'手写内容',name:'老师已核对',minutes:45,course:'项目二',progress:'90%',note:'保留'});
    const snapshot={...draft};
    const stats=Sync.merge(state,changed,options);
    assert.equal(stats.conflicts,1);assert.equal(stats.created,0);
    assert.equal(state.drafts.length,1);
    assert.match(draft.issue,pattern);
    assert.deepEqual(draft,{...snapshot,issue:draft.issue,updated:options.now});
    assert.equal(Sync.merge(state,changed,options).conflicts,0);
    if(state.events[0].cancelled||state.events[0].missing) {
      state.drafts=[];assert.equal(Sync.make(state,state.events[0]),null);
    }
  }
});
test('部分读取失败或同步窗口外，不标记消失；不保存无关隐私信息',()=>{
  const state=seed();
  Sync.merge(state,Object.assign([],{warnings:['略过异常活动']}),options);
  Sync.merge(state,[],{...options,from:start+1000});
  assert.equal(state.drafts[0].issue,'');
  assert.equal(state.events[0].missing,undefined);
  Sync.merge(state,[{...base,description:'privateinfo',title:base.title+' https://calendar.google.com/private-abc aa@example.com'}],options);
  assert.doesNotMatch(JSON.stringify(state),/private|example\.com/);
});
test('没有姓名时只允许老师手工选择；auto 关闭后再次打开不回填旧约',()=>{
  const state=empty();
  Sync.merge(state,[{...base,name:''}],options);
  assert.equal(state.drafts.length,0);
  assert.equal(Sync.make(state,state.events[0]).name,'');
  const s=empty();
  Sync.merge(s,[base],{...options,auto:false});
  Sync.merge(s,[base],options);
  assert.equal(s.drafts.length,0);
});
test('从 iCal 读取后改期，保留原始草稿、已编辑进度和关联',()=>{
  const ics='BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:e1@example.test\nSUMMARY:一对一 w/ 云舟 周\nDTSTART:20261217T040000Z\nDTEND:20261217T050000Z\nEND:VEVENT\nEND:VCALENDAR';
  const state=empty();
  Sync.merge(state,Calendar.parse(ics,options),options);
  const current=state.drafts[0]; current.progress='30%';
  Sync.merge(state,Calendar.parse(ics.replace('040000Z','060000Z').replace('050000Z','070000Z'),options),options);
  assert.equal(state.events.length,1);assert.equal(state.drafts.length,1);
  assert.equal(current.name,'周云舟');assert.equal(current.progress,'30%');
  assert.equal(current.start,start);assert.equal(state.events[0].start,start+7200000);
  assert.equal(current.issue,'改期待确认');
});
