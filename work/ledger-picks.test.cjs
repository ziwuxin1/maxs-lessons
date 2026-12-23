'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'ledger-picks.js'), 'utf8');
const LedgerPicks = new Function(source + '\n;return LedgerPicks;')();

function example(i) {
  return {
    name:'测试同学' + i % 3, start:Date.UTC(2026,11,21,4) - i * 3600000,
    course:i % 2 ? '项目一':'项目二', content:'项目反馈 ' + i,
    minutes:i % 2 ? 60:90, teacher:'测试老师',
    progress:'30%', homework:'修改并完善项目', note:'', type:'', last:'', next:''
  };
}
const records = n => Array.from({length:n},(_,i)=>example(i));
const fresh = rows => rows.map(r=>({...r}));
function verifyRows(p, expected) {
  const got = p.selected();
  assert.ok(Array.isArray(got));
  assert.equal(got.length,expected.length,'选中条数不正确');
  expected.forEach((r,i)=>assert.equal(got[i],r,'选中结果应按当前列表顺序引用第 '+(i+1)+' 个对象'));
}
function verifyStatus(p, rows, checked, indeterminate) {
  const status = p.status(rows);
  assert.equal(status.checked,checked,'当前页全选状态不正确');
  assert.equal(status.indeterminate,indeterminate,'当前页部分选中状态不正确');
}

test('空结果不能显示为全选，空页操作与清空可重复执行',()=>{
  const p = LedgerPicks();
  p.bind([],'未匹配');
  p.all(); p.page([],true);
  verifyRows(p,[]);
  verifyStatus(p,[],false,false);
  p.page([],false); p.clear(); p.clear();
  verifyStatus(p,[],false,false);
});

test('单行多选、重复勾选和取消。结果按列表顺序返回',()=>{
  const p = LedgerPicks(), rows = records(5);
  p.bind(rows,'全部');
  verifyRows(p,[]);
  verifyStatus(p,rows,false,false);
  p.toggle(rows[4],true); p.toggle(rows[0],true); p.toggle(rows[2],true); p.toggle(rows[4],true);
  verifyRows(p,[rows[0],rows[2],rows[4]]);
  rows.forEach((row,i)=>assert.equal(p.has(row),i % 2===0));
  verifyStatus(p,rows,false,true);
  p.toggle(rows[0],false); p.toggle(rows[0],false);
  verifyRows(p,[rows[2],rows[4]]);
  p.clear();
  verifyRows(p,[]);
  assert.equal(p.has(rows[4]),false);
});

test('本页全选只影响本页，翻页和末页的全选、半选状态彼此独立',()=>{
  const p = LedgerPicks(), rows = records(43);
  const a = rows.slice(0,20), b = rows.slice(20,40), c = rows.slice(40);
  p.bind(rows,'十二月');
  p.toggle(c[1],true); p.page(a,true); p.page(a,true);
  verifyStatus(p,a,true,false);
  verifyStatus(p,b,false,false);
  verifyStatus(p,c,false,true);
  verifyRows(p,[...a,c[1]]);
  p.page(b,true); p.page(a,false);
  verifyRows(p,[...b,c[1]]);
  verifyStatus(p,a,false,false);
  verifyStatus(p,b,true,false);
  p.page(c,true); p.toggle(b[4],false);
  verifyStatus(p,c,true,false);
  verifyStatus(p,b,false,true);
  verifyRows(p,[...b.filter((_,i)=>i!==4),...c]);
});

test('全部筛选结果全选跨页生效，取消单页保留其他页',()=>{
  const p = LedgerPicks(), rows = records(47);
  p.bind(rows,'项目');
  p.all(); p.all();
  verifyRows(p,rows);
  verifyStatus(p,rows,true,false);
  verifyStatus(p,rows.slice(40),true,false);
  p.page(rows.slice(20,40),false);
  verifyRows(p,[...rows.slice(0,20),...rows.slice(40)]);
  verifyStatus(p,rows,false,true);
  p.clear();
  verifyStatus(p,rows,false,false);
  verifyRows(p,[]);
});

