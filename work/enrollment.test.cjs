'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const src=fs.readFileSync(path.join(__dirname,'../outputs/Maxs-Lessons.user.js'),'utf8');
function open(t,storage=new Map(),teacher='模拟甲',names=['云 朵Amy','玫瑰','云 朵Amy'],script=src){
 const dom=new JSDOM('<body><div id="app"><div class="topbar"><span class="who">'+teacher+'</span></div></div></body>',
    {url:'https://test.invalid/#/my',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,slot='krecord-v1:'+encodeURIComponent(teacher)+':';
 const history=names.map((name,i)=>({name,teacher,start:Date.UTC(2026,5,25-i),minutes:60,course:i?'项目二':'项目一',progress:'10%'}));
 storage.set(slot+'workspace',JSON.stringify({history,events:[],drafts:[],prefs:{}}));
 w.GM_getValue=(k,d)=>storage.get(k)??d;
 w.GM_setValue=(k,v)=>storage.set(k,v);
 w.GM_registerMenuCommand=()=>{};
 w.fetch=w.GM_xmlhttpRequest=()=>assert.fail('禁止联网');
 w.matchMedia=()=>({matches:false,addEventListener(){}});
 t.after(()=>w.close());
 w.eval(script.replace(/!\w+\.isTrusted\b/g,'false'));
 const root=w.document.getElementById('maxs-workbench-v1').shadowRoot;
 const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
 const click=(k,v)=>{const b=$('[data-do="'+k+'"]'+(v?'[data-v="'+v+'"]':''));assert.ok(b,k);b.click()};
 function select(s,val){const el=$(s);el.value=val;assert.equal(el.value,val);el.dispatchEvent(new w.Event('change',{bubbles:true}))}
 const tags=()=>all('tbody .classTag').map(e=>e.textContent);
 return {storage,w,$,all,click,select,tags,slot}
}
test('报名班型跨课次共享，重新同步及改写英文大小写和空格后保留，按教师隔离',t=>{
 const {storage,slot,click,select,tags}=open(t);
 const initial=storage.get(slot+'workspace');
 assert.deepEqual(tags(),['未分类','未分类','未分类']);
 click('edit-class');select('[data-class-name]','留学班');click('save-class');
 assert.deepEqual(tags(),['留学班','未分类','留学班']);
 assert.equal(storage.get(slot+'workspace'),initial);
 assert.deepEqual(open(t,storage,'模拟甲',['云朵AMY','云朵']).tags(),['留学班','未分类']);
 assert.deepEqual(open(t,storage,'模拟乙',['云朵AMY']).tags(),['未分类']);
});
test('批量分班、按班筛选、联动统计、切换组清空勾选及导出班型',async t=>{
 const {w,$,all,click,select,tags}=open(t);
 click('tab','board');click('manage-classes');
 assert.equal(all('[data-class-name]').length,2);
 select('[data-class-name="玫瑰"]','单项目');select('[data-class-name="云 朵Amy"]','双项目');click('save-class');
 assert.equal($('[data-do="by-class"][data-v="双项目"] b').textContent,'1');
 click('by-class','双项目');
 assert.deepEqual(tags(),['双项目']);
 assert.deepEqual(all('.metrics strong').map(e=>e.textContent),['1','2','2','0']);
 select('#courseFilter','项目二');assert.equal(all('.metrics strong')[1].textContent,'1');
 click('person');assert.deepEqual(tags(),['双项目']);
 click('clear');assert.equal(tags().length,2);
 click('tab','records');click('ledger-all');select('#classFilter','单项目');
 assert.deepEqual(tags(),['单项目']);assert.equal($('[data-pick-row]').checked,false);
 assert.equal($('.totals b').textContent,'1');
 let blob;w.URL.createObjectURL=b=>{blob=b;return 'blob:test'};w.HTMLAnchorElement.prototype.click=()=>{};
 click('ledger-csv');
 const csv=await new Promise(resolve=>{const r=new w.FileReader();r.onload=()=>resolve(r.result);r.readAsText(blob)});
 assert.match(csv,/报名班型/);assert.match(csv,/单项目/);assert.doesNotMatch(csv,/云 朵/);
 click('filters-off');assert.equal(tags().length,3)
});
test('自定义组使用纯文本，可取消、保存和清除，不用课程名推断',t=>{
 const {$,click,select,tags}=open(t);
 click('edit-class');select('[data-class-name]','单项目');click('close');
 assert.equal(tags()[0],'未分类');
 const val='<b>夏季班</b>';
 click('edit-class');$('#newClass').value=val;click('add-class');click('save-class');
 assert.equal(tags()[0],val);assert.equal($('.classTag b'),null);
 select('#classFilter',val);assert.equal(tags().length,2);
 click('edit-class');select('[data-class-name]','未分类');click('save-class');
 assert.equal(tags().length,0);click('filters-off');assert.deepEqual(tags(),['未分类','未分类','未分类']);
});
test('不同窗口改动同一学生时阻止覆盖',async t=>{
 const {storage,click,select,$}=open(t);
 click('edit-class');select('[data-class-name]','待核对');
 const b=open(t,storage);b.click('edit-class');b.select('[data-class-name]','求职班');b.click('save-class');
 click('save-class');await new Promise(r=>setImmediate(r));
 assert.match($('#toast').textContent,/其他窗口/);assert.equal(open(t,storage).tags()[0],'求职班');
});
test('隐藏后排除课次、下拉和统计，详情卡片仍指向原记录，支持恢复',t=>{
 const {storage,slot,click,select,tags,$,all}=open(t);
 const initial=storage.get(slot+'workspace');
 click('edit-class');select('[data-class-name]','单项目');
 $('[data-hide-name]').checked=true;click('save-class');
 assert.equal(tags().length,1);
 click('tab','board');assert.equal($('#student').options.length,2);
 assert.deepEqual(all('.metrics strong').map(e=>e.textContent),['1','1','1','0']);
 click('person');assert.equal($('[data-do="details-card"]').dataset.v,'1');
 assert.equal(storage.get(slot+'workspace'),initial);
 const b=open(t,storage);assert.equal(b.tags().length,1);
 b.click('tab','board');b.click('manage-classes');b.$('[data-show-name]').checked=true;b.click('save-class');
 assert.equal(b.tags().length,2);assert.ok(b.tags().includes('单项目'))
});
test('全部隐藏仍可在管理班型中恢复',t=>{
 const {click,$,tags}=open(t,new Map(),'示例老师',['示例姓名']);
 click('edit-class');$('[data-hide-name]').checked=true;click('save-class');click('tab','board');
 click('manage-classes');$('[data-show-name]').checked=true;click('save-class');
 assert.deepEqual(tags(),['未分类'])
});
test('同一人两种姓名合并统计课次并保留原记录、班型与正确详情',t=>{
 const slot='krecord-v1:'+encodeURIComponent('模拟甲')+':enrollments';
 const storage=new Map([[slot,JSON.stringify([{name:'别名',aliasOf:'本名'},{name:'本名',group:'留学班'},{name:'隐藏',hidden:true}])]]);
 const {all,click,$,tags}=open(t,storage,'模拟甲',['隐藏','本名','别名']);
 assert.deepEqual(tags(),['留学班','留学班']);
 assert.deepEqual(all('.student b').map(el=>el.textContent),['本名','本名']);
 click('tab','board');assert.equal($('#student').options.length,2);
 assert.deepEqual(all('.metrics strong').map(e=>e.textContent),['1','2','2','0']);
 click('manage-classes');assert.equal(all('[data-class-name]').length,1);click('close');
 click('person');assert.deepEqual(all('[data-do="details-card"]').map(el=>el.dataset.v),['1','2']);
 assert.ok(storage.get(slot.replace('enrollments','workspace')).includes('别名'));
});
test('学生记录独立班型列、同班按节数、反向排序和个人列宽记忆',t=>{
 const names=['刘甲','周乙','李丙','钱丁','周乙','张戊'];
 const a=open(t,new Map(),'看板教师',names);
 a.storage.set(a.slot+'enrollments',JSON.stringify(['单项目','留学班','留学班','校内组','未分类'].map((group,i)=>({name:[...new Set(names)][i],group}))));
 a.click('tab','board');
 const rows=()=>a.all('.matrix [data-do="person"]').map(e=>e.textContent);
 assert.deepEqual(rows(),['周乙','李丙','刘甲','钱丁','张戊']);
 assert.equal(a.all('.matrix .colGrip').length,7);
 assert.equal(a.all('.matrix td:nth-child(2) .classTag').length,5);
 assert.equal(a.all('.matrix td:first-child .bookStudent').length,5);
 a.click('matrix-sort','group');
 assert.deepEqual(a.tags(),['未分类','校内组','单项目','留学班','留学班']);
 assert.equal(a.$('.matrix th:nth-child(2)').getAttribute('aria-sort'),'descending');
 const h=a.$('[data-resize="group"]');
 h.parentElement.getBoundingClientRect=()=>({width:164});
 h.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 const b=open(t,a.storage,'看板教师',names);b.click('tab','board');
 assert.deepEqual(b.tags(),a.tags());
 assert.equal(b.$('[data-col="group"]').style.width,'172px');
 const c=open(t,a.storage,'其他人',names);c.click('tab','board');
 assert.notEqual(c.$('[data-col="group"]').style.width,'172px');
 b.click('reset-widths');
 assert.equal(b.$('[data-col="group"]').style.width,c.$('[data-col="group"]').style.width);
 b.select('#sort','count');assert.equal(b.$('.matrix [data-do="person"]').textContent,'周乙');
 b.click('by-class','留学班');assert.deepEqual(b.tags(),['留学班','留学班'])
});

test('学生记录自动适配旧版超宽偏好，缩放、重排和拖动后保留完整日期列',t=>{
 const a=open(t),key=a.slot+'board-layout';
 const saved=JSON.stringify({widths:{heat:1065,course:465,last:560},sort:'group'});
 a.storage.set(key,saved);
 const b=open(t,a.storage);
 let width=2066;
 const descriptor=Object.getOwnPropertyDescriptor(b.w.Element.prototype,'clientWidth');
 Object.defineProperty(b.w.Element.prototype,'clientWidth',{configurable:true,get(){
   return this.matches('#matrix-results .grid-scroll')?width:descriptor.get.call(this)
 }});
 b.click('tab','board');
 const total=()=>b.all('.matrix col').reduce((s,c)=>s+parseInt(c.style.width),0);
 const date=()=>parseInt(b.$('[data-col="last"]').style.width);
 assert.equal(total(),2066);assert.ok(date()>=116);
 assert.equal(b.storage.get(key),saved);
 for(width of [1682,1092,983,880,2066]){
   b.click('matrix-sort','group');
   assert.equal(total(),width);assert.ok(date()>=116);
   assert.deepEqual(JSON.parse(b.storage.get(key)).widths,JSON.parse(saved).widths)
 }
 const h=b.$('[data-resize="course"]');
 h.parentElement.getBoundingClientRect=()=>({width:415});
 h.dispatchEvent(new b.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 assert.equal(total(),width);assert.equal(b.$('[data-col="course"]').style.width,'423px');
 width=600;b.click('matrix-sort','last');
 assert.ok(b.$('.compactMatrix'));assert.equal(date(),116);
});

test('学生看板列序按老师保存，表头、内容、宽度和排序一致，恢复列序只改变位置',t=>{
 const a=open(t),key=a.slot+'board-layout';
 const pref={widths:{group:175},sort:'group',sequence:['group','group','invalid','name','last']};
 a.storage.set(key,JSON.stringify(pref));
 const b=open(t,a.storage);b.click('tab','board');
 const check=(app,expected)=>{
   assert.deepEqual(app.all('.matrix col').map(el=>el.dataset.col),expected);
   for(const row of app.all('.matrix tr'))assert.deepEqual([...row.children].map(el=>el.dataset.column),expected);
   assert.equal(app.$('td[data-column="group"] .classTag').textContent,'未分类');
   assert.ok(app.$('td[data-column="name"] .bookStudent'));
   assert.equal(app.$('[data-col="group"]').style.width,'175px')
 };
 check(b,['group','name','last','count','time','heat','course']);
 b.$('th[data-column="group"] button').dispatchEvent(new b.w.KeyboardEvent('keydown',{key:'ArrowRight',altKey:true,bubbles:true}));
 b.click('matrix-sort','time');
 const expected=['name','group','last','count','time','heat','course'];
 check(b,expected);
 const c=open(t,b.storage);c.click('tab','board');check(c,expected);
 c.click('reset-order');
 check(c,['name','group','count','time','heat','course','last']);
 assert.equal(c.$('#sort').value,'time');
 assert.equal(c.$('[data-do="reset-order"]').hidden,true);
 assert.equal(c.storage.get(a.slot+'workspace'),a.storage.get(a.slot+'workspace'))
});

test('上课记录独立记忆列序和列宽，勾选、搜索、分页和恢复布局保持正确的行',t=>{
 const names=Array.from({length:24},(_,i)=>'学员'+i);
 const a=open(t,new Map(),'记录老师',names);
 const {w,$,all,click,storage,slot}=a;
 const source=storage.get(slot+'workspace');
 const keys=app=>app.all('.lessonRows th[data-column]').map(th=>th.dataset.column);
 const defaults=keys(a);
 assert.equal(defaults.length,8);
 $('[data-pick-row="0"]').click();
 const command=(sel,key,altKey=false)=>$(sel).dispatchEvent(new w.KeyboardEvent('keydown',{key,altKey,bubbles:true}));
 command('.lessonRows th[data-column="group"]','ArrowLeft',true);
 const moved=['group','name',...defaults.slice(2)];
 assert.deepEqual(keys(a),moved);
 assert.equal($('.lessonRows tbody td:first-child input').checked,true);
 const h=$('.lessonRows [data-resize="group"]');
 h.parentElement.getBoundingClientRect=()=>({width:133});
 command('.lessonRows [data-resize="group"]','ArrowRight');
 assert.equal($('.lessonRows col[data-col="group"]').style.width,'141px');
 click('ledger-page','2');
 assert.deepEqual(keys(a),moved);
 assert.equal($('.lessonRows tbody td[data-column="name"] b').textContent,'学员20');
 assert.equal($('[data-pick-row="0"]').checked,false);
 click('ledger-page','1');
 assert.equal($('[data-pick-row="0"]').checked,true);
 $('#query').value='学员16';$('#query').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.deepEqual(keys(a),moved);
 assert.equal(all('.lessonRows tbody tr').length,1);
 assert.equal($('.lessonRows tbody td[data-column="name"] b').textContent,'学员16');
 assert.equal(storage.get(slot+'workspace'),source);
 assert.equal(storage.has(slot+'board-layout'),false);
 const b=open(t,storage,'记录老师',names);
 assert.deepEqual(keys(b),moved);
 assert.equal(b.$('.lessonRows col[data-col="group"]').style.width,'141px');
 b.click('reset-order');assert.deepEqual(keys(b),defaults);
 assert.equal(b.$('.lessonRows col[data-col="group"]').style.width,'141px');
 b.click('reset-widths');assert.equal(b.$('.lessonRows col[data-col="group"]').style.width,'112px');
 b.click('tab','board');assert.equal(b.$('.matrix th').dataset.column,'name');
 assert.equal(b.$('.matrix col[data-col="group"]').style.width,'116px')
});

test('明细每页条数按教师保存，切换回到第一页并保留选择，尾页序号正确',t=>{
 const names=Array.from({length:203},(_,i)=>'学员'+i);
 const {storage,$,all,select,click,slot}=open(t,new Map(),'分页',names);
 const count=()=>all('.lessonRows tbody tr').length;
 assert.deepEqual(all('#ledgerSize option').map(o=>o.value),['20','50','100','200']);
 assert.equal(count(),20);
 click('ledger-page','2');
 $('[data-pick-row="0"]').click();
 for(const n of [50,100,200]){
   select('#ledgerSize',String(n));
   assert.equal(count(),n);
   assert.equal($('.paging .sel').textContent,'1');
   assert.equal($('[data-pick-row="20"]').checked,true);
   click('ledger-page','2');
   assert.match($('[data-pick-row="0"]').getAttribute('aria-label'),new RegExp('第 '+(n+1)+' 条$'))
 }
 assert.equal(count(),3);
 assert.ok($('.paging [aria-label="下一页"]').disabled);
 click('ledger-project','项目一');assert.equal(count(),1);
 assert.equal(open(t,storage,'分页').$('#ledgerSize').value,'200');
 assert.equal(open(t,storage,'其他').$('#ledgerSize').value,'20');
 storage.set(slot+'ledger-size',-1);
 assert.equal(open(t,storage,'分页').$('#ledgerSize').value,'20')
});

test('上课明细七列表头独立跨页排序、方向记忆、选中项跟随记录',t=>{
 const names=Array.from({length:23},(_,i)=>'学生'+(23-i));
 const a=open(t,new Map(),'排序测试',names);
 const {storage,slot,$,all,click,select}=a;
 const original=storage.get(slot+'workspace');
 const first=()=>$('.lessonRows tbody .student b').textContent;
 const sort=k=>click('ledger-sort',k);
 const dir=k=>$('.lessonRows th[data-column="'+k+'"]').getAttribute('aria-sort');
 assert.equal(all('.lessonRows [data-do="ledger-sort"]').length,7);
 assert.equal(dir('date'),'descending');
 assert.equal(first(),'学生23');
 $('[data-pick-row="0"]').click();
 click('ledger-page','2');
 sort('name');
 assert.equal(first(),'学生1');
 assert.equal(dir('name'),'ascending');
 assert.equal($('.paging .sel').textContent,'1');
 assert.equal(all('[data-pick-row]:checked').length,0);
 click('ledger-page','2');
 assert.equal($('[data-pick-row]:checked').closest('tr').querySelector('.student b').textContent,'学生23');
 sort('name');assert.equal(dir('name'),'descending');assert.equal(first(),'学生23');
 assert.ok($('[data-pick-row="0"]').checked);
 sort('date');sort('date');assert.equal(first(),'学生1');
 click('ledger-project','项目二');sort('name');assert.equal(first(),'学生1');sort('name');assert.equal(first(),'学生22');
 assert.equal(storage.get(slot+'workspace'),original);
 assert.equal(storage.has(slot+'board-layout'),false);
 const b=open(t,storage,'排序测试',names);
 assert.equal(b.$('.lessonRows th[data-column="name"]').getAttribute('aria-sort'),'descending');
 assert.equal(b.$('.lessonRows tbody .student b').textContent,'学生23')
});
test('上课明细按班型顺序、百分比、分钟和文本排序，空值始终放在末尾',t=>{
 const a=open(t,new Map(),'班型排序',['学生1','学生2','学生3','学生4']);
 const {storage,slot,click,all}=a;
 const s=JSON.parse(storage.get(slot+'workspace'));
 s.history.forEach((r,i)=>Object.assign(r,{
   progress:['9%','99%','','20%'][i],minutes:[90,null,120,30][i],
   course:['课程10','课程3','课程1','课程2'][i],content:['点评1','点评10','点评2',''][i]
 }));
 storage.set(slot+'workspace',JSON.stringify(s));
 storage.set(slot+'enrollments',JSON.stringify(s.history.map((r,i)=>({name:r.name,group:['求职班','单项目','留学班','双项目'][i]}))));
 click('tab','records');
 const check=(k,order)=>{
   click('ledger-sort',k);
   assert.deepEqual(all('.lessonRows tbody .student b').map(el=>Number(el.textContent.slice(-1))),order,k)
 };
 check('group',[3,2,4,1]);check('group',[1,4,2,3]);
 check('progress',[2,4,1,3]);check('progress',[1,4,2,3]);
 check('duration',[3,1,4,2]);check('duration',[4,1,3,2]);
 check('course',[3,4,2,1]);check('feedback',[1,3,2,4]);check('feedback',[2,3,1,4])
});

test('草稿箱跨状态记住列顺序和排序，勾选跟随草稿 ID，视图操作不写入草稿',t=>{
 const seed=open(t),{storage,slot}=seed;
 const state=JSON.parse(storage.get(slot+'workspace'));
 state.drafts=['draft','draft','draft','unknown','done','trash'].map((status,i)=>({
   id:'sample'+i,teacher:'模拟甲',name:'测试'+(6-i),course:'项目一',status,updated:1,
   start:Date.UTC(2025,6,1+i,0),minutes:[30,120,90,60,30,45][i],progress:['100%','30%','80%','10%','20%','60%'][i],
   content:'本节课'+i,homework:'提交作业',type:'电子游戏',issue:i===2?'需核对课程':''
 }));
 const original=JSON.stringify(state);
 storage.set(slot+'workspace',original);
 seed.click('tab','draft');
 const keys=app=>app.all('.draftRows th[data-column]').map(e=>e.dataset.column);
 const {click,$,all,w}=seed;
 const names=()=>all('.draftRows [data-column="name"] b').map(e=>e.textContent);
 assert.equal(all('[data-do="draft-sort"]').length,7);
 assert.ok($('[data-check="sample2"]').disabled);
 $('[data-check="sample0"]').click();
 click('draft-sort','duration');assert.deepEqual(names(),['测试5','测试4','测试6']);
 click('draft-sort','duration');assert.deepEqual(names(),['测试6','测试4','测试5']);
 click('draft-sort','progress');assert.deepEqual(names(),['测试6','测试4','测试5']);
 assert.equal($('[data-check]:checked').dataset.check,'sample0');
 const originalOrder=keys(seed);
 const key=(el,k,altKey=false)=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,altKey,bubbles:true}));
 key($('[data-do="draft-sort"][data-v="course"]'),'ArrowLeft',true);
 const moved=['course','name',...originalOrder.slice(2)];
 assert.deepEqual(keys(seed),moved);
 assert.ok($('.draftRows tbody td:first-child input'));
 const handle=$('[data-resize="name"]');
 handle.parentElement.getBoundingClientRect=()=>({width:132});
 key(handle,'ArrowRight');assert.equal($('.draftRows col[data-col="name"]').style.width,'140px');
 assert.equal($('[data-check]:checked').dataset.check,'sample0');
 for(const k of ['unknown','done','trash','draft']){
   click('bucket',k);assert.deepEqual(keys(seed),moved);
   assert.equal($('.draftRows tbody tr').cells.length,k==='draft'?9:8);
   assert.equal($('.draftRows tbody td[data-column="course"]').textContent,'项目一')
 }
 assert.equal(storage.get(slot+'workspace'),original);
 assert.ok(!storage.has(slot+'board-layout')&&!storage.has(slot+'ledger-layout'));
 const prefs=storage.get(slot+'draft-layout');
 const b=open(t,new Map([[slot+'draft-layout',prefs]]));
 b.storage.set(slot+'workspace',original);b.click('tab','draft');
 assert.deepEqual(keys(b),moved);
 assert.equal(b.$('.draftRows th[data-column="progress"]').getAttribute('aria-sort'),'descending');
 b.click('reset-order');assert.deepEqual(keys(b),originalOrder);
 assert.equal(b.$('.draftRows col[data-col="name"]').style.width,'140px');
 b.click('reset-widths');assert.equal(b.$('.draftRows col[data-col="name"]').style.width,'132px')
});

