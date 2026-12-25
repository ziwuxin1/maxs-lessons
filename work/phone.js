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
 function set(text){
   message=text;
   for(const x of $$('[data-phone-status]'))x.textContent=text
 }
 async function tick(force=false){
   if(!owner||busy||(!force&&who===owner&&Date.now()<next))return;
   if(who!==owner){who=owner;message='';delay=5000}
   next=Date.now()+30000;
   const c=config();if(!c)return;
   const key=namespace('phoneAck'),s=JSON.parse(GM_getValue(namespace('workspace'),'')||'{}');
   const revision=s.phoneRevision||1000000000001;
   const items=(s.events||[]).filter(e=>Booking.manual(e)&&Booking.active(e)).map(e=>({
     id:e.key.slice(7),start:e.start,minutes:e.minutes,updated:e.updated,seq:e.sequence||0
   }));
   const done='已同步到订阅源 · '+items.length+' 节';
   if(!force&&GM_getValue(key,0)===revision){set(done);return}
   busy=true;set('正在同步课表…');
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),20000);
   try{
     const r=await fetch(base+'publish',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:ctl.signal,
       headers:{'Content-Type':'application/json','x-lesson-key':c.write},body:JSON.stringify({revision,items})});
     if(r.status===409){next=Date.now()+300000;set('订阅源已有更新，已保留较新课表');return}
     if(!r.ok||await r.text()!=='ok')throw Error();
     GM_setValue(key,Math.max(GM_getValue(key,0),revision));delay=5000;
     if(c.teacher===owner)set(done)
   }catch{
     next=Date.now()+delay;delay=Math.min(delay*2,300000);
     if(c.teacher===owner)set('同步失败 · 已保存在本机，将自动重试')
   }finally{
     clearTimeout(timer);busy=false;
     if(c.teacher===owner&&JSON.parse(GM_getValue(namespace('workspace'),'')||'{}').phoneRevision>revision)tick(true)
   }
 }
 function status(){
   return config()?`<span class="phoneStatus" data-phone-status>${esc(message||'正在检查课表')}</span>`:''
 }
 async function handle(k){
   const c=config();
   if(k==='phone-open'){
     pop('手机日历',`${c?`<div class="bookPreview">${status()}<br>手机只显示「一对一课程」和时间，姓名、班型、备注及外部日程不上传。</div>
       <div class="phoneSetup"><img alt="iPhone 订阅二维码" src="${esc(c.qr)}"><div><b>iPhone</b><p>用相机扫码，在系统日历里确认订阅。</p><b>安卓或 Proton Calendar</b><p>复制链接，在 Proton 日历网页版的「设置 → 所有设置 → 日历 → 其他日历」中通过网址添加，再用同一账号登录手机。</p>
       ${action('phone-copy',ico('copy')+'复制订阅链接','','primary')}</div></div>
       <p class="hint">私密链接请勿转发。在电脑上改期或取消后，手机按日历应用的刷新频率更新。Proton 最长可能延迟 16 小时。</p>`:'<p>当前账号未绑定手机订阅，可导出手动预约。</p>'}
       <div class="row bottom">${action('proton','导出 ICS 文件')}${c?action('phone-sync','立即同步'):''}<span class="push"></span>${action('close','关闭')}</div>`,'phone');
     if(c)tick()
   }else if(c&&popup==='phone'){
     if(k==='phone-sync')return tick(true);
     if(k==='phone-copy'){
       try{await navigator.clipboard.writeText(c.read);toast('已复制私密订阅链接')}
       catch{toast('复制失败，请从本机手机日历助手复制',true)}
     }
   }
 }
 return {tick,status,action:handle}
})();
