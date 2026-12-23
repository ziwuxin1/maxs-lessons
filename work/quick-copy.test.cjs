'use strict';
// The page, data, clipboard, canvas, download links and directory all stay in memory.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
const teacher='模拟教师';
const history=['模拟甲','模拟乙'].map((name,i)=>({
  teacher,name,start:Date.UTC(2025,1,4-i,4),course:'项目一',minutes:60,progress:'30%',
  content:'课堂反馈'+name,homework:'练习任务'+name
}));
function open(t,{folder=false,denied=false}={}){
  const dom=new JSDOM('<body><div id="app"><div class="topbar"><span class="who">'+teacher+'</span></div></div></body>',
    {url:'https://test.invalid/#/my',pretendToBeVisual:true,runScripts:'outside-only'});
  const w=dom.window;
  t.after(()=>w.close());
  const store=JSON.stringify({history,events:[],drafts:[],prefs:{}});
  const clips=[],downloads=[],files=[],permissions=[],drawn=[],images=[];
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.GM_getValue=(k,fallback)=>k.endsWith(':workspace')?store:fallback;
  w.GM_setValue=w.GM_registerMenuCommand=()=>{};
  w.GM_xmlhttpRequest=w.fetch=()=>assert.fail('禁止联网');
  w.HTMLCanvasElement.prototype.getContext=()=>({
    measureText:s=>({width:Array.from(s).length*17}),fillText:s=>drawn.push(s),
    fillRect(){},scale(){},translate(){},transform(){},save(){},restore(){}
  });
  w.HTMLCanvasElement.prototype.toBlob=(callback,type)=>{
    const png=new w.Blob(['simulated image'],{type});
    images.push(png);
    queueMicrotask(()=>callback(png));
  };
  w.ClipboardItem=class {constructor(data){this.data=data}};
  Object.defineProperty(w.navigator,'clipboard',{value:{write:async items=>{
    clips.push(items);
    if(denied)throw new w.DOMException('模拟用户拒绝','NotAllowedError');
    await items[0].data['image/png'];
  }}});
  w.URL.createObjectURL=()=> 'blob:https://test.invalid/mock';
  w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=function(){downloads.push(this.download)};
  const dir={
    name:'模拟目录',
    queryPermission:async()=>{permissions.push('query');return 'granted'},
    getFileHandle:async(name,opts)=>{
      permissions.push('file');
      if(!opts?.create)throw new w.DOMException('文件不存在','NotFoundError');
      return {
        getFile:async()=>({size:0}),
        createWritable:async()=>({write:async blob=>files.push({name,blob}),close:async()=>{},abort:async()=>{}})
      };
    }
  };
  w.showDirectoryPicker=async()=>{permissions.push('picker');return dir};
  if(folder)w.indexedDB={open(){
    const db={close(){},transaction(){
      const tx={objectStore:()=>({get:()=>({result:dir})})};
      queueMicrotask(()=>tx.oncomplete());
      return tx;
    }};
    const req={result:db};queueMicrotask(()=>req.onsuccess());return req;
  }};
  // JSDOM clicks are untrusted. Expose the original dispatcher without modifying its logic.
  w.eval(src.slice(0,src.lastIndexOf('})();'))+'\nwindow.runAction=dispatch;\n})();');
  const root=w.document.querySelector('#maxs-workbench-v1').shadowRoot;
  const $=sel=>root.querySelector(sel);
  const row=$('.lessonRows tbody tr:nth-child(2)');
  assert.ok(row?.textContent.includes('模拟乙'));
  function invoke(container,key){
    const button=container.querySelector('[data-do="'+key+'"]');
    assert.ok(button&&!button.disabled,key);
    return w.runAction(button.dataset.do,button.dataset.v);
  }
  return {$,row,invoke,clips,downloads,files,permissions,drawn,images};
}
for(const detail of [false,true])for(const folder of [false,true])for(const denied of [false,true]){
  const label=(detail?'详情弹窗':'上课明细行')+(folder?'有保存目录':'未设置目录')+(denied?'且剪贴板被拒绝':'且复制成功');
  test(label+'只尝试一次 PNG 复制，不自动保存或下载',async t=>{
    const a=open(t,{folder,denied});
    if(detail)await a.invoke(a.row,'lesson-detail');
    const target=detail?a.$('#pop'):a.row;
    const action=target.querySelector('[data-do="row-quick"]');
    assert.ok(action);
    const copying=a.invoke(target,'row-quick');
    assert.equal(a.clips.length,1,'应在用户操作时立即请求剪贴板');
    await copying;
    assert.equal(a.clips.length,1);
    assert.equal(a.clips[0].length,1);
    const data=a.clips[0][0].data;
    assert.deepEqual(Object.keys(data),['image/png']);
    const png=await data['image/png'];
    assert.equal(png.type,'image/png');
    assert.ok(png.size>0);
    assert.equal(a.images.length,1);
    assert.equal(png,a.images[0]);
    assert.ok(a.drawn.includes('模拟乙')&&!a.drawn.includes('模拟甲'));
    assert.deepEqual(a.downloads,[]);
    assert.deepEqual(a.permissions,[]);
    assert.deepEqual(a.files,[]);
    const caption=[action.title,action.getAttribute('aria-label'),action.textContent].join(' ');
    assert.match(caption,/复制/);
    assert.doesNotMatch(caption,/保存|下载/);
    assert.match(a.$('#toast').textContent,denied?/未能|失败|拒绝|权限/:/已复制|复制成功/);
  });
}
for(const folder of [false,true])test('预览后明确保存 PNG，'+(folder?'写入指定目录':'触发浏览器下载')+'且不复制',async t=>{
  const a=open(t,{folder});
  await a.invoke(a.row,'row-card');
  assert.deepEqual(a.files,[]);
  assert.deepEqual(a.downloads,[]);
  await a.invoke(a.$('#pop'),'save-img');
  assert.equal(a.clips.length,0);
  assert.equal(a.files.length,folder?1:0);
  assert.equal(a.downloads.length,folder?0:1);
  assert.match(folder?a.files[0].name:a.downloads[0],/模拟乙.*\.png$/);
  if(folder)assert.equal(a.files[0].blob,a.images[0]);
});