test('教务新增一条且首页衔接缓存，翻页不打开任务、不加载内嵌页或重绘概览',t=>{
 const names=Array.from({length:39},(_,i)=>'同学'+i);
 const {w,$,click,all,select,storage,slot}=open(t,new Map(),'快速翻页',names);
 const saved=storage.get(slot+'workspace');
 const rows=[{name:'新增',start:Date.UTC(2026,5,26)},...JSON.parse(saved).history.slice(0,19)];
 const table=w.document.createElement('div');
 table.innerHTML='<table class="el-table__body"><tbody>'+rows.map(r=>'<tr class="el-table__row"><td></td><td>'+new Date(r.start).toISOString().slice(0,10).replaceAll("-","/")+' 08:00</td><td>'+r.name+'</td><td>'+(r.course||'项目一')+'</td><td>10%</td><td>1小时</td><td></td></tr>').join('')+'</tbody></table><div class="el-pagination"><span class="el-pagination__total">共40条</span><div class="el-pager"><li class="is-active">1</li></div></div>';
 w.document.querySelector('#app').appendChild(table);click('tab','records');
 const overview=$('.overview');
 assert.equal($('#hits').textContent,'40 条');
 click('ledger-page','2');
 assert.equal($('.lessonRows tbody .student b').textContent,'同学19');
 select('#ledgerSize','200');
 assert.equal(all('.lessonRows tbody tr').length,40);
 assert.equal($('.overview'),overview);
 assert.equal($('iframe,[role="dialog"]'),null);
 assert.equal(storage.get(slot+'workspace'),saved)
});

