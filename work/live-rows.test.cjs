'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const src = file => fs.readFileSync(path.join(__dirname,file+'.js'),'utf8');
const code = src('live-rows');
const standalone = new Function(code+'\nreturn LiveRows;')();
const {Portal,LiveRows} = new Function('"use strict";\n'+src('portal')+'\n'+code+'\nreturn {Portal,LiveRows};')();
const makeDoc = body => new JSDOM('<!doctype html><html><body>'+body+'</body></html>',{
  url:'https://example.invalid/#/my', pretendToBeVisual:true
}).window.document;
function nativeRow({date='2026/12/17 12:00',name='甲同学',course='项目二',type='电子游戏',duration='1小时',
  progress='90%',content='修改构图',edit='<button id="edit"><span>修改</span></button>'}={}) {
  return '<tr class="el-table__row"><td><button class="el-table__expand-icon"></button></td><td>'+date+
    '</td><td>'+name+'</td><td>'+course+'<span class="ptype">'+type+'</span></td><td>'+progress+
    '</td><td>'+duration+'</td><td>'+content+'</td><td>'+edit+'</td></tr>';
}
const details='<tr><td class="el-table__expanded-cell" colspan="8">'+
  '<p>上节课作业完成情况：已完成</p><p>上课内容：原文：构图与灯光</p><p>作业布置：优化环境光<br>导出对比图</p>'+
  '<p>下节课安排: 角色调整</p><p>备注：仅供教师使用</p></td></tr>';
const pager='<div class="el-pagination"><span class="el-pagination__total">共 1,937 条</span>'+
  '<div class="el-pagination__sizes"><div class="el-select__placeholder">20 条/页</div></div>'+
  '<button class="btn-prev" disabled>上一页</button><ol class="el-pager"><li aria-current="true">1</li><li>2</li></ol>'+
  '<button class="btn-next">下一页</button></div>';
