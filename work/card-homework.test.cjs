'use strict';
// Synthetic native table, memory-only cache, canvas, and clipboard. No portal or filesystem writes.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const bundle=require('node:fs').readFileSync(require('node:path').join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
const teacher='测试教师';
const homework=[
  '重新调整场景中的前景遮挡和主光方向，保留远处山体的轮廓，避免中景与背景的明暗层次混在一起。',
  '用相同机位输出修改前后的对比图，标注本次调整对画面视线引导的影响。'
];
const records=[
  ['模拟甲',12,'别人的课','别人的作业'],
  ['模拟乙',12,'本节灯光反馈','陈旧缓存作业'],
  ['模拟乙',11,'另一节课','另一节课的作业']
].map(([name,hour,content,homework])=>({
  teacher,name,content,homework,start:Date.UTC(2025,1,4,hour-8),dateRaw:'2025/02/04 '+hour+':00',
  course:'项目二',type:'电子游戏',progress:'90%',minutes:60,durationRaw:'1小时'
}));
const detail=value=>'<tr><td class="el-table__expanded-cell" colspan="8">'+
  '<p><b>上节课作业完成情况：</b>上节完成情况</p><p><b>作业布置：</b>'+value+'</p>'+
  '<p><b>备注：</b>不应显示的私密备注</p></td></tr>';
