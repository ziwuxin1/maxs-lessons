// Exercise the unmodified packaged userscript and its shadow-root listeners offline.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
const teacher='模拟教师';
const history=[
  ['2025-04-10','Oriole Frost','项目二',60,'80%'],
  ['2025-03-06','龙棋帆','项目一',60,'70%'],
  ['2025-02-09','谭若蓝','项目二',120,'100%'],
  ['2025-02-05','龙云河','项目一',120,'100%'],
  ['2025-01-18','龙云河','项目一',60,'70%'],
  ['2025-01-14','谭若蓝','项目一',60,'10%']
].map(([date,name,course,minutes,progress])=>({
  teacher,name,course,minutes,progress,start:Date.parse(date+'T04:00:00Z'),content:'模拟反馈',homework:'模拟作业'
}));
function open(t){
  const dom=new JSDOM('<body><div id="app"><div class="topbar"><span class="who">'+teacher+'</span></div></div></body>',
    {url:'https://test.invalid/#/my',pretendToBeVisual:true,runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const w=dom.window,menus=[];
  let store=JSON.stringify({history,events:[],drafts:[],prefs:{}});
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.GM_getValue=(k,fallback)=>k.endsWith(':workspace')?store:fallback;
  w.GM_setValue=(k,value)=>{if(k.endsWith(':workspace'))store=value};
  w.GM_registerMenuCommand=(_,fn)=>menus.push(fn);
  w.GM_xmlhttpRequest=w.fetch=()=>assert.fail('禁止联网');
  w.eval(src);
  menus[0]();
  const root=w.document.querySelector('#maxs-workbench-v1').shadowRoot;
  const $=s=>root.querySelector(s);
  const names=()=>[...root.querySelectorAll('#matrix .matrix tbody [data-do="person"]')].map(b=>b.textContent);
  const metrics=()=>[...root.querySelectorAll('.metrics strong')].map(el=>Number(el.textContent));
  const select=(id,v)=>{
    const el=$(id);el.value=v;
    el.dispatchEvent(new w.Event('change',{bubbles:true,composed:true}));
  };
  const input=(value,{el=$('#find'),range,composing=false,inputType='insertText'}={})=>{
    el.focus();el.value=value;
    if(range)el.setSelectionRange(...range);
    el.dispatchEvent(new w.InputEvent('input',{bubbles:true,composed:true,isComposing:composing,inputType}));
  };
  assert.ok($('#find'));
  assert.deepEqual(metrics(),[4,6,8,2]);
  return {w,root,$,names,metrics,select,input};
}

test('看板输入时保留同一搜索框、焦点、反向选区与中间光标',t=>{
  const {root,$,input}=open(t);
  const el=$('#find');
  for(const range of [[1,4,'backward'],[3,3,'none']]){
    input('longyunhe',{el,range});
    assert.equal($('#find'),el);
    assert.equal(root.activeElement,el);
    assert.deepEqual([el.selectionStart,el.selectionEnd,el.selectionDirection],range);
    assert.equal(el.value,'longyunhe');
  }
});
test('中文输入法组词时不筛选，确认候选词后再筛选',t=>{
  const {w,root,$,names,metrics,input}=open(t);
  const el=$('#find'),before=names();
  const composition=(type,data)=>el.dispatchEvent(new w.CompositionEvent(type,{data,bubbles:true,composed:true}));
  el.focus();composition('compositionstart','');
  for(const fragment of ['long','longyun','龙云']){
    composition('compositionupdate',fragment);
    input(fragment,{el,composing:true,inputType:'insertCompositionText'});
    assert.deepEqual(names(),before);
    assert.deepEqual(metrics(),[4,6,8,2]);
    assert.equal(root.activeElement,el);
  }
  composition('compositionend','龙云');
  assert.deepEqual(names(),['龙云河']);
  assert.deepEqual(metrics(),[1,2,3,1]);
  assert.equal($('#find'),el);
  assert.equal(root.activeElement,el);
  input('龙云',{el,inputType:'insertCompositionText'});
  assert.deepEqual(names(),['龙云河']);
});
test('英文逐字输入，空结果时可继续退格并恢复匹配',t=>{
  const {root,$,names,metrics,input}=open(t);
  const el=$('#find');
  for(const char of 'Oriole'){
    input(el.value+char,{el});
    assert.equal(root.activeElement,el);
    assert.ok(names().includes('Oriole Frost'));
  }
  input('Oriolez',{el});
  assert.deepEqual(names(),[]);
  assert.deepEqual(metrics(),[0,0,0,0]);
  assert.equal($('#find'),el);
  input(el.value.slice(0,-1),{el,inputType:'deleteContentBackward'});
  assert.deepEqual(names(),['Oriole Frost']);
  assert.equal(root.activeElement,el);
  input('',{el,inputType:'deleteContentBackward'});
  assert.deepEqual(metrics(),[4,6,8,2]);
});
test('中文片段、全拼、首字母、局部拼音、混拼和带声调输入',t=>{
  const {names,input}=open(t);
  for(const q of ['云河','longyunhe','LYH','yunhe','龙yh','Lóng Yún Hé']){
    input(q);
    assert.deepEqual(names(),['龙云河'],q);
  }
});
test('跳字模糊匹配按姓名顺序支持中文和拼音',t=>{
  const {names,input}=open(t);
  for(const q of ['龙河','longhe']){
    input(q);
    assert.deepEqual(names(),['龙云河'],q);
  }
  input('河龙');
  assert.deepEqual(names(),[]);
});
test('最近上课排序在搜索、无结果和清空后保持',t=>{
  const {$,names,select,input}=open(t);
  select('#sort','last');
  const expected=['Oriole Frost','龙棋帆','谭若蓝','龙云河'];
  assert.deepEqual(names(),expected);
  input('龙');
  assert.deepEqual(names(),['龙棋帆','龙云河']);
  assert.equal($('#sort').value,'last');
  input('不存在的名字');
  assert.deepEqual(names(),[]);
  assert.equal($('#sort').value,'last');
  input('');
  assert.deepEqual(names(),expected);
  assert.equal($('#sort').value,'last');
});
test('搜索叠加月份、课程筛选，指标同步变化，清空搜索保留已有筛选',t=>{
  const {$,names,metrics,select,input}=open(t);
  select('#monthFilter','2025-02');
  assert.deepEqual(metrics(),[2,2,4,2]);
  input('lyh');
  assert.deepEqual(names(),['龙云河']);
  assert.deepEqual(metrics(),[1,1,2,1]);
  input('');
  assert.equal($('#monthFilter').value,'2025-02');
  assert.deepEqual(metrics(),[2,2,4,2]);
  select('#courseFilter','项目一');
  input('谭');
  assert.deepEqual(names(),[]);
  assert.deepEqual(metrics(),[0,0,0,0]);
  input('');
  assert.equal($('#courseFilter').value,'项目一');
  assert.equal($('#monthFilter').value,'2025-02');
  assert.deepEqual(metrics(),[1,1,2,1]);
  select('#monthFilter','');
  assert.deepEqual(metrics(),[3,4,5,1]);
  select('#courseFilter','');
  assert.deepEqual(metrics(),[4,6,8,2]);
});
test('组词时即使输入事件缺少合成标记也不刷新，Escape 不关闭看板',t=>{
  const {w,$,input,names}=open(t);
  const el=$('#find'),before=names();
  el.dispatchEvent(new w.CompositionEvent('compositionstart',{bubbles:true}));
  input('longz',{el});
  el.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.deepEqual(names(),before);
  assert.equal($('#find'),el);
  el.value='龙';
  el.dispatchEvent(new w.CompositionEvent('compositionend',{bubbles:true}));
  assert.equal(names().length,2);
  el.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal($('#find'),el);
});
test('看板标记近似结果，清除搜索后还原趋势、条数和筛选工具',t=>{
  const {$,names,metrics,input}=open(t);
  const chart=$('.trend').innerHTML;
  assert.equal($('#board-clear').hidden,true);
  input('longyunhu');
  assert.deepEqual(names(),['龙云河']);
  assert.match($('#board-count').textContent,/近似匹配/);
  assert.equal($('#board-clear').hidden,false);
  assert.notEqual($('.trend').innerHTML,chart);
  input('lyh');
  assert.doesNotMatch($('#board-count').textContent,/近似匹配/);
  input('');
  assert.equal($('#board-clear').hidden,true);
  assert.equal($('.trend').innerHTML,chart);
  assert.deepEqual(metrics(),[4,6,8,2]);
});