test('已展开时从本次作业读取换行与冒号，不重复点击展开，不读备注或上次作业',async t=>{
  const doc=makeDoc(fixture(nativeRow()+details.replace('作业布置：','<strong>本次作业：</strong>步骤一：')));
  t.after(()=>doc.defaultView.close());
  doc.querySelector('#source').style.display='block';
  let clicks=0;doc.addEventListener('click',()=>clicks++);
  const row=LiveRows.read(doc).rows[0];
  const result=await LiveRows.withDetails(row,doc);
  assert.equal(result.homework,'步骤一：优化环境光\n导出对比图');
  assert.equal(Portal.rows(doc)[0].homework,result.homework);
  assert.equal(clicks,0);
});
test('等候详情时同一行换人或撤换，拒绝使用下一人的作业',async t=>{
  const doc=makeDoc(fixture(nativeRow()));
  t.after(()=>doc.defaultView.close());
  const tr=doc.querySelector('.el-table__row');
  tr.querySelector('.el-table__expand-icon').onclick=()=>{
    tr.cells[2].textContent='乙同学';
    tr.insertAdjacentHTML('afterend',details)
  };
  await assert.rejects(LiveRows.withDetails(LiveRows.read(doc).rows[0],doc),/已变化/);
});
test('离线快照有多条同名同课时记录时，不借用相邻记录的作业',async t=>{
  const doc=makeDoc(fixture(nativeRow()+details+nativeRow()));
  t.after(()=>doc.defaultView.close());
  const snapshot={...LiveRows.read(doc).rows[0],homework:'旧作业'};
  await assert.rejects(LiveRows.withDetails(snapshot,doc),/重名/);
});
function fixture(rows,foot=pager) {
  return '<div class="topbar"><div class="who">模拟教师 <span>老师</span></div></div>'+
    '<div id="source" style="display:none"><div class="el-table"><table class="el-table__header">'+
    '<thead><tr><th></th><th>上课时间</th><th>学生</th><th>课程</th><th>进度</th><th>时长</th><th>上课内容</th></tr></thead></table>'+
    '<table class="el-table__body"><tbody>'+rows+'</tbody></table></div>'+foot+'</div>';
}
test('隐藏的原生表格仍可读取，复用原生按钮，绝不展开、翻页或改写 DOM',()=>{
  const doc=makeDoc(fixture(nativeRow()+details+nativeRow({edit:'',name:'乙同学',duration:'2小时30分钟'})));
  const original=doc.body.innerHTML;
  let clicks=0;
  doc.addEventListener('click',()=>clicks++);
  assert.equal(Portal.rows(doc).length,0);
  const {rows,total,page,pageSize,next,prev}=LiveRows.read(doc);
  assert.equal(rows.length,2);
  assert.equal(rows[0].name,'甲同学');
  assert.equal(rows[0].teacher,'模拟教师');
  assert.equal(rows[0].type,'电子游戏');
  assert.equal(rows[0].course,'项目二');
  assert.equal(rows[0].minutes,60);
  assert.equal(rows[0].progress,'90%');
  assert.equal(rows[0].last,'已完成');
  assert.equal(rows[0].content,'原文：构图与灯光');
  assert.equal(rows[0].homework,'优化环境光\n导出对比图');
  assert.equal(rows[0].next,'角色调整');
  assert.equal(rows[0].note,'仅供教师使用');
  assert.equal(rows[0].edit,doc.getElementById('edit'));
  assert.equal(rows[1].edit,null);
  assert.equal(rows[1].minutes,150);
  assert.equal(rows[1].homework,'');
  assert.equal(rows[1].note,'');
  assert.equal(rows[1].content,'修改构图');
  assert.equal(total,1937);
  assert.equal(page,1);
  assert.equal(pageSize,20);
  assert.equal(next,doc.querySelector('.btn-next'));
  assert.equal(prev,doc.querySelector('.btn-prev'));
  assert.ok(prev.disabled);
  assert.equal(doc.body.innerHTML,original);
  assert.equal(clicks,0);
  doc.defaultView.close();
});
test('西海岸系统时区下使用北京时间处理跨日和夏令时，带偏移的时间不重复换算',()=>{
  const previous=process.env.TZ;
  process.env.TZ='America/Los_Angeles';
  try {
    const dates=['2026/12/17 12:00','2026/01/01 00:01','2026/07/01 12:00',
      '2026-07-01T04:00:00Z','2026-07-01 12:00+0800','2026-06-30 21:00-07:00',
      '2026/02/30 12:00','2026/02/28 24:00',''];
    const doc=makeDoc(fixture(dates.map(date=>nativeRow({date})).join('')));
    const {rows}=LiveRows.read(doc);
    const july=Date.UTC(2026,6,1,4);
    assert.deepEqual(rows.map(r=>r.start),[Date.UTC(2026,11,17,4),Date.UTC(2025,11,31,16,1),july,july,july,july,null,null,null]);
    assert.deepEqual(rows.map(r=>r.dateRaw),dates);
    doc.defaultView.close();
  } finally {if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
test('与可见表格 Portal.rows 一致，保留同名同时间重复行和非标准时长',()=>{
  const durations=['1小时','半小时','1.5小时','1小时半','2个半小时','45分钟','26分','10:00',''];
  const doc=makeDoc(fixture(durations.map(duration=>nativeRow({duration,edit:'',type:'',progress:'10%（立项）'})).join('')));
  doc.querySelector('#source').style.display='block';
  const rows=LiveRows.read(doc).rows;
  assert.equal(rows.length,durations.length);
  assert.deepEqual(rows.map(r=>r.minutes),[60,30,90,90,150,45,26,null,null]);
  assert.deepEqual(rows.map(r=>r.durationRaw),durations);
  assert.deepEqual(rows.map(({edit,dateRaw,...r})=>r),Portal.rows(doc));
  doc.defaultView.close();
});
test('忽略其他表、禁用/歧义修改按钮，支持无分页时的计数和空页面',()=>{
  const foreign='<div class="el-dialog">'+fixture(nativeRow({name:'其他表'}))+'</div>';
  const disabled=nativeRow({edit:'<button disabled>修改</button>'});
  const ambiguous=nativeRow({edit:'<button>修改</button><button>修改</button>'});
  const unrelated=nativeRow({edit:'<button>修改其他数据</button>'});
  const doc=makeDoc(foreign+fixture(disabled+ambiguous+unrelated,'<div>共 3 条上课记录</div>'));
  const result=standalone.read(doc);
  assert.equal(result.rows.length,3);
  assert.ok(result.rows.every(r=>!r.edit && r.name==='甲同学'));
  assert.equal(result.total,3);
  assert.equal(result.page,null);
  assert.equal(result.next,null);
  assert.equal(result.prev,null);
  doc.defaultView.close();
  const empty=makeDoc('<div>共 0 条上课记录</div><p>暂无数据</p>');
  assert.deepEqual(standalone.read(empty),{rows:[],total:0,page:null,pageSize:null,next:null,prev:null});
  empty.defaultView.close();
});
