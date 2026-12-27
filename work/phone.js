// Credentials are provisioned only in the teacher's private userscript storage.
const phoneProvision=null;
const Phone=(()=>{
 const base='https://zejnnlgdqrfzwesfewwb.supabase.co/functions/v1/lesson-feed/';
 let busy=false,next=0,delay=5000,who='',message='';
 function config(){
   if(!owner)return;
   const key=namespace('phone');
   let raw=GM_getValue(key,'');
   if(!raw&&phoneProvision?.teacher===owner){
     raw=JSON.stringify(phoneProvision);GM_setValue(key,raw)
   }
   if(raw){
     const c=JSON.parse(raw);
     if(c.teacher===owner&&c.read.startsWith(base)&&/^[a-f0-9]{64}$/.test(c.write))return c
   }
 }
 const workspace=()=>JSON.parse(GM_getValue(namespace('workspace'),'')||'{}');
 const version=s=>s.phoneRevision||1000000000001;
 function namesMode(s,names){
   s.phoneNames=names;
   s.phoneRevision=Math.max(Date.now(),(s.phoneRevision||0)+1)
 }
 function nameOnly(name){
   // A pasted selector label can include a student number or course after the name.
   if(typeof name!=='string')return '';
   const first=name.trim().split(/[\r\n|｜]|\s+[·•]|[·•]\s+|学号|[A-Za-z]*\d{4,}/,1)[0];
   return Array.from(first.replace(/[\s\u0000-\u001f\u007f]+/g,' ').trim()).slice(0,80).join('')
 }
 function paint(){
   const button=$('[data-do="phone-names"]');if(!button)return;
   const mode=workspace().phoneNames;
   button.disabled=typeof mode!=='boolean';
   button.setAttribute('aria-checked',String(mode===true))
 }
 function set(text){
   message=text;
   paint();
   for(const x of $$('[data-phone-status]'))x.textContent=text
 }
 async function tick(force=false){
   if(!owner)return;
   if(who!==owner){who=owner;message='';delay=5000;next=0}
   if(popup==='phone')paint();
   if(busy||(!force&&Date.now()<next))return;
   next=Date.now()+30000;
   const c=config();if(!c)return;
   const current=()=>owner===c.teacher&&Portal.teacher()===owner&&config()?.write===c.write;
   const legacyAck=namespace('phoneAck');
   let revision;
   busy=true;
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),20000);
   const request={method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:ctl.signal,headers:{'x-lesson-key':c.write}};
   try{
     let s=workspace();
     if(typeof s.phoneNames!=='boolean'){
       set('正在确认订阅显示设置…');
       const response=await fetch(base+'mode',request);
       const mode=response.ok&&await response.text();
       if(!current())return;
       if(mode!=='private'&&mode!=='named')throw Error();
       // A first lookup is not a schedule edit. Preserve the original revision.
       s=transaction(latest=>{
         if(typeof latest.phoneNames!=='boolean')latest.phoneNames=mode==='named';
         return latest
       })
     }
     if(!current())return;
     const names=s.phoneNames===true;
     // An older tab can acknowledge time changes without publishing the title or mode.
     const key=namespace(names?'phoneNamedAck':'phonePrivateAck');
     revision=version(s);
     const items=(s.events||[]).filter(e=>Booking.manual(e)&&Booking.active(e)).map(e=>({
       id:e.key.slice(7),start:e.start,minutes:e.minutes,updated:e.updated,seq:e.sequence||0,
       ...(names?{name:nameOnly(e.name)}:{})
     }));
     const done='已同步到订阅源 · '+items.length+' 节';
     if(!force&&GM_getValue(key,0)===revision){set(done);return}
     set('正在同步课表…');
     const r=await fetch(base+'publish',{...request,headers:{...request.headers,'Content-Type':'application/json'},
       body:JSON.stringify({revision,items,names})});
     if(!current())return;
     if(r.status===409){next=Date.now()+300000;set('订阅源已有更新，已保留较新课表');return}
     if(!r.ok||await r.text()!=='ok')throw Error();
     if(!current())return;
     GM_setValue(key,Math.max(GM_getValue(key,0),revision));
     GM_setValue(legacyAck,Math.max(GM_getValue(legacyAck,0),revision));delay=5000;
     set(done)
   }catch{
     if(!current())return;
     next=Date.now()+delay;delay=Math.min(delay*2,300000);
     set(revision?'同步失败 · 已保存在本机，将自动重试':'无法确认订阅显示设置 · 已暂停同步，将自动重试')
   }finally{
     clearTimeout(timer);busy=false;
     if(owner!==c.teacher)tick();
     else if(revision&&current()&&workspace().phoneRevision>revision)tick(true)
   }
 }
 function status(){
   return config()?`<span class="phoneStatus" data-phone-status>${esc(message||'正在检查课表')}</span>`:''
 }
 async function handle(k){
   const c=config();
   if(k==='phone-open'){
     pop('手机日历',`${c?`<div class="bookPreview">${status()}</div>
       <div class="zonePref"><div class="between"><b>彩色圆点和姓名</b><button type="button" class="daySwitch" role="switch" data-do="phone-names" aria-label="彩色圆点和姓名" aria-checked="false" disabled></button></div>
       <p class="hint">开启后，持有私密链接的人都能看到学生姓名。只同步有效手动预约的时间和姓名，学号、班型、备注及外部日程不上传。关闭后仅显示「一对一课程」和时间。</p></div>
       <div class="phoneSetup"><img alt="iPhone 订阅二维码" src="${esc(c.qr)}"><div><b>iPhone</b><p>用相机扫码，在系统日历里确认订阅。</p><b>安卓或 Proton Calendar</b><p>复制链接，在 Proton 日历网页版的「设置 → 所有设置 → 日历 → 其他日历」中通过网址添加，再用同一账号登录手机。</p>
       ${action('phone-copy',ico('copy')+'复制订阅链接','','primary')}</div></div>
       <p class="hint">私密链接请勿转发。在电脑上改期或取消后，手机按日历应用的刷新频率更新。Proton 最长可能延迟 16 小时。</p>`:'<p>当前账号未绑定手机订阅，可导出手动预约。</p>'}
       <div class="row bottom">${action('proton','导出 ICS 文件')}${c?action('phone-sync','立即同步'):''}<span class="push"></span>${action('close','关闭')}</div>`,'phone');
     if(c)tick()
   }else if(c&&popup==='phone'){
     if(k==='phone-sync')return tick(true);
     if(k==='phone-names'){
       const names=$('[data-do="phone-names"]').getAttribute('aria-checked')!=='true';
       transaction(s=>{
         if(typeof s.phoneNames!=='boolean')fail('请先同步订阅显示设置。');
         if(s.phoneNames!==names)namesMode(s,names)
       });
       return tick(true)
     }
     if(k==='phone-copy'){
       try{await navigator.clipboard.writeText(c.read);toast('已复制私密订阅链接')}
       catch{toast('复制失败，请从本机手机日历助手复制',true)}
     }
   }
 }
 return {tick,status,action:handle}
})();
