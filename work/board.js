let view={stage:'',track:'',month:'',student:'',metric:'count',q:'',sort:'count',course:'',group:'',flag:false};
const sumMinutes=rs=>rs.reduce((s,r)=>s+(r.minutes||0),0);
function groupsOf(rs,key){
 const m=new Map();for(const r of rs){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return m
}
function sameSlot(d,e){
 const label=r=>String(r.name).normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 return Math.floor(d.start/60000)===Math.floor(e.start/60000)&&!!label(d)&&label(d)===label(e)
}
const pending=r=>!Number.isFinite(r.minutes);
function boardData(){
 const all=OFFLINE?state.history:Enrollment.visible(state.history), byName=groupsOf(all,studentLabel), byTime=groupsOf(all,r=>JSON.stringify([studentLabel(r),r.start]));
 const months=[...new Set(all.map(r=>monthOf(r.start)))].filter(Boolean).sort();
 if(view.month&&!months.includes(view.month))view.month='';
 const timeline=[];
 if(months.length){for(let s=months[0];s<=months.at(-1)&&timeline.length<240;s=shift(s,1))timeline.push(s)}
 const repeat=r=>byTime.get(JSON.stringify([studentLabel(r),r.start]))?.length>1;
 const search=view.q ? Pinyin.searchNames(byName.keys(),view.q) : null;
 const scoped=OFFLINE?all:all.filter(r=>Enrollment.inTrack(r.name,view.track));
 const candidates=scoped.filter(r=>(!view.course||lessonCourse(r)===view.course)&&(!view.flag||pending(r)||repeat(r))&&(!search||search.hits.has(studentLabel(r))));
 const inMonth=r=>!view.month||monthOf(r.start)===view.month;
 const inClass=name=>!view.group||Enrollment.matches(name,view.group);
 const latest=groupsOf(candidates.filter(inMonth),studentLabel);
 const stages=[0,0,0],available=new Map();
 for(const [name,rows] of latest){
   const done=finishedLesson(rows[0]);
   if(inClass(name)){stages[0]++;stages[done?2:1]++}
   if(!view.stage||view.stage===(done?'done':'active'))available.set(name,rows)
 }
 const pool=candidates.filter(r=>inClass(r.name)&&(!view.stage||available.has(studentLabel(r))));
 const specific=pool.filter(r=>!view.student||studentLabel(r)===view.student),filtered=specific.filter(inMonth);
 return {all,scoped,byName,months,timeline,repeat,pool,specific,filtered,students:groupsOf(filtered,studentLabel),stages,available,approximate:!!search?.approximate}
}
const markStudent=(r)=>action('person',esc(studentLabel(r)),studentLabel(r),'link name')+(OFFLINE?'':Enrollment.tag(studentLabel(r))+Enrollment.subtitle(r));
function trend(timeline,specific){
 const map=groupsOf(specific,r=>monthOf(r.start)), count=view.metric==='count';
 const points=timeline.map(m=>{const rows=map.get(m)||[];return {m,rows,n:count?rows.length:fmt(sumMinutes(rows)/60)}});
 const max=Math.max(1,...points.map(p=>p.n));
 return `<div class="trend" style="min-width:${Math.max(290,points.length*43)}px">${points.map(({m,n,rows},i)=>{
  const selected=m===view.month||(!view.month&&n===max);
  const title=m+' · '+rows.length+' 节 · '+elapsed(sumMinutes(rows));
  return action('month',`<span class="stem" style="height:${n?Math.max(3,n/max*89):1}%"><span>${n||''}</span></span><span class="axis">${(!i||m.endsWith('-01'))?m.slice(2,4)+'年':' ' }${+m.slice(5)}月</span>`,m,`bar ${selected?'peak':''} ${view.month&&m!==view.month?'dim':''}`,`title="${esc(title)}" aria-label="${esc(title)}"`)
 }).join('')}</div>`
}
function boardCount(data){
 return (data.approximate?'拼音近似匹配 · ':'')+data.students.size+' 个姓名'
}
function boardFilters(data){
 const {stages,available}=data;
 return '<div class="modes progressTabs" role="group" aria-label="按学生最近课程进度筛选" title="最近一节课进度为 100% 或已结课的学生归入已完成">'+
   [['','全部'],['active','进行中'],['done','已完成']].map(([k,label],i)=>
     action('board-stage',label+'<b>'+stages[i]+'</b>',k,view.stage===k?'sel':'','aria-pressed="'+(view.stage===k)+'"')
   ).join('')+'</div>'+Enrollment.tabs(available,view.group)
}
function matrix(data,bad,dup){
 const {all,scoped,byName,months,filtered}=data;
 const detail=view.student||view.flag;
 const search='<div class="query">'+(OFFLINE?'':ico('search',16))+'<input id="find" aria-label="按姓名筛选" type="search" value="'+esc(view.q)+'" placeholder="搜索学生、拼音或首字母" autocomplete="off" spellcheck="false" class="search"></div>';
 const sort=detail?'':OFFLINE?`<select id="sort" aria-label="学生排序">${[['count','按节数'],['time','按时长'],['last','最近上课'],['name','按姓名']].map(([k,s])=>option(k,s,view.sort)).join('')}</select>`:BoardColumns.tools();
 const title=detail?esc(view.student||'课时')+'明细':'学生记录';
 const count=detail?filtered.length+' 条 · '+zoneName(displayZone)+'倒序':boardCount(data);
 const issues=bad+dup?action('issues',bad+' 条时长待核 · '+dup+' 条同人同时间','',view.flag?'attention active':'attention'):'';
 return `<div class="between tools"><div class="row"><h3>${title}</h3><span class="subtle" id="board-count" aria-live="polite">${count}</span></div>
 <div class="row student-tools queries">${detail?'':search}
 <select aria-label="按学生筛选" id="student">${option('','全部学生',view.student)}${optList([...byName.keys()].filter(n=>OFFLINE||(Enrollment.matches(n,view.group)&&Enrollment.inTrack(n,view.track))).sort((a,b)=>a.localeCompare(b,'zh')),view.student)}</select>
 <select id="monthFilter" aria-label="按月份筛选">${option('','全部月份',view.month)}${optList(months.slice().reverse(),view.month)}</select>
 <select id="courseFilter" aria-label="按课程筛选">${option('','全部课程',view.course)}${optList([...new Set(scoped.map(lessonCourse))].filter(Boolean),view.course)}</select>

 ${sort}${action('clear','重置','','link','id="board-clear"'+(hasBoardFilters()?'':' hidden'))}
 ${action('csv',ico('download',16)+'导出','','','title="导出当前筛选的上课明细"')}</div></div>
 ${OFFLINE?'':Enrollment.directionTabs(all,view.track,'board-track')}
 ${OFFLINE?issues:'<div class="row ledgerFilters"><div class="row boardPicks">'+(detail?Enrollment.tabs(byName,view.group):boardFilters(data))+'</div>'+issues+'</div>'}
 <div id="${detail?'matrix-details':'matrix-results'}">${detail?detailList(data):matrixResults(data)}</div>`
}
function matrixResults(data){
 const {pool,timeline}=data;
 const entries=[...data.students].map(([name,rs])=>({name,rs,latest:rs[0],minutes:sumMinutes(rs)}));
 if(!OFFLINE)BoardColumns.order(entries);else entries.sort((a,b)=>(view.sort==='name'?a.name.localeCompare(b.name,'zh'):view.sort==='last'?b.latest.start-a.latest.start:view.sort==='time'?b.minutes-a.minutes:b.rs.length-a.rs.length)||b.minutes-a.minutes||b.latest.start-a.latest.start);
 const full=groupsOf(pool,studentLabel), heat=Array.from(full,([name,rows])=>[name,groupsOf(rows,r=>monthOf(r.start))]), heatmap=new Map(heat), max=Math.max(1,...heat.flatMap(([,m])=>[...m.values()].map(rs=>rs.length)));
 return !entries.length?empty('没有符合条件的上课记录',action('clear','清除筛选','','link')):`<div class="grid-scroll">${OFFLINE?`<table class="matrix"><thead><tr><th>学生</th><th>节数</th><th>累计时长</th><th class="heat"><div class="between"><span>${timeline[0]}</span><span>每月节数 · 浅 → 深</span><span>${timeline.at(-1)}</span></div></th><th>最近课程 · 进度</th><th>最近上课</th></tr></thead>`:BoardColumns.header(timeline)}<tbody>${entries.map(({name,rs,latest,minutes,group},index)=>{
 const lookup=heatmap.get(name);
 const split=!OFFLINE&&view.sort==='group'&&index>0&&entries[index-1].group!==group;
 return `<tr${split?' class="groupStart"':''}><td>${OFFLINE?markStudent(latest):`<div class="matrixPerson">${action('person',esc(name),name,'link name',`title="${esc(name)}"`)}${action('book-student','约课',name,'link bookStudent',`aria-label="为${esc(name)}约课"`)}</div>${Enrollment.subtitle(latest,rs)}</td><td>${Enrollment.tag(name)}`}</td><td><strong>${rs.length}</strong></td><td>${elapsed(minutes)}${rs.some(pending)?'<span class="warn" title="有时长待核对">*</span>':''}</td><td class="heat"><div class="tiles">${timeline.map(m=>{
 const n=lookup.get(m)?.length||0;return action('drill','',JSON.stringify([name,m]),'tile'+(view.month===m?' current':''),`title="${esc(name+' · '+m+' · '+n+' 节')}" aria-label="${esc(name+' '+m+' '+n+' 节')}" ${n?`style="background:color-mix(in srgb,var(--accent) ${Math.round(18+82*n/max)}%,var(--soft))"`:'disabled'}`)
 }).join('')}</div></td><td>${progressCell(latest)}</td><td class="subtle">${displayTime(latest.start).slice(0,10)}</td></tr>`
 }).join('')}</tbody></table></div>`
}
const finishedLesson=r=>completedLesson(r)||(!OFFLINE&&Enrollment.closed(r));
const completedLesson=r=>String(r.progress??'').trim()==='100%';
function progressCell(r){
 const pct=/^\d+%$/.test(r.progress)?Math.min(100,parseInt(r.progress)):0;
 return `<div class="pbar ${completedLesson(r)?'complete':''}"><div class="between"><span>${esc(lessonCourse(r)||'未填课程')}</span><b>${!OFFLINE&&Enrollment.closed(r)?'已结课':esc(r.progress||'—')}</b></div><div><i style="width:${pct}%"></i></div></div>`
}
function detailList({filtered,repeat}){
 if(!filtered.length)return empty('这个时间段没有记录',action('clear','查看全部','','link'));
 return `<div class="grid-scroll"><table class="details"><thead><tr><th>上课时间</th><th>学生${OFFLINE?'':' · 报名班型'}</th><th>课程 · 进度</th><th>时长</th>${OFFLINE?'':'<th>本节反馈</th>'}<th>核对</th></tr></thead><tbody>${filtered.map(r=>`<tr><td>${displayTime(r.start)}</td><td>${markStudent(r)}</td><td>${progressCell(r)}</td><td>${pending(r)?esc(r.durationRaw):elapsed(r.minutes)}</td>${OFFLINE?'':`<td class="notes">${esc(r.content)}${r.homework?`<span class="sub">作业 · ${esc(r.homework)}</span>`:''}${action('details-card','预览',state.history.indexOf(r),'link')+action('details-quick','复制并保存',state.history.indexOf(r),'link')}</td>`}<td class="warn">${pending(r)?'时长缺单位':repeat(r)?'同一时间':' '}</td></tr>`).join('')}</tbody></table></div>`
}
function boardMetrics({filtered:rs,students}){
 const n=students.size, total=sumMinutes(rs);
 const latest=groupsOf(rs,r=>JSON.stringify([studentLabel(r),r.course]));
 const done=[...latest.values()].filter(g=>completedLesson(g[0])).length;
 return `${[['学生姓名',n,'个'],['上课次数',rs.length,'节'],['已知总时长',Math.floor(total/60),'小时 '+total%60+' 分'],['最近进度为 100%',done,'门']].map(([title,n,u])=>`<article><span>${title}</span><div><strong>${n}</strong> ${u}</div></article>`).join('')}`
}
const hasBoardFilters=()=>!!(view.track||view.stage||view.month||view.student||view.q||view.course||view.group||view.flag);
function board(){
 const data=boardData(),{all,timeline,specific,repeat}=data;
 const bad=all.filter(pending).length, dup=all.filter(repeat).length;
 const info=all.length?`${displayTime(all.at(-1).start).slice(0,10)} 至 ${displayTime(all[0].start).slice(0,10)}　·　${OFFLINE?'离线快照':'已同步'} ${state.history.length} 条${state.history.length!==all.length?'　·　显示 '+all.length+' 条':''}${!OFFLINE&&state.scanned?'　·　'+displayTime(state.scanned)+' 更新':''}`:'从「我的上课记录」读取所有分页，按老师分别保存在本机。';
 if(!all.length&&state.history.length)return `<div class="between"><h2>学生看板</h2></div>${empty("学生已全部隐藏",action("manage-classes","管理班型"))}`;
 if(!all.length)return `<div class="between"><h2>学生看板</h2>${OFFLINE?'':action('manage-classes','管理班型')}</div>${empty('还没有导入上课记录',`<p>${info}</p>${action('scan',ico('sync')+'读取全部记录','','primary')}`)}`;
 return `<div class="between head"><div><h2>${esc(view.student||'学生看板')}</h2><div class="hint">${info}</div></div><div class="row">
 ${OFFLINE?'':action('manage-classes','管理班型')+action('scan',ico('sync')+'同步全部记录')}</div></div>
 <div class="metrics" id="board-metrics">${boardMetrics(data)}</div>
 <section><div class="between"><div class="row"><h3>授课趋势</h3><span class="subtle">${esc(view.month||'按月统计')} · 点击柱形筛选</span></div><div class="modes">${['count','hours'].map((m,i)=>action('metric',i?'小时':'节数',m,view.metric===m?'sel':'')).join('')}</div></div><div class="chart-scroll" id="board-chart">${trend(timeline,specific)}</div></section>
 <section id="matrix">${matrix(data,bad,dup)}</section>
 <p class="hint">${OFFLINE?'':'最近一节课已结课或进度为 100% 的学生归入已完成。'}按系统姓名分组，进度取所选时段内各课程的最新记录。时间均为${zoneName(displayZone)}。${bad?'缺单位的时长不计入总时长。':''}${dup?'同人同时间的多条记录均按原样统计。':''}</p>`
}
function boardAction(k,v){
 if(k==='matrix-sort'){BoardColumns.sort(v,true);return true}
 if(k==='reset-order'){(tab==='draft'?DraftColumns:tab==='records'?LedgerColumns:BoardColumns).resetOrder();return true}
 if(k==='reset-widths'){(tab==='draft'?DraftColumns:tab==='records'?LedgerColumns:BoardColumns).reset();return true}
 if(k==='board-track'){view.track=v;view.group=view.course=view.student='';view.flag=false}
 else if(k==='board-stage')view.stage=v;
 else if(k==='by-class'){view.group=v;view.student='';view.flag=false}
 else if(k==='month')view.month=v===view.month?'':v;
 else if(k==='person'){view.stage='';view.student=v;view.q='';view.flag=false}
 else if(k==='drill'){view.stage='';[view.student,view.month]=JSON.parse(v);view.q=''}
 else if(k==='metric')view.metric=v;
 else if(k==='issues'){view.flag=!view.flag;view.stage=view.track=view.group=view.student=view.month=view.course=view.q=''}
 else if(k==='clear')Object.assign(view,{stage:'',track:'',student:'',q:'',month:'',course:'',group:'',flag:false});
 else if(k==='csv'){csv(boardData().filtered);return true}
 else return false;
 render(true);
 if(!OFFLINE&&['person','drill','issues'].includes(k))$('#matrix')?.scrollIntoView?.({block:'start'});
 return true;
}
function boardChange(e){
 const id=e.target.id, key={student:'student',monthFilter:'month',sort:'sort',courseFilter:'course'}[id];if(!key)return;
 if(key==='sort'&&!OFFLINE){BoardColumns.sort(e.target.value,false);return}
 view[key]=e.target.value;
 if(key==='sort'){$('#matrix-results').innerHTML=matrixResults(boardData());return}
 if(key==='student'){view.stage=view.q='';view.flag=false}
 render(true)
}
// Keep the browser's input, IME session, focus and selection intact.
let composingFind=null;
function boardSearch(e){
 const field=e.target;
 if(field.id!=='find')return;
 if(e.type==='compositionstart'){composingFind=field;return}
 if(e.type==='compositionend')composingFind=null;
 else if(e.isComposing||composingFind===field)return;
 if(view.q===field.value)return;
 view.q=field.value;
 const data=boardData();
 $('#board-clear').hidden=!hasBoardFilters();
 $('#board-count').textContent=boardCount(data);
 if(!OFFLINE)$('#matrix .boardPicks').innerHTML=boardFilters(data);
 $('#board-metrics').innerHTML=boardMetrics(data);
 $('#board-chart').innerHTML=trend(data.timeline,data.specific);
 $('#matrix-results').innerHTML=matrixResults(data);
 if(!OFFLINE)BoardColumns.mount()
}
