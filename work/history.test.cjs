'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'history.js'),'utf8');
const Portal = { rows(doc) {
  return doc.state.rows.map(tr => ({...tr.data, homework:tr.open ? '作业' + tr.data.content : ''}));
}};
let now = 0;
const HistoryScan = vm.runInNewContext("'use strict';\n" + source + '\nHistoryScan;',{
  Portal, Date:{now:()=>now}, clearTimeout,
  setTimeout:(fn,ms)=>setTimeout(()=>{now+=ms;fn();},0)
});
function records(n) {
  return Array.from({length:n},(_,i)=>({
    name:'同学'+i,start:1800000000000-i*60000,progress:'30%',teacher:'老师',
    course:'项目一',type:'',minutes:60,durationRaw:'1小时',content:'段落'+i
  }));
}
function mock(input, size=20, opts={}) {
  const n=input.length;
  const state={page:1,nexts:0,expanded:0,total:n,size,pending:0};
  const pages=Math.ceil(n/size);
  const text=textContent=>({textContent});
  function load() {
    state.rows=input.slice((state.page-1)*size,state.page*size).map(data=>{
      const tr={textContent:JSON.stringify(data),open:false,data,
        querySelector(selector){
          if(selector!=='.el-table__expand-icon'||opts.noIcons) return null;
          return {getAttribute:()=>null,click(){
            if(opts.failIcon)throw Error();
            tr.open=!tr.open;state.expanded++;
            if(opts.corrupt) tr.data={...tr.data,name:'异常'};
          }};
        }
      };
      Object.defineProperty(tr,'nextElementSibling',{get(){
        return tr.open?{querySelector:sel=>sel==='.el-table__expanded-cell'?{}:null}:null;
      }});
      return tr;
    });
  }
  load();
  const doc={
    body:text(n?'有数据':'暂无数据'),state,
    querySelector(selector){
      switch(selector) {
        case '.el-pagination__total': return text('共 '+state.total+' 条');
        case '.el-pagination__sizes .el-select__placeholder': return text(size+'条/页');
        case '.el-pager li[aria-current="true"]': return text(String(state.page));
        case '.el-pagination .btn-next':
          return {disabled:state.page>=pages || opts.earlyDisabled, getAttribute:()=>null,
            classList:{contains:()=>false},click(){
              state.nexts++;
              state.page+=opts.skip?2:1;
              if(opts.grow) state.total++;
              state.pending=3;
            }};
        default:return null;
      }
    },
    querySelectorAll(selector) {
      if(selector!=='.el-table__body tr.el-table__row')return [];
      if(state.pending&&!opts.stale&&!--state.pending) load();
      return state.rows;
    }
  };
  return doc;
}
test('195条分10页，页码先变、数据后到，含同名同时间相同内容的跨页重复记录',async()=>{
  const input=records(195);
  input[20]={...input[19]};input[21]={...input[19]};
  const doc=mock(input);
  const progress=[];
  const data=await HistoryScan.collect(doc,(have,total)=>{
    assert.equal(total,195);progress.push(have);
  });
  assert.equal(data.length,195);
  assert.equal(doc.state.nexts,9);
  assert.equal(doc.state.expanded,195);
  assert.deepEqual(progress,[0,20,40,60,80,100,120,140,160,180,195]);
  for(let i=0;i<195;i++){
    assert.equal(data[i].name,input[i].name);
    assert.equal(data[i].homework,'作业'+input[i].content);
  }
});
test('整页同内容换新行时保留所有记录，整数页数不多点一次',async()=>{
  const input=Array(6).fill(records(1)[0]);
  const doc=mock(input,2);
  const data=await HistoryScan.collect(doc);
  assert.equal(data.length,6);
  assert.equal(doc.state.nexts,2);
});
test('空表与无法展开均可读取，单页不翻页', async()=>{
  assert.equal((await HistoryScan.collect(mock([]))).length,0);
  for(const opts of [{noIcons:true},{failIcon:true}]) {
    const doc=mock(records(4),20,opts);
    const data=await HistoryScan.collect(doc);
    assert.equal(data.length,4);
    assert.equal(data[0].homework,'');
    assert.equal(doc.state.nexts,0);
  }
});
test('页码提前变更后数据持续未更新，只点一次，超时中止',async()=>{
  const doc=mock(records(4),2,{stale:true});
  await assert.rejects(HistoryScan.collect(doc),/未完整加载/);
  assert.equal(doc.state.nexts,1);
});
test('页数限制、跳页、行变更、禁用按钮、总数发生变化均拒绝返回部分结果',async()=>{
  await assert.rejects(HistoryScan.collect(mock(records(501),1)),/500 页/);
  await assert.rejects(HistoryScan.collect(mock(records(6),2,{skip:true})),/跳页/);
  await assert.rejects(HistoryScan.collect(mock(records(4),2,{grow:true})),/总数已变化/);
  await assert.rejects(HistoryScan.collect(mock(records(6),2,{earlyDisabled:true})),/翻页状态/);
  await assert.rejects(HistoryScan.collect(mock(records(3),2,{corrupt:true})),/顺序已变化/);
});
test('读完第一页立即取消不会继续翻页',async()=>{
  const doc=mock(records(8),2);
  const abort=new AbortController();
  await assert.rejects(HistoryScan.collect(doc,have=>{if(have)abort.abort();},abort.signal),{name:'AbortError'});
  assert.equal(doc.state.nexts,0);
});

test('后台分页只取摘要，不展开反馈或作业',async()=>{
  const doc=mock(records(41),20);
  const rows=await HistoryScan.collect(doc,()=>{},undefined,{summary:true});
  assert.equal(rows.length,41);
  assert.equal(doc.state.expanded,0);
  assert.equal(doc.state.nexts,2);
  assert.ok(rows.every(r=>!r.homework))
});
