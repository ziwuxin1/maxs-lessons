let view={month:'',student:'',metric:'count',q:'',sort:'count',course:'',flag:false};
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
 const all=state.history, byName=groupsOf(all,r=>r.name), byTime=groupsOf(all,r=>JSON.stringify([r.name,r.start]));
 const months=[...new Set(all.map(r=>monthOf(r.start)))].filter(Boolean).sort();
 if(view.month&&!months.includes(view.month))view.month='';
 const timeline=[];
 if(months.length){for(let s=months[0];s<=months.at(-1)&&timeline.length<240;s=shift(s,1))timeline.push(s)}
 const repeat=r=>byTime.get(JSON.stringify([r.name,r.start]))?.length>1;
 const search=view.q ? Pinyin.searchNames(byName.keys(),view.q) : null;
 const pool=all.filter(r=>(!view.course||r.course===view.course)&&(!view.flag||pending(r)||repeat(r))&&(!search||search.hits.has(r.name)));
 const specific=pool.filter(r=>!view.student||r.name===view.student), filtered=specific.filter(r=>!view.month||monthOf(r.start)===view.month);
 return {all,byName,months,timeline,repeat,pool,specific,filtered,students:groupsOf(filtered,r=>r.name),approximate:!!search?.approximate}
}
const markStudent=(r)=>action('person',esc(r.name),r.name,'link name');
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
function matrix(data){
 return `<div class="between smallgap"><div class="row"><h3>学生记录</h3><span class="subtle" id="board-count" aria-live="polite">${boardCount(data)}</span></div><div class="row student-tools"><input id="find" aria-label="按姓名筛选" type="search" value="${esc(view.q)}" placeholder="搜索学生、拼音或首字母" autocomplete="off" spellcheck="false" class="search"><select id="sort" aria-label="学生排序">${[['count','按节数'],['time','按时长'],['last','最近上课'],['name','按姓名']].map(([k,s])=>option(k,s,view.sort)).join('')}</select></div></div>
 <div id="matrix-results">${matrixResults(data)}</div>`
}
function matrixResults(data){
 const {pool,timeline}=data;
 const entries=[...data.students].map(([name,rs])=>({name,rs,latest:rs[0],minutes:sumMinutes(rs)}));
 entries.sort((a,b)=>(view.sort==='name'?a.name.localeCompare(b.name,'zh'):view.sort==='last'?b.latest.start-a.latest.start:view.sort==='time'?b.minutes-a.minutes:b.rs.length-a.rs.length)||b.minutes-a.minutes||b.latest.start-a.latest.start);
 const full=groupsOf(pool,r=>r.name), heat=Array.from(full,([name,rows])=>[name,groupsOf(rows,r=>monthOf(r.start))]), heatmap=new Map(heat), max=Math.max(1,...heat.flatMap(([,m])=>[...m.values()].map(rs=>rs.length)));
 return !entries.length?empty('没有符合条件的上课记录',action('clear','清除筛选','','link')):`<div class="grid-scroll"><table class="matrix"><thead><tr><th>学生</th><th>节数</th><th>累计时长</th><th class="heat"><div class="between"><span>${timeline[0]}</span><span>每月节数 · 浅 → 深</span><span>${timeline.at(-1)}</span></div></th><th>最近课程 · 进度</th><th>最近上课</th></tr></thead><tbody>${entries.map(({name,rs,latest,minutes})=>{
 const lookup=heatmap.get(name);
 return `<tr><td>${markStudent(latest)}</td><td><strong>${rs.length}</strong></td><td>${elapsed(minutes)}${rs.some(pending)?'<span class="warn" title="有时长待核对">*</span>':''}</td><td class="heat"><div class="tiles">${timeline.map(m=>{
 const n=lookup.get(m)?.length||0;return action('drill','',JSON.stringify([name,m]),'tile'+(view.month===m?' current':''),`title="${esc(name+' · '+m+' · '+n+' 节')}" aria-label="${esc(name+' '+m+' '+n+' 节')}" ${n?`style="background:color-mix(in srgb,var(--accent) ${Math.round(18+82*n/max)}%,var(--soft))"`:'disabled'}`)
 }).join('')}</div></td><td>${progressCell(latest)}</td><td class="subtle">${displayTime(latest.start).slice(0,10)}</td></tr>`
 }).join('')}</tbody></table></div>`
}
function progressCell(r){
 const pct=/^\d+%$/.test(r.progress)?Math.min(100,parseInt(r.progress)):0;
 return `<div class="pbar"><div class="between"><span>${esc(r.course||'未填课程')}</span><b>${esc(r.progress||'—')}</b></div><div><i style="width:${pct}%"></i></div></div>`
}
function detailList({filtered,repeat,all}){
 if(!filtered.length)return empty('这个时间段没有记录',action('clear','查看全部','','link'));
 return `<div class="between"><h3>${esc(view.student||'课时')}明细</h3><span class="hint">按${zoneName(displayZone)}倒序排列</span></div><div class="grid-scroll"><table class="details"><thead><tr><th>上课时间</th><th>学生</th><th>课程 · 进度</th><th>时长</th>${OFFLINE?'':'<th>本节反馈</th>'}<th>核对</th></tr></thead><tbody>${filtered.map(r=>`<tr><td>${displayTime(r.start)}</td><td>${markStudent(r)}</td><td>${progressCell(r)}</td><td>${pending(r)?esc(r.durationRaw):elapsed(r.minutes)}</td>${OFFLINE?'':`<td class="notes">${esc(r.content)}${r.homework?`<span class="sub">作业 · ${esc(r.homework)}</span>`:''}${action('details-card','预览',all.indexOf(r),'link')+action('details-quick','复制并保存',all.indexOf(r),'link')}</td>`}<td class="warn">${pending(r)?'时长缺单位':repeat(r)?'同一时间':' '}</td></tr>`).join('')}</tbody></table></div>`
}
function boardMetrics({filtered:rs,students}){
 const n=students.size, total=sumMinutes(rs);
 const latest=groupsOf(rs,r=>JSON.stringify([r.name,r.course]));
 const done=[...latest.values()].filter(g=>g[0].progress==='100%').length;
 return `${[['学生姓名',n,'个'],['上课次数',rs.length,'节'],['已知总时长',Math.floor(total/60),'小时 '+total%60+' 分'],['最近进度为 100%',done,'门']].map(([title,n,u])=>`<article><span>${title}</span><div><strong>${n}</strong> ${u}</div></article>`).join('')}`
}
const hasBoardFilters=()=>!!(view.month||view.student||view.q||view.course||view.flag);
function board(){
 const data=boardData(),{all,months,timeline,byName,specific,repeat}=data;
 const bad=all.filter(pending).length, dup=all.filter(repeat).length;
 const info=all.length?`${displayTime(all.at(-1).start).slice(0,10)} 至 ${displayTime(all[0].start).slice(0,10)}　·　${OFFLINE?'离线快照':'已同步'} ${all.length} 条${!OFFLINE&&state.scanned?'　·　'+displayTime(state.scanned)+' 更新':''}`:'从「我的上课记录」读取所有分页，按老师分别保存在本机。';
 if(!all.length)return `<div class="between"><h2>学生看板</h2></div>${empty('还没有导入上课记录',`<p>${info}</p>${action('scan',ico('sync')+'读取全部记录','','primary')}`)}`;
 return `<div class="between head"><div><h2>${esc(view.student||'学生看板')}</h2><div class="hint">${info}</div></div><div class="row">
 ${OFFLINE?'':action('scan',ico('sync')+'同步全部记录')}${action('csv',ico('download')+'导出明细','','primary')}</div></div>
 <div class="row filters"><select aria-label="按学生筛选" id="student">${option('','全部学生',view.student)}${optList([...byName.keys()].sort((a,b)=>a.localeCompare(b,'zh')),view.student)}</select>
 <select id="monthFilter" aria-label="按月份筛选">${option('','全部月份',view.month)}${optList(months.slice().reverse(),view.month)}</select>
 <select id="courseFilter" aria-label="按课程筛选">${option('','全部课程',view.course)}${optList([...new Set(all.map(r=>r.course))].filter(Boolean),view.course)}</select>
 ${action('clear','清除筛选','','link','id="board-clear"'+(hasBoardFilters()?'':' hidden'))}<span class="push"></span>
 ${bad+dup?action('issues',`${bad} 条时长待核 · ${dup} 条同人同时间`,'',view.flag?'attention active':'attention'):''}</div>
 <div class="metrics" id="board-metrics">${boardMetrics(data)}</div>
 <section><div class="between"><div class="row"><h3>授课趋势</h3><span class="subtle">${esc(view.month||'按月统计')} · 点击柱形筛选</span></div><div class="modes">${['count','hours'].map((m,i)=>action('metric',i?'小时':'节数',m,view.metric===m?'sel':'')).join('')}</div></div><div class="chart-scroll" id="board-chart">${trend(timeline,specific)}</div></section>
 <section id="matrix">${view.student||view.flag?detailList(data):matrix(data)}</section>
 <p class="hint">按系统姓名分组，进度取所选时段内各课程的最新记录。时间均为${zoneName(displayZone)}。${bad?'缺单位的时长不计入总时长。':''}${dup?'同人同时间的多条记录均按原样统计。':''}</p>`
}
function boardAction(k,v){
 if(k==='month')view.month=v===view.month?'':v;
 else if(k==='person'){view.student=v;view.q='';view.flag=false}
 else if(k==='drill'){[view.student,view.month]=JSON.parse(v);view.q=''}
 else if(k==='metric')view.metric=v;
 else if(k==='issues'){view.flag=!view.flag;view.student=view.month=view.course=view.q=''}
 else if(k==='clear')Object.assign(view,{student:'',q:'',month:'',course:'',flag:false});
 else if(k==='csv'){csv(boardData().filtered);return true}
 else return false;
 render();return true;
}
function boardChange(e){
 const id=e.target.id, key={student:'student',monthFilter:'month',sort:'sort',courseFilter:'course'}[id];if(!key)return;
 view[key]=e.target.value;
 if(key==='sort'){$('#matrix-results').innerHTML=matrixResults(boardData());return}
 if(key==='student'){view.q='';view.flag=false}
 render()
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
 $('#board-metrics').innerHTML=boardMetrics(data);
 $('#board-chart').innerHTML=trend(data.timeline,data.specific);
 $('#matrix-results').innerHTML=matrixResults(data)
}
