// Keep the site's actual Vue select and teleported popup together in their own document.
const BookingStudent=(()=>{
 function fields(){
   return `<div class="studentSlot"><div class="between"><label for="book-name">上课学生 <span class="subtle" id="booking-class"></span></label>
    <button id="student-source" class="link" type="button">手动输入</button></div>
    <div class="pickerMount"><input id="book-name" maxlength="80" autocomplete="off" placeholder="输入学生姓名">
    <button type="button" hidden id="student-current" title="重新选择学生"></button>
    <span class="pickerWait" hidden>正在加载教务学生名单…</span></div></div>`
 }
 function attach(current,record,onPick){
   const cell=$('.pickerMount'),box=$('#book-name'),change=$('#student-source'),selected=$('#student-current'),wait=$('.pickerWait');
   let frame=null,check=null,selection=record||'',manual=true,ready=false;
   box.value=current;
   function pick(name,student){
     const changed=box.value!==name;
     box.value=name;selection=student;
     if(changed)onPick(name);
     box.dispatchEvent(new Event('input',{bubbles:true}))
   }
   function clear(){
     clearInterval(check);frame?.remove();frame=null;ready=false;wait.hidden=true;selected.hidden=true
   }
   function fallback(error=''){
     clear();manual=true;box.hidden=false;change.textContent='教务名单';
     if(error)toast(error+'，可手动输入姓名或重试教务名单',true)
   }
   function native(){
     clear();manual=false;box.hidden=true;change.textContent='手动输入';wait.hidden=false;
     const host=document.createElement('iframe');
     frame=host;host.title='教务原版上课学生选择器';host.className='nativeStudents';
     host.src=location.origin+'/#/lesson';cell.append(host);
     const until=Date.now()+15000;
     let mounted=null,update=null;
     function refresh(){
       if(!host.isConnected||frame!==host){clearInterval(check);return}
       try{
         const doc=host.contentDocument;
         const user=doc&&Portal.teacher(doc);
         if(user&&user!==owner)fail('教务账号已切换');
         if(mounted&&mounted!==doc)fail('教务页已变更');
         if(!mounted&&user&&user===owner&&doc.location.hash==='#/lesson'){
           const field=Portal.studentField(doc),input=field?.querySelector('input[role="combobox"]');
           const select=input?.closest('.el-select');
           if(select&&!input.disabled){
             mounted=doc;
             const css=doc.createElement('style');
             css.textContent=`
              html,body{margin:0!important;padding:0!important;overflow:hidden!important;background:transparent!important;min-width:0!important}
              #app{visibility:hidden!important;overflow:hidden!important;height:0!important;transform:none!important}
              #app *{visibility:hidden!important}
              #app :has([data-book-picker]){transform:none!important;overflow:visible!important;contain:none!important;filter:none!important;clip-path:none!important}
              #app [data-book-picker],#app [data-book-picker] *{visibility:visible!important}
              #app [data-book-picker]{position:fixed!important;inset:1px 6px auto!important;width:auto!important;min-width:0!important;max-width:none!important;margin:0!important;z-index:10}
              #app [data-book-picker] .el-select__wrapper{min-height:37px!important}
              .el-select-dropdown__item{font-size:14px!important}
              .el-select__popper,.el-select-dropdown{max-width:calc(100vw - 12px)!important}
              .el-select-dropdown__wrap{max-height:260px!important}
              body>[role=alert]{display:none!important}
             `;
             doc.head.append(css);select.setAttribute('data-book-picker','');
             for(const el of doc.querySelectorAll('input,button,textarea,select,[tabindex]'))if(!select.contains(el))el.tabIndex=-1;
             doc.addEventListener('submit',ev=>{ev.preventDefault();ev.stopImmediatePropagation()},true);
             doc.addEventListener('click',ev=>{
               if(!select.contains(ev.target)&&!ev.target.closest('.el-select-dropdown,.el-select__popper,[role="option"]')){
                 ev.preventDefault();ev.stopImmediatePropagation();input.blur()
               }
             },true);
             StudentSearch.install(doc);
             StudentSearch.describe(input);
             update=()=>{
               if(frame!==host||!input.isConnected)return;
               const expanded=input.getAttribute('aria-expanded')==='true';
               host.classList.toggle('expanded',expanded);
               const value=Portal.studentSelection(field);
               if(!expanded&&value!==selection)pick(value?value.split(/\s*·\s*/)[0].trim():'',value);
             };
             new MutationObserver(update).observe(select,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-expanded','class']});
             host.classList.add('ready');wait.hidden=true;ready=true;
             update()
           }
         }
         if(!mounted&&Date.now()>until)fail('教务名单加载超时');
         if(mounted&&(!user||!doc.querySelector('[data-book-picker]')))fail('教务学生控件不可用')
       }catch(err){fallback(err.message||'无法加载教务名单')}
     }
     check=setInterval(refresh,180)
   }
   box.addEventListener('input',()=>{if(manual)selection=''});
   box.addEventListener('change',()=>onPick(box.value.trim()));
   change.addEventListener('click',()=>{if(manual){pick('','');native()}else{fallback();box.focus();box.select()}});
   selected.addEventListener('click',()=>{pick('','');native()});
   if(current){
     manual=false;selected.hidden=false;box.hidden=true;selected.textContent=record||current;selected.title='点击更换学生';ready=true
   }else if(location.hostname==='maxsacademyportal.com')native();
   else fallback();
   return ()=>{
     if(!manual&&!ready)fail('请等待教务学生名单加载或切换到手动输入');
     if(frame){
       const field=Portal.studentField(frame.contentDocument);
       if(Portal.teacher(frame.contentDocument)!==owner||!field||field.querySelector('[aria-expanded=true]'))fail('请先确认教务学生选项');
       const value=Portal.studentSelection(field);
       if(!value||value!==selection)fail('请从教务下拉菜单选择学生')
     }
     const raw=box.value.trim();
     if(!raw||raw.length>80)fail('请选择学生或输入姓名');
     return {raw,student:manual?'':selection}
   }
 }
 return {fields,attach}
})();