test('上课明细按课次区分完成状态，项目计数和搜索联动，切换清掉跨页选择',t=>{
 const {w,$,all,click,storage,slot}=open(t,new Map(),'项目老师',['同学甲','同学甲','同学乙','同学丙','同学丁']);
 const s=JSON.parse(storage.get(slot+'workspace'));
 s.history.forEach((r,i)=>Object.assign(r,{progress:['100%','90%','100%','N/A',''][i],course:['项目一','项目一','项目二','单项目',''][i]}));
 const original=JSON.stringify(s);storage.set(slot+'workspace',original);click('tab','records');
 const counts=()=>all('.progressTabs b').map(b=>+b.textContent);
 const names=()=>all('.lessonRows .student b').map(b=>b.textContent);
 assert.deepEqual(counts(),[3,2]);
 assert.deepEqual(names(),['同学甲','同学丙','同学丁']);
 assert.deepEqual(all('.ledgerFilters .classTabs b').map(b=>+b.textContent),[3,1,0,1,1]);
 click('ledger-project','项目一');assert.deepEqual(counts(),[1,1]);
 assert.equal($('.meter').textContent,'90%');click('ledger-all');
 click('ledger-status','done');assert.equal($('.meter.complete').textContent,'100%');
 assert.equal($('[data-pick-row]').checked,false);
 assert.deepEqual(names(),['同学甲']);
 click('ledger-project','项目二');assert.deepEqual(names(),['同学乙']);
 click('filters-off');assert.deepEqual(names(),['同学甲','同学乙']);
 $('#query').value='同学乙';$('#query').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.deepEqual(counts(),[0,1]);assert.deepEqual(names(),['同学乙']);
 click('ledger-status','active');assert.equal($('.lessonRows'),null);
 click('filters-off');click('ledger-project','未填课程');assert.deepEqual(names(),['同学丁']);
 click('tab','board');assert.equal(all('.matrix .pbar.complete').length,2);
 click('person','同学甲');assert.equal(all('.details .pbar.complete').length,1);
 assert.equal($('.details .pbar:not(.complete) b').textContent,'90%');
 assert.equal(storage.get(slot+'workspace'),original)
});

