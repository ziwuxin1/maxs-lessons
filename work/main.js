function render(keep=false){
 const el=$('#app'),top=el.scrollTop;
 if(tab==='board'||tab==='records'||isAgenda(tab))Enrollment.load();
 const body=tab==='records'?Desk.records():tab==='board'?board():tab==='draft'?draftsPage():isAgenda(tab)?calendarPage():settings();
 el.innerHTML=Desk.active()?Desk.shell(body):titlebar(tab,state.drafts.filter(d=>d.status==='draft').length)+'<main>'+body+'</main>';
 for(const layout of tableLayouts)layout.mount();
 if(tab==='settings')PhrasePicker.local(el);
 Desk.countLabel();el.scrollTop=keep?top:0;
}
function openPanel(next){
 if(task||popup)return;ensureOwner();load();
 if(Desk.open(next))return;
 tab=next||'board';if(tab==='records')tab='board';if(tab==='draft')bucket='draft';
 $('#app').hidden=$('#scrim').hidden=false;render()
}
function shut(){
 if(task||popup||Desk.active())return;$('#app').hidden=$('#scrim').hidden=true;$('#app').replaceChildren()
}
function refreshLayout(){
 const who=Portal.teacher();
 if(who!==owner){
   if(task){task.abort();return}
   closePopup(true);Desk.restore();selection.clear();owner=who;state=defaults();tab='records';bucket='draft';agendaViews=makeViews();displayedCard=null;view.stage=view.track=view.group=view.student=view.month=view.course=view.q='';view.flag=false;
   LessonTime.loadPreference();if(owner)for(const layout of tableLayouts)layout.load()
   if(owner){load();Enrollment.load()}
 }
 Desk.update();StudentSearch.refresh();PhrasePicker.refresh();LessonTime.refresh()
}
let lastCheck=0;
async function tick(){
 refreshLayout();LessonTime.syncZone();if(owner&&!task){Phone.tick();await Approval.tick()}if(!owner||document.hidden||task||fetching||popup||Date.now()-lastCheck<60000)return;
 lastCheck=Date.now();if(!$('#app').hidden&&tab==='settings')return;
 if(state.prefs.poll&&Date.now()-state.synced>1800000&&navigator.locks){
 await navigator.locks.request('maxs-calendar-'+owner,{ifAvailable:true},async lock=>{
 if(!lock)return;load();if(state.prefs.poll&&Date.now()-state.synced>1800000)await synchronize(null,true)
 })}
}
async function dispatch(k,v){
 if(k==='stop'&&task){
   task.abort();stage('正在停止，请稍候…');
   $('#jobend [data-do="stop"]').disabled=true;return
 }
 if(task)return;
 if(k==='close'){closePopup();return}
 if(k==='open'){openPanel();return}
 if(k==='shut'){shut();return}
 if(k==='tab'){load();tab=v;render();return}
 if(k==='auto-zone')return LessonTime.toggle();
 if(k==='timezone')return LessonTime.choose(v);
 ensureOwner();if(Desk.actions.has(k))return Desk.run(k,v);if(Enrollment.handle(k,v)||onThemeAction(k,v)||boardAction(k,v))return;
 if(k==='book-student'||k.endsWith('-booking'))return Booking.actions(k,v);
 if(k==='proton')return Proton.dialog(v);
 if(k==='ics-download')return Proton.download(v);
 if(k.startsWith('approval-'))return Approval.handle(k,v);
 if(k.startsWith('phone-'))return Phone.action(k,v);
 if(k==='scan')return scanAll();
 if(k==='summary-img'||k==='quick-img'){
   const record=Portal.summary();
   if(!record||LiveRows.missingHomework(record.homework))fail('回执没有显示作业，请从「我的上课记录」打开对应的打卡图。');
   return k==='summary-img'?openCard(record):exportCard(record,'both-img')
 }
 if(['copy-img','save-img','both-img'].includes(k))return exportCard(displayedCard.d,k,displayedCard.blob);
 if(k==='draft-img')return openCard(draftBy(v));
 if(k==='details-card')return previewLesson(state.history[+v]);
 if(k==='details-quick')return copyLesson(state.history[+v],'both-img');
 if(k==='draft-quick')return exportCard(draftBy(v),'both-img');
 if(k==='folder'||k==='forget'){
 if(k==='folder')folderName=await Card.choose();else{await Card.forget();folderName=''}
 if($('#folder'))$('#folder').textContent=folderName||'浏览器下载目录';
 toast(folderName?'打卡图将保存到 '+folderName:'已恢复浏览器下载');return
 }
 if(k==='save-prefs'){updatePrefs();return}
 if(k==='connect'){
 updatePrefs();
 pop('连接 Google 日历',`<p class="hint">请在 Google 日历的「集成日历」中复制以 iCal 格式显示的非公开网址。仅限 Google 只读订阅。请勿分享网址。</p>
 <label style="margin-top:16px">粘贴 iCal 网址<input id="ical-entry" type="password" autocomplete="off" spellcheck="false" placeholder="在此处按 Ctrl + V" aria-label="粘贴 iCal 网址"></label>
 <p id="ical-state" role="status" class="hint">订阅地址仅保存在油猴中，不会显示在页面或日志里。</p>
 <div class="bottom row">${action('close','取消')}<span class="push"></span>${action('sync-feed','确认只读同步','','primary','disabled')}</div>`,'connect');
 const field=$('#ical-entry');
 field.addEventListener('beforeinput',ev=>ev.preventDefault());
 field.addEventListener('paste',ev=>{
 ev.preventDefault();ev.stopPropagation();if(!ev.isTrusted)return;
 try{
 queuedFeed=Calendar.checkURL(ev.clipboardData?.getData('text/plain')||'');
 $('#ical-state').textContent='已识别 Google 日历订阅地址，确认后同步约课。';
 $('[data-do="sync-feed"]').disabled=false;
 }catch(e){queuedFeed='';$('#ical-state').textContent=e.message;$('[data-do="sync-feed"]').disabled=true}
 });
 field.focus();return
 }
 if(k==='sync-feed'&&popup==='connect'&&queuedFeed){
 const url=queuedFeed;closePopup();GM_setValue(namespace('url'),url);render(true);await synchronize();return
 }
 if(k==='disconnect'){
 if(!confirm('移除本机订阅地址并停止自动同步？已读取的约课和草稿将保留。'))return;
 GM_deleteValue(namespace('url'));transaction(s=>{s.prefs.poll=false;s.synced=0;s.syncNote='已断开订阅，显示本机保存的约课'});render(true);return
 }
 if(k==='file'){if(tab==='settings')updatePrefs();readFile('.ics',s=>synchronize(s));return}
 if(k==='backup'){load();downloadText(JSON.stringify({format:'maxs-drafts-1',teacher:owner,drafts:state.drafts.filter(d=>d.status==='draft')},null,2),'课录-草稿-'+bj(Date.now()).slice(0,10)+'.json','application/json');return}
 if(k==='restore'){readFile('.json',restoreDrafts);return}
 if(k==='sync')return synchronize();
 if(k==='trial')return trial(draftBy(v));
 if(k==='batch'){reviewBatch();return}
 if(k==='commit')return processBatch(reviewQueue);
 if(k==='release')return release(v);
 calendarAction(k,v);return draftAction(k,v)
}
root.addEventListener('click',e=>{
 if(e.target===$('#pop')&&e.isTrusted&&popup==='finished'&&!task){
   e.stopPropagation();closePopup();return
 }
 const b=e.target.closest('button[data-do]');
 if(!b||b.disabled||!e.isTrusted)return;
 e.stopPropagation();dispatch(b.dataset.do,b.dataset.v).catch(err=>toast(err.message||'未完成，请检查当前页面',true))
});
root.addEventListener('compositionstart',boardSearch);
root.addEventListener('compositionend',boardSearch);
root.addEventListener('input',e=>{themeInput(e);boardSearch(e);if(e.target.id==="query")Desk.filter(e)});
root.addEventListener('change',e=>{const id=e.target.dataset.check;if(id){if(e.target.checked)selection.add(id);else selection.delete(id);render(true)}else{boardChange(e);if(e.target.id!=="query")Desk.filter(e)}});
root.addEventListener('keydown',e=>{
 e.stopPropagation();
 if(e.isComposing||e.keyCode===229||e.target===composingFind||e.target.id==='find')return;
 if(e.key==='Escape'&&(e.target.closest?.('option')||globalThis.CSS?.supports?.('selector(select:open)')&&root.querySelector("select:open")))return;
 if(e.key==='Escape'&&!task&&popup!=='edit'){if(popup)closePopup();else shut()}
});
window.addEventListener('beforeunload',e=>{if(task||popup==='edit'||popup==='booking'||LessonTime.pending()){e.preventDefault();e.returnValue=''}});
media.addEventListener('change',()=>{applyTheme()});
applyTheme();
GM_registerMenuCommand('课录 · 教学工作台',()=>openPanel('board'));
GM_registerMenuCommand('连接日历与外观设置',()=>openPanel('settings'));
Card.folder().then(n=>{folderName=n;if($('#folder'))$('#folder').textContent=n||'浏览器下载目录'}).catch(()=>{folderName='请重新选择文件夹'});
function watch(){tick().catch(e=>{if(!alertPending){alertPending=true;toast(e.message,true)}})}
let pendingPaint=false;
function onSiteChange(){
 if(pendingPaint)return;pendingPaint=true;requestAnimationFrame(()=>{pendingPaint=false;watch()})
}
const rootVue=document.querySelector('#app');
StudentSearch.install();for(const layout of tableLayouts)layout.install();
function syncDisplay(){
 LessonTime.syncZone(true);
 if(document.hidden||task||popup||(!$('#app').hidden&&tab==='settings'))return;
 const saved={...baseTheme,...JSON.parse(GM_getValue('krecord-display','{}'))};
 if(JSON.stringify(saved)===JSON.stringify(theme))return;
 theme=saved;applyTheme();
 const toggle=$('[data-do="night"]');if(toggle)toggle.innerHTML=ico(isDark()?'sun':'moon',19)
}
document.addEventListener('visibilitychange',syncDisplay);
window.addEventListener('focus',syncDisplay);
if(rootVue)new MutationObserver(onSiteChange).observe(rootVue,{subtree:true,childList:true,characterData:true});
watch();setInterval(watch,1800);window.addEventListener('hashchange',onSiteChange);window.addEventListener('popstate',onSiteChange);document.addEventListener('visibilitychange',watch);
