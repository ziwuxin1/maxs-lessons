'use strict';
// Drive the bundled script with an entirely synthetic form and a memory-only workspace.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const bundle=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
const wait=()=>new Promise(resolve=>setTimeout(resolve,35));
const item=(label,body)=>'<div class="el-form-item"><label class="el-form-item__label">'+label+'</label><div class="el-form-item__content">'+body+'</div></div>';
const combo='<div class="el-select"><input role="combobox"></div>';
const defaults={content:'一对一作业与项目反馈',homework:'根据本次反馈修改并完善项目'};
function vueForm(w,fields){
  // node:test isolates this file in its own process. Vue captures document on import.
  for(const name of ['window','document','Event','HTMLElement','Element','SVGElement','Node','MouseEvent','KeyboardEvent','HTMLInputElement','HTMLTextAreaElement','MutationObserver','FocusEvent','CompositionEvent'])global[name]=w[name];
  for(const name of ['getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])global[name]=w[name].bind(w);
  w.ResizeObserver=global.ResizeObserver=class{observe(){} disconnect(){} unobserve(){}};
  const {createApp,reactive}=require('vue');
  const notes=reactive({...defaults});
  const app=createApp({
    setup:()=>({notes}),
    template:'<el-form label-position="top">'+fields+
      '<el-form-item label="上课内容" required><el-input type="textarea" v-model="notes.content" /></el-form-item>'+
      '<el-form-item label="作业布置" required><el-input type="textarea" v-model="notes.homework" /></el-form-item>'+
      '<button type="submit">提交上课记录</button></el-form>'
  });
  app.use(require('element-plus')).mount(w.document.querySelector('main'));
  return {notes,app};
}
async function mount(t,{draft=false,locked=false,vue=false}={}){
  const fields=
    item('上课时间','<div class="el-date-editor"><input value="2025/05/26 10:00"></div>')+
    item('上课学生',combo)+item('课程名称',combo)+item('上课时长',combo)+item('作品集进度',combo);
  const form='<form class="el-form">'+fields+
    item('上课内容','<div class="el-textarea"><textarea id="content" '+(locked?'readonly':'')+'>'+defaults.content+'</textarea></div>')+
    item('作业布置','<div class="el-textarea"><textarea id="homework" '+(locked?'disabled':'')+'>'+defaults.homework+'</textarea></div>')+
    item('备注','<textarea id="note">保留备注</textarea>')+'<button type="submit">提交上课记录</button></form>';
  const dom=new JSDOM('<body><div id="app"><div class="topbar"><span class="who">模拟教师</span></div><main class="page lesson-page">'+form+'</main></div></body>',{
    url:'https://example.invalid/#/lesson',pretendToBeVisual:true,runScripts:'outside-only'
  });
  const w=dom.window,doc=w.document,writes=[],submitted=[],errors=[],events=[];
  let mounted;
  t.after(()=>{mounted?.app.unmount();w.close()});
  const dlg=w.HTMLDialogElement.prototype;
  dlg.showModal??=function(){this.open=true};
  dlg.close??=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  w.HTMLElement.prototype.scrollIntoView??=()=>{};
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.GM_getValue=(k,fallback)=>fallback;
  w.GM_setValue=(k,v)=>writes.push([k,v]);
  w.GM_registerMenuCommand=()=>{};
  w.GM_xmlhttpRequest=w.fetch=()=>assert.fail('禁止联网');
  w.addEventListener('error',e=>errors.push(e.message));
  if(vue)mounted=vueForm(w,fields);
  doc.querySelector('form').addEventListener('submit',e=>{e.preventDefault();submitted.push(true)});
  doc.querySelector('form').addEventListener('input',e=>{
    if(e.target.tagName==='TEXTAREA')events.push([e.target.id,e.target.value]);
  });
  // jsdom cannot generate trusted clicks. Only modify this ephemeral source string.
  const script=bundle.slice(0,bundle.lastIndexOf('})();')).replace(/!\w+\.isTrusted\b/g,'false');
  w.eval(script+'\nwindow.fixture={newDraft:()=>draftAction("new"),frozen:()=>editDraft({...blankDraft(),status:"done"}),phrases:typeof LessonPhrases==="undefined"?[]:LessonPhrases,read:()=>Portal.read()};\n})();');
  await wait();
  const root=doc.querySelector('#maxs-workbench-v1').shadowRoot;
  if(draft){if(locked)w.fixture.frozen();else w.fixture.newDraft();await wait()}
  const scope=draft?root.querySelector('#edit-fields'):doc.querySelector('form');
  const field=k=>scope.querySelector(draft?'[name="'+k+'"]':'#'+k);
  const values=()=>({content:field('content').value,homework:field('homework').value});
  const input=(el,value)=>{
    el.value=value;
    el.dispatchEvent(new w.Event('input',{bubbles:true,composed:true}));
  };
  const controls=k=>scope.querySelectorAll('span[data-mxl-phrases="'+k+'"]');
  function panel(k){
    assert.equal(controls(k).length,1,'每个可编辑字段只挂载一个常用句入口');
    const sr=controls(k)[0].shadowRoot;
    return selector=>sr.querySelector(selector);
  }
  function open(k){
    const $=panel(k);
    $('[data-open]').click();
    assert.ok($('dialog[open]'));
    return $;
  }
  async function search($,term){
    const box=$('input[type="search"]');
    box.focus();
    input(box,term);
    await wait();
    assert.equal($('input[type="search"]'),box,'输入时应保留搜索框');
    return $('button[data-pick]');
  }
  t.after(()=>{
    assert.deepEqual(errors,[]);
    assert.deepEqual(submitted,[],'常用句不得提交原站表单');
    assert.deepEqual(writes.filter(([k])=>k.endsWith(':workspace')),[],'点选常用句不自动保存');
  });
  return {field,values,input,controls,events,panel,open,search,scope,phrases:w.fixture.phrases,read:w.fixture.read,notes:mounted?.notes};
}
test('Vue + Element Plus：选句和撤销同时更新 v-model 与表单读取结果',async t=>{
  const a=await mount(t,{vue:true});
  const $=a.open('content');
  $('[data-pair]').click();
  (await a.search($,'P4V')).click();
  await wait();
  const record=a.read();
  assert.notEqual(record.content,defaults.content);
  assert.notEqual(record.homework,defaults.homework);
  assert.deepEqual({...a.notes},{content:record.content,homework:record.homework});
  a.panel('content')('[data-undo]').click();
  await wait();
  assert.deepEqual({...a.notes},defaults);
  assert.equal(a.read().content,defaults.content);
  assert.equal(a.read().homework,defaults.homework);
});
for(const draft of [false,true]){
  const label=draft?'新建草稿':'原站上课表单';
  test(label+'：打开、搜索、取消均不改内容，选句仅填写当前栏，之后可手改',async t=>{
    const a=await mount(t,{draft});
    assert.equal(a.scope.querySelectorAll('[data-mxl-phrases]').length,2);
    assert.deepEqual(a.values(),defaults);
    let $=a.open('content');
    assert.equal(await a.search($,'zzzzzzzzzz不存在'),null);
    assert.ok(await a.search($,'Maya'));
    $('[data-cancel]').click();
    assert.deepEqual(a.values(),defaults);
    assert.deepEqual(a.events,[]);
    $=a.open('content');
    assert.equal($('[data-pair]').checked,false);
    (await a.search($,'maya')).click();
    await wait();
    const {content,homework}=a.values();
    assert.equal(homework,defaults.homework);
    assert.notEqual(content,defaults.content);
    assert.ok(a.phrases.some(p=>p.content===content&&/maya/i.test(Object.values(p).join(' '))));
    if(!draft)assert.deepEqual(a.events,[['content',content]]);
    a.input(a.field('content'),content+' 手动补充');
    await wait();
    assert.equal(a.field('content').value,content+' 手动补充');
    if(!draft)assert.equal(a.field('note').value,'保留备注');
  });
  test(label+'：从作业栏勾选配对后填入同一条的两句，撤销恢复两栏',async t=>{
    const a=await mount(t,{draft});
    const $=a.open('homework');
    $('[data-pair]').click();
    (await a.search($,'P4V')).click();
    await wait();
    const {content,homework}=a.values();
    assert.ok(a.phrases.some(p=>p.content===content&&p.homework===homework&&/P4V/i.test(Object.values(p).join(' '))));
    if(!draft){
      assert.ok(a.events.some(([k,v])=>k==='content'&&v===content));
      assert.ok(a.events.some(([k,v])=>k==='homework'&&v===homework));
    }
    a.panel('homework')('[data-undo]').click();
    await wait();
    assert.deepEqual(a.values(),defaults);
  });
  test(label+'：默认保留自写作业并换行追加，可撤销或明确替换',async t=>{
    const a=await mount(t,{draft});
    const old='我的作业第一行\n独立任务';
    a.input(a.field('homework'),old);
    let $=a.open('homework');
    (await a.search($,'UV')).click();
    await wait();
    assert.ok(a.phrases.some(p=>a.field('homework').value===old+'\n'+p.homework));
    assert.equal(a.field('content').value,defaults.content);
    a.panel('homework')('[data-undo]').click();
    assert.equal(a.field('homework').value,old);
    $=a.open('homework');
    $('[data-mode="replace"]').click();
    (await a.search($,'UV')).click();
    await wait();
    assert.ok(a.phrases.some(p=>p.homework===a.field('homework').value));
    assert.notEqual(a.field('homework').value,defaults.homework);
    assert.equal(a.field('content').value,defaults.content);
  });
  test(label+'：只读或禁用的字段没有可操作的入口',async t=>{
    const a=await mount(t,{draft,locked:true});
    for(const key of ['content','homework'])for(const host of a.controls(key)){
      const button=host.shadowRoot?.querySelector('[data-open]');
      assert.ok(host.hidden||!button||button.hidden||button.disabled);
    }
    assert.deepEqual(a.values(),defaults);
  });
}
test('句库覆盖常用短句和 UE5 专题，输入首字母可以找到中文标题',async t=>{
  const a=await mount(t);
  assert.equal(a.phrases.length,72);
  assert.equal(new Set(a.phrases.map(p=>p.group)).size,9);
  for(const k of ['title','content','homework']){
    assert.ok(a.phrases.every(p=>p[k]?.trim()));
    assert.equal(new Set(a.phrases.map(p=>p[k])).size,a.phrases.length);
  }
  const $=a.open('content');
  for(const q of ['UE5','P4V','TrimSheet','白盒','blockout','AI 生图','SD','Lumen','蓝图','Maya','ZBrush','RGB','灯光','场景细化','作品集','cjxh']){
    assert.ok(await a.search($,q),q);
  }
});
test('用户指定追加后再配对仍保留两栏原文，手动编辑后不允许覆盖式撤销',async t=>{
  const a=await mount(t,{draft:true}),$=a.open('content');
  $('[data-mode="append"]').click();
  $('[data-pair]').click();
  assert.equal($('[data-mode="append"]').getAttribute('aria-pressed'),'true');
  (await a.search($,'Lumen')).click();
  for(const k in defaults)assert.ok(a.field(k).value.startsWith(defaults[k]+'\n'));
  a.input(a.field('homework'),'手改作业');
  assert.ok($('[data-undo]').hidden);
  assert.ok(a.panel('homework')('[data-undo]').hidden);
  assert.equal(a.field('homework').value,'手改作业');
});
test('另一栏超出原站字数限制时，两栏都不写入',async t=>{
  const a=await mount(t),$=a.open('content');
  a.field('homework').maxLength=4;
  $('[data-pair]').click();
  (await a.search($,'Lumen')).click();
  assert.deepEqual(a.values(),defaults);
  assert.match($('[role=status]').textContent,/超过/);
});
