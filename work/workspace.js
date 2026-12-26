// Render an actual sibling of Vue's #app. Keep the native controls mounted for fast handoff.
const Desk=(()=>{
 const icons={
   records:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
   wallet:'M4 6h16v14H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2l13-2v4m3 5h-6v4h6',
   review:'M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
   school:'M2 9 12 3l10 6-10 5L2 9zm4 3v5q6 5 12 0v-5M22 9v7',
   job:'M3 7h18v13H3zM9 7V4h6v3M3 11q9 5 18 0m-9 1v3',
   write:'M11 4H4v16h16v-7M9 15l1-4 9-9 3 3-9 9-4 1',
   out:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
   swap:'M3 8h17l-4-4m5 12H4l4 4',go:'M5 12h14m-6-6 6 6-6 6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
   card:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15 8h.01',list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5'
 };
 const svg=(k,size=18)=>icons[k]?`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`:ico(k,size);
 const routes={records:'我的上课记录',board:'学生看板',calendar:'我的课表',draft:'草稿箱',settings:'设置'};
 const ids=Object.keys(routes);
 const navIcons={'我的课酬':'wallet','作品审核':'review','院校库':'school','游戏职位':'job','文书工具':'write'};
 const txt=el=>(el?.textContent||'').trim();
 const isMy=()=>/^#\/my(?:[/?]|$)/.test(location.hash);
 const portal=()=>document.querySelector('#app');
 const bar=()=>document.querySelector('.topbar');
 const links=()=>[...bar()?.querySelectorAll('nav a')||[]];
 const title=el=>txt(el).replace(/\s*\d+$/,'').trim();
 const findButton=(parent,label)=>[...parent?.querySelectorAll('button')||[]].find(b=>txt(b)===label);
 const writeButton=()=>findButton(document.querySelector('.detail-head'),'填写上课记录')||findButton(bar(),'填写上课记录');
 const alertBox=()=>[...document.querySelectorAll('.el-alert')].find(el=>findButton(el,'去提交作品'));
 const alertText=()=>txt(alertBox()).replace(/去提交作品/g,'').trim();
 const timeString=t=>displayTime(t).slice(-5);
 const nDate=v=>v.replace(/-(\d\d)-(\d\d)$/,(_,a,b)=>'年'+Number(a)+'月'+Number(b)+'日');
 const dayName=v=>'周'+'日一二三四五六'[new Date(v+'T00:00:00Z').getUTCDay()];
 const badge=n=>n?`<small>${esc(n)}</small>`:'';
 const key=r=>JSON.stringify([r.name,r.start,r.course]);
 const enabled=b=>b?.isConnected&&!b.disabled&&b.getAttribute('aria-disabled')!=='true';
 let modern=false,preferred=true,hiddenSite=null,priorStyle='',chosenOwner='',switchSlot=null,modeStamp='',lastHash='',lastNative='',lastEdit=0;
 let completed=false;
 let list=[],filters={q:'',month:'',course:'',track:'',group:'',page:1},mode='count';
 const clear=()=>{filters={q:'',month:'',course:'',track:'',group:'',page:1}};
 function sidebar(){
   const current=isAgenda(tab)?'calendar':tab;
   const n=state.drafts.filter(d=>d.status==='draft').length;
   const extra=links().filter(a=>title(a)&&title(a)!=='我的上课记录');
   return `<aside><div class="identity"><span class="symbol"><svg viewBox="0 0 32 32" width="29" height="29" fill="none" aria-hidden="true"><path fill="currentColor" d="M4 7 11 4V21L4 24ZM13 6l7-3v23l-7 3zM22 10l6-3v14l-6 3z"/></svg></span>课录</div>
   <nav class="rail" aria-label="工作台">${ids.map(k=>action('tab',svg(k,19)+routes[k]+(k==='draft'?badge(n):''),k,k===current?'sel':'',k===current?'aria-current="page"':'')).join('')}</nav>
   ${extra.length?`<div class="railTitle">教务系统</div><nav class="rail native" aria-label="教务系统">${extra.map(a=>action('site-link',svg(navIcons[title(a)]||'list',18)+esc(title(a))+badge(txt(a.querySelector('.nav-badge'))),title(a))).join('')}</nav>`:''}
   <div class="profile">${avatar(owner)}<div><strong>${esc(owner)}</strong><small>授课老师</small></div>${findButton(bar(),'退出')?action('site-link',svg('out'),'退出','icon','title="退出教务登录" aria-label="退出教务登录"'):''}</div></aside>`
 }
 function dateLabel(){
   const today=displayTime(Date.now()).slice(0,10);
   return `${svg("calendar",17)}<time>${nDate(today)}　${dayName(today)}</time>${LessonTime.buttons(true)}`
 }
 function shell(body){
   const online=!!GM_getValue(namespace('url'),'');
   return sidebar()+`<div class="paper"><div class="roof"><div class="row dateLabel">${dateLabel()}</div><div class="row roofActions">
   ${isAgenda(tab)?'':action('tab',`<i></i>${online?(state.syncNote?.includes('失败')?'日历同步异常':state.synced?'Google 日历已同步':'Google 日历已连接'):'连接 Google 日历'}`,online?'google':'settings','online '+(online&&state.synced&&!state.syncNote?.includes('失败')?'connected':''),`title="${esc(online&&state.synced?'上次同步 '+displayTime(state.synced):'日历设置')}"`)}
   ${action('night',svg(isDark()?'sun':'moon',19),'','icon','title="切换明暗" aria-label="切换明暗"')}${action('legacy',svg('swap',16)+'切回旧版','','old')}</div></div><main class="pane-${tab}">${body}</main></div>`
 }
 function avatar(name){
   const i=[...String(name)].reduce((v,c)=>v+c.codePointAt(0),0)%6;
   const letters=/^[a-z]/i.test(name)?name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase():[...name][0];
   return `<span class="initial c${i}" aria-hidden="true">${esc(letters)}</span>`
 }
 function stats(rows){
   const dates=rows.map(x=>monthOf(x.start)).filter(Boolean).sort(),end=dates.at(-1)||monthOf(Date.now()),bins=groupsOf(rows,r=>monthOf(r.start));
   const months=Array.from({length:12},(_,i)=>shift(end,i-11));
   const series=months.map(m=>{let rs=bins.get(m)||[];return mode==='count'?rs.length:fmt(sumMinutes(rs)/60)});
   const total=sumMinutes(rows),max=Math.max(1,...series),unit=mode==='count'?'节':'小时';
   const seriesJan=months[0].slice(0,4)===end.slice(0,4);
   return `<section class="overview">
   <div class="between"><h3>授课概览${filters.group?' · '+esc(filters.group):''}</h3><div class="modes">${action('chart-type','节数','count',mode==='count'?'sel':'')}${action('chart-type','时长','hours',mode==='hours'?'sel':'')}</div></div>
   <div class="totals"><div><span>上课次数</span><b>${rows.length}</b>节</div><div><span>学生人数</span><b>${new Set(rows.map(studentLabel)).size}</b>人</div><div title="已知时长，缺少单位的记录不计入"><span>累计时长</span><b>${Math.floor(total/60)}</b>小时 ${total%60?`<b>${total%60}</b>分`:''}</div></div>
   <div class="spark" aria-label="最近 12 个授课月份">${series.map((n,i)=>{
     const m=months[i],label=(!i||!seriesJan&&m.endsWith('-01'))?m.slice(2,4)+'年'+Number(m.slice(5))+'月':Number(m.slice(5))+'月',desc=m+' · '+n+' '+unit;
     return action('filter-month',`<span class="col" style="height:${Math.max(3,Math.round(n/max*78))}%"><b>${n}</b></span><span class="label">${label}</span>`,m,'datum '+(filters.month?filters.month===m?'hot':'':i===11?'hot':''),`aria-label="${desc}" title="${desc}"`)
   }).join('')}</div></section>`
 }
 function appointments(){
   let today=displayTime(Date.now()).slice(0,10);
   const date=state.events.filter(e=>!e.cancelled&&!e.skipped&&!e.missing&&displayTime(e.start).slice(0,10)>=today);
   const first=date.length?displayTime(date[0].start).slice(0,10):today,items=date.filter(e=>displayTime(e.start).startsWith(first));
   return `<section class="schedule"><div class="between"><h3>${first===today?'今日约课':first.slice(5).replace('-',' / ')+' 约课'} ${badge(items.length)}</h3>${action('agenda-jump','查看日历'+svg('go',16),items[0]?.key,'link')}</div>
   <div class="scheduleList">${items.length?items.map(e=>{
    const [s,c]=eventStatus(e);
    return action('event',`<span class="times"><b>${timeString(e.start)}</b><small>${timeString(e.start+e.minutes*60000)}</small></span><span class="eventName">${esc(e.name||'待匹配学生')}<small>${elapsed(e.minutes)} · ${agendaNames[agendaTab(e)]}</small></span><span class="tag ${c}">${s}</span>`,e.key,'appointment')
   }).join(''):`<div class="dayEmpty">${svg('calendar',28)}<span>暂无后续约课</span>${action('add-booking','手动约课','','link')}</div>`}</div>
   ${alertBox()?action('show-review',svg('review',17)+`<span>${esc((alertText().match(/(\d+)\s*个/)?.[1]||''))} 个项目待提交作品审核</span>`+svg('right',16),'','reviewLine'):action('new',svg('add',16)+'新建上课草稿','','reviewLine plain')}</section>`
 }

 // Summary cache is isolated from verified history and draft reconciliation.
 let indexOwner='',indexRows=[],indexTime=0,reading=null,failedIndex='',pendingPage=0;
 function readIndex(){
   if(indexOwner!==owner||indexTime<(state.scanned||0)){
     indexTime=state.scanned||0;
     indexOwner=owner;failedIndex='';indexRows=[];
     try{
       const saved=JSON.parse(GM_getValue(namespace('ledger-index'),'null'));
       if(saved?.at>indexTime&&Array.isArray(saved.rows)&&saved.rows.every(r=>r.teacher===owner)){
         indexRows=saved.rows;indexTime=saved.at
       }
     }catch{}
   }
   return indexRows
 }
 function fits(rows,live){
   if(live.total==null)return true;
   const added=live.total-rows.length,head=live.rows;
   if(added===0){
     const counts=new Map();
     for(const r of rows)counts.set(key(r),(counts.get(key(r))||0)+1);
     return head.every(r=>{const k=key(r),n=counts.get(k)||0;counts.set(k,n-1);return n>0})
   }
   // Reuse a previous sorted snapshot only for an exact first-page overlap.
   return added>0&&added<head.length&&live.page===1&&rows.length>0&&
     head.slice(0,added).every(r=>r.start>rows[0].start)&&
     head.slice(added).every((r,i)=>rows[i]&&key(r)===key(rows[i]))
 }
 function combined(){
   const live=LiveRows.read(),verified=fits(state.history,live);
   const cache=verified?state.history:readIndex();
   const stale=!verified&&!fits(cache,live);
   const byKey=groupsOf(cache,key),seen=new Map(),used=new Set();
   const liveGroups=groupsOf(live.rows,key);
   const head=live.rows.filter(r=>r.name&&Number.isFinite(r.start)).map(row=>{
    let k=key(row),i=seen.get(k)||0;seen.set(k,i+1);
    const old=byKey.get(k)?.[i];
    if(old)used.add(old);
    // Preserve the original row binding. Cached details help list searches
    // only when the visible lesson is unchanged and unambiguous.
    if(old&&byKey.get(k).length===1&&liveGroups.get(k).length===1&&LiveRows.sameVersion(row,old)){
      for(const f of ['homework','last','note','next','type'])if(!row[f]&&old[f])row[f]=old[f]
    }
    return row
   });
   const rows=stale||head.length===live.total?head:head.concat(cache.filter(r=>!used.has(r))).sort((a,b)=>b.start-a.start);
   return {rows:Enrollment.visible(rows),live,partial:live.total>rows.length}
 }

 function cancelIndex(){
   reading?.abort();reading=null;pendingPage=0
 }
 function indexKey(live){return JSON.stringify([owner,live.total,live.rows.map(key)])}
 async function warmIndex(live){
   if(!modern||tab!=='records'||task||popup||reading||!live.total||!live.rows.length||live.rows.some(r=>!r.name||!Number.isFinite(r.start))||document.hidden)return;
   const token=indexKey(live),teacher=owner;
   if(token===failedIndex)return;
   const controller=reading=new AbortController(),el=document.createElement('iframe');
   const valid=()=>reading===controller&&teacher===owner&&modern&&isMy()&&!task;
   const check=()=>{ensureOwner();if(!valid())fail('记录页已切换')};
   el.src=location.origin+'/#/my';el.inert=true;el.tabIndex=-1;el.title='后台读取上课列表';
   el.style.cssText='position:fixed;left:-2400px;top:0;width:1600px;height:900px;opacity:0;pointer-events:none';
   controller.signal.addEventListener('abort',()=>el.remove(),{once:true});
   try{
     root.appendChild(el);
     const doc=await waitForPortal(el,'my',check);
     const rows=await HistoryScan.collect(doc,()=>{check();if(Portal.teacher(doc)!==teacher)fail('教师已切换')},controller.signal,{summary:true});
     check();
     if(rows.length!==live.total||!fits(rows,live)||rows.some(r=>r.teacher!==teacher))fail('教务记录已变化');
     const old=groupsOf(state.history,key),fresh=groupsOf(rows,key);
     for(const row of rows){
       const prior=old.get(key(row));
       if(prior?.length===1&&fresh.get(key(row)).length===1&&LiveRows.sameVersion(row,prior[0])){
         for(const f of ['homework','last','note','next'])if(!row[f])row[f]=prior[0][f]
       }
     }
     indexRows=rows;indexOwner=teacher;indexTime=Date.now();
     GM_setValue(namespace('ledger-index'),JSON.stringify({at:indexTime,rows}))
   }catch{
     if(valid())failedIndex=token
   }finally{
     el.remove();
     if(reading===controller){
       const target=pendingPage;cancelIndex();
       if(modern&&tab==='records'&&!task&&!popup&&owner===teacher){
         if(target&&failedIndex!==token)filters.page=target;
         if(root.activeElement?.id==='query')filter({target:root.activeElement});
         else render(true);
         if(target&&failedIndex!==token)$('.ledger')?.scrollIntoView?.({block:'start'})
       }
     }
   }
 }
 function records(){
   const {rows,live,partial}=combined();
   const months=[...new Set(rows.map(r=>monthOf(r.start)))].sort().reverse();
   if(filters.month&&!months.includes(filters.month))filters.month='';
   const hasFilter=filters.track||filters.month||filters.course||filters.group||filters.q;
   if(partial)warmIndex(live);
   const scanned=partial?'当前已读取 '+rows.length+' 条记录':state.scanned?'上次同步 '+displayTime(state.scanned):'教务系统当前记录';
   return `<div class="between head"><div class="pageTitle"><h2>我的上课记录</h2><span class="stamp">${esc(scanned)}</span></div><div class="row">
   ${action('scan',svg('sync',16)+'同步全部记录')}${action('write',svg('add',17)+'填写上课记录','','primary')}</div></div>
   <div class="overviewGrid">${stats(rows.filter(inScope))}${appointments()}</div>
   <section class="ledger"><div class="between tools"><div class="row ledgerPickBar"><h3>上课明细</h3><span id="hits" role="status" aria-live="polite"></span>
   ${action('ledger-all','全选','','link','title="全选当前筛选结果，包含所有分页"')}${action('ledger-clear','取消选择','','link','hidden')}</div>
   <div class="row queries"><div class="query">${svg('search',16)}<input id="query" type="search" value="${esc(filters.q)}" placeholder="搜索学生、课程或上课内容" aria-label="搜索学生、课程或上课内容"></div>
   <select id="period" aria-label="查找月份">${option('','全部月份',filters.month)}${optList(months,filters.month)}</select>
   ${Enrollment.filter(filters.group)}
   ${LedgerColumns.tools()}${action('filters-off','重置','','link',hasFilter?'':'hidden')}${action('ledger-csv',svg('download',16)+'导出','','','title="导出筛选结果"')}</div></div>
   <div id="ledgerBody">${ledger(rows,live,partial)}</div></section>`
 }
 const pageSizes=[20,50,100,200];
 function ledgerSize(){
   const size=Number(GM_getValue(namespace('ledger-size'),20));
   return pageSizes.includes(size)?size:20
 }
 let pageData=null;
 function paginate(page,size=ledgerSize()){
   if(task||popup||!pageData||!pageSizes.includes(size))return;
   ensureOwner();
   const {partial,live}=pageData;
   if(size!==ledgerSize())GM_setValue(namespace('ledger-size'),size);
   pendingPage=0;
   if(partial&&(page>1||size>hits)){
     failedIndex='';warmIndex(live);
     if(reading)pendingPage=page
   }
   if(!pendingPage||page===1)filters.page=page;
   const left=$('#ledgerBody .grid-scroll')?.scrollLeft||0;
   $('#ledgerBody').innerHTML=pageMarkup(size);
   LedgerColumns.mount();countLabel();
   const grid=$('#ledgerBody .grid-scroll');if(grid)grid.scrollLeft=left;
   if(!pendingPage)$('.ledger')?.scrollIntoView?.({block:'start'})
 }
 let hits=0,results=[];
 const picks=LedgerPicks();
 const inScope=r=>Enrollment.inTrack(r.name,filters.track)&&Enrollment.matches(r.name,filters.group);
 const projectOf=r=>lessonCourse(r)||'未填课程';
 function ledgerFilters(rows,matched,filtered){
   const counts=new Map(),status=[0,0];
   for(const r of rows)if(inScope(r))counts.set(projectOf(r),0);
   if(filters.course&&!counts.has(filters.course))counts.set(filters.course,0);
   const rank=k=>courses.includes(k)?courses.indexOf(k):courses.length;
   const projects=[...counts.keys()].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'zh',{numeric:true}));
   let total=0;
   for(const r of matched){
     const name=projectOf(r),done=finishedLesson(r),selected=!filters.course||filters.course===name;
     if(selected)status[+done]++;
     if(done!==completed)continue;
     counts.set(name,counts.get(name)+1);total++;
     if(selected)filtered.push(r)
   }
   const button=(k,title,value,n,active)=>action(k,esc(title)+'<b>'+n+'</b>',value,active?'sel':'','aria-pressed="'+active+'"');
   return Enrollment.directionTabs(rows,filters.track,'ledger-track')+'<div class="row ledgerFilters"><div class="modes progressTabs" role="group" aria-label="按项目进度筛选">'+
     button('ledger-status','进行中','active',status[0],!completed)+button('ledger-status','已完成','done',status[1],completed)+
     '</div><div class="row classTabs" role="group" aria-label="按项目筛选">'+button('ledger-project','全部项目','',total,!filters.course)+
     projects.map(k=>button('ledger-project',k,k,counts.get(k),filters.course===k)).join('')+'</div></div>'
 }
 function ledger(rows,live,partial){
   const q=filters.q.trim().toLowerCase();
   const matched=rows.filter(r=>inScope(r)&&(!filters.month||monthOf(r.start)===filters.month)&&([studentLabel(r),r.name,lessonCourse(r),r.content,r.homework,r.type].join(' ').toLowerCase().includes(q)||Pinyin.match(studentLabel(r),q)));
   results=[];
   const controls=ledgerFilters(rows,matched,results);
   LedgerColumns.orderLessons(results);
   hits=results.length;
   picks.bind(results,JSON.stringify([owner,q,filters.month,filters.course,filters.track,filters.group,completed]));
   pageData={rows,live,partial,q,controls};
   return pageMarkup(ledgerSize())
 }
 function pageMarkup(size){
   const {rows,live,partial,q,controls}=pageData;
   const pages=Math.max(1,Math.ceil(hits/size));filters.page=Math.min(pages,Math.max(1,filters.page));
   const offset=(filters.page-1)*size;
   list=results.slice(offset,offset+size);
   const nums=Array.from({length:pages},(_,i)=>i+1).filter(n=>n===1||n===pages||Math.abs(n-filters.page)<3);
   return controls+(list.length?`<div class="grid-scroll">${LedgerColumns.header()}<tbody>${list.map((r,i)=>{
    const pct=/^\d+%$/.test(r.progress)?Math.min(100,parseInt(r.progress)):0,dt=displayTime(r.start);
    return `<tr><td class="pickCell"><label title="选择这条记录，按住 Shift 可连续选择"><input type="checkbox" data-pick-row="${i}" aria-label="选择 ${esc(studentLabel(r))} ${dt} 第 ${offset+i+1} 条"></label></td><td>${action('lesson-detail',avatar(studentLabel(r))+`<span class="studentIdentity"><b>${esc(studentLabel(r))}</b>${Enrollment.subtitle(r)}</span>`,i,'student',`title="${esc(studentLabel(r))}"`)}</td><td>${Enrollment.tag(studentLabel(r))}</td>
    <td title="北京 ${bj(r.start)} · 洛杉矶 ${ZonedClock.format(r.start,'la')}">${dt.slice(0,10).replaceAll('-','/')}<span class="time">${dt.slice(-5)}</span></td><td>${esc(lessonCourse(r)||'—')}${r.type?`<small class="type">${esc(r.type)}</small>`:''}</td>
    <td><div class="meter ${completedLesson(r)?'complete':''}"><span><i style="width:${pct}%"></i></span>${Enrollment.closed(r)?'已结课':esc(r.progress||'—')}</div></td><td>${esc(r.minutes?elapsed(r.minutes):r.durationRaw||'待核对')}</td>
    <td>${action('lesson-detail',esc(r.content||'查看详情'),i,'feedback',`title="${esc(r.content||'查看详情')}"`)}</td>
    <td><div class="row smallgap">${enabled(r.edit)?action('row-edit','修改',i,'link'):action('lesson-detail','详情',i,'link')}${action('row-card',svg('card',17),i,'icon',`aria-label="预览${esc(studentLabel(r))}打卡图" title="预览打卡图"`)}${action('row-quick',svg('copy',16),i,'icon',`aria-label="复制${esc(studentLabel(r))}打卡图" title="复制打卡图"`)}</div></td></tr>`
   }).join('')}</tbody></table></div>`:empty(q||filters.track||filters.group||filters.course||filters.month?'未找到匹配的记录':completed?'暂无已完成的记录':'暂无进行中的记录',q||filters.track||filters.group||filters.course||filters.month?action('filters-off','清除筛选','','link'):''))+
   `<div class="between paging"><span>${partial?'已读取 '+rows.length+' 条，教务共 '+(live.total??'—')+' 条':'共 '+hits+' 条记录'}</span><div class="row smallgap">
   ${partial?(reading?'<span role="status">正在加载列表…</span>':action('scan','同步全部记录','','link')):''}
   <select id="ledgerSize" aria-label="每页记录数">${pageSizes.map(n=>option(n,n+' 条/页',size)).join('')}</select>
   ${action('ledger-page',svg('left',15),filters.page-1,'','aria-label="上一页" '+(filters.page===1?'disabled':''))}
   ${nums.map((n,i)=>(i&&nums[i-1]!==n-1?' … ':'')+action('ledger-page',n,n,n===filters.page?'sel':'')).join('')}
   ${action('ledger-page',svg('right',15),filters.page+1,'','aria-label="下一页" '+(filters.page===pages&&!(partial&&reading&&hits===size)?'disabled':''))}</div></div>`
 }
 function countLabel(){
   const hint=$('#hits');if(!hint)return;
   const chosen=picks.selected(),n=chosen.length,head=$('#pickPage');
   hint.textContent=n?'已选 '+n+' / '+hits+' 条':hits+' 条';
   hint.classList.toggle('picked',n>0);
   if(head)Object.assign(head,picks.status(list));
   for(const input of $$('.lessonRows [data-pick-row]')){
     input.checked=picks.has(list[+input.dataset.pickRow]);
     input.closest('tr').classList.toggle('isPicked',input.checked)
   }
   const all=$('[data-do="ledger-all"]'),cancel=$('[data-do="ledger-clear"]'),exportBtn=$('[data-do="ledger-csv"]');
   all.hidden=!hits||hits===n;
   all.textContent=hits>list.length?'跨页全选 '+hits+' 条':'全选 '+hits+' 条';
   cancel.hidden=!n;
   exportBtn.disabled=!hits;
   exportBtn.classList.toggle('primary',n>0);
   exportBtn.title=n?'仅导出选中的 '+n+' 条记录':'导出全部筛选结果';
   exportBtn.innerHTML=svg('download',16)+(n?'导出所选':'导出')
 }
 function checkRow(e){
   if(!modern||tab!=='records'||!e.isTrusted||popup||task)return;
   const el=e.target;
   if(el.id==='pickPage')picks.page(list,el.checked);
   else if(el.hasAttribute('data-pick-row'))picks.toggle(list[+el.dataset.pickRow],el.checked,e.shiftKey);
   else return;
   countLabel();e.stopPropagation()
 }
 function filter(e){
   if(!modern||tab!=='records')return;
   const id=e.target.id;
   if(id==='ledgerSize'){
     const size=Number(e.target.value);
     e.target.value=String(ledgerSize());
     try{paginate(1,size)}catch(err){toast(err.message,true)}return
   }
   pendingPage=0;
   if(id==='query'){
    filters.q=e.target.value;filters.page=1;
    const {rows,live,partial}=combined();
    $('#ledgerBody').innerHTML=ledger(rows,live,partial);LedgerColumns.mount();countLabel();
    $('[data-do="filters-off"]').hidden=!(filters.track||filters.q||filters.month||filters.course||filters.group);
   } else if(['period','classFilter'].includes(id)){if(id==='classFilter')filters.course='';filters[{period:'month',classFilter:'group'}[id]]=e.target.value;filters.page=1;render(true)}
 }
 async function detail(i){
   const row=list[i];if(!row)fail('请刷新记录');
   let r;
   try{r=await LiveRows.withDetails(row)}
   catch(e){r={...row,homework:''};toast(e.message,true)}
   if(task||popup||list[i]!==row||tab!=='records'||row.teacher!==owner)return;
   pop(studentLabel(r)+' · '+(lessonCourse(r)||'上课详情'),`<p class="hint">学生方向 · ${esc(Enrollment.direction(r.name))}　报名班型 · ${esc(Enrollment.group(r.name))}${Enrollment.closed(r)?'　已结课':''}</p><p class="hint">${zoneName(displayZone)} ${displayTime(r.start)}　·　${r.minutes?elapsed(r.minutes):'时长待核对'}　·　${esc(r.progress)}</p>
    ${[['上课内容',r.content],['本次作业',r.homework],['上次完成情况',r.last],['下节安排',r.next],['备注',r.note]].filter(a=>a[1]).map(([k,v])=>`<div class="detailNote"><b>${k}</b><p>${esc(v)}</p></div>`).join('')}
    <div class="row bottom">${action('row-person','学生档案',i)}${enabled(r.edit)?action('row-edit','修改',i):''}<span class="push"></span>${action('row-card','打卡图',i)}${action('row-quick',svg('copy')+'复制打卡图',i,'primary')}</div>`);
 }


 function stamp(){
   const t=portal(),rows=Array.from(t?.querySelectorAll('.el-table__body tr.el-table__row')||[],txt);
   return [JSON.stringify(rows),txt(t?.querySelector('.el-pagination__total')),alertText(),txt(bar()?.querySelector('nav')),displayTime(Date.now()).slice(0,10)].join('|')
 }
 function hideWorkspace(){
   cancelIndex();pageData=null;
   if(hiddenSite){if(hiddenSite.style.getPropertyValue('display')==='none'){
     if(priorStyle)hiddenSite.style.setProperty('display',priorStyle,priorPriority);
     else hiddenSite.style.removeProperty('display')
   } hiddenSite=null}
   modern=false;host.classList.remove('inpage');$('#app').className='floating';$('#app').hidden=$('#scrim').hidden=true;
   $('#app').replaceChildren();list=[];results=[];picks.bind([],null);modeStamp='';lastNative='';
 }
 let priorPriority='';
 function mount(which='records'){
   if(!portal()||!bar()||!isMy()||!owner||task||popup)return;
   load();tab=which;modern=true;
   try{
     switchSlot?.remove();modeStamp='';
     $('#app').className='workspace';host.classList.add('inpage');
     $('#scrim').hidden=true;$('#app').hidden=false;render();lastNative=stamp();
     if(!hiddenSite){
       hiddenSite=portal();priorStyle=hiddenSite.style.getPropertyValue('display');priorPriority=hiddenSite.style.getPropertyPriority('display');
       hiddenSite.style.setProperty('display','none','important');
     }
   }catch(e){hideWorkspace();throw e}
 }
 function setLayout(value){
   if(task||popup||!owner||!isMy())return;
   if(value)mount(ids.includes(tab)||isAgenda(tab)?tab:'records');
   else{hideWorkspace();topActions('legacy')}
   preferred=value;GM_setValue(namespace('layout'),value?'new':'old')
 }
 function paintSiteNight(){
   const button=switchSlot?.shadowRoot?.querySelector('[data-do="site-night"]');
   if(!button)return;
   const dark=!!theme.site&&isDark(),pressed=String(dark);
   if(button.getAttribute('aria-pressed')===pressed)return;
   button.innerHTML=svg(dark?'sun':'moon',18);
   button.title=dark?'切换到浅色模式':'切换到深色模式';
   button.setAttribute('aria-pressed',pressed);
   switchSlot.toggleAttribute('data-night',dark)
 }
 function toggleSiteNight(){
   // The original site may be light even when the workspace follows a dark system.
   const active=!!theme.site&&isDark();
   theme.site=true;
   if(active||!isDark())theme.mode=active?'light':'dark';
   applyTheme();saveTheme()
 }
 function topActions(kind){
   const anchor=bar();if(!anchor||kind==='none'){switchSlot?.remove();modeStamp='';return}
   if(switchSlot?.isConnected&&switchSlot.parentNode===anchor&&modeStamp===kind)return;
   switchSlot?.remove();switchSlot=document.createElement('span');modeStamp=kind;
   switchSlot.style.cssText='display:inline-flex;flex:none;margin:0 10px 0 2px;align-items:center';
   const sr=switchSlot.attachShadow({mode:'open'});
   const items=kind==='legacy'?[['modern','切到新版']]:kind==='edit'?[['capture','存为草稿'],['show-drafts','草稿箱']]:kind==='success'?[['quick-img','复制并保存打卡图'],['summary-img','预览']]:[];
   sr.innerHTML=`<style>
     :host{white-space:nowrap}button{cursor:pointer;box-sizing:border-box;border:1px solid #ffffff85;background:#fff;color:#234dc2;border-radius:7px;font:600 13px/1.4 "Microsoft YaHei UI",sans-serif;padding:6px 12px;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:33px}
     button:hover{background:#ecf3ff}button+button{margin-left:7px}
     button.night{padding:0;width:33px;color:#fff;background:#ffffff17;border-color:#ffffff75}
     button.night:hover{background:#ffffff30;border-color:#fff}
     button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
     :host([data-night]) button{background:var(--mxl-tint);color:var(--mxl-link);border-color:var(--mxl-border)}
     :host([data-night]) button.night{background:var(--mxl-soft);color:var(--mxl-text)}
     :host([data-night]) button:hover{background:var(--mxl-accent);color:var(--mxl-ink)}
     @media(max-width:1200px){button{padding-inline:8px}button+button{margin-left:5px}}
   </style>`+action('site-night','','','night','aria-label="切换深色模式"')+
     items.map(([k,v])=>action(k,svg(k==='modern'?'swap':k==='quick-img'?'copy':'draft',15)+v)).join('');
   paintSiteNight();
   sr.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!e.isTrusted)return;e.stopPropagation();
     try{ensureOwner();const k=b.dataset.do;
       if(k==='site-night')toggleSiteNight();
       else if(k==='modern')setLayout(true);
       else if(k==='show-drafts')openPanel('draft');
       else dispatch(k,'').catch(e=>toast(e.message,true))
     }catch(e){toast(e.message,true)}
   });
   anchor.insertBefore(switchSlot,[...anchor.children].find(x=>x.tagName==='BUTTON'||x.classList.contains('who'))||null);
 }
 function update(reset=false){
   const hash=location.hash;
   const routeChanged=lastHash!==hash||chosenOwner!==owner;
   if(task){cancelIndex();if(routeChanged)task.abort();return}
   if(routeChanged||reset){
     chosenOwner=owner;lastHash=hash;lastEdit=0;
     closePopup(true);hideWorkspace();topActions('none');clear();completed=false;tab='records';
     preferred=owner&&GM_getValue(namespace('layout'),'new')!=='old';
   }
   if(!owner)return;
   if(isMy()&&bar()&&portal()){
     if(!preferred){topActions('legacy');return}
     if(lastEdit){
       if(document.querySelector('.el-overlay:not([style*="display: none"]) [role="dialog"],.el-dialog:not([style*="display: none"]) .el-form,.lesson-page .el-form')){lastEdit=1;return}
       if(lastEdit!==1&&Date.now()-lastEdit<1600)return;
       lastEdit=0
     }
     if(modern&&hiddenSite!==portal())hideWorkspace();
     if(!modern&&!popup)mount();
     else if(modern&&tab==='records'&&!popup){
       const s=stamp();if(lastNative!==s&&root.activeElement?.id!=='query'){lastNative=s;render(true)}
       else if(pageData?.partial&&!reading&&!document.hidden&&!failedIndex)warmIndex(pageData.live)
     }
   }else{
     if(modern)hideWorkspace();
     topActions(Portal.summary()?'success':Portal.ready()?'edit':'site')
   }
 }
 function open(next){
   if(!isMy())return false;
   if(!preferred)setLayout(true);
   if(modern){load();tab=next||'records';render();return true}
   return false
 }
 function nativeAction(el){
   if(!enabled(el))fail('未找到原站操作，请切回旧版核对。');
   if(popup)closePopup();
   lastEdit=Date.now();hideWorkspace();el.click();
   setTimeout(watch,90)
 }
 async function run(k,v){
   if(k==='legacy'){setLayout(false);return}
   if(k==='write')return nativeAction(writeButton());
   if(k==='site-link')return nativeAction(v==='退出'?findButton(bar(),'退出'):links().find(a=>title(a)===v));
   if(k==='show-review')return pop('待审核项目',`<p class="detailNote">${esc(alertText())}</p><div class="row bottom">${action('close','关闭')}${action('review-link','去提交作品','','primary')}</div>`);
   if(k==='review-link')return nativeAction(findButton(alertBox(),'去提交作品'));
   if(k==='chart-type'){mode=v;render(true);return}
   if(k==='ledger-track'){
     filters.track=v;filters.group=filters.course='';filters.page=1;pendingPage=0;
     render(true);return
   }
   if(k==='ledger-status'||k==='ledger-project'){
     if(!pageData)return;
     if(k==='ledger-status')completed=v==='done';
     else filters.course=v;
     pendingPage=0;filters.page=1;
     const {rows,live,partial}=pageData;
     $('#ledgerBody').innerHTML=ledger(rows,live,partial);
     LedgerColumns.mount();countLabel();
     $('[data-do="filters-off"]').hidden=!(filters.track||filters.q||filters.month||filters.course||filters.group);
     $('#ledgerBody [data-do="'+k+'"].sel')?.focus({preventScroll:true});
     return
   }
   if(k==='ledger-sort'){
     pendingPage=0;
     const left=$('#ledgerBody .grid-scroll')?.scrollLeft||0;
     LedgerColumns.sort(v,true);
     filters.page=1;
     const {rows,live,partial}=combined();
     $('#ledgerBody').innerHTML=ledger(rows,live,partial);
     LedgerColumns.mount();countLabel();
     const grid=$('#ledgerBody .grid-scroll');
     if(grid)grid.scrollLeft=left;
     $('#ledgerBody [data-do="ledger-sort"][data-v="'+v+'"]')?.focus({preventScroll:true});
     return
   }
   if(k==='ledger-all'){picks.all();countLabel();return}
   if(k==='ledger-clear'){picks.clear();countLabel();return}
   if(k==='ledger-csv'){const picked=picks.selected();return csv(picked.length?picked:results)}
   if(k==='ledger-page')return paginate(+v);
   if(k==='filters-off'||k==='filter-month'){
     pendingPage=0;
     if(k==='filters-off')clear();
     else{filters.month=filters.month===v?'':v;filters.page=1}
     render(true);return
   }
   if(k==='lesson-detail')return detail(v);
   const row=list[v];if(!row)fail('请重新打开记录');
   if(k==='row-edit'){
     const fresh=LiveRows.read().rows.find(r=>r.edit===row.edit&&key(r)===key(row));
     if(!fresh?.edit)fail('这条记录的修改入口已变化，请先同步或切回旧版核对。');
     return nativeAction(fresh.edit)
   }
   if(k==='row-person'){closePopup();tab='board';Object.assign(view,{stage:'',student:studentLabel(row),q:'',month:'',course:'',track:'',group:'',flag:false});render();return}
   if(k==='row-card'){if(popup)closePopup();return previewLesson(row)}
   if(k==='row-quick')return copyLesson(row)
 }
 root.addEventListener('click',checkRow);
 const actions=new Set(['legacy','write','site-link','show-review','review-link','chart-type','ledger-track','ledger-project','ledger-status','ledger-sort','ledger-all','ledger-clear','ledger-csv','filters-off','ledger-page','filter-month','lesson-detail','row-person','row-edit','row-card','row-quick']);
 return {shell,dateLabel,records,filter,countLabel,update,open,run,actions,paintSiteNight,active:()=>modern,restore:hideWorkspace}
})();
