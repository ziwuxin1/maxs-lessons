// New schedules are finite. Each weekday/time pair becomes its own weekly series.
const Schedule=(()=>{
 const names=[...'一二三四五六日'];
 const clock=n=>String(Math.floor(n%1440/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
 const weekday=ms=>(new Date(ms).getUTCDay()+6)%7;
 const iso=ms=>new Date(ms).toISOString().slice(0,10);
 const dateValue=s=>Date.parse(s+'T00:00Z');
 const label=r=>clock(r.from)+' – '+(r.from+r.length>=1440?'次日 ':'')+clock(r.from+r.length);
 const durations=[15,30,60,120];
 function fields(e,initial){
   const wall=displayTime(initial),date=wall.slice(0,10);
   const duration=e?.minutes||60;
   const one=`<div id="single-time" class="row" ${e?'':'hidden'}>${LessonTime.field()}${e?Booking.scope(e):''}</div>`;
   return `<div class="planBlock">
     <h4>每节课多长时间？</h4>
     <div class="row"><div class="durationChoices" role="group" aria-label="课程时长">${[...durations,0].map(n=>`<button type="button" data-duration="${n}" aria-pressed="${n?duration===n:!durations.includes(duration)}">${n?n+' 分钟':'自定义'}</button>`).join('')}</div>
     <label id="custom-duration" class="inline" ${durations.includes(duration)?'hidden':''}><input type="number" id="book-min" min="1" max="1440" value="${duration}" aria-label="自定义分钟数">分钟</label></div>
   </div>
   <div class="planScenes">${e?'':`<div class="planBlock">
    <h4>在哪段日期上课？</h4>
    <div class="row planTypes">${[['weeks','按周重复'],['range','自定义日期范围'],['once','仅一次']].map(([k,t])=>`<label class="inline"><input type="radio" name="plan-mode" value="${k}" ${k==='weeks'?'checked':''}>${t}</label>`).join('')}</div>
    <div class="row" id="plan-dates"><label class="inline">从<input type="date" id="plan-from" value="${date}"></label>
     <label class="inline" id="plan-count">连续<select id="book-weeks">${Array.from({length:52},(_,i)=>option(String(i+1),(i+1)+' 周','12')).join('')}</select></label>
     <label class="inline" id="plan-until" hidden>至<input type="date" id="plan-to" value="${iso(dateValue(date)+83*day)}"></label>
     <span class="subtle" id="plan-end"></span></div>
   </div>
   <div class="planBlock" id="weekly-plan">
    <div class="between"><h4>每周什么时候上课？</h4>
      <select id="plan-zone" aria-label="排课时区">${LessonTime.zones().map(z=>option(z,z==='bj'?'北京时间 · 上海':zoneName(z),displayZone)).join('')}</select></div>
    <p class="hint">每个时段预约一节课，可单独调整结束时间，或复制到其他星期。</p>
    <div id="weekday-rows"></div>
   </div>`}
   ${one}</div>`
 }
 function attach(e,initial,preview){
   const input=$('#book-min'),days=$('#weekday-rows'),start=$('#plan-from'),zone=$('#plan-zone');
   const wall=displayTime(initial),base=minutes(wall.slice(-5));
   const mode=()=>e?'once':$('#booking input[name="plan-mode"]:checked').value;
   const rows=names.map((_,i)=>({enabled:i===weekday(dateValue(wall.slice(0,10))),slots:[{from:base,length:+input.value}]}));
   let opened=-1,copy=-1,cache=null,touched=false;
   function duration(){
     const n=Number(input.value);
     if(!Number.isInteger(n)||n<1||n>1440)fail('请填写 1 至 1440 分钟的时长');
     return n
   }
   function timePick(v,i){
     const opts=Array.from({length:96},(_,n)=>n*15);
     if(!opts.includes(v))opts.push(v);
     return `<select data-time="${i}" aria-label="第 ${i+1} 节开始时间">${opts.sort((a,b)=>a-b).map(n=>option(String(n),clock(n),String(v))).join('')}</select>`
   }
   function endPick(slot,j){
     const end=slot.from+slot.length,opts=[];
     for(let n=(Math.floor(slot.from/15)+1)*15;n<=slot.from+1440;n+=15)opts.push(n);
     if(!opts.includes(end))opts.push(end);
     return '<select data-end="'+j+'" aria-label="第 '+(j+1)+' 节结束时间">'+opts.sort((a,b)=>a-b).map(n=>option(String(n),(n>=1440?'次日 ':'')+clock(n),String(end))).join('')+'</select>'
   }
   function editor(r,i){
     if(opened===i)return `<div class="planEditor">
      ${r.slots.map((slot,j)=>`<div class="row">${timePick(slot.from,j)}<span>–</span>${endPick(slot,j)}
       ${r.slots.length>1?`<button type="button" class="icon" data-drop="${j}" aria-label="移除第 ${j+1} 个时段">${ico('close',15)}</button>`:''}</div>`).join('')}
      <div class="row"><button class="link" data-plan="more">＋ 添加时段</button><span class="push"></span><button data-plan="cancel">取消</button><button class="primary" data-plan="ok">完成</button></div>
     </div>`;
     if(copy===i)return `<div class="planEditor"><div class="row">${names.map((name,k)=>k===i?'':`<label class="inline"><input type="checkbox" data-dest="${k}">周${name}</label>`).join('')}</div><div class="row"><span class="subtle">将替换所选日期的时段</span><span class="push"></span><button data-plan="cancel">取消</button><button class="primary" data-plan="copy">确认复制</button></div></div>`;
     return ''
   }
   const moving=()=>typeof input.animate==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
   const ease='cubic-bezier(.2,.75,.25,1)';
   function reveal(el){
     if(el&&moving())el.animate([{opacity:0,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],{duration:175,easing:ease})
   }
   // Animate between actual heights, including halfway through a previous transition.
   // The controls and their values change immediately, independently of motion.
   const heights=new WeakMap();
   function resize(el,change){
     if(!moving()){change();return}
     const h=el.getBoundingClientRect().height;
     heights.get(el)?.cancel();
     change();
     const next=el.getBoundingClientRect().height;
     if(Math.abs(next-h)<1)return;
     heights.set(el,el.animate([{height:h+'px',overflow:'clip'},{height:next+'px',overflow:'clip'}],{duration:205,easing:ease}))
   }
   function paint(){
     if(!days)return;
     // Keep each switch mounted so CSS transitions and keyboard focus survive updates.
     if(!days.childElementCount)days.innerHTML=rows.map((r,i)=>`<div class="weeklyRow" data-day="${i}">
       <div class="row dayLine"><button type="button" class="daySwitch" role="switch" aria-checked="${r.enabled}" aria-label="星期${names[i]}排课" data-plan="toggle"></button>
       <button type="button" class="dayLabel" data-plan="edit"><b>星期${names[i]}</b><span></span></button>
       <button type="button" class="icon" data-plan="clone" title="复制时段" aria-label="复制星期${names[i]}的时段">${ico('copy',16)}</button>
       <button type="button" class="icon" data-plan="edit" title="编辑时段" aria-label="编辑星期${names[i]}的时段">${ico('draft',16)}</button></div>
       <div class="editorSlot" id="editor-day-${i}"></div></div>`).join('');
     rows.forEach((r,i)=>{
       const row=days.children[i],toggle=row.querySelector('.daySwitch'),hint=row.querySelector('.dayLabel span');
       toggle.setAttribute('aria-checked',String(r.enabled));
       for(const button of row.querySelectorAll('.dayLine [data-plan]:not(.daySwitch)')){
         button.disabled=!r.enabled;
         button.setAttribute('aria-controls','editor-day-'+i);
         button.setAttribute('aria-expanded',String((button.dataset.plan==='clone'?copy:opened)===i))
       }
       const text=r.enabled?r.slots.map(label).join('　'):'未安排';
       if(hint.textContent!==text){
         if(hint.textContent)reveal(hint);
         hint.textContent=text
       }
       const slot=row.querySelector('.editorSlot');
       const kind=opened===i?'times':copy===i?'copy':'';
       if(!kind&&!slot.childElementCount)return;
       if(kind==='copy'&&slot.dataset.kind===kind)return;
       const previous=slot.dataset.kind,oldCount=slot.querySelectorAll('[data-time]').length;
       const focused=slot.contains(root.activeElement);
       resize(slot,()=>{slot.innerHTML=editor(r,i);slot.dataset.kind=kind});
       if(kind&&kind!==previous)reveal(slot.firstElementChild);
       else if(kind==='times'&&r.slots.length>oldCount)reveal(slot.querySelectorAll('[data-time]')[oldCount]?.parentElement);
       if(focused){
         const next=slot.querySelector('[data-plan="more"]')||row.querySelector('[data-plan="edit"]:enabled')||toggle;
         next.focus({preventScroll:true})
       }
     })
   }
   function close(undo=false){
     if(undo&&opened>=0&&cache)rows[opened].slots=cache;
     cache=null;opened=copy=-1
   }
   function expand(i){
     opened=i;cache=rows[i].slots.map(s=>({...s}))
   }
   function handle(b){
     const i=+b.closest('[data-day]').dataset.day,r=rows[i],k=b.dataset.plan;
     touched=true;
     if(b.dataset.drop!=null)r.slots.splice(+b.dataset.drop,1);
     else if(k==='toggle'){close();r.enabled=!r.enabled;if(r.enabled)expand(i)}
     else if(k==='edit'){const was=opened;close();if(was!==i)expand(i)}
     else if(k==='clone'){const was=copy;close();if(was!==i)copy=i}
     else if(k==='more'){
       const last=r.slots.at(-1),from=last.from+last.length;
       if(from>=1440)fail('本日已到午夜，请调整开始时间或选择下一天');
       r.slots.push({from,length:duration()})
     }else if(k==='copy'){
       const dest=$$('#weekday-rows [data-dest]:checked');
       if(!dest.length)fail('请选择要复制到的星期');
       for(const d of dest)rows[+d.dataset.dest]={enabled:true,slots:r.slots.map(s=>({...s}))};
       close()
     }else close(k==='cancel');
     paint();preview()
   }
   days?.addEventListener('click',ev=>{
     const b=ev.target.closest('button');if(!b||b.disabled)return;
     try{handle(b)}catch(err){toast(err.message,true)}
   });
   days?.addEventListener('change',ev=>{
     const b=ev.target;
     if(b.dataset.time==null&&b.dataset.end==null)return;
     const i=+(b.dataset.time??b.dataset.end),slot=rows[opened].slots[i];
     if(b.dataset.end!=null)slot.length=+b.value-slot.from;
     else{slot.from=+b.value;b.parentElement.querySelector('[data-end]').outerHTML=endPick(slot,i)}
     b.closest('[data-day]').querySelector('.dayLabel span').textContent=rows[opened].slots.map(label).join('　');preview()
   });
   function updateDuration(){
     if(input.value&&input.validity.valid){
       for(const r of rows)for(const slot of r.slots)slot.length=+input.value;
       if(cache)for(const slot of cache)slot.length=+input.value;
       paint()
     }
     preview()
   }
   input.addEventListener('input',updateDuration);
   for(const b of $$('#booking [data-duration]'))b.addEventListener('click',()=>{
     for(const x of $$('#booking [data-duration]'))x.setAttribute('aria-pressed',String(b===x));
     $('#custom-duration').hidden=!!+b.dataset.duration;
     if(+b.dataset.duration)input.value=b.dataset.duration;else{input.focus();input.select()}
     updateDuration()
   });
   function setMode(){
     const once=mode()==='once';
     $('#single-time').hidden=!once;
     if(e)return;
     $('#plan-dates').hidden=once;$('#weekly-plan').hidden=once;
     $('#plan-count').hidden=mode()!=='weeks';$('#plan-until').hidden=mode()!=='range';
     if(!once)zone.value=LessonTime.draftZone($('#zone-input'));
     if(once&&start.value){
       const first=rows.find(r=>r.enabled)?.slots[0];
       const candidates=ZonedClock.candidates(start.value+' '+clock(first?.from??base),zone.value);
       if(candidates.length===1)LessonTime.setDraft($('#zone-input'),candidates[0])
     }
     preview()
   }
   function updateMode(){
     const before=$('#weekly-plan').hidden;
     resize($('.planScenes'),setMode);
     if(mode()==='once')reveal($('#single-time'));
     else{
       reveal($('#plan-dates'));
       if(before)reveal($('#weekly-plan'))
     }
   }
   for(const b of $$('#booking input[name="plan-mode"]'))b.addEventListener('change',updateMode);
   start?.addEventListener('input',()=>{
     if(!touched&&start.value){
       const n=weekday(dateValue(start.value));rows.forEach((r,i)=>r.enabled=i===n);paint()
     }
   });
   zone?.addEventListener('change',()=>{LessonTime.switchDraft($('#zone-input'),zone.value);LessonTime.formChoice(zone.value);preview()});
   LessonTime.draft($('#booking'),initial,null,preview);
   paint();
   function plan(){
     const length=duration();
     if(mode()==='once')return [{start:LessonTime.draftValue($('#zone-input')),minutes:length,zone:LessonTime.draftZone($('#zone-input'))}];
     const first=dateValue(start.value),last=mode()==='range'?dateValue($('#plan-to').value):first+(+$('#book-weeks').value*7-1)*day;
     $('#plan-end').textContent=mode()==='weeks'&&Number.isFinite(last)?'至 '+iso(last):'';
     if(!Number.isFinite(first)||!Number.isFinite(last)||last<first||last-first>=366*day)fail('请核对起止日期，范围最多 366 天');
     const slots=[];
     for(let d=first;d<=last;d+=day){
       const i=weekday(d),row=rows[i];
       if(!row.enabled)continue;
       for(const [j,r] of row.slots.entries()){
         const when=iso(d)+' '+clock(r.from),candidates=ZonedClock.candidates(when,zone.value);
         if(candidates.length!==1)fail(when+' 遇到夏令时切换，请调整时间');
         slots.push({start:candidates[0],minutes:r.length,zone:zone.value,group:i+'-'+j});
         if(slots.length>500)fail('一次最多安排 500 节，请缩短日期范围')
       }
     }
     if(!slots.length)fail('请在日期范围内至少开启一个上课时段');
     slots.sort((a,b)=>a.start-b.start);
     for(let i=1;i<slots.length;i++)if(slots[i].start<slots[i-1].start+slots[i-1].minutes*60000)fail('预约时段重叠，请核对 '+ZonedClock.format(slots[i].start,zone.value));
     return slots
   }
   return {plan,copyPending:()=>copy>=0&&mode()!=='once'}
 }
 return {fields,attach}
})();
