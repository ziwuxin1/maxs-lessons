// 只在用户明确操作后建立同源工作区。使用后台标签页可能使浏览器暂停计时。
const activeCheck=()=>{ensureOwner();if(!task||task.signal.aborted)fail('任务已停止')};
function stage(text,percent){
 const line=$('#stage'),bar=$('#task-progress');
 if(line)line.textContent=text;
 if(bar&&Number.isFinite(percent))bar.value=Math.min(task?99:100,Math.max(bar.value,percent))
}
async function frame(route){
 activeCheck();
 // 教务表格和选择器依赖实际布局，保留渲染尺寸，但不在弹窗中展示。
 $('.taskWorker')?.remove();
 const el=document.createElement('iframe');
 el.className='taskWorker';el.title='后台核对教务记录';el.tabIndex=-1;el.setAttribute('aria-hidden','true');
 el.style.cssText='position:fixed;left:0;top:0;width:1600px;height:900px;opacity:0;pointer-events:none;border:0';
 el.src=location.origin+'/#/'+route;root.appendChild(el);
 return waitForPortal(el,route,activeCheck)
}
async function waitForPortal(el,route,check){
 const started=Date.now();let emptySince=0;
 while(Date.now()-started<22000){
 check();const doc=el.contentDocument;
 if(doc&&doc.readyState!=='loading'&&doc.location.hash==='#/'+route){
 const t=Portal.teacher(doc);
 if(t&&t!==owner)fail('教务账号不一致，已停止');
 if(t){
 if(theme.site&&isDark()&&!doc.querySelector('style[data-maxs-host-theme]')){
 const palette=Object.fromEntries(['bg','panel','soft','line','text','muted','accent','ink'].map(k=>[k,host.style.getPropertyValue('--'+k)]));
 HostTheme.apply(palette,true,doc)
 }
 if(route==='lesson'&&Portal.ready(doc))return doc;
 if(route==='my'){
 const count=doc.querySelector('.el-pagination__total')?.textContent||doc.body.innerText.match(/共\s*\d+\s*条上课记录/)?.[0]||'';
 if(doc.querySelector('.el-table__body tr.el-table__row')&&count)return doc;
 if(doc.body.innerText.includes('暂无数据')&&/共\s*0\s*条/.test(doc.body.innerText)){
 if(!emptySince)emptySince=Date.now();if(Date.now()-emptySince>2300)return doc
 }else emptySince=0;
 }
 }
 }
 await new Promise(r=>setTimeout(r,150))
 }
 fail('无法加载教务页。请检查登录状态或本站对内嵌页面的限制。草稿仍保留。')
}
function noteTask(msg){const log=$('#joblog');if(log){log.textContent+=msg+'\n';log.scrollTop=log.scrollHeight}}
function matchesHistory(d,rows){
 const hits=rows.filter(r=>sameSlot(r,d));
 if(hits.length!==1)return false;
 const r=hits[0];
 return r.teacher===d.teacher&&r.teacher===owner&&r.course===d.course&&r.minutes===d.minutes&&
   r.progress===d.progress&&r.content===d.content&&(!r.student||r.student===d.student)&&
   (needsProjectType(d)?r.type===d.type:!r.type||r.type===d.type)&&
   ['homework','last','next','note'].every(k=>!r[k]||r[k]===d[k]);
}
async function readAll(pending=null,context='',share=1){
 stage(context+'正在检查全部上课记录…');const doc=await frame('my');
 const rows=await HistoryScan.collect(doc,(i,total)=>{
   if(!task.signal.aborted)stage(context+'核对历史课时　'+i+' / '+total,!pending&&total>0?100*share*i/total:undefined)
 },task.signal);
 activeCheck();if(!rows.length&&state.history.length)fail('页面显示为空，已保留原有数据。请核对登录和网络');
 if(Portal.teacher(doc)!==owner)fail('核对期间教务账号已变更');
 transaction(s=>{
 if(pending&&JSON.stringify(draftBy(pending.id))!==JSON.stringify(pending))fail('核对期间草稿已改变，已停止');
 s.history=rows.sort((a,b)=>b.start-a.start);s.scanned=Date.now();
 for(const d of s.drafts){
 if(!isUnknown(d)||pending&&pending.id!==d.id)continue;
 if(matchesHistory(d,rows)){d.status='done';d.err='';d.updated=Date.now()}
 }
 });noteTask('已读取 '+rows.length+' 条上课记录');return rows
}
async function exclusive(fn){
 if(!navigator.locks?.request)fail('当前环境无法确保多标签页互斥，请在桌面版 Brave 或 Chrome 使用。');
 return navigator.locks.request('maxs-lessons-v1-'+owner,{ifAvailable:true},lock=>{
 if(!lock)fail('另一个窗口正在处理记录，已阻止并行操作。');return fn()})
}
async function runTask(title,fn,remaining=[]){
 if(task||fetching)fail('请等待当前任务完成');
 task=new AbortController();
 pop(title,`<progress id="task-progress" max="100" aria-label="${esc(title)}" aria-describedby="stage"></progress>
 <div id="stage" role="status">准备中…</div>
 <details id="task-details" hidden><summary>查看详情</summary><div id="joblog" class="log"></div></details>
 <div id="jobend">${action('stop','停止任务')}</div>`,'task');
 const box=$('#stage').closest('.box');
 box.classList.add('taskBox');box.setAttribute('aria-label',title);box.tabIndex=-1;
 box.focus({preventScroll:true});
 let result;
 try{result=await exclusive(fn)}
 catch(e){
   const message=e.message||'任务中断，请核对结果';
   result={message:task.signal.aborted&&!message.includes('停止')?'已停止 · '+message:message,warning:true};
   noteTask(message)
 }
 finally{
   $('.taskWorker')?.remove();
   task=null;popup='finished';
   box.dataset.outcome=result?.warning?'warning':'success';
   stage(result?.message||'处理完成',result?.warning?0:100);
   $('#task-details').hidden=!$('#joblog').textContent;
   $('#jobend').innerHTML=action('close',ico('close',18),'','icon','aria-label="关闭" title="关闭"');
   box.focus({preventScroll:true});
   selection.clear();load();
   for(const q of remaining){
     const current=draftBy(q.id);
     if(current&&JSON.stringify(current)===JSON.stringify(q)&&!blocker(current))selection.add(q.id)
   }
   render(true);
   if(result?.autoClose&&!result.warning){
     // 只关闭本次回执，手动关闭或定时任务收起后可能已有新弹窗。
     setTimeout(()=>{
       if(popup==='finished'&&$('#pop').contains(box))closePopup()
     },2000)
   }
 }
}
function scanAll(){return runTask('同步学生记录',async()=>{
 const back=tab,rows=await readAll();tab=back==='records'?'records':'board';
 view.stage=view.month=view.course=view.student=view.q='';view.flag=false;
 return {message:'已同步 '+rows.length+' 条上课记录'}
})}
let reviewQueue=[];
function reviewBatch(){
 const ids=[...selection];if(!ids.length)fail('请选择已完成且资料齐全的草稿');
 const prior=ids.map(id=>draftBy(id));load();
 if(prior.some(d=>!d||draftBy(d.id)?.updated!==d.updated||blocker(draftBy(d.id)))){render();fail('部分草稿已变化，请重新核对并勾选')}
 reviewQueue=prior.map(d=>({...d})).sort((a,b)=>a.start-b.start);
 pop('核对 '+prior.length+' 条上课记录',`<p class="hint">${esc(owner)}老师 · 北京时间 · 合计 ${elapsed(sumMinutes(prior))}。请核对学生、出勤和反馈。确认一次后会按上课时间自动逐条提交到飞书，核实每条结果后继续下一条。请保持页面打开。</p>
 <div class="grid-scroll"><table><thead><tr><th>学生 / 课程</th><th>时间 / 时长</th><th>反馈与作业</th></tr></thead><tbody>${reviewQueue.map(d=>`<tr><td>${tableCellInfo(d)}<span class="sub">${esc(d.type)}</span></td><td>${bj(d.start)}<span class="sub">${elapsed(d.minutes)}</span></td><td class="notes">${esc(d.content)}<div class="sub">作业 · ${esc(d.homework)}</div>${[d.last,d.next,d.note].filter(Boolean).map(t=>`<div class="sub">${esc(t)}</div>`).join('')}</td></tr>`).join('')}</tbody></table></div>
 <div class="row bottom">${action('close','返回修改')}<span class="push"></span>${action('commit','确认提交 '+prior.length+' 条','','primary')}</div>`,'review',true)
}
function recheck(q){
 const d=draftBy(q.id);
 if(!d||JSON.stringify(d)!==JSON.stringify(q))fail('草稿在其他页面已变更');
 const reason=blocker(d);if(reason)fail(reason);return d
}
async function processBatch(queue,automatic=false){
 if(!queue.length||(automatic?!queue.every(d=>Approval.due(d)):popup!=='review'))return;
 const remaining=queue.slice();
 return runTask('批量提交 · 共 '+queue.length+' 条',async()=>{
 let completed=0,skipped=0,unknown=0;
 try{
 if(automatic){
   transaction(()=>{
     const checked=queue.map(q=>{const d=recheck(q);if(!Approval.due(d))fail('定时审核已失效');return d});
     for(const d of checked)delete d.approved
   });
   for(const q of queue)delete q.approved
 }
 // 首次核对占一份，每条提交各占一份。回执异常时复核不重复计入进度。
 const unit=100/(queue.length+1);
 await readAll(null,'',1/(queue.length+1));
 for(const [i,q] of queue.entries()){
 activeCheck();load();
 remaining.shift();
 const label=(i+1)+'/'+queue.length+'　'+q.name+'　'+bj(q.start);
 stage('核对 '+label,unit*(i+1));
 let dispatched=false,pending;
 try{
 recheck(q);
 const doc=await frame('lesson');
 const checked=await Portal.fill(q,doc,task.signal);activeCheck();
 let receipt;
 try{
   receipt=await Portal.submit(checked,doc,task.signal,()=>{
     activeCheck();
     pending=transaction(()=>{
       const d=recheck(q);delete d.approved;d.status='submitting';d.updated=Date.now();d.err='等待教务回执';d.student=checked.student;
       return {...d}
     });
     dispatched=true;stage('等待回执 '+label,unit*(i+1.5));
   });
 }catch(error){
   // The click is never replayed. Only a fresh, complete read can advance this queue.
   if(!dispatched||!error.verifyHistory||task.signal.aborted)throw error;
   activeCheck();
   noteTask(label+'　'+error.message+'，正在核对教务记录，不会重发。');
   const rows=await readAll(pending,(i+1)+'/'+queue.length+'　');
   activeCheck();
   if(draftBy(q.id)?.status!=='done'||!matchesHistory(pending,rows))
     fail(error.message+'，未找到唯一匹配的教务记录，请核实后再处理');
   completed++;noteTask('✓ '+label+'　已在教务记录中核实');
   continue;
 }
 transaction(s=>{const d=draftBy(q.id);if(!d||JSON.stringify(d)!==JSON.stringify(pending))fail('提交状态已改变，请核实');d.status='done';d.updated=Date.now();d.err='';
 if(!s.history.some(r=>sameSlot(d,r))){
   const saved={...receipt.record,type:q.type};
   // The verified form belongs to this exact save. A receipt can omit text.
   if(!saved.homework)saved.homework=checked.homework;
   if(!saved.content)saved.content=checked.content;
   s.history.push(saved);s.history.sort((a,b)=>b.start-a.start)
 }});
 completed++;noteTask('✓ '+label+'　已保存到飞书')
 }catch(e){
 const message=e.message||'处理失败';
 if(dispatched)unknown++;else skipped++;
 transaction(()=>{const d=draftBy(q.id);if(!d)return;
 if(dispatched&&d.status==='submitting'){d.status='unknown';d.err=message;d.updated=Date.now()}
 else if(!dispatched&&d.status==='draft'&&d.updated===q.updated){d.err=message;d.updated=Date.now()}});
 noteTask((dispatched?'结果待查证 ':'跳过 ')+label+'　'+message);
 if(dispatched)fail('批量任务已暂停。请核对待查证记录，切勿重复提交。');
 if(task.signal.aborted)fail('任务已停止，当前课时未提交。')
 }
 }
 }finally{
   noteTask('共 '+queue.length+' 条　已确认 '+completed+'　待查证 '+unknown+'　已跳过 '+skipped+'　未处理 '+remaining.length);
   if(remaining.length)noteTask('尚未处理的课时保留在草稿箱，未变更且可提交的仍会勾选。')
 }
 return {message:'已确认 '+completed+' / '+queue.length+' 条'+(skipped?'，跳过 '+skipped+' 条':''),
   warning:skipped>0,autoClose:completed===queue.length&&!task.signal.aborted}
 },remaining)
}
function recordTrial(d,message){
 load();
 const current=draftBy(d.id);
 if(!current||current.status!=='draft'||JSON.stringify(current)!==JSON.stringify(d))fail('草稿已变更，请重新打开后试填');
 if((current.err||'')!==message){current.err=message;current.updated=Date.now();save()}
 return {...current}
}
function chooseStudent(d,students){
 const end=$('#jobend');
 end.insertAdjacentHTML('beforebegin',`<label>请按学号核对 ${esc(d.name)} 的教务档案<select id="student-choice"><option value="">请选择学号</option>${optList(students)}</select></label>`);
 end.insertAdjacentHTML('afterbegin','<button id="use-student" class="primary" disabled type="button">带入草稿</button>');
 const select=$('#student-choice'),use=$('#use-student');
 select.addEventListener('change',()=>{use.disabled=!students.includes(select.value)});
 use.addEventListener('click',e=>{
   if(!e.isTrusted||!students.includes(select.value))return;
   try{
     load();
     if(JSON.stringify(draftBy(d.id))!==JSON.stringify(d))fail('草稿已变更，请重新核对');
     editDraft({...d,student:select.value});
     toast('请核对学号，保存草稿后重新试填')
   }catch(err){toast(err.message,true)}
 });
}
async function trial(d){
 if(!d||d.status!=='draft')fail('仅能试填草稿');
 let duplicate;
 await runTask('试填检查 · 不提交',async()=>{
 const doc=await frame('lesson');stage('核对学生、课程、北京时间和反馈…',50);
 let r;
 try{r=await Portal.fill(d,doc,task.signal)}
 catch(err){
   if(!task.signal.aborted){
     const draft=recordTrial(d,err.message||'试填失败');
     if(err.students)duplicate={draft,students:err.students};
   }
   throw err
 }
 activeCheck();recordTrial(d,'');
 noteTask('✓ 已匹配 '+r.student+'　'+r.course+'　'+r.progress+(r.type?'　'+r.type:'')+'　'+bj(r.start)+'。试填不会提交。')
 return {message:'已匹配 '+r.student+'，未提交'}
 });
 if(duplicate&&popup==='finished'){
   stage('请核对同名学生的学号');
   $('#joblog').textContent='选择后请在草稿中核对并保存，再试填。未提交课时。';
   chooseStudent(duplicate.draft,duplicate.students);
 }
}
async function release(v){
 if(task)fail('任务处理中');
 await exclusive(()=>{
 load();const d=draftBy(v);
 if(!d||!isUnknown(d))fail('记录状态已经更新');
 if(!(state.scanned>d.updated+30000))fail('请在提交尝试结束至少 30 秒后，先同步全部记录并核查');
 if(state.history.some(r=>sameSlot(d,r)))fail('教务系统已有同名同时间记录，请前往原记录核对，不可直接重试');
 if(!confirm('已经在教务系统核实 '+d.name+' '+bj(d.start)+' 确实没有提交成功？确认后仅恢复为待核对草稿。'))return;
 d.status='draft';d.issue='上次未收到回执，请再次核对';d.err='';d.updated=Date.now();save();render()
 })
}