test('同名同时间、内容完全相同的记录也能独立勾选，刷新后保留对应序号',()=>{
  const p = LedgerPicks();
  const a = example(0);
  const rows = [a,{...a},{...a,course:'项目三'},example(1),{...a}];
  p.bind(rows,'重复样本');
  p.toggle(rows[1],true); p.toggle(rows[2],true);
  assert.deepEqual(rows.map(r=>p.has(r)),[false,true,true,false,false]);
  verifyStatus(p,rows.slice(0,2),false,true);
  const updated = fresh(rows);
  p.bind(updated,'重复样本');
  verifyRows(p,[updated[1],updated[2]]);
  p.page(updated.slice(3),true);
  verifyRows(p,updated.slice(1));
  p.all(); p.toggle(updated[1],false);
  verifyRows(p,[updated[0],updated[2],updated[3],updated[4]]);
});

test('同一筛选条件下刷新和重新排序，保留选中记录，移除已消失的记录',()=>{
  const p = LedgerPicks(), rows = records(6);
  p.bind(rows,'当前筛选');
  p.toggle(rows[1],true); p.toggle(rows[5],true); p.toggle(rows[3],true);
  const updated = fresh([rows[5],rows[4],rows[3],rows[2],rows[0]]);
  p.bind(updated,'当前筛选');
  verifyRows(p,[updated[0],updated[2]]);
  assert.deepEqual(updated.map(r=>p.has(r)),[true,false,true,false,false]);
});

test('全选只作用于当时已有的记录，刷新新增和追加的重复行默认不勾选',()=>{
  const p = LedgerPicks(), rows = records(3);
  p.bind(rows,'全部'); p.all();
  const update = fresh([example(5),...rows,rows[2]]);
  p.bind(update,'全部');
  assert.deepEqual(update.map(r=>p.has(r)),[false,true,true,true,false]);
  verifyRows(p,update.slice(1,4));
  verifyStatus(p,update,false,true);
  p.all();
  verifyRows(p,update);
});

test('切换筛选即清空，回到原筛选也不会恢复旧选择',()=>{
  const p = LedgerPicks(), rows = records(3);
  p.bind(rows,''); p.all();
  p.bind(rows,'十二月');
  verifyRows(p,[]);
  verifyStatus(p,rows,false,false);
  p.toggle(rows[1],true);
  const refreshed = fresh(rows);
  p.bind(refreshed,'');
  verifyRows(p,[]);
  assert.equal(p.has(refreshed[1]),false);
});

test('两个明细视图的选择互不影响',()=>{
  const a = LedgerPicks(), b = LedgerPicks(), rows = records(4);
  a.bind(rows,'全部'); b.bind(rows,'全部');
  a.all(); b.toggle(rows[2],true);
  verifyRows(a,rows); verifyRows(b,[rows[2]]);
  a.clear();
  verifyRows(b,[rows[2]]);
});

test('Shift 跨页反向勾选和正向取消均包含两个端点，清空后旧锚点失效',()=>{
  const p = LedgerPicks(), rows = records(43);
  p.bind(rows,'全部');
  p.toggle(rows[41],true);
  p.toggle(rows[18],true,true);
  verifyRows(p,rows.slice(18,42));
  p.toggle(rows[20],false);
  p.toggle(rows[40],false,true);
  verifyRows(p,[rows[18],rows[19],rows[41]]);
  p.clear();
  p.toggle(rows[1],true,true);
  verifyRows(p,[rows[1]]);
});

test('原生修改按钮重建不会影响选中状态，旧页面遗留对象的操作无效',()=>{
  const p = LedgerPicks(), rows = records(3);
  const edit = {};
  edit.ownerDocument = edit;
  rows[0].edit = edit;
  p.bind(rows,'页面');
  p.toggle(rows[0],true);
  const current = fresh(rows);
  current[0].edit = null;
  p.bind(current,'页面');
  p.toggle(rows[0],false);
  p.page(rows.slice(1),true);
  verifyRows(p,[current[0]]);
});
