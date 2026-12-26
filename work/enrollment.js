// Enrollment belongs to a student across lessons. Never attach it to a portal record.
const Enrollment=(()=>{
 const defaults=['留学班','单项目','双项目','求职班','待核对','未分类'];
 const empty='未分类';
 const key=name=>name.normalize('NFKC').replace(/\s+/gu,'').toLowerCase();
 const initialRoster=null;
 // Display-only corrections never change portal identifiers, drafts or stored history.
 const labelKey=(name,start,course)=>JSON.stringify([key(name),start,/^(?:[（(]?未填课程[）)]?)?$/.test(course||'')?'':course]);
 let labels=new Map(),profiles=new Map(),roster=new Map();
 // Generic updates omit the personal seed. Keep its display defaults separate
 // from editable enrollments so a deliberate empty override still takes priority.
 function loadDefaults(seed){
   const slot=namespace('rosterDefaults'),saved=GM_getValue(slot,'');
   const {profiles:people=[],courseLabels=[]}=saved?JSON.parse(saved):seed||{};
   if(!saved&&(people.length||courseLabels.length)){
     GM_setValue(slot,JSON.stringify({profiles:people,courseLabels}))
   }
   profiles=new Map(people.map(p=>[key(p.name),p]));
   labels=new Map(courseLabels.map(c=>[
     labelKey(c.name,Date.parse(c.bj.replace(' ','T')+':00+08:00'),c.from),c.to
   ]));
 }
 function courseLabel(row){
   const corrected=row.teacher===owner&&labels.get(labelKey(canonical(row.name),row.start,row.course));
   const course=corrected||row.course;
   if(/^(?:留学班?|求职班?|[（(]?未填课程[）)]?)?$/.test(course?.trim()||'')){
     return profile(row.name).project||'未填课程'
   }
   return course
 }

 // Direction belongs to a student. A project belongs to a lesson, with an optional fallback only for missing values.
 const tracks=['留学','求职','留学＋求职','待确认'];
 function profile(name){
   const k=key(canonical(name)),custom=roster.get(k);
   const seed=profiles.get(k);
   return {track:custom?.track??seed?.track??'',project:custom?.project??'',closed:custom?.closed??seed?.closed??''}
 }
 function direction(name){
   const g=group(name);return profile(name).track||(g==='留学班'?'留学':g==='求职班'?'求职':'待确认')
 }
 const inTrack=(name,value)=>!value||direction(name)===value;
 const closed=r=>{const date=profile(r.name).closed;return !!date&&Number.isFinite(r.start)&&bj(r.start).slice(0,10)<=date};
 function directionTabs(rows,current,actionName){
   const students=new Set(rows.map(studentLabel));
   const counts=new Map([['',students.size],['留学',0],['求职',0],['待确认',0]]);
   for(const name of students){const t=direction(name);counts.set(t,(counts.get(t)||0)+1)}
   return '<div class="row directionTabs" role="group" aria-label="按学生方向筛选" title="按学生人数统计，双方向单独计数">'+
     [...counts].map(([t,n])=>action(actionName,esc(t||'全部方向')+'<b>'+n+' 人</b>',t,current===t?'sel':'','aria-pressed="'+(current===t)+'"')).join('')+'</div>'
 }
 function subtitle(r,rows=[r]){
   const projects=[...new Set(rows.map(lessonCourse))].filter(c=>c&&c!=='未填课程').sort((a,b)=>courses.indexOf(a)-courses.indexOf(b));
   const summary=[direction(r.name),projects.join(' / ')||(!closed(r)?'项目待确认':''),closed(r)?'已结课':''].filter(Boolean).join(' · ');
   return '<span class="studentTrack" title="'+esc(summary)+'">'+esc(summary)+'</span>'
 }
 function loadRoster(){
   const slot=namespace('enrollments');
   const raw=GM_getValue(slot,'');
   const seed=initialRoster?.teacher===owner?initialRoster:null;
   loadDefaults(seed);
   const rows=raw?JSON.parse(raw):seed?.rows||[];
   roster=new Map(rows.map(row=>[key(row.name),row]));
   // New seed revisions fill missing values without replacing manual edits.
   const revision=namespace('rosterRevision');
   if(seed?.revision&&GM_getValue(revision,'')!==seed.revision){
     for(const row of seed.changes||[]){
       const k=key(row.name);
       roster.set(k,raw?{...row,...roster.get(k)}:{...roster.get(k),...row});
     }
     GM_setValue(slot,JSON.stringify([...roster.values()]));
     GM_setValue(revision,seed.revision);
   }else if(!raw&&seed)GM_setValue(slot,JSON.stringify(rows));
 }
 const canonical=name=>roster.get(key(name))?.aliasOf||name;
 const group=name=>roster.get(key(canonical(name)))?.group||empty;
 const hidden=name=>!!roster.get(key(canonical(name)))?.hidden;
 const visible=rows=>rows.filter(row=>!hidden(row.name));
 const matches=(name,value)=>!value||group(name)===value;
 function groups(active=''){
   const extra=new Set([...roster.values()].filter(r=>!r.hidden&&r.group).map(r=>r.group));
   if(active)extra.add(active);
   return [...defaults.slice(0,4),...[...extra].filter(g=>!defaults.includes(g)),...defaults.slice(4)]
 }
 function tag(name){
   const value=group(name),i=defaults.indexOf(value);
   const label=esc(name+' · '+value+'，修改学生分类');
   return action('edit-class',esc(value),name,'classTag classTone'+(i<0?'Custom':i),
     `title="${label}" aria-label="${label}"`)
 }
 function filter(current){
   return `<select id="classFilter" aria-label="按报名班型筛选">${option('','全部班型',current)}${optList(groups(current),current)}</select>`
 }
 function tabs(names,current){
   const counts=new Map();
   for(const name of names.keys()){const g=group(name);counts.set(g,(counts.get(g)||0)+1)}
   return `<div class="row classTabs" role="group" aria-label="按班型筛选，人数按学生姓名统计">${['',...groups(current)].map(g=>
     action('by-class',esc(g||'全部班型')+`<b>${g?counts.get(g)||0:names.size}</b>`,g,g===current?'sel':'',`aria-pressed="${g===current}"`)).join('')}</div>`
 }
 function edit(person){
   const names=new Map(),known=new Set();
   if(person)names.set(key(person),person);
   else{
     for(const [k,row] of roster)if(!row.hidden&&!row.aliasOf)names.set(k,row.name);
     for(const {name:raw} of [...state.history,...LiveRows.read().rows]){
       const name=canonical(raw);
       if(name&&!hidden(name)){names.set(key(name),name);known.add(key(name))}
     }
   }
   const archived=[...roster.values()].filter(row=>row.hidden);
   const visibility=person
     ?`<label class="inline"><input type="checkbox" data-hide-name="${esc(person)}">隐藏此学生的上课记录，不计入统计和导出</label>`
     :archived.length?`<details class="hiddenRoster"><summary>已隐藏 · ${archived.length} 人</summary>
       ${archived.map(row=>`<label class="inline"><input type="checkbox" data-show-name="${esc(row.name)}">恢复显示 ${esc(row.name)}</label>`).join('')}</details>`:'';
   const list=groups();
   const sorted=[...names.values()].sort((a,b)=>list.indexOf(group(a))-list.indexOf(group(b))||a.localeCompare(b,'zh'));
   const rows=sorted.map(name=>{
     const g=group(name);
     return `<div class="classRow"><span>${esc(name)}${!person&&!known.has(key(name))?'<small>暂无上课记录</small>':''}</span>
       <label>方向<select data-track-name="${esc(name)}" data-original="${esc(profile(name).track)}" aria-label="${esc(name)}的方向">${option('','跟随班型',profile(name).track)}${optList(tracks,profile(name).track)}</select></label>
       <label>报名班型<select data-class-name="${esc(name)}" data-original="${esc(g)}" aria-label="${esc(name)}的报名班型">${optList(list,g)}</select></label>
       <label>缺失项目补为<select data-project-name="${esc(name)}" data-original="${esc(profile(name).project)}" aria-label="${esc(name)}的缺失项目">${option('','保持未填',profile(name).project)}${optList(['项目一','项目二','单项目','项目三','项目四'],profile(name).project)}</select></label>
       <label>结课截止日<input type="date" data-closed-name="${esc(name)}" data-original="${esc(profile(name).closed)}" aria-label="${esc(name)}的结课截止日" value="${esc(profile(name).closed)}"></label></div>`
   }).join('');
   pop(person?'修改学生分类':'管理班型 · '+sorted.length+' 人',`
     <p class="hint">${esc(owner)}老师 · 仅保存在本机。同名学生共用分类。补填项目只作用于缺少项目的课次。结课截止日及以前的课次归入已完成，保留原进度。</p>
     ${visibility}
     <div class="classRoster">${rows||'<p class="hint">暂无学生，请先同步上课记录。</p>'}</div>
     ${rows?`<div class="row addClass"><input id="newClass" maxlength="16" placeholder="新班型名称" aria-label="新班型名称">${action('add-class','添加选项')}</div>
     <p class="hint">新班型分配给学生后保存。选择「未分类」可清除已有班型。</p>`:''}
     ${rows||visibility?`
     <div class="bottom row">${action('close','取消')}<span class="push"></span>${action('save-class','保存分类','','primary')}</div>`:''}`,'classes',true);
   $('#pop [data-class-name]')?.focus()
 }
 function add(){
   const input=$('#newClass'),value=input.value.trim();
   if(!value||value==='全部班型'||value.length>16)fail('请输入 1 至 16 字的有效班型名称');
   const selects=$$('#pop [data-class-name]');
   if([...selects[0].options].some(o=>o.value===value))fail('该班型已存在，请直接选择');
   for(const el of selects)el.add(new Option(value,value));
   if(selects.length===1)selects[0].value=value;
   input.value='';
   toast(selects.length===1?'已选中新班型，请保存':'已添加选项，请为学生选择后保存')
 }
 function saveClasses(){
   const edits=$$('#pop [data-class-name]').filter(el=>el.value!==el.dataset.original);
   const toggles=$$('#pop [data-hide-name]:checked,#pop [data-show-name]:checked');
   if($('#newClass')?.value.trim())fail('请先添加新班型并分配给学生，或清空输入框');
   loadRoster();
   const next=new Map(roster);
   for(const el of edits){
     const {className:name,original}=el.dataset;
     if(hidden(name)||group(name)!==original)fail('班型已在其他窗口修改，请重新打开核对');
     next.set(key(name),{...next.get(key(name)),name,group:el.value===empty?'':el.value})
   }
   const affected=new Set(edits.map(el=>key(el.dataset.className)));
   for(const field of ['track','project','closed']){
     for(const el of $$('#pop [data-'+field+'-name]')){
       if(el.value===el.dataset.original)continue;
       const name=el.dataset[field+'Name'],k=key(name);
       if(hidden(name)||profile(name)[field]!==el.dataset.original)fail('学生分类已在其他窗口修改，请重新打开核对');
       next.set(k,{...next.get(k),name,[field]:el.value});affected.add(k)
     }
   }
   for(const {dataset:d} of toggles){
     const name=d.hideName||d.showName,k=key(name),row=next.get(k);
     if(d.hideName)next.set(k,{...row,name,hidden:true});
     else if(row)next.set(k,{...row,hidden:false});
     affected.add(k)
   }
   const changed=affected.size;
   if(changed)GM_setValue(namespace('enrollments'),JSON.stringify([...next.values()]));
   roster=next;
   if(view.student&&hidden(view.student))view.student='';
   if(view.student&&!matches(view.student,view.group))view.group='';
   if(view.student&&!inTrack(view.student,view.track))view.track='';
   closePopup();render(true);
   if(changed)toast('已更新 '+changed+' 名学生')
 }
 function handle(k,v){
   if(k==='edit-class')edit(v);
   else if(k==='manage-classes')edit('');
   else if(k==='add-class'&&popup==='classes')add();
   else if(k==='save-class'&&popup==='classes')saveClasses();
   else return false;
   return true
 }
 function students(){
   const names=new Map();
   const add=name=>{if(name&&!hidden(name))names.set(key(canonical(name)),canonical(name))};
   for(const row of roster.values())add(row.name);
   for(const r of [...state.history,...LiveRows.read().rows,...state.events.filter(e=>e.source==='manual')])add(r.name);
   return [...names.values()].sort((a,b)=>a.localeCompare(b,'zh'))
 }
 return {direction,inTrack,directionTabs,subtitle,closed,groups,students,courseLabel,load:loadRoster,canonical,group,visible,matches,tag,filter,tabs,handle}
})();
