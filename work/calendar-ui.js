async function synchronize(fileData=null,silent=false){
 if(fetching||task){if(!silent)toast('正在处理其他任务');return}
 load();const who=owner,prefs=state.prefs,url=GM_getValue(namespace('url'),'');
 const file=fileData!==null;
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
 s.syncNote=(file?'文件导入':'Google 同步')+' 北京时间 '+bj(now)+' · 匹配 '+events.length+' 条，新增 '+stats.added+' 条，建稿 '+stats.created+' 条'+(stats.conflicts?'，待核对 '+stats.conflicts+' 条':'')+(events.warnings?.length?'。'+events.warnings.join('；'):'');
 return s.syncNote});
 if(!silent&&!popup){tab='calendar';render()}
 else if(!popup&&!$('#app').hidden&&['records','calendar','draft'].includes(tab))render(true);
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
function calendarPage(){
 // Compute civil grid labels at a constant offset, even on 23- or 25-hour days.
 const current=agendaMonth,today=displayTime(Date.now()).slice(0,10),start=fromBJ(current+'-01 00:00'),offset=(new Date(start+28800000).getUTCDay()+6)%7;
 const monthly=state.events.filter(e=>monthOf(e.start)===current);
 const byDay=groupsOf(monthly,e=>displayTime(e.start).slice(0,10));
 const length=Math.ceil((offset+(fromBJ(shift(current,1)+'-01 00:00')-start)/day)/7)*7;
 return `<div class="between head"><div><h2>约课日历</h2><p class="hint">${zoneName(displayZone)} · ${esc(state.syncNote||'从 Google 日历单向读取预约，也可在设置中导入 .ics 文件。')}</p></div><div class="row">${action('sync',ico('sync')+'同步 Google 日历')}${action('make-month','为本月约课建稿','','primary')}</div></div>
 <div class="between filters"><div class="row">${action('prev',ico('left'),'','icon','aria-label="上月"')}<h3>${current.slice(0,4)} 年 ${+current.slice(5)} 月</h3>${action('next',ico('right'),'','icon','aria-label="下月"')}${action('today','本月')}</div><div class="row subtle"><span>待建稿</span><span class="warn">有草稿</span><span class="good">已登记</span><span>划线为已跳过或取消</span></div></div>
 <div class="grid-scroll"><div class="calendarGrid">${[...'一二三四五六日'].map(x=>`<div class="dow">周${x}</div>`).join('')}${Array.from({length},(_,i)=>{
 const date=bj(start+(i-offset)*day).slice(0,10),events=byDay.get(date)||[];
 return `<div class="day ${date.startsWith(current)?'':'off'} ${date===today?'today':''}"><div class="between">${+date.slice(-2)}${action('add-on','＋',date,'link','aria-label="新建 '+date+' 草稿"')}</div>
 ${events.map(e=>{const [status,c]=eventStatus(e);return action('event',displayTime(e.start).slice(-5)+' '+esc(e.name||e.title),e.key,'event '+c,`title="${esc(status+' · '+e.title)}"`)}).join('')}</div>`
 }).join('')}</div></div><p class="hint">点击约课可核对、跳过或生成草稿。点击日期旁的 ＋ 可手动添加。${monthly.length?'':'本月暂无匹配预约。'}</p>`
}
function eventPop(key){
 const e=eventBy(key);if(!e)fail('预约已变更，请刷新工作台');
 const d=state.drafts.find(x=>x.eventKey===key||sameSlot(e,x));
 const [status,c]=eventStatus(e);
 pop(e.name||'待匹配学生',`<p class="hint">${esc(e.title)}</p><h3>${displayTime(e.start)} · ${elapsed(e.minutes)} · ${status}</h3><p class="hint">${zoneName(displayZone)} · ${e.source==='google'?'Google 日历':'本地日历文件'}</p>
 <div class="bottom row">${d?.status==='trash'?action('trash-restore','从回收站恢复',d.id):d?action('edit','查看草稿',d.id):c===''?action('make','创建并编辑',key,'primary'):''}
 ${!e.cancelled&&!e.missing&&c!=='sent'?action('skip',e.skipped?'恢复约课':'未上课，跳过',key):''}</div>`)
}
function calendarAction(k,v){
 if(['prev','next','today'].includes(k)){agendaMonth=k==='today'?monthOf(Date.now()):shift(agendaMonth,k==='prev'?-1:1);render()}
 if(k==='event')eventPop(v);
 if(k==='make'){const d=transaction(s=>Sync.make(s,eventBy(v)));closePopup();if(!d)fail('已经登记或创建过草稿');render();editDraft(d)}
 if(k==='skip'){transaction(s=>{const e=eventBy(v);e.skipped=!e.skipped;for(const d of s.drafts)if(d.status==='draft'&&(d.eventKey===v||sameSlot(e,d))){if(e.skipped&&!d.issue)d.issue='预约已跳过';else if(!e.skipped&&d.issue==='预约已跳过')d.issue='';d.updated=Date.now()}});closePopup();render()}
 if(k==='make-month'){
 let n=0;transaction(s=>{for(const e of s.events)if(e.name&&monthOf(e.start)===agendaMonth&&Sync.make(s,e))n++});render();toast('新增 '+n+' 份草稿，已跳过重复、姓名缺失或取消项')
 }
}