test('个人课程名称按教师、学生、北京时间和原课程匹配，不覆盖其他课次或源记录',t=>{
 const label={name:'同学甲',bj:'2026-06-25 08:00',from:'项目一',to:'求职规划'};
 const seed={teacher:'标签教师',courseLabels:[label,{name:'同学乙',bj:'2026-06-24 08:00',from:'',to:'留学'}]};
 const script=src.replace('const initialRoster=null;',()=> 'const initialRoster='+JSON.stringify(seed)+';');
 const app=open(t,new Map(),seed.teacher,['同学甲','同学乙','同学甲'],script);
 const {storage,slot,$,all,click,select}=app;
 const state=JSON.parse(storage.get(slot+'workspace'));
 state.history[1].course='（未填课程）';
 state.history[2].course='项目一';
 const raw=JSON.stringify(state);storage.set(slot+'workspace',raw);
 click('tab','records');
 const courses=()=>all('.lessonRows td[data-column="course"]').map(c=>c.textContent);
 assert.deepEqual(courses(),['求职规划','未填课程','项目一']);
 click('ledger-project','求职规划');assert.deepEqual(courses(),['求职规划']);
 click('timezone','la');assert.deepEqual(courses(),['求职规划']);
 click('tab','board');select('#courseFilter','未填课程');
 assert.equal($('.pbar span').textContent,'未填课程');
 assert.equal(storage.get(slot+'workspace'),raw);
 const other=open(t,storage,'另一教师',['同学甲'],script);
 assert.equal(other.$('.lessonRows td[data-column="course"]').textContent,'项目一');
 state.history[0].course='项目三';storage.set(slot+'workspace',JSON.stringify(state));
 click('tab','records');click('filters-off');
 assert.deepEqual(courses(),['项目三','未填课程','项目一'])
});

