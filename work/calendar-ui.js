async function synchronize(fileData=null,silent=false){
 if(fetching||task){if(!silent)toast('正在处理其他任务');return}
 load();const who=owner,prefs=state.prefs,url=GM_getValue(namespace('url'),'');
 const file=fileData!==null,origin=tab;
 if(!file&&!url){if(!silent){tab='settings';render();toast('请先连接 Google 日历，或导入 .ics 文件')}return}
 fetching=true;
 if(!silent)toast('正在读取日历…');
 try{
 const now=Date.now(),from=fromBJ(bj(now).slice(0,10)+' 00:00')-90*day,to=from+271*day;
 const data=file?fileData:await Calendar.fetchICS(url);
 const events=Calendar.parse(data,{from,to,zone:'Asia/Shanghai',match:prefs.match,exclude:prefs.exclude,aliases:aliases(prefs.aliases)});
 if(who!==owner||(!file&&GM_getValue(namespace('url'),'')!==url)||task)fail('账号、订阅或任务状态已更改，未合并');
 const msg=transaction(s=>{
 const stats=Sync.merge(s,events,{from,to,source:file?'file':'google',auto:prefs.auto,now});
 if(!file)s.synced=now;
 const note=(file?'文件导入':'Google 同步')+' 北京时间 '+bj(now)+' · 匹配 '+events.length+' 条，新增 '+stats.added+' 条，建稿 '+stats.created+' 条'+(stats.conflicts?'，待核对 '+stats.conflicts+' 条':'')+(events.warnings?.length?'。'+events.warnings.join('；'):'');
 if(file)s.fileNote=note;else s.syncNote=note;
 return note});
 if(!silent&&!popup&&origin===tab){tab=file?'imports':'google';render()}
 else if(!popup&&!$('#app').hidden&&(isAgenda(tab)||['records','draft'].includes(tab)))render(true);
 if(!silent)toast(msg);
 }catch(e){if(!silent)throw e;if(who===owner)transaction(s=>s.syncNote='自动同步失败 · '+e.message)}
 finally{fetching=false}
}
function eventStatus(e){
 if(e.cancelled||e.missing||e.skipped)return [e.cancelled?'已取消':e.missing?'未见预约':'已跳过','skipped'];
 const d=state.drafts.find(d=>d.eventKey===e.key||sameSlot(d,e));
 if(d?.status==='done'||state.history.some(d=>sameSlot(d,e)))return ['已登记','sent'];
 if(d?.status==='trash')return ['已移入回收站','skipped'];
 if(d)return [isUnknown(d)?'需查证':d.issue?'待核对':'有草稿','held'];
 return [e.name?'待建稿':'待匹配','']
}
// Sources share a page and retain independent months and views. Source identifiers on existing events stay unchanged.
const agendaSources={calendar:'manual',google:'google',imports:'file'};
const agendaNames={calendar:'手动约课',google:'Google 日历',imports:'导入日历'};
const isAgenda=id=>Object.hasOwn(agendaSources,id);
const agendaTab=e=>e.source==='google'?'google':e.source==='file'?'imports':'calendar';
const agendaTabs=()=>Object.keys(agendaNames).filter(id=>id!=='imports'||state.events.some(e=>e.source==='file')||tab==='imports'||state.fileNote);
const inAgenda=e=>isAgenda(tab)&&e.source===agendaSources[tab];
const makeViews=()=>Object.fromEntries(Object.keys(agendaNames).map(id=>[id,{month:monthOf(Date.now()),list:false}]));
let agendaViews=makeViews();
function calendarHeading(){
 const manual=tab==='calendar',google=tab==='google',connected=google&&!!GM_getValue(namespace('url'),'');
 const googleNote=state.syncNote?.startsWith('文件导入')?'':state.syncNote;
 const syncTime=state.synced?'上次同步 '+displayTime(state.synced):'尚未同步';
 const caption=manual?Phone.status()||'手动预约 · 保存在本机':google?
   (connected?'只读订阅 · '+(googleNote?.includes('失败')?esc(googleNote):syncTime):'未连接 · 可在设置中添加只读订阅'):
   esc(state.fileNote||(state.syncNote?.startsWith('文件导入')?state.syncNote:'本机导入的日历文件'));
 const tools=manual?action('phone-open',ico('phone')+'手机日历')+action('add-booking',ico('add')+'新增约课','','primary'):
   google?(connected?action('tab',ico('settings')+'订阅设置','settings')+action('sync',ico('sync')+'同步 Google 日历','','primary'):action('tab','连接 Google 日历','settings','primary')):
   action('file',ico('add')+'导入 .ics','','primary');
 const sources=agendaTabs().map(id=>action("tab",agendaNames[id],id,"",`aria-pressed="${id===tab}"`)).join("");
 return `<div class="between head agendaHead"><div><div class="row agendaTitle"><h2>我的课表</h2><div class="zone-switch agendaSwitch" role="group" aria-label="课表来源">${sources}</div></div>
   <div class="agendaCaption">${zoneName(displayZone)}<i></i>${caption}</div></div><div class="row">${tools}</div></div>
   ${connected&&googleNote&&!googleNote.includes('失败')&&/待核对|。/.test(googleNote)?`<p class="hint warn syncWarning">${esc(googleNote)}</p>`:''}`
}
// The first three hues match the orange, green and purple calendar dots.
// Additional groups use the spaces between earlier hues instead of cycling.
function studentHue(index){
 const hues=[55,145,295,235,25,175,355,85,265,115,205,325];
 let offset=0;
 for(let n=Math.floor(index/hues.length),step=15;n;n>>=1,step/=2)if(n&1)offset+=step;
 return (hues[index%hues.length]+offset)%360
}
function agendaColors(){
 const styles=new Map();
 if(tab!=='calendar')return styles;
 const key=namespace('agendaColors'),raw=GM_getValue(key,'[]');
 let slots=[];
 try{
   const saved=JSON.parse(raw);
   if(Array.isArray(saved)&&saved.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string')))slots=saved
 }catch{}
 const byName=new Map(),byId=new Map();
 function remember([name,id],index){
   if(!byName.has(name))byName.set(name,index);
   if(id)byId.set(id,index)
 }
 slots.forEach(remember);
 // Seed the entire manual schedule once. Moving a lesson or adding an earlier
 // appointment must never renumber the other students.
 const events=state.events.filter(e=>Booking.manual(e)&&e.name)
   .sort((a,b)=>Number(Booking.active(b))-Number(Booking.active(a))||a.start-b.start);
 for(const e of events){
   const name=Enrollment.canonical(e.name).normalize('NFKC').toLowerCase().replace(/\s/g,'');
   const code=e.student?.split(/\s*·\s*/)[1]?.trim()||'';
   const id=/^[a-z0-9_-]*\d[a-z0-9_-]*$/i.test(code)?code.toLowerCase():'';
   let index=byId.get(id)??byName.get(name);
   if(index===undefined||(id&&slots[index][1]&&slots[index][1]!==id)){
     index=slots.length;slots.push([name,id]);remember(slots[index],index)
   }else if(id&&!slots[index][1]){
     slots[index][1]=id;byId.set(id,index)
   }
   styles.set(e.key,'style="--student-hue:'+studentHue(index)+'"')
 }
 const updated=JSON.stringify(slots);
 if(updated!==raw)GM_setValue(key,updated);
 return styles
}
function calendarGrid(current,monthly,colors){
 const today=displayTime(Date.now()).slice(0,10),start=fromBJ(current+'-01 00:00'),offset=(new Date(start+28800000).getUTCDay()+6)%7;
 const byDay=groupsOf(monthly,e=>displayTime(e.start).slice(0,10));
 const length=Math.ceil((offset+(fromBJ(shift(current,1)+'-01 00:00')-start)/day)/7)*7;
 return `<div class="grid-scroll"><div class="calendarGrid">${[...'一二三四五六日'].map((x,i)=>`<div class="dow${i>4?' weekend':''}">周${x}</div>`).join('')}${Array.from({length},(_,i)=>{
   const date=bj(start+(i-offset)*day).slice(0,10),events=byDay.get(date)||[];
   const tools=tab==='calendar'?`<div class="row dayTools">${action('add-on',ico('draft',14),date,'link draftDay','title="直接建草稿" aria-label="新建 '+date+' 草稿"')}${action('add-booking',ico('add',15),date,'link bookDay','title="预约课程" aria-label="预约 '+date+' 课程"')}</div>`:'';
   return `<div data-date="${date}" class="day ${date.startsWith(current)?'':'off'} ${date===today?'today':''} ${i%7>=5?'weekend':''}"><div class="between"><span class="dayNumber">${+date.slice(-2)}</span>${tools}</div>
   ${events.map(e=>{
     const [status,c]=eventStatus(e);
     const text=displayTime(e.start).slice(-5)+' '+esc(e.name||e.title);
     const detail=Booking.manual(e)?[e.course,e.series?'每周':''].filter(Boolean).join(' · '):'';
     const badge=Booking.manual(e)&&c?'<span class="bookingState">'+esc(status)+'</span>':'';
     const line=detail||badge?'<small>'+badge+esc(detail)+'</small>':'';
     return action('event',text+line,e.key,'event '+c+(Booking.manual(e)?' teacherBooking':''),`${colors.get(e.key)||''} title="${esc([e.name,e.title,status,elapsed(e.minutes)].filter(Boolean).join(' · '))}"`)
   }).join('')}</div>`
 }).join('')}</div></div>`
}
function calendarList(monthly,colors){
 if(!monthly.length)return empty(tab==='calendar'?'这个月还没排课':'当月暂无日程',tab==='calendar'?action('add-booking','预约第一节课','','link'):'');
 return `<div class="agendaList">${monthly.map(e=>{
   const [status,c]=eventStatus(e),date=displayTime(e.start),end=displayTime(e.start+e.minutes*60000);
   const dayName='周'+'日一二三四五六'[new Date(date.slice(0,10)+'T00:00Z').getUTCDay()];
   return action('event',`<span>${date.slice(5,10).replace('-','/')}　${dayName}</span><time>${date.slice(-5)} – ${date.slice(0,10)===end.slice(0,10)?'':'次日 ' }${end.slice(-5)}</time>
   <b>${esc(e.name||'待匹配学生')}</b><span>${esc(e.course||e.title)}${e.series?' · 每周':''}</span><span class="agendaState">${status}</span>${ico('right',15)}`,e.key,'agendaItem '+c+(colors.has(e.key)?' studentRow':''),colors.get(e.key))
 }).join('')}</div>`
}
function calendarPage(){
 const {month:current,list}=agendaViews[tab];
 const colors=agendaColors();
 const monthly=state.events.filter(e=>inAgenda(e)&&monthOf(e.start)===current).sort((a,b)=>a.start-b.start);
 const active=monthly.filter(Booking.active);
 const tally=active.length+' 节'+(active.length?' · '+elapsed(sumMinutes(active)):'');
 const modes=[['grid','calendar','月历'],['list','agendaList','列表']].map(([v,icon,title])=>{
   const chosen=list===(v==='list');
   return action('agenda-mode',ico(icon,15)+title,v,chosen?'sel':'',`aria-pressed="${chosen}"`)
 }).join('');
 return `${calendarHeading()}<div class="agendaPanel">
 <div class="between filters agendaToolbar"><div class="row monthNav">${action('prev',ico('left'),'','icon','aria-label="上月"')}<h3>${current.slice(0,4)} 年 ${+current.slice(5)} 月</h3>${action('next',ico('right'),'','icon','aria-label="下月"')}${action('today','本月')}<span class="agendaTotal">${tally}</span></div>
 <div class="row agendaTools">${active.length?action('make-month',ico('draft',15)+'本月建稿','','link',`title="仅为${agendaNames[tab]}当月课程建稿"`):''}<div class="modes">${modes}</div></div></div>
 ${list?calendarList(monthly,colors):calendarGrid(current,monthly,colors)}
 <div class="between agendaFoot"><span>${tab==='calendar'?'同一学生的预约颜色一致。点击预约可改期或取消。':tab==='google'?'在 Google 日历中调整时间，点击日程可建稿或跳过。':'仅显示从文件导入的日程。'}</span>
 ${list||tab==='calendar'?'':'<div class="row keyDots"><span>待建稿</span><span class="warn">有草稿</span><span class="good">已登记</span><s>已跳过或取消</s></div>'}</div></div>`
}
function eventPop(key){
 const e=eventBy(key);if(!e)fail('预约已变更，请刷新工作台');
 const d=state.drafts.find(x=>x.eventKey===key||sameSlot(e,x));
 const [status,c]=eventStatus(e);
 if(Booking.manual(e))return Booking.details(e,d,status);
 pop(e.name||'待匹配学生',`<p class="hint">${esc(e.title)}</p><h3>${displayTime(e.start)} · ${elapsed(e.minutes)} · ${status}</h3><p class="hint">${zoneName(displayZone)} · ${e.source==='google'?'Google 日历':'本地日历文件'}</p>
 <div class="bottom row">${d?.status==='trash'?action('trash-restore','从回收站恢复',d.id):d?action('edit','查看草稿',d.id):c===''?action('make','创建并编辑',key,'primary'):''}
 ${!e.cancelled&&!e.missing&&c!=='sent'?action('skip',e.skipped?'恢复约课':'未上课，跳过',key):''}</div>`)
}
function calendarAction(k,v){
 if(k==='agenda-jump'){
   load();const first=eventBy(v);tab=first?agendaTab(first):'calendar';
   agendaViews[tab].month=monthOf(first?.start??Date.now());render();return
 }
 if(k==='agenda-mode'&&isAgenda(tab)){agendaViews[tab].list=v==='list';render(true)}
 if(['prev','next','today'].includes(k)&&isAgenda(tab)){
   const view=agendaViews[tab];view.month=k==='today'?monthOf(Date.now()):shift(view.month,k==='prev'?-1:1);render()
 }
 if(k==='event')eventPop(v);
 if(k==='make'){const d=transaction(s=>Sync.make(s,eventBy(v)));closePopup();if(!d)fail('已经登记或创建过草稿');render();editDraft(d)}
 if(k==='skip'){transaction(s=>{const e=eventBy(v);e.skipped=!e.skipped;for(const d of s.drafts)if(d.status==='draft'&&(d.eventKey===v||sameSlot(e,d))){if(e.skipped&&!d.issue)d.issue='预约已跳过';else if(!e.skipped&&d.issue==='预约已跳过')d.issue='';d.updated=Date.now()}});closePopup();render()}
 if(k==='make-month'){
 let n=0;transaction(s=>{for(const e of s.events)if(inAgenda(e)&&e.name&&monthOf(e.start)===agendaViews[tab].month&&Sync.make(s,e))n++});render();toast('新增 '+n+' 份草稿，已跳过重复、姓名缺失或取消项')
 }
}
