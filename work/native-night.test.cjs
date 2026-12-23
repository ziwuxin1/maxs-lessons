'use strict';
// Offline fixture for the packaged userscript. No server, site data or active browser.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {JSDOM}=require('jsdom');
const packaged=readFileSync(join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
// jsdom clicks are always untrusted. Only the injected topbar's click guard changes
// in this in-memory copy. The release bundle on disk is read-only.
const fixtureCode=packaged.replace(/(sr\.addEventListener\('click',[\s\S]{0,220}?)!e\.isTrusted(?=[\s\S]{0,220}?k==='site-night')/, '$1false');
const pause=()=>new Promise(r=>setTimeout(r,45));
const teacher='测试教师';
const layout='krecord-v1:'+encodeURIComponent(teacher)+':layout';
const header='<div class="topbar"><span class="brand">教务模拟</span><nav class="topnav"><a>我的上课记录</a></nav><span class="spacer"></span><button>填写上课记录</button><span class="who">'+teacher+' <span>老师</span></span><button>退出</button></div>';
const list='<main class="page"><div class="detail-head"><button>填写上课记录</button></div><table class="el-table__body"><tbody><tr class="el-table__row"><td></td><td>2025/01/06 12:00</td><td>测试学生</td><td>项目一</td><td>30%</td><td>1小时</td><td>测试反馈</td><td></td><td><button id="native-edit">修改</button></td></tr></tbody></table></main>';
const field=(label,html)=>'<div class="el-form-item"><label class="el-form-item__label">'+label+'</label><div class="el-form-item__content">'+html+'</div></div>';
const combo='<div class="el-select"><input role="combobox"></div>';
const form='<main class="page lesson-page"><form class="el-form">'+
  field('上课时间','<div class="el-date-editor"><input value="2025/01/06 12:00"></div>')+
  field('上课学生',combo)+field('课程名称',combo)+field('上课时长',combo)+
  field('作品集进度（很重要，一定要填）',combo)+field('上课内容','<textarea id="notes">已填写的上课内容</textarea>')+
  field('作业布置','<textarea>已填写的作业</textarea>')+'<button type="submit">提交上课记录</button></form></main>';

async function mount(route,markup,run){
  const dom=new JSDOM('<!doctype html><html><head><style id="existing">body{margin:0}</style></head><body><div id="app">'+header+markup+'</div></body></html>',{
    url:'https://example.invalid/#/'+route,pretendToBeVisual:true,runScripts:'outside-only'
  });
  const w=dom.window, doc=w.document, store=new Map([[layout,'old']]), writes=[];
  const errors=[];
  w.matchMedia=media=>({media,matches:false,addEventListener(){},removeEventListener(){}});
  w.GM_getValue=(k,fallback)=>store.has(k)?store.get(k):fallback;
  w.GM_setValue=(k,v)=>{writes.push(k);store.set(k,v)};
  w.GM_deleteValue=k=>store.delete(k);
  w.GM_registerMenuCommand=()=>{};
  w.GM_xmlhttpRequest=()=>{throw Error('测试禁止联网')};
  w.addEventListener('error',e=>errors.push(e.message));
  const native=doc.querySelector('#app'),container=doc.querySelector('.page');
  const slots=()=>[...doc.querySelectorAll('.topbar > span')].map(x=>x.shadowRoot).filter(Boolean);
  const action=key=>slots().map(sr=>sr.querySelector('[data-do="'+key+'"]')).find(Boolean);
  const nightStyle=()=>doc.querySelectorAll('style[data-maxs-host-theme]');
  function assertOriginal(){
    assert.equal(doc.querySelector('#app'),native);
    assert.equal(doc.querySelector('.page'),container);
    assert.notEqual(native.style.display,'none');
    assert.equal(native.hidden,false);
    assert.ok(doc.querySelector('head #existing'));
    assert.equal(store.get(layout),'old');
    assert.ok(!writes.some(k=>k.endsWith(':layout')&&store.get(k)!=='old'));
    assert.equal(slots().length,1,'顶栏应且仅应存在一个按钮组');
    assert.ok(action('site-night'),'顶栏应提供原站明暗切换');
    assert.deepEqual(errors,[]);
  }
  try {
    assert.notEqual(fixtureCode,packaged,'仅在测试副本中识别顶栏点击守卫');
    w.eval(fixtureCode);
    await pause();
    assertOriginal();
    assert.equal(nightStyle().length,0,'日间初始状态不应覆盖原站配色');
    for(const expected of [0,1,0]){
      if(expected!==nightStyle().length){
        action('site-night').click();
        await pause();
      }
      assert.equal(nightStyle().length,expected,expected?'点击后应注入一份原站深色样式':'切回日间应移除原站深色样式');
      assertOriginal();
      run(doc,action,expected);
    }
  } finally {w.close()}
}
test('旧版上课记录 · 顶栏明暗按钮紧邻新版切换，往返后保留原版布局和修改入口',async()=>{
  let original;
  await mount('my',list,(doc,action)=>{
    const toNew=action('modern'),night=action('site-night');
    assert.ok(toNew,'旧版顶栏应保留切到新版按钮');
    assert.ok(night.nextElementSibling===toNew||night.previousElementSibling===toNew,'两个按钮应相邻');
    original??=doc.querySelector('#native-edit');
    assert.ok(original);
    assert.equal(doc.querySelector('#native-edit'),original);
  });
});
test('原站填写页 · 顶栏明暗与草稿按钮共存，切换不重置或提交表单',async()=>{
  let original,submissions=0;
  await mount('lesson',form,(doc,action)=>{
    assert.ok(action('capture'),'保留存为草稿入口');
    assert.ok(action('show-drafts'),'保留草稿箱入口');
    if(!original){
      original=doc.querySelector('.lesson-page .el-form');
      original.addEventListener('submit',e=>{e.preventDefault();submissions++});
      original.querySelector('#notes').value='还没提交的修改';
    }
    assert.equal(doc.querySelector('.lesson-page .el-form'),original);
    assert.equal(doc.querySelector('#notes').value,'还没提交的修改');
    assert.equal(submissions,0);
  });
});