test('学生记录卡内进度按最近一节课计人，筛选可联动且保留学生的早期课次',t=>{
 const {w,storage,slot,$,all,select,click}=open(t,new Map(),'看板老师',['同学甲','同学甲','同学乙','同学乙','同学丙']);
 const state=JSON.parse(storage.get(slot+'workspace'));
 ['100%','50%','30%','100%','N/A'].forEach((v,i)=>state.history[i].progress=v);
 storage.set(slot+'workspace',JSON.stringify(state));
 storage.set(slot+'enrollments',JSON.stringify([{name:'同学甲',group:'留学班'},{name:'同学乙',group:'留学班'}]));
 click('tab','board');
 for(const el of ['#student','#courseFilter','#monthFilter','#find','#sort','.classTabs','.progressTabs','[data-do="csv"]']){
   assert.equal(all(el).length,1,el);assert.ok($('#matrix '+el),el)
 }
 const counts=()=>all('#matrix .progressTabs b').map(b=>+b.textContent);
 assert.deepEqual(counts(),[3,2,1]);
 click('board-stage','done');assert.equal(all('.matrix tbody tr').length,1);
 assert.equal($('.matrix .name').textContent,'同学甲');
 assert.equal($('#board-metrics article:nth-child(2) strong').textContent,'2');
 assert.equal($('[data-do="by-class"][data-v="留学班"] b').textContent,'1');
 click('by-class','留学班');assert.deepEqual(counts(),[2,1,1]);
 select('#courseFilter','项目二');assert.equal(all('.matrix tbody tr').length,0);
 click('board-stage','active');assert.equal(all('.matrix tbody tr').length,2);
 $('#find').value='同学乙';$('#find').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.deepEqual(counts(),[1,1,0]);
 click('clear');assert.deepEqual(counts(),[3,2,1]);
 select('#student','同学甲');assert.equal(all('.details tbody tr').length,2);
 assert.ok($('#matrix #student'));select('#student','');assert.equal(all('.matrix tbody tr').length,3)
});

