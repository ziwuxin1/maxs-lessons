'use strict';
// Synthetic Vue form, date picker and local drafts. Never open the real portal.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
// Distinguish browser-local time from BOTH selectable zones in this isolated test process.
process.env.TZ='Asia/Tokyo';
const teacher='模拟教师';
const winter={utc:'2026-12-31T23:40:00Z',bj:'2027-01-01T07:40',la:'2026-12-31T15:40',local:'2027/01/01 08:40'};
const summer={utc:'2026-07-05T05:15:00Z',bj:'2026-07-05T13:15',la:'2026-07-04T22:15',local:'2026/07/05 14:15'};
const repeated={utc:'2026-11-01T09:30:00Z',bj:'2026-11-01T17:30',la:'2026-11-01T01:30'};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(condition,label,timeout=3200){
  const end=Date.now()+timeout;
  while(!condition()&&Date.now()<end)await wait(30);
  assert.ok(condition(),label);
}
function set(el,value){
  el.value=value;
  const w=el.ownerDocument.defaultView;
  for(const name of ['input','change'])el.dispatchEvent(new w.Event(name,{bubbles:true,composed:true}));
}
function selectClock(scope,zone){
  const button=scope.querySelector('button[data-zone="'+zone+'"]');
  assert.ok(button,'应提供 '+zone+' 时区按钮');
  button.click();
}
function fixture(t){
  const dom=new JSDOM('<body><div id="app"><div class="topbar"><span class="who">'+teacher+'</span></div><main class="lesson-page"></main></div></body>',{
    url:'https://example.invalid/#/lesson',pretendToBeVisual:true,runScripts:'outside-only'
  });
  const w=dom.window,doc=w.document,storage=new Map(),workspace=[],unexpected=[];
  w.HTMLElement.prototype.scrollIntoView??=()=>{};
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.GM_getValue=(k,v)=>storage.has(k)?storage.get(k):v;
  w.GM_setValue=(k,v)=>{storage.set(k,v);if(k.endsWith(':workspace'))workspace.push(JSON.parse(v))};
  w.GM_registerMenuCommand=()=>{};
  w.GM_xmlhttpRequest=w.fetch=()=>{unexpected.push('联网');throw Error('离线测试禁止联网')};
  w.addEventListener('error',e=>unexpected.push(e.message));
  doc.addEventListener('submit',e=>{e.preventDefault();unexpected.push('提交教务表单')},true);
  function start(){
    // jsdom cannot synthesize trusted clicks. Only change the fixture's in-memory script.
    const code=src.slice(0,src.lastIndexOf('})();')).replace(/!\w+\.isTrusted\b/g,'false');
    w.eval(code+'\nwindow.fixture={edit:(start)=>editDraft(blankDraft({name:"模拟学生",start,course:"项目二",progress:"60%"})),read:()=>Portal.read()};\n})();');
    return doc.querySelector('#maxs-workbench-v1').shadowRoot;
  }
  let app;
  function mountVue(){
    for(const key of ['window','document','HTMLElement','Element','SVGElement','Node','Event','MouseEvent','KeyboardEvent','HTMLInputElement','HTMLTextAreaElement','MutationObserver','FocusEvent','CompositionEvent'])global[key]=w[key];
    for(const key of ['getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])global[key]=w[key].bind(w);
    w.ResizeObserver=global.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
    const {createApp,reactive}=require('vue');
    const state=reactive({time:new Date(winter.utc),mode:'new',clicks:0,content:'已填课程内容',homework:'已填作业'});
    const bj=date=>new Date(date.getTime()+8*3600000).toISOString().slice(0,16).replaceAll('-','/').replace('T',' ');
    app=createApp({
      setup:()=>({s:state,bj}),
      template:`
      <el-form label-position="top" :key="s.mode">
        <el-form-item label="上课时间" required>
          <el-date-picker v-model="s.time" type="datetime" format="YYYY/MM/DD HH:mm" />
          <div class="lf-hint">按你电脑的时区填写；对应北京时间 {{ s.time ? bj(s.time) : '' }}</div>
        </el-form-item>
        <el-form-item label="上课学生"><el-select model-value="模拟学生"><el-option value="模拟学生"/></el-select></el-form-item>
        <el-form-item label="课程名称"><el-select model-value="项目二"><el-option value="项目二"/></el-select></el-form-item>
        <el-form-item label="上课时长"><el-select model-value="1小时"><el-option value="1小时"/></el-select></el-form-item>
        <el-form-item label="作品集进度"><el-select model-value="60%"><el-option value="60%"/></el-select></el-form-item>
        <el-form-item label="上课内容"><el-input type="textarea" v-model="s.content"/></el-form-item>
        <el-form-item label="作业布置"><el-input type="textarea" v-model="s.homework"/></el-form-item>
        <el-button @click="s.clicks++">{{ s.mode==='new'?'提交上课记录':'保存修改' }}</el-button>
      </el-form>`
    });
    app.use(require('element-plus')).mount(doc.querySelector('main'));
    return state;
  }
  t.after(()=>{app?.unmount();w.close();assert.deepEqual(unexpected,[])});
  return {w,doc,start,mountVue,workspace};
}
test('真实 Vue + Element Plus：切换时区不改原时间，明确应用后同步本地控件、北京时间和 UTC',async t=>{
  const a=fixture(t);
  const state=a.mountVue();
  a.start();
  const selector='.el-form-item__content span[data-mxl-clock]';
  const native=()=>a.doc.querySelector('.el-date-editor input');
  const check=(expected)=>{
    assert.equal(state.time.getTime(),Date.parse(expected.utc));
    assert.equal(native().value,expected.local);
    assert.ok(a.doc.querySelector('.lf-hint').textContent.includes(expected.bj.replaceAll('-','/').replace('T',' ')));
    assert.equal(a.w.fixture.read().start,Date.parse(expected.utc));
    assert.equal(state.content,'已填课程内容');
    assert.equal(state.homework,'已填作业');
    assert.equal(state.clicks,0);
    assert.equal(a.workspace.length,0);
  };
  for(const [mode,original,desired,zone] of [['new',winter,summer,'la'],['edit',summer,winter,'bj']]){
    state.mode=mode;
    await wait(120);
    assert.equal(a.doc.querySelectorAll(selector).length,1,'新建及修改表单均应挂载唯一时间控件');
    const clock=a.doc.querySelector(selector).shadowRoot;
    const field=()=>clock.querySelector('input[type="datetime-local"]');
    check(original);
    for(const view of ['bj','la','bj',zone]){
      selectClock(clock,view);
      await wait(20);
      assert.equal(field().value,original[view]);
      check(original);
    }
    set(field(),desired[zone]);
    await wait(60);
    // Only the fake form button is clicked. Its handler must be blocked while pending.
    a.doc.querySelector('.el-form button.el-button').click();
    check(original);
    clock.querySelector('button[data-apply]').click();
    await until(()=>state.time?.getTime()===Date.parse(desired.utc),'应用时间应写回 Vue 日期模型');
    await wait(350);
    check(desired);
    selectClock(clock,zone==='la'?'bj':'la');
    await wait(20);
    assert.equal(field().value,zone==='la'?desired.bj:desired.la);
    check(desired);
  }
});
const scenarios=[
  ['跨年冬令时往返',winter,null,winter],
  ['洛杉矶夏令时手改',winter,'la',summer],
  ['北京时间手改',summer,'bj',winter],
  ['秋季回拨后的第二个 01:30 往返',repeated,null,repeated]
];
for(const [label,original,editZone,desired] of scenarios){
  test('本机草稿：'+label+'，仅在点保存后写入正确的绝对时间',async t=>{
    const a=fixture(t),root=a.start();
    a.w.fixture.edit(Date.parse(original.utc));
    const scope=root.querySelector('#edit-fields');
    const date=()=>scope.querySelector('input[type="datetime-local"][name="date"]');
    const content=scope.querySelector('[name="content"]');
    set(content,'尚未保存的场景作业反馈');
    for(const zone of ['bj','la','bj']){
      selectClock(scope,zone);
      await wait(10);
      assert.equal(date().value,original[zone]);
      assert.equal(a.workspace.length,0);
    }
    if(editZone){
      selectClock(scope,editZone);
      set(date(),desired[editZone]);
    }
    for(const zone of ['la','bj','la']){
      selectClock(scope,zone);
      await wait(10);
      assert.equal(date().value,desired[zone]);
      assert.equal(a.workspace.length,0);
      assert.equal(root.querySelector('#edit-fields [name="content"]'),content);
      assert.equal(content.value,'尚未保存的场景作业反馈');
    }
    root.querySelector('[data-do="save-draft"]').click();
    await wait(40);
    assert.equal(a.workspace.length,1,root.querySelector('#toast').textContent);
    assert.equal(a.workspace[0].drafts.length,1);
    const saved=a.workspace[0].drafts[0];
    assert.equal(saved.start,Date.parse(desired.utc));
    assert.equal(saved.status,'draft');
    assert.equal(saved.content,content.value);
  });
}
test('草稿遇到春季跳时不保存，秋季重叠时间由用户明确选取',async t=>{
  const a=fixture(t),root=a.start();
  a.w.fixture.edit(Date.parse(winter.utc));
  const scope=root.querySelector('#edit-fields');
  selectClock(scope,'la');
  const date=scope.querySelector('[name="date"]');
  const save=root.querySelector('[data-do="save-draft"]');
  set(date,'2026-03-08T02:30');
  save.click();
  await wait(30);
  assert.equal(a.workspace.length,0);
  assert.equal(date.validity.valid,false);
  set(date,repeated.la);
  save.click();
  await wait(30);
  assert.equal(a.workspace.length,0);
  const choices=scope.querySelector('.zone-fold select');
  const timestamps=[...choices.options].filter(o=>o.value).map(o=>+o.value);
  assert.deepEqual(timestamps,[Date.parse('2026-11-01T08:30:00Z'),Date.parse(repeated.utc)]);
  set(choices,String(timestamps[1]));
  save.click();
  await wait(30);
  assert.equal(a.workspace.length,1);
  assert.equal(a.workspace[0].drafts[0].start,Date.parse(repeated.utc));
});
