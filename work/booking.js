// All edits are local. A manual event has an immutable key and never belongs to a feed.
const Booking=(()=>{
 const manual=e=>e?.source==='manual';
 const active=e=>!e.cancelled&&!e.skipped&&!e.missing;
 const end=e=>e.start+60000*e.minutes;
 const range=e=>displayTime(e.start)+' – '+displayTime(end(e)).slice(displayTime(e.start).slice(0,10)===displayTime(end(e)).slice(0,10)?11:0);
 const conflictLabel=e=>agendaNames[agendaTab(e)]+' · '+range(e)+' '+(e.name||e.title);
 const sameName=(a,b)=>Enrollment.canonical(a).normalize('NFKC').toLowerCase().replace(/\s/g,'')===Enrollment.canonical(b).normalize('NFKC').toLowerCase().replace(/\s/g,'');
 const locked=(s,e)=>s.history.some(r=>sameSlot(r,e))||s.drafts.some(d=>(d.eventKey===e.key||sameSlot(d,e))&&(d.status==='done'||isUnknown(d)||d.trashFrom==='unknown'));
 function initial(date){
   const now=Date.now(),today=displayTime(now).slice(0,10);
   if(!date)date=tab==='calendar'&&agendaViews.calendar.month!==today.slice(0,7)?agendaViews.calendar.month+'-01':today;
   if(date===today)return (Math.floor(now/1800000)+1)*1800000;
   return ZonedClock.candidates(date+' 10:00',displayZone)[0]
 }
 function following(e){
   return state.events.filter(r=>manual(r)&&r.series===e.series&&r.ordinal>=e.ordinal&&active(r)).sort((a,b)=>a.ordinal-b.ordinal)
 }
 function scope(e){
   return e?.series&&active(e)&&following(e).length>1?'<label class="fullrow">调整范围<select id="book-scope"><option value="one">仅这节课</option><option value="future">这节及之后的固定课（'+following(e).length+' 节）</option></select></label>':''
 }
 function weekly(ms,zone,n){
   if(!n)return ms;
   const wall=ZonedClock.format(ms,zone);
   const target=bj(fromBJ(wall)+7*day*n);
   const matches=ZonedClock.candidates(target,zone);
   if(matches.length!==1)fail(target+' 碰到夏令时切换，请另选时间或分开预约');
   return matches[0]
 }
 function edit({date='',name='',key=''}={}){
   load();Enrollment.load();
   const e=key?eventBy(key):null;
   if(key&&(!manual(e)||!active(e)||locked(state,e)))fail('这条预约已经处理或取消，请刷新日历');
   const current=e?.name||name;
   const first=e?.start??initial(date);
   const last=state.history.find(r=>current&&sameName(r.name,current));
   const course=e?.course??(courses.includes(last?.course)?last.course:'');
   pop(e?'编辑手动预约':'手动约课',`<div class="hint">${esc(owner)}老师 · 提前 24 小时预填草稿，审核后才会提交。</div>
    <div id="booking">
     <div class="formgrid bookingWho">
      ${BookingStudent.fields()}
      ${BookingCourse.fields(course)}
     </div>
     ${Schedule.fields(e,first)}
     <details class="bookingNote" ${e?.note?'open':''}><summary>教师备注（选填）</summary><textarea id="book-note" aria-label="教师备注" maxlength="1000" placeholder="仅自己可见，不会写入通知或手机日历">${esc(e?.note||'')}</textarea></details>
    </div>
    <div class="row bottom bookingBottom"><div aria-live="polite" id="book-preview"></div>${action('close','取消')}${action('save-booking',e?'保存修改':'保存预约','','primary')}</div>`,'booking');
   $('#booking').closest('.box').classList.add('bookingBox');
   editing={key,version:e?.version,teacher:owner,tail:e?.series?JSON.stringify(following(e).map(r=>[r.key,r.version])):''};
   const preview=()=>{
     const val=$('#book-name').value.trim();
     $('#booking-class').textContent=val?Enrollment.group(val):'';
     const out=$('#book-preview');
     try{
       const plan=editing.schedule.plan(),one=plan[0],last=plan.at(-1);
       if(!e)for(const part of plan){
         const conflict=overlap(state,part);
         if(conflict)fail('时间冲突 · '+conflictLabel(conflict))
       }
       const count=e&&$('#book-scope')?.value==='future'?following(e).length:plan.length;
       out.textContent=count+' 节 · '+(plan.every(s=>s.minutes===one.minutes)?'每节 '+elapsed(one.minutes):'共 '+elapsed(sumMinutes(plan)))+' · '+zoneName(one.zone)+' '+ZonedClock.format(one.start,one.zone)+(plan.length>1?' 起，至 '+ZonedClock.format(last.start,last.zone).slice(0,10):'');
       out.classList.remove('warn')
     }catch(err){out.textContent=err.message;out.classList.add('warn')}
   };
   editing.schedule=Schedule.attach(e,first,preview);
   const setCourse=BookingCourse.attach();
   editing.studentValue=BookingStudent.attach(current,e?.student||'',n=>{
     const r=state.history.find(item=>sameName(item.name,n));
     if(!e)setCourse(r?.course||'')
   });
   $('#booking').addEventListener('input',preview);
   $('#booking').addEventListener('change',preview);
   preview()
 }
 function overlap(s,e){
   return s.events.find(r=>r.key!==e.key&&active(r)&&r.start<end(e)&&end(r)>e.start)
 }
 function persist(key,version,changes,plan=null){
   const future=$('#book-scope')?.value==='future';
   const saved=transaction(s=>{
     const first=key?eventBy(key):null;
     if(key&&(!manual(first)||first.version!==version||locked(s,first)))fail('预约已变化或已登记，请重新打开');
     const prior=first?(future?following(first):[first]):Array(plan.length).fill(null);
     if(future&&JSON.stringify(prior.map(r=>[r.key,r.version]))!==editing.tail)fail('固定课已有改动，请重新打开');
     const series=new Map(),groups=plan?groupsOf(plan,r=>r.group):null;
     const events=prior.map((old,i)=>{
       if(old&&locked(s,old))fail(displayTime(old.start)+' 已登记或需核实，请只改未登记的课');
       const event={...old,...changes,key:old?.key||'manual:'+uuid(),source:'manual',updated:Date.now(),version:uuid(),sequence:(old?.sequence??-1)+1};
       if(plan){
         const slot=plan[old?0:i];
         event.zone=slot.zone;event.minutes=slot.minutes;
         event.start=old?weekly(slot.start,slot.zone,(old.ordinal-first.ordinal)||0):slot.start;
         if(!old&&groups.get(slot.group).length>1){
           if(!series.has(slot.group))series.set(slot.group,uuid());
           event.series=series.get(slot.group);
           event.ordinal=groups.get(slot.group).indexOf(slot)
         }
         if(event.start<946684800000||event.start>4102444800000)fail('预约时间超出范围')
       }
       event.title=event.course||'一对一辅导';
       return event
     });
     const unaffected={events:s.events.filter(r=>!prior.includes(r))};
     for(const event of events){
       if(active(event)){
         const conflict=overlap(unaffected,event);
         if(conflict)fail('时间冲突 · '+conflictLabel(conflict)+'，本次修改均未保存');
         if(s.history.some(r=>sameSlot(r,event)))fail('这节课已经登记');
         if(s.drafts.some(d=>d.eventKey!==event.key&&sameSlot(d,event)))fail('已有同名同时间的草稿或登记记录，请先核对草稿箱')
       }
       unaffected.events.push(event)
     }
     for(const event of events){
       const old=eventBy(event.key);
       if(!old)continue;
       for(const d of s.drafts){
         if(d.eventKey!==event.key||!['draft','trash'].includes(d.status))continue;
         delete d.approved;
         d.issue=event.cancelled?'手动预约已取消':'手动预约已调整，请核对时间、学生和课程';
         d.updated=Math.max(Date.now(),(d.updated||0)+1)
       }
     }
     s.events=unaffected.events.sort((a,b)=>a.start-b.start||a.key.localeCompare(b.key));
     Approval.prefill(s);
     s.phoneRevision=Math.max(Date.now(),(s.phoneRevision||0)+1);
     return events
   });
   const first=saved[0];
   agendaViews.calendar.month=monthOf(first.start);tab='calendar';
   closePopup();render();eventPop(first.key);
   toast((first.cancelled?'已取消 ':key?'已更新 ':'已预约 ')+saved.length+' 节课');
   Phone.tick(true)
 }
 function saveBooking(){
   if(popup!=='booking'||editing?.teacher!==owner)fail('请重新打开预约');
   if(editing.schedule.copyPending())fail('请先确认复制时段或取消复制');
   const {raw,student}=editing.studentValue(),plan=editing.schedule.plan();
   const name=student?raw:Enrollment.students().find(n=>sameName(n,raw))||Enrollment.canonical(raw);
   persist(editing.key,editing.version,{name,student,course:$('#book-course').value,note:$('#book-note').value.trim()},plan)
 }
 function details(e,d,status){
   const mutable=!locked(state,e),cancelled=e.cancelled;
   pop(e.name+' · '+e.title,`<p class="hint">老师手动预约 · ${e.student?esc(e.student)+' · ':''}${e.series?'固定课第 '+(e.ordinal+1)+' 节 · ':''}${esc(Enrollment.group(e.name))} · ${esc(status)}</p>
    <div class="bookPreview">${zoneName(displayZone)} ${range(e)} · ${elapsed(e.minutes)}</div>
    ${e.note?`<div class="detailNote"><b>教师备注</b><p>${esc(e.note)}</p></div>`:''}
    ${d?.issue?`<p class="hint warn">${esc(d.issue)}</p>`:''}
    <div class="row">${!cancelled?action('copy-booking',ico('copy')+'复制约课通知',e.key)+action('proton','导出至 Proton',e.key):''}</div>
    ${mutable&&e.series&&active(e)?scope(e).replace("调整范围","取消范围"):""}
    <div class="row bottom">
    ${mutable?cancelled?action('restore-booking','恢复预约',e.key):action('cancel-booking','取消预约',e.key,'link bad')+action('change-booking','编辑 / 改期',e.key):''}
    <span class="push"></span>${action('close','关闭')}
    ${d?.status==='trash'?action('trash-restore','恢复草稿',d.id):d?action('edit','查看草稿',d.id):mutable&&!cancelled?action('make','创建上课草稿',e.key,'primary'):''}</div>`,'booking-info');
   editing={key:e.key,version:e.version,teacher:owner,tail:e.series?JSON.stringify(following(e).map(r=>[r.key,r.version])):''}
 }
 async function actions(k,v){
   if(k==='add-booking')return edit({date:v});
   if(k==='book-student')return edit({name:v});
   if(k==='save-booking')return saveBooking();
   const e=eventBy(v);
   if(!manual(e)||popup!=='booking-info'||editing?.key!==v||editing.teacher!==owner)fail('请重新打开预约');
   if(k==='change-booking')return edit({key:v});
   if(k==='cancel-booking'||k==='restore-booking')return persist(v,editing.version,{cancelled:k==='cancel-booking'});
   if(k==='copy-booking'){
     const msg=e.name+'同学，你好！已为你预约'+e.title+'，上课时间为'+zoneName(displayZone)+' '+range(e)+'，共 '+e.minutes+' 分钟。请确认时间，谢谢！';
     try{await navigator.clipboard.writeText(msg);toast('已复制通知，请自行发送给学生')}
     catch{pop('复制约课通知',`<textarea class="copyNotice" readonly>${esc(msg)}</textarea><p class="hint">按 Ctrl + C 复制。</p>`);$('.copyNotice').select()}
   }
 }
 return {manual,active,details,actions,scope}
})();
