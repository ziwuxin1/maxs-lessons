const Approval=(()=>{
 let next=0,account='';
 const end=d=>d.start+d.minutes*60000;
 const linked=d=>Booking.manual(eventBy(d.eventKey));
 function prefill(s){
   let added=0;
   for(const e of s.events){
     if(Booking.manual(e)&&Booking.active(e)&&e.start<=Date.now()+day&&Sync.make(s,e))added++
   }
   return added
 }
 function reason(d){
   const e=eventBy(d.eventKey);
   if(!linked(d)||!Booking.active(e)||e.name!==d.name||e.student&&e.student!==d.student||e.start!==d.start||e.minutes!==d.minutes||e.course&&e.course!==d.course)return '草稿与预约不一致，请先核对';
   return blocker(d,Infinity)
 }
 function signature(d){
   const {approved,...fields}=d;
   return JSON.stringify([fields,eventBy(d.eventKey)?.version])
 }
 function valid(d){
   const a=d.approved;
   return a&&a.due>=end(d)&&a.due>=Date.now()-1800000&&a.signature===signature(d)&&!reason(d)
 }
 const due=d=>valid(d)&&d.approved.due<=Date.now();
 function controls(d){
   if(d.status!=='draft'||!linked(d))return '';
   return d.approved?action('approval-cancel','撤销定时',d.id,'link bad'):action('approval-open','审核提交',d.id,'link')
 }
 function status(d){
   return valid(d)?'已审核 · '+displayTime(d.approved.due)+' 提交':'定时失效，请撤销后重新审核'
 }
 function open(d){
   const why=reason(d);
   if(why)fail(why+'，请先编辑或试填草稿');
   const ended=Date.now()>=end(d);
   pop('审核上课记录',`<p class="bookPreview">${esc(d.teacher)}老师 · ${esc(d.name)}　${esc(d.student||'按姓名匹配学号')}<br>${zoneName(displayZone)} ${displayTime(d.start)} · ${elapsed(d.minutes)}<br>${esc(d.course)} · ${esc(d.progress)}　${esc(d.type)}</p>
     ${[['本节课内容','content'],['作业','homework'],['完成情况','last'],['下节课安排','next'],['备注','note']].filter(([,k])=>d[k]).map(([title,k])=>`<div class="reviewField"><b>${title}</b><p>${esc(d[k])}</p></div>`).join('')}
     <div class="formgrid"><label>提交方式<select id="approval-mode">${ended?'<option value="now">立即提交</option>':'<option value="end">下课后自动提交</option>'}<option value="time">指定时间提交</option></select></label>
     <label id="approval-when" hidden>${zoneName(displayZone)}<input id="approval-at" type="datetime-local" value="${displayTime(Math.max(Date.now(),end(d))+600000).replace(' ','T')}"></label></div>
     <p class="hint">请核对出勤、进度和反馈。审核后将自动提交至教务系统。请保持新版工作台打开并登录，离开设置页并关闭弹窗。改期、取消或修改草稿后需要重新审核。逾期超过 30 分钟不会补交。</p>
     <label class="inline"><input id="approval-checked" type="checkbox">已核对本节课记录，同意按所选时间提交</label>
     <div class="row bottom">${action('edit','返回修改',d.id)}<span class="push"></span>${action('approval-confirm','确认审核并提交',d.id,'primary')}</div>`,'approval');
   editing={snapshot:JSON.stringify(d),version:eventBy(d.eventKey).version};
   $('#approval-mode').onchange=()=>$('#approval-when').hidden=$('#approval-mode').value!=='time'
 }
 async function handle(k,id){
   if(k==='approval-open'){load();return open(draftBy(id))}
   if(k==='approval-cancel'){
     const old=draftBy(id);
     transaction(()=>{
       const d=draftBy(id);
       if(!d?.approved||d.status!=='draft'||JSON.stringify(old)!==JSON.stringify(d))fail('记录已变化，请刷新');
       delete d.approved;d.updated=Date.now()
     });render(true);toast('已撤销定时提交');return
   }
   if(k!=='approval-confirm'||popup!=='approval')return;
   if(!$('#approval-checked').checked)fail('请先勾选确认已核对本节课记录');
   const mode=$('#approval-mode').value;
   const q=transaction(()=>{
     const d=draftBy(id);
     if(!d||editing.snapshot!==JSON.stringify(d)||editing.version!==eventBy(d.eventKey)?.version||reason(d))fail('记录已变化，请重新审核');
     let at=mode==='now'?Date.now():end(d);
     if(mode==='time'){
       const times=ZonedClock.candidates($('#approval-at').value,displayZone);
       if(times.length!==1||times[0]<=Date.now())fail('请选择有效的未来时间，避开夏令时切换');
       at=times[0]
     }
     if(at<end(d))fail('提交时间不能早于下课时间');
     d.updated=Date.now();d.approved={due:at,signature:signature(d)};
     return {...d}
   });
   selection.delete(id);closePopup();render(true);
   if(due(q))return processBatch([q],true);
   toast('已审核，将于 '+displayTime(q.approved.due)+' 提交')
 }
 async function tick(){
   if(!owner||task||fetching||popup||!Desk.active()||tab==='settings'||account===owner&&Date.now()<next)return;
   account=owner;next=Date.now()+15000;
   if(!state.events.some(Booking.manual))return;
   load();
   if(state.events.some(e=>Booking.manual(e)&&Booking.active(e)&&e.start<=Date.now()+day&&!state.drafts.some(d=>Sync.sameLesson(e,d))&&!state.history.some(d=>Sync.sameLesson(e,d)))){
     if(transaction(prefill))render(true)
   }
   const queue=state.drafts.filter(d=>d.status==='draft'&&due(d)).map(d=>({...d}));
   if(queue.length){
     await processBatch(queue,true);
     if(popup==='finished'&&queue.every(q=>draftBy(q.id)?.status==='done')){closePopup();toast('已按审核计划提交 '+queue.length+' 节课')}
   }
 }
 return {controls,status,handle,tick,prefill,due}
})();
