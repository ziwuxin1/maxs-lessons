const courses=['项目一','项目二','项目三','项目四','单项目','基础课（游戏设计）','合作课程','求职咨询','其他','概念设计','作业辅导','2D透视课','ACCD作业辅导','3D建模培优课','AI 3D场景','概设阶段','求职VIP规划','代码基础课'];
const draftRows=()=>state.drafts.filter(d=>bucket==='unknown'?isUnknown(d):d.status===bucket).sort((a,b)=>b.start-a.start);
const canTrash=d=>!!d&&d.teacher===owner&&['draft','unknown'].includes(d.status);
function rowActions(d,blocked){
 const view=action('edit',d.status==='draft'?'编辑':'查看',d.id,'link');
 if(d.status==='trash')return view+action('trash-restore','恢复',d.id,'link');
 const card=action('draft-img','打卡图',d.id,'link')+action('draft-quick',ico('copy'),d.id,'icon','title="复制并保存打卡图" aria-label="复制并保存打卡图"');
 const trial=d.status==='draft'?action('trial',blocked==='待选学号'?'选择学号':'试填',d.id,'link'):'';
 const other=isUnknown(d)?action('release','核实状态',d.id,'link'):action('duplicate','复制新建',d.id,'link');
 return view+Approval.controls(d)+card+trial+other+(canTrash(d)?action('remove','删除',d.id,'link bad','title="移入本机回收站"'):'')
}
function draftsPage(){
 const rows=draftRows();const inDraft=bucket==='draft';
 const tabs=[['draft','草稿'],['unknown','需查证'],['done','已提交'],['trash','回收站']];
 const info=new Map();
 for(const d of rows){
   const b=blocker(d),inTrash=d.status==='trash';
   const status=inTrash?(d.trashFrom==='unknown'?'原为需查证':'原为草稿'):
     inDraft?(d.approved?Approval.status(d):b||'可提交'):isUnknown(d)?'需查证':'已提交';
   info.set(d,{b,status,inTrash})
 }
 // A display sort must not reorder the existing selection or the review queue.
 selection=new Set(rows.filter(r=>selection.has(r.id)&&!info.get(r).b).map(r=>r.id));
 DraftColumns.orderLessons(rows,d=>info.get(d).status);

 return `<div class="between head"><div><h2>草稿箱</h2><p class="hint">${zoneName(displayZone)} · 本机保存 · 手动预约提前 24 小时预填 · 仅提交已审核确认的记录</p></div><div class="row">
 ${Portal.ready()?action('capture','从当前表单存稿'):''}${action('new',ico('add')+'新建草稿','','primary')}</div></div>
 <div class="draftList"><div class="between"><div class="modes">${tabs.map(([k,n])=>action('bucket',n+' '+state.drafts.filter(d=>k==='unknown'?isUnknown(d):d.status===k).length,k,bucket===k?'sel':'')).join('')}</div>
 <div class="row draftTools">${rows.length?DraftColumns.tools():''}${inDraft&&rows.length?action('select-ready','勾选可提交项')+action('batch','批量提交（'+selection.size+'）','','primary',selection.size?'':'disabled'):''}${bucket==='unknown'?action('scan','同步全部记录并核对','','primary'):''}</div></div>
 ${rows.length?`<section class="draftTable"><div class="grid-scroll">${DraftColumns.header()}<tbody>${rows.map(d=>{
 const {b,status,inTrash}=info.get(d);
 const date=displayTime(d.start);
 return `<tr>${inDraft?`<td class="draftPick" title="${esc(b||'选择此草稿')}"><input type="checkbox" data-check="${esc(d.id)}" aria-label="选择 ${esc(d.name)}" ${selection.has(d.id)?'checked':''} ${b?'disabled':''}></td>`:''}
 <td><b>${esc(d.name||'待匹配')}</b></td><td>${esc(d.course||'课程未选')}</td><td>${esc(d.progress||'未填进度')}</td>
 <td>${date.slice(0,10)} <span>${date.slice(11)}</span></td><td>${elapsed(d.minutes)}</td>
 <td class="notes">${esc(d.content?.slice(0,70))}${d.err&&!inTrash?`<p class="errline">${esc(b==='待选学号'?'有同名学生，请点「选择学号」核对教务档案':d.err)}</p>`:''}</td>
 <td class="${inTrash?'subtle':d.status==='done'||!b?'good':'warn'}">${esc(status)}</td>
 <td><div class="row smallgap">${rowActions(d,b)}</div></td></tr>`
 }).join('')}</tbody></table></div></section>`:empty(inDraft?'还没有草稿':'暂无记录',inDraft?action('tab','从我的课表创建','calendar','link'):'')}</div>

 <p class="hint">${bucket==='trash'?'回收站只保存在本机。恢复后，记录会回到原来的列表。':bucket==='unknown'?'请先核对教务记录，避免重复提交。删除只会将本机条目移入回收站，不影响教务记录和日历。':'“试填”只在独立表单里检查字段。提交前会重新核对老师、项目归属、学生、时间和重复课时。未下课、已跳过或有冲突的记录不会自动提交。'}</p>`
}
function reviewRemoval(id){
 const d=draftBy(id);
 if(!canTrash(d))fail('仅可移除本人的草稿或需查证记录');
 if(popup==='edit'){
   if(editing?.id!==id||editing.version!==d.updated)fail('记录已变更，请重新打开');
   if(confirm(d.name+'　'+zoneName(displayZone)+' '+displayTime(d.start)+'\n将已保存的版本移入本机回收站？未保存的修改会丢失。教务记录和日历保持不变。'))return moveLocalItem({...d},false);
   return
 }
 pop('移入回收站？',`<p class="trash-info"><strong>${esc(d.name)}</strong>　${esc(d.course)} · ${esc(d.progress)}<br>北京时间 ${bj(d.start)}　${elapsed(d.minutes)}</p>
 <p class="hint">只移动这条本机记录，保留教务记录和日历预约。可从回收站恢复到「${d.status==='unknown'?'需查证':'草稿'}」。</p>
 <div class="row bottom"><span class="push"></span>${action('close','取消')}${action('trash-confirm','移入回收站',id,'bad')}</div>`,'trash-confirm');
 editing={...d};
}
async function moveLocalItem(snapshot,restore){
 if(task||fetching)fail('正在处理其他任务，请稍后再试');
 if(!snapshot||snapshot.teacher!==owner)fail('记录已变更，请重新打开');
 if(restore?!(snapshot.status==='trash'&&['draft','unknown'].includes(snapshot.trashFrom)):!canTrash(snapshot))
   fail('记录状态已改变，请重新核对');
 const from=snapshot.status;
 await exclusive(()=>{
   if(task||fetching||owner!==snapshot.teacher)fail('当前工作台已变更，请重新核对');
   transaction(s=>{
     const current=draftBy(snapshot.id);
     if(!current||JSON.stringify(current)!==JSON.stringify(snapshot))fail('这条记录在其他页面已变更，请重新打开');
     if(restore){
       current.status=current.trashFrom;delete current.trashFrom;
       const event=eventBy(current.eventKey);
       if(current.status==='draft'&&event&&!current.issue&&(event.start!==current.start||event.minutes!==current.minutes||event.name!==current.name))
         current.issue='预约与草稿不同，请核对';
     }else{
       current.trashFrom=from;current.status='trash';
     }
     delete current.approved;current.updated=Date.now()
   });
   selection.delete(snapshot.id);closePopup();render(true);
   toast(restore?'已恢复到「'+(snapshot.trashFrom==='unknown'?'需查证':'草稿')+'」':'已移入本机回收站，可随时恢复')
 })
}
function progressPicker(d){
 const marks=Array.from({length:11},(_,i)=>'<button type="button" tabindex="-1" data-step="'+i*10+'">'+(i?i*10+'%':'未选')+'</button>').join('');
 return `<div class="fullrow progressPicker">
   <input type="hidden" name="progress" value="${esc(d.progress||'')}">
   <div class="row progressTop">
     <label for="draft-range">项目进度</label><output for="draft-range"></output>
     <span class="subtle" id="range-help">10% 立项 · 100% 结项</span>
     <button type="button" class="skipProgress" aria-pressed="false">不适用 N/A</button>
   </div>
   <div class="progressScale">
     <input id="draft-range" type="range" min="0" max="100" step="10" value="0" aria-describedby="range-help">
     <div class="progressTicks">${marks}</div>
   </div>
 </div>`
}
function markRequired(field,required=true){
 const label=field.labels[0];
 let star=label.querySelector('.requiredStar');
 if(required&&!star){
   star=document.createElement('span');
   star.className='requiredStar';star.textContent='*';star.setAttribute('aria-hidden','true');
   label.prepend(star)
 }
 if(!required)star?.remove();
 field.setAttribute('aria-required',String(required))
}
function setupDraftProgress(frozen){
 const picker=$('#edit-fields .progressPicker'),value=editField('progress'),range=picker.querySelector('input[type=range]');
 const skip=picker.querySelector('.skipProgress'),output=picker.querySelector('output'),steps=picker.querySelectorAll('[data-step]');
 function paint(){
   const raw=value.value,pct=/^(?:[1-9]0|100)%$/.test(raw)?parseInt(raw):0;
   range.value=String(pct);
   range.setAttribute('aria-valuetext',raw==='N/A'?'不适用':raw||'未选择');
   picker.style.setProperty('--filled',pct+'%');
   picker.classList.toggle('finished',pct===100);
   output.textContent=raw||'未选择';
   skip.setAttribute('aria-pressed',String(raw==='N/A'));
   for(const step of steps)step.classList.toggle('current',raw!=='N/A'&&Number(step.dataset.step)===pct);
   if(!frozen)markRequired(editField('type'),needsProjectType({course:editField('course').value,progress:raw}))
 }
 paint();
 if(frozen){
   range.disabled=skip.disabled=true;
   for(const step of steps)step.disabled=true;
   return
 }
 for(const key of ['name','date','course','minutes','content','homework','verified']){
   const field=editField(key);if(field)markRequired(field)
 }
 markRequired(range);
 function update(raw){
   value.value=raw;
   value.dispatchEvent(new Event('change',{bubbles:true}))
 }
 const setPercent=n=>update(n==='0'?'':n+'%');
 range.addEventListener('input',()=>setPercent(range.value));
 for(const step of steps)step.addEventListener('click',()=>setPercent(step.dataset.step));
 skip.addEventListener('click',()=>update(value.value==='N/A'?'':'N/A'));
 value.addEventListener('change',paint);
 editField('course').addEventListener('change',paint)
}
function editDraft(d){
 if(!d)fail('草稿已变更，请重新打开');
 const existing=draftBy(d.id),frozen=d.status!=='draft',e=eventBy(d.eventKey);
 const choose=(label,k,opts)=>`<label>${label}<select name="${k}">${option('','暂未选择',d[k])}${optList([...new Set([...opts,d[k]].filter(Boolean))],d[k])}</select></label>`;
 const area=(s,k)=>formField(s,k,d[k],'',true,true);
 pop(frozen?'上课记录':existing?'编辑草稿':'新建草稿',`<div class="hint">${esc(owner)}老师 · ${esc(d.student||'提交前按完整姓名匹配教务档案')}${frozen?'':'<span class="draftLegend"><span class="requiredStar" aria-hidden="true">*</span>提交时必填</span>'}</div>
 ${e?`<p class="hint">日历 · ${esc(e.name||e.title)}　<span id="event-clock">${zoneName(displayZone)} ${displayTime(e.start)}</span>　${e.minutes} 分钟　${eventStatus(e)[0]} ${!frozen&&!e.cancelled&&!e.skipped&&!e.missing?action('adopt',e.source==='manual'?'采用预约时间、姓名和课程':'采用日历时间和姓名','','link'):''}</p>`:''}
 <div id="edit-fields" class="formgrid">${formField('学生姓名','name',d.name,'maxlength="80" list="names"')}<datalist id="names">${optList([...new Set(state.history.map(r=>r.name))])}</datalist>
 ${LessonTime.field()}
 ${choose('课程','course',courses)}${formField('上课时长（分钟）','minutes',d.minutes||'','type="number" min="1" max="1440"')}
 ${progressPicker(d)}
 ${choose('立项 / 结项项目类型','type',[defaultProjectType,'桌面游戏','N/A'])}
 ${d.issue?`<label class="inline fullrow warn"><input type="checkbox" name="verified">${esc(d.issue)} · 已核对并接受当前填写内容</label>`:''}
 ${!frozen?`<div class="row draftReference">${action('reference','沿用该学生最近的课程和进度','','link')}<span id="ref" class="subtle"></span></div>`:''}
 ${area('本节课内容','content')}${area('作业布置','homework')}
 <details class="fullrow" ${d.note||d.last||d.next?'open':''}><summary>完成情况、下次安排与备注</summary>${area('上节课作业完成情况','last')}${area('下节课安排','next')}${area('备注 · 不显示在打卡图','note')}</details></div>
 <div class="row bottom">${existing&&!frozen?action('remove','删除草稿',d.id,'bad'):''}<span class="push"></span>${action('close',frozen?'关闭':'取消')}${!frozen?action('save-draft','保存草稿','','primary'):''}</div>`,'edit');
 editing={...d,version:existing?.updated||null};
 LessonTime.draft($('#edit-fields'),d.start,e?.start);
 setupDraftProgress(frozen);
 if(frozen){$$('#edit-fields [name]').forEach(x=>x.disabled=true);return}
 PhrasePicker.local($('#edit-fields'));
 const type=editField('type'),course=editField('course');
 let manual=d.type&&(d.type!==defaultProjectType||!isProjectCourse(d.course))?d.type:'';
 function refreshType(){
  const project=!course.value||isProjectCourse(course.value);
  type.options[0].disabled=project;
  type.value=manual||(project?defaultProjectType:'');
 }
 type.addEventListener('change',()=>{manual=type.value;refreshType()});
 course.addEventListener('change',refreshType);
 refreshType()
}
function editField(k){return $('#edit-fields [name="'+k+'"]')}
function saveDraft(){
 const d={...editing},name=editField('name').value.trim();
 if(!name)fail('请填写学生姓名');
 if(name!==d.name)d.student='';
 const booked=eventBy(d.eventKey);if(booked?.student&&booked.name===name)d.student=booked.student;
 d.name=name;d.minutes=Number(editField('minutes').value);d.start=LessonTime.draftValue(editField('date'));
 if(!d.start||d.start<946684800000||d.start>4102444800000||!Number.isInteger(d.minutes)||d.minutes<=0||d.minutes>1440)fail('请核对时间和时长');
 for(const k of ['course','progress','type','content','homework','note','last','next'])d[k]=editField(k).value.trim();
 if(editField('verified')?.checked)d.issue='';
 if(!atMilestone(d.progress))d.type='';
 else completeProjectType(d);
 transaction(s=>{
 const old=draftBy(d.id);
 if((old?.updated||null)!==d.version||old&&old.status!=='draft')fail('这份记录已在其他页面变更，请重新打开');
 if(s.drafts.some(r=>r.id!==d.id&&r.status==='trash'&&sameSlot(d,r)))fail('回收站已有同名同时间记录，请先恢复并核对');
 if(s.drafts.some(r=>r.id!==d.id&&sameSlot(d,r)))fail('同名同时间的记录已存在，请编辑原草稿');
 delete d.version;delete d.approved;if(old)delete old.approved;d.updated=Math.max(Date.now(),(old?.updated||0)+1);
 d.err=old?.err||'';
 if(d.err&&['student','name','course','progress','type','start','minutes','content','homework','last','next','note'].some(k=>old[k]!==d[k]))
   d.err='草稿已修改，请重新试填核对';
 if(old)Object.assign(old,d);else s.drafts.push(d)
 });selection.delete(d.id);tab='draft';bucket='draft';closePopup();render();toast('已保存到本机草稿箱')
}
function capture(){
 ensureOwner();LessonTime.check();const d=Portal.read();load();
 if(!d.start||!d.name){openPanel('draft');editDraft(blankDraft({...d,start:d.start||Date.now(),minutes:d.minutes||60}));return}
 const old=state.drafts.find(r=>sameSlot(d,r));if(old&&old.status!=='draft')fail('此记录已处理，请在草稿箱核对');
 if(old&&!confirm('已有同一学生、同一时间的草稿。用当前教务表单更新它？'))return;
 if(old)delete old.approved;const item=blankDraft({...old,...d,updated:Date.now()});if(old)Object.assign(old,item);else state.drafts.push(item);save();openPanel('draft');toast('原表单未提交，已存入本机草稿箱')
}
function draftAction(k,v){
 if(k==='draft-sort'){
   const left=$('.draftList .grid-scroll')?.scrollLeft||0;
   DraftColumns.sort(v,true);render(true);
   const grid=$('.draftList .grid-scroll');
   if(grid)grid.scrollLeft=left;
   $('.draftList [data-do="draft-sort"][data-v="'+v+'"]')?.focus({preventScroll:true});
   return
 }
 const d=draftBy(v);
 if(k==='new'||k==='add-on')editDraft(blankDraft(k==='add-on'?{start:ZonedClock.candidates(v+' 10:00',displayZone)[0]}:{}));
 if(k==='edit')editDraft(d);
 if(k==='capture')capture();
 if(k==='save-draft')saveDraft();
 if(k==='duplicate'){const {name,student,course,progress,type,minutes,content,homework}=d;editDraft(blankDraft({name,student,course,progress,type:isProjectCourse(course)?'':type,minutes,content,homework}))}
 if(k==='bucket'){bucket=v;selection.clear();render()}
 if(k==='select-ready'){selection=new Set(draftRows().filter(r=>!blocker(r)).map(r=>r.id));render(true)}
 if(k==='remove')return reviewRemoval(v);
 if(k==='trash-confirm'){
   if(popup!=='trash-confirm'||editing?.id!==v)fail('请先核对要移出的条目');
   return moveLocalItem(editing,false)
 }
 if(k==='trash-restore')return moveLocalItem(d,true);
 if(k==='reference'){
 const r=state.history.find(r=>r.name===editField('name').value.trim()&&r.start<LessonTime.draftValue(editField('date')));
 if(!r)fail('未找到更早的课程，请先同步学生看板');
 for(const key of ['course','progress'])editField(key).value=r[key]||'';
 editField('course').dispatchEvent(new Event('change'));
 $('#ref').textContent='取自 '+zoneName(displayZone)+' '+displayTime(r.start).slice(0,10)+'，请核对进度'
 }
 if(k==='adopt'){const e=eventBy(editing.eventKey);if(e.name)editField('name').value=e.name;if(e.source==='manual'){editField('course').value=e.course||'';editField('course').dispatchEvent(new Event('change'))}editField('minutes').value=e.minutes;LessonTime.setDraft(editField('date'),e.start)}
}