function setup(t,{cached=false,fail=false}={}){
  const html=records.map((r,i)=>
    '<tr class="el-table__row"><td><button type="button" class="el-table__expand-icon'+(i===0?' el-table__expand-icon--expanded':'')+'"></button></td>'+
    '<td>'+r.dateRaw+'</td><td>'+r.name+'</td><td>'+r.course+'<span class="ptype">'+r.type+'</span></td>'+
    '<td>'+r.progress+'</td><td>'+r.durationRaw+'</td><td>'+r.content+'</td><td><button type="button">修改</button></td></tr>'+
    (i===0?detail(r.homework):'')
  ).join('');
  const dom=new JSDOM('<body><div id="app"><div class="topbar"><span class="who">'+teacher+'</span></div>'+
    '<main class="page"><div class="el-table"><table class="el-table__header"><thead><tr><th>上课时间</th><th>学生</th><th>上课内容</th></tr></thead></table>'+
    '<table class="el-table__body"><tbody>'+html+'</tbody></table></div>'+
    '<div class="el-pagination"><span class="el-pagination__total">共 3 条</span><ol class="el-pager"><li aria-current="true">1</li></ol></div>'+
    '<button type="submit">提交上课记录</button></main></div></body>',{
    url:'https://example.invalid/#/my',pretendToBeVisual:true,runScripts:'outside-only'
  });
  const w=dom.window,doc=w.document;
  const expanded=[],unexpected=[],clips=[],images=[],drawn=[],copied=[];
  t.after(()=>{w.close();assert.deepEqual(unexpected,[],'不打开修改表单、不提交、不下载、不联网')});
  const store=JSON.stringify({history:cached?records:[],drafts:[],events:[],prefs:{}});
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.GM_getValue=(k,otherwise)=>k.endsWith(':workspace')?store:otherwise;
  w.GM_registerMenuCommand=w.GM_setValue=()=>{};
  w.GM_xmlhttpRequest=w.fetch=()=>{unexpected.push('联网');throw Error('测试禁止联网')};
  w.HTMLAnchorElement.prototype.click=function(){unexpected.push('下载 '+this.download)};
  w.URL.createObjectURL=()=> 'blob:https://example.invalid/preview';
  w.URL.revokeObjectURL=()=>{};
  w.HTMLCanvasElement.prototype.getContext=()=>({
    fillText:text=>drawn.push(text),measureText:s=>({width:Array.from(s).length*17}),
    fillRect(){},scale(){},translate(){},transform(){},save(){},restore(){}
  });
  w.HTMLCanvasElement.prototype.toBlob=(cb,type)=>{
    const image=new w.Blob(['fake png'],{type});images.push(image);
    queueMicrotask(()=>cb(image));
  };
  w.ClipboardItem=class {constructor(data){this.data=data}};
  Object.defineProperty(w.navigator,'clipboard',{value:{write:async items=>{
    clips.push(items);
    const image=await items[0].data['image/png'];
    copied.push(image);
  }}});
  doc.querySelector('#app').addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(button&&!button.matches('.el-table__expand-icon'))unexpected.push(button.textContent);
  });
  doc.querySelectorAll('tr.el-table__row').forEach((tr,i)=>{
    const icon=tr.querySelector('.el-table__expand-icon');
    icon.addEventListener('click',()=>{
      if(icon.classList.contains('el-table__expand-icon--expanded')){
        if(i!==1)unexpected.push('收起其他记录');
        icon.classList.remove('el-table__expand-icon--expanded');
        if(tr.nextElementSibling?.querySelector('.el-table__expanded-cell'))tr.nextElementSibling.remove();
        return;
      }
      expanded.push(i);
      if(fail)return;
      icon.classList.add('el-table__expand-icon--expanded');
      w.setTimeout(()=>tr.insertAdjacentHTML('afterend',detail(i===1?homework.join('<br>'):records[i].homework)),30);
    });
  });
  // Expose the bundled dispatcher without changing browser-only trusted-click guards.
  w.eval(bundle.slice(0,bundle.lastIndexOf('})();'))+'\nwindow.runAction=dispatch;\n})();');
  const root=doc.querySelector('#maxs-workbench-v1').shadowRoot;
  const row=[...root.querySelectorAll('.lessonRows tbody tr')].find(el=>el.textContent.includes('本节灯光反馈'));
  assert.ok(row?.textContent.includes('模拟乙'));
  assert.deepEqual(expanded,[],'加载列表时不应主动展开记录');
  function invoke(k){
    const button=row.querySelector('[data-do="'+k+'"]');
    assert.ok(button&&!button.disabled,k);
    return w.runAction(button.dataset.do,button.dataset.v);
  }
  return {root,invoke,expanded,clips,copied,images,drawn};
}
for(const cached of [false,true])for(const quick of [false,true]){
  const label=(cached?'同一课时缓存旧作业':'无历史缓存')+(quick?' · 行复制':' · 行预览');
  test(label+'读取选中原站行的最新多行长作业',async t=>{
    const a=setup(t,{cached});
    const pending=a.invoke(quick?'row-quick':'row-card');
    if(quick){
      assert.equal(a.clips.length,1,'必须在点击回调中直接请求剪贴板，不等待详情');
      const source=a.clips[0][0].data['image/png'];
      assert.equal(typeof source?.then,'function','通过 Promise 提供尚未生成的 PNG');
    }
    await pending;
    assert.deepEqual(a.expanded,[1],'只展开所点学生的对应课堂');
    assert.equal(a.images.length,1);
    assert.equal(a.images[0].type,'image/png');
    const text=a.drawn.join('').replace(/\s+/g,'');
    assert.match(text,/模拟乙/);
    assert.match(text,/本节灯光反馈/);
    assert.ok(text.includes('本次作业'+homework.join('')),text);
    assert.doesNotMatch(text,/陈旧缓存作业|别人的作业|模拟甲|另一节课|上节完成情况|私密备注|本次作业—/);
    if(quick){
      assert.equal(a.clips.length,1);
      assert.equal(a.copied.length,1);
      assert.equal(a.copied[0],a.images[0]);
    }else{
      assert.equal(a.clips.length,0);
      assert.ok(a.root.querySelector('#pop img.preview')?.src);
    }
  });
}
test('原站展开失败时，快捷复制不得生成空作业或陈旧作业图片',async t=>{
  const a=setup(t,{cached:true,fail:true});
  let error;
  try{await a.invoke('row-quick')}catch(e){error=e}
  assert.deepEqual(a.expanded,[1]);
  assert.equal(a.images.length,0);
  assert.equal(a.copied.length,0);
  const message=error?.message||a.root.querySelector('#toast').textContent;
  assert.ok(message?.trim(),'需要提示无法读取作业');
  assert.doesNotMatch(message,/已复制|复制成功/);
});