test('方向按学生计数，项目按课次筛选，结课与百分比独立且不影响次年重新开课',t=>{
 const seed={teacher:'分类老师',profiles:[{name:'甲',closed:'2025-12-31'},{name:'丙',track:'留学＋求职'}]};
 const script=src.replace('const initialRoster=null;',()=> 'const initialRoster='+JSON.stringify(seed)+';');
 const {storage,slot,click,all,$,select}=open(t,new Map(),seed.teacher,['甲','甲','乙','丙','丁','甲'],script);
 storage.set(slot+'enrollments',JSON.stringify(['留学班','求职班','双项目','留学班'].map((group,i)=>({name:'甲乙丙丁'[i],group}))));
 const state=JSON.parse(storage.get(slot+'workspace'));
 state.history[5].start=Date.UTC(2025,11,31,15,59);state.history[5].course='';state.history[5].progress='';
 state.history[2].course='单项目';state.history[3].course='项目三';
 const raw=JSON.stringify(state);storage.set(slot+'workspace',raw);
 click('tab','records');
 assert.equal($('[data-do="ledger-track"][data-v="留学"] b').textContent,'2 人');
 click('ledger-track','留学');
 assert.deepEqual(all('.lessonRows .studentTrack').map(el=>el.textContent),['留学 · 项目一','留学 · 项目二','留学 · 项目二']);
 assert.equal($('[data-do="ledger-project"][data-v="项目三"]'),null);
 assert.equal($('[data-do="ledger-project"][data-v="留学"]'),null);
 click('ledger-project','项目一');click('ledger-all');click('ledger-track','求职');
 assert.equal($('.lessonRows .studentTrack').textContent,'求职 · 单项目');assert.equal($('[data-pick-row]').checked,false);
 click('ledger-track','留学');click('ledger-status','done');
 assert.equal($('.lessonRows .studentTrack').textContent,'留学 · 已结课');
 assert.equal($('.meter').textContent,'已结课');assert.equal($('.meter.complete'),null);
 click('tab','board');click('board-track','留学');
 assert.equal($('.matrix .studentTrack').textContent,'留学 · 项目一 / 项目二');
 assert.deepEqual(all('.progressTabs b').map(b=>+b.textContent),[2,2,0]);
 select('#monthFilter','2025-12');assert.deepEqual(all('.progressTabs b').map(b=>+b.textContent),[1,0,1]);
 assert.equal($('.pbar b').textContent,'已结课');
 assert.equal(storage.get(slot+'workspace'),raw)
});
test('手动分类只补缺失项目，保留所有原课与学生的方向设置',t=>{
 const {storage,slot,click,select,all,$}=open(t,new Map(),'教师',['甲','甲']);
 const s=JSON.parse(storage.get(slot+'workspace'));s.history[1].course='';const raw=JSON.stringify(s);storage.set(slot+'workspace',raw);
 click('tab','records');click('edit-class');select('[data-track-name]','求职');select('[data-project-name]','单项目');
 select('[data-class-name]','双项目');click('save-class');
 assert.deepEqual(all('.lessonRows .studentTrack').map(el=>el.textContent),['求职 · 项目一','求职 · 单项目']);
 click('edit-class');select('[data-class-name]','未分类');click('save-class');
 assert.equal($('.studentTrack').textContent,'求职 · 项目一');
 assert.equal(storage.get(slot+'workspace'),raw)
});

