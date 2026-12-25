// The stored timestamps are instants. Time zones only change the view or
// convert a manually chosen wall time back to an instant.
const LessonTime=(()=>{
 let site=null;
 const drafts=new WeakMap();
 const other=z=>z==='bj'?'la':'bj';
 const localValue=(ms,z)=>ZonedClock.format(ms,z).replace(' ','T');
 const floorMinute=ms=>Number.isFinite(ms)?Math.floor(ms/60000)*60000:null;
 let automatic=false,unavailable=false,nextCheck=0;
 const manual=()=>owner&&GM_getValue(namespace('timezone'),'bj')==='la'?'la':'bj';
 const enabled=()=>!!owner&&GM_getValue(namespace('auto-zone'),'off')==='on';
 function resolve(){
   const detected=automatic?ZonedClock.system():null;
   unavailable=automatic&&!detected;
   nextCheck=Date.now()+60000;
   return detected||manual()
 }
 function loadPreference(){
   automatic=enabled();
   displayZone=resolve();
   agendaViews=makeViews()
 }
 function status(){
   return (unavailable?'未识别系统时区，暂用':automatic?'自动 · ':'手动 · ')+zoneName(displayZone)
 }
 function settings(){
   return `<section class="sect zonePref"><div class="between"><h3 id="auto-zone-label">自动跟随系统时区</h3>
     <button type="button" role="switch" class="daySwitch" data-do="auto-zone" aria-checked="${automatic}" aria-labelledby="auto-zone-label" aria-describedby="zone-status"></button></div>
     <span class="subtle" role="status" id="zone-status">${esc(status())}</span>
     <p class="hint">开启后，课表和新预约跟随电脑时区。已约课程时间不变。顶部手选其他时区会关闭自动跟随。</p></section>`
 }
 function toggle(){
   ensureOwner();
   GM_setValue(namespace('auto-zone'),automatic?'off':'on');
   automatic=!automatic;
   apply(resolve(),true)
 }
 function syncZone(force=false){
   if(!owner||document.hidden||task||popup||site?.blocked()||!force&&Date.now()<nextCheck)return;
   const prev=automatic,failed=unavailable;
   automatic=enabled();
   const z=resolve();
   apply(z,prev!==automatic||failed!==unavailable)
 }
 function choose(z){
   if(!['bj','la'].includes(z)||z===displayZone||task)return;
   ensureOwner();
   GM_setValue(namespace('timezone'),z);
   if(automatic)GM_setValue(namespace('auto-zone'),'off');
   automatic=unavailable=false;
   apply(z,true)
 }
 function apply(z,changed){
   if(z===displayZone&&!changed)return;
   const now=Date.now(),current=Object.values(agendaViews).filter(v=>v.month===monthOf(now));
   displayZone=z;
   for(const view of current)view.month=monthOf(now);
   if(site&&site.teacher===owner&&!site.blocked())site.editor.switchTo(z);
   if(!$('#app').hidden){
     if(tab==='settings'){
       // Leave unsaved calendar rules and lesson templates intact.
       const bar=$('.roof .dateLabel'),group=$('#app .zone-switch');
       if(bar)bar.innerHTML=Desk.dateLabel();
       else if(group)group.outerHTML=buttons(true);
       $('#app [data-do="auto-zone"]')?.setAttribute('aria-checked',String(automatic));
       const note=$('#zone-status');if(note)note.textContent=status()
     }else render(true)
   }
 }
 function zones(){return [...new Set(['bj','la',displayZone])]}
 function buttons(header=false){
   return `<div class="zone-switch" role="group" aria-label="切换时区">${zones().map(z=>{
     const active=displayZone===z;
     const title=header&&automatic?(active?status():'切换至'+zoneName(z)+'并关闭自动跟随'):z==='bj'?'中国 · 北京':z==='la'?'美国 · 洛杉矶，自动切换夏令时':z;
     return `<button type="button" data-zone="${z}" ${header?'data-do="timezone" data-v="'+z+'"':''} aria-pressed="${active}" title="${esc(title)}">${header&&automatic&&active?(unavailable?'暂用 · ':'自动 · '):''}${esc(zoneName(z))}</button>`
   }).join('')}</div>`
 }

 function paintButtons(wrap,z){
   for(const b of wrap.querySelectorAll('[data-zone]'))b.setAttribute('aria-pressed',String(b.dataset.zone===z))
 }
 function field(native=false){
   return `<div class="zone-field ${native?'native-clock':''}">
    <div class="zone-row"><label for="zone-input">上课时间</label>${buttons()}</div>
    <input id="zone-input" type="datetime-local" ${native?'':'name="date"'} step="60" lang="zh-CN">
    <div class="zone-below"><span class="zone-note" aria-live="polite"></span>${native?'<button type="button" data-original>原控件</button>':''}</div>
    <div class="zone-fold" hidden><select aria-label="选择夏令时或冬令时"></select></div>
    ${native?'<div class="zone-pending" hidden><span role="status"></span><button type="button" data-reset>还原</button><button type="button" data-apply>应用时间</button></div>':''}
   </div>`
 }
 function hint(ms,z){
   if(!Number.isFinite(ms))return '';
   if(z!=='bj'&&z!=='la')return '北京 '+bj(ms);
   const dst=ZonedClock.offsetMinutes(ms,'la')===-420?'夏令时':'冬令时';
   const zone=other(z);
   return (zone==='la'?'洛杉矶':'北京')+' '+ZonedClock.format(ms,zone).replaceAll('-','/')+' · '+(zone==='la'?'': '洛杉矶')+dst
 }
 function editor(wrap,start,onChange=()=>{}){
   const input=wrap.querySelector('#zone-input'),note=wrap.querySelector('.zone-note');
   const foldBox=wrap.querySelector('.zone-fold'),fold=foldBox.querySelector('select');
   let zone=displayZone,known=null,reason='';
   function read(){
     const value=input.value, possible=ZonedClock.candidates(value,zone);
     if(possible.length===1)known=possible[0];
     else if(!possible.includes(known))known=null;
     reason=!value?'请填写完整的上课时间':!possible.length?
       (zone!=='bj'?'当地时钟跳过了这个时间，请重新选择':'日期或时间无效'):
       known===null?'这个时间出现两次，请选择夏令时或冬令时':'';
     foldBox.hidden=possible.length!==2;
     if(!foldBox.hidden){
       if(fold.dataset.for!==zone+value){
         fold.innerHTML='<option value="">请选择对应的北京时间</option>'+possible.map(ms=>
           `<option value="${ms}">${zone!=='la'?(ms===possible[0]?'第一次':'第二次'):ZonedClock.offsetMinutes(ms,zone)===-420?'夏令时 PDT':'冬令时 PST'} · 北京 ${bj(ms)}</option>`
         ).join('');
         fold.dataset.for=zone+value
       }
       fold.value=known===null?'':String(known)
     }
     note.textContent=reason||hint(known,zone);
     note.classList.toggle('zone-error',!!reason);
     input.setCustomValidity(reason);
     return known
   }
   function paint(ms){
     known=floorMinute(ms);
     input.value=localValue(known,zone);
     input.setAttribute('aria-label',zoneName(zone)+'上课时间');
     paintButtons(wrap,zone);
     read()
   }
   function switchTo(z){
     if(zone===z)return;
     const ms=read();
     if(ms===null&&(input.value||input.validity.badInput)){
       input.focus();return
     }
     zone=z;paint(ms);
     onChange(known)
   }
   function edit(){onChange(read())}
   input.addEventListener('input',edit);
   input.addEventListener('change',edit);
   fold.addEventListener('change',()=>{known=fold.value?+fold.value:null;edit()});
   for(const button of wrap.querySelectorAll('[data-zone]')){
     button.addEventListener('click',e=>{
       if(!e.isTrusted||task)return;
       e.preventDefault();e.stopPropagation();
       const target=button.dataset.zone;
       if(zone===target)return;
       try{ensureOwner();switchTo(target);if(zone===target&&!automatic)choose(target)}
       catch(err){toast(err.message,true)}
     })
   }
   paint(start);
   return {input,paint,read,switchTo,get zone(){return zone},value(){
     const ms=read();if(ms===null)fail(reason);return ms
   }}
 }
 function draft(container,start,eventTime,onChange){
   const box=container.querySelector('.zone-field');
   const clock=editor(box,start,()=>{
     onChange?.();
     const label=$('#event-clock');
     if(label)label.textContent=zoneName(clock.zone)+' '+ZonedClock.format(eventTime,clock.zone)
   });
   drafts.set(clock.input,clock)
 }
 function draftValue(input){return drafts.get(input).value()}
 function setDraft(input,ms){drafts.get(input).paint(ms)}
 function attach(info){
   const {input,field:parent}=info,original=input.closest('.el-date-editor');
   const slot=document.createElement('span');
   slot.dataset.mxlClock='';
   const item=parent.closest('.el-form-item');
   slot.style.cssText='display:block;position:relative;flex:0 0 100%;width:100%;min-width:0;line-height:1.45';
   if(item){
     const rect=item.getBoundingClientRect(),gap=original.getBoundingClientRect().top-rect.top;
     if(rect.width>310&&gap>=26&&gap<=60){
       slot.setAttribute('data-above','');
       slot.style.setProperty('--clock-top',(-gap)+'px')
     }
   }
   const sr=slot.attachShadow({mode:'open'});
   sr.innerHTML=`<style>${zoneCSS}</style>${field(true)}`;
   original.before(slot);
   const get=s=>sr.querySelector(s),box=get('.zone-field'),pending=get('.zone-pending');
   const status=get('[role=status]'),apply=get('[data-apply]'),reset=get('[data-reset]'),toggle=get('[data-original]');
   const form=parent.closest('[role="dialog"],.lesson-page')||parent.closest('form,.el-form');
   const teacher=owner,route=location.hash,concealed=new Map();
   const abort=new AbortController();
   let base=info.time,dirty=false,busy=false,raw=false,issue='';
   const clock=editor(box,base,ms=>{issue='';dirty=ms!==base||!!clock.input.value&&ms===null||clock.input.validity.badInput;update()});
   function hide(node){
     if(!node||concealed.has(node))return;
     concealed.set(node,[node.style.getPropertyValue('display'),node.style.getPropertyPriority('display')]);
     node.style.setProperty('display','none','important')
   }
   function reveal(){
     for(const [node,[value,priority]] of concealed){
       if(value)node.style.setProperty('display',value,priority);else node.style.removeProperty('display')
     }
     concealed.clear()
   }
   function update(){
     const local=raw||busy;
     if(local)reveal();
     else{
       hide(original);
       const hint=Portal.lessonTime()?.hint;
       if(hint&&/按.*时区.*填写/.test(hint.textContent))hide(hint)
     }
     toggle.textContent=raw?'返回双时区':'原控件';
     toggle.hidden=busy||dirty;
     box.classList.toggle('show-original',raw);
     pending.hidden=!dirty&&!busy&&!issue;
     reset.textContent=issue?'读取原表':'还原';
     status.textContent=issue||(busy?'正在核对北京时间…':'时间尚未应用');
     status.classList.toggle('zone-error',!!issue);
     apply.disabled=busy||!clock.input.value||!clock.input.validity.valid;
     for(const b of box.querySelectorAll('[data-zone],select,input,[data-reset]'))b.disabled=busy;
     if(raw)get('.zone-note').textContent='原控件按电脑时区填写'
   }
   function reload(){
     base=Portal.lessonTime()?.time??null;issue='';dirty=false;clock.paint(base);update()
   }
   function blocked(){return dirty||busy||!!issue}
   const warning='上课时间尚未生效，请先点击「应用时间」或「还原」。';
   function guard(e){
     if(!blocked()||!slot.isConnected)return;
     if(e.type==='click'){
       const b=e.target.closest('button');
       if(!b||!['提交上课记录','保存修改'].includes(b.textContent.trim()))return
     }
     e.preventDefault();e.stopImmediatePropagation();
     toast(warning,true);slot.scrollIntoView({block:'center'})
   }
   if(form){
     form.addEventListener('click',guard,{capture:true,signal:abort.signal});
     form.addEventListener('submit',guard,{capture:true,signal:abort.signal})
   }
   async function commit(){
     if(busy||task)return;
     const current=Portal.lessonTime();
     try{
       ensureOwner();
       if(current?.input!==input||current.locked||!current.consistent||teacher!==owner||location.hash!==route||current.time!==base)
         fail('无法核对原表时间，请重新读取原表并确认');
       const ms=clock.value();
       if(ms===base){reload();return}
       const local=new Date(ms);
       if(new Date(local.getFullYear(),local.getMonth(),local.getDate(),local.getHours(),local.getMinutes()).getTime()!==ms)
         fail('电脑时区重复的这一小时无法由原控件准确选择，请核对时间');
       busy=true;issue='';update();
       await Portal.setTime(document,ms,abort.signal,current);
       if(abort.signal.aborted)return;
       if(Portal.lessonTime()?.time!==ms)fail('北京时间与原表不符，请还原后重试');
       base=ms;dirty=false;clock.paint(ms);
       toast('已应用时间 · 北京 '+bj(ms)+'，尚未提交')
     }catch(e){if(!abort.signal.aborted){issue=e.message;dirty=true}}
     finally{busy=false;if(!abort.signal.aborted)update()}
   }
   sr.addEventListener('click',e=>{
     const b=e.target.closest('button');if(!b||!e.isTrusted||busy)return;
     e.preventDefault();e.stopPropagation();
     if(b===apply)void commit();
     if(b===reset)reload();
     if(b===toggle){raw=!raw;reload()}
   });
   sr.addEventListener('keydown',e=>{
     e.stopPropagation();
     if(e.key==='Enter'&&e.target===clock.input){e.preventDefault();if(dirty)void commit()}
   });
   update();
   return {input,teacher,route,editor:clock,slot,blocked,check(){if(blocked())fail(warning)},sync(now){
     if(busy)return;
     if(!dirty&&now.time!==base){reload();return}
     if(!raw&&now.hint&&!concealed.has(now.hint)&&/按.*时区.*填写/.test(now.hint.textContent))hide(now.hint)
   },remove(){abort.abort();reveal();slot.remove()}}
 }
 function refresh(){
   if(task&&site?.slot.isConnected&&site.teacher===owner&&site.route===location.hash)return;
   const info=owner&&!task?Portal.lessonTime():null;
   if(site&&(!site.slot.isConnected||site.input!==info?.input||site.teacher!==owner||site.route!==location.hash||info.locked)){
     site.remove();site=null
   }
   if(!info||info.locked)return;
   if(!site){if(info.consistent)site=attach(info)}
   else site.sync(info)
 }
 function check(){site?.check()}
 return {settings,toggle,syncZone,formChoice:z=>{if(!automatic)choose(z)},zones,switchDraft:(input,z)=>drafts.get(input).switchTo(z),draftZone:input=>drafts.get(input).zone,buttons,loadPreference,choose,draft,draftValue,setDraft,field,refresh,check,pending:()=>!!site?.blocked()}
})();