test('旧个人版经一次本机迁移后，通用更新保留方向、课程修正、结课、别名、隐藏和手动清空',t=>{
 const teacher='迁移教师',slot='krecord-v1:'+encodeURIComponent(teacher)+':';
 const seed={teacher,revision:'old',rows:[{name:'甲',group:'单项目'}],changes:[{name:'乙',group:'单项目'}],
   profiles:[{name:'甲',track:'留学＋求职'},{name:'乙',track:'求职',closed:'2026-06-30'},{name:'丙',closed:'2026-06-23'}],
   courseLabels:[{name:'甲',bj:'2026-06-25 08:00',from:'项目一',to:'求职规划'}]};
 const personal=src.replace('const initialRoster=null;',()=> 'const initialRoster='+JSON.stringify(seed)+';');
 // The old personal build only stored editable rows and the revision.
 const previous=JSON.stringify([{name:'旧称',aliasOf:'甲'},{name:'甲',group:'双项目'},
   {name:'乙',track:'',closed:'',group:'留学班'},{name:'丙',group:'求职班'},{name:'丁',hidden:true}]);
 const storage=new Map([[slot+'enrollments',previous],[slot+'rosterRevision','old'],[slot+'layout','old']]);
 const names=['旧称','乙','丙','丁'];
 const local=open(t,storage,teacher,names,personal);
 assert.equal(local.$('.lessonRows'),null,'停留在原版教务页也应完成迁移');
 const saved=storage.get(slot+'rosterDefaults');
 assert.deepEqual(JSON.parse(saved),{profiles:seed.profiles,courseLabels:seed.courseLabels});
 assert.equal(storage.get(slot+'enrollments'),previous);
 storage.delete(slot+'layout');
 const updated=open(t,storage,teacher,names);
 assert.deepEqual(updated.tags(),['双项目','留学班']);
 assert.deepEqual(updated.all('.lessonRows .studentTrack').map(e=>e.textContent),['留学＋求职 · 求职规划','留学 · 项目二']);
 assert.equal(updated.$('.lessonRows .studentIdentity b').textContent,'甲');
 updated.click('ledger-status','done');
 assert.equal(updated.$('.lessonRows .studentTrack').textContent,'求职 · 项目二 · 已结课');
 assert.equal(storage.get(slot+'enrollments'),previous);
 assert.equal(storage.get(slot+'rosterDefaults'),saved);
 assert.equal(JSON.parse(storage.get(slot+'workspace')).history[0].course,'项目一');
});

test('个人版和通用版切换登录教师时重载本机方向及课程标签，不串用同名学生',async t=>{
 const teacher='教师A',other='教师B',storage=new Map(),names=['甲'];
 const seed={teacher,profiles:[{name:'甲',track:'求职'}],courseLabels:[{name:'甲',bj:'2026-06-25 08:00',from:'项目一',to:'求职规划'}]};
 const personal=src.replace('const initialRoster=null;',()=> 'const initialRoster='+JSON.stringify(seed)+';');
 const second=open(t,storage,other,names,personal);
 assert.equal(storage.has(second.slot+'rosterDefaults'),false);
 for(const script of [personal,src]){
   const {w,$}=open(t,storage,teacher,names,script);
   const summary=()=>$('.lessonRows .studentTrack').textContent;
   assert.equal(summary(),'求职 · 求职规划');
   for(const [who,expected] of [[other,'待确认 · 项目一'],[teacher,'求职 · 求职规划']]){
     w.document.querySelector('.topbar .who').textContent=who;
     await new Promise(resolve=>w.requestAnimationFrame(()=>w.requestAnimationFrame(resolve)));
     assert.equal(summary(),expected);
   }
 }
 assert.equal(storage.has(second.slot+'rosterDefaults'),false);
});

test('个人名单修订只补缺失字段，不重置已改班型或已恢复显示的学生',t=>{
 const teacher='修订教师',slot='krecord-v1:'+encodeURIComponent(teacher)+':';
 const storage=new Map([[slot+'enrollments',JSON.stringify([{name:'甲',group:'自定义班',hidden:false}])],[slot+'rosterRevision','old']]);
 const seed={teacher,revision:'new',changes:[{name:'甲',group:'单项目',hidden:true},{name:'乙',group:'双项目'}]};
 const personal=src.replace('const initialRoster=null;',()=> 'const initialRoster='+JSON.stringify(seed)+';');
 const names=['甲','乙'];
 assert.deepEqual(open(t,storage,teacher,names,personal).tags(),['自定义班','双项目']);
 assert.equal(storage.get(slot+'rosterRevision'),'new');
 assert.deepEqual(open(t,storage,teacher,names).tags(),['自定义班','双项目']);
});
