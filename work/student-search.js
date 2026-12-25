// Preserve Element Plus' original list, IDs, selection, change handlers and course locks.
// Only the filter text is translated. No synthetic selection and no submission.
const StudentSearch=(()=>{
 let current=null,obs=null,delayed=0,paint=0,composing=false;
 const compact=x=>x.normalize('NFKC').toLowerCase().replace(/[\s'’-]/g,'');
 function translate(raw,names){
   const q=compact(raw);
   if(q.length<2||q.length>52||!/^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/.test(q))return raw;
   const matches=names.filter(n=>Pinyin.match(n,q));
   const cn=matches.filter(n=>/[\u3400-\u9fff]/.test(n));
   if(matches.some(n=>! /[\u3400-\u9fff]/.test(n)&&compact(n).includes(q)))return raw;
   const guess=Pinyin.hints(q)||{};
   const surname=guess.surname||'';
   if(cn.length){
     const shared=[...cn[0]].filter((c,i)=>cn.every(n=>n.startsWith(cn[0].slice(0,i+1)))).join('');
     if(shared){
       // A surname alone must still find other students with the same surname.
       if(guess.initials?.length===1&&surname&&shared.startsWith(surname))return surname;
       return shared
     }
     const keys=cn.map(name=>Pinyin.initials(name));
     const common=keys[0]&&[...keys[0]].filter((c,i)=>keys.every(k=>k.startsWith(keys[0].slice(0,i+1)))).join('');
     if(common?.length>=2)return common;
   }
   // For people outside the local history, ask the native picker for the initials.
   if(guess.initials&&guess.initials.length>=2&&guess.initials.length<=6&&guess.initials.length<q.length)return guess.initials;
   if(surname&&guess.initials?.length===1&&q.length>=2)return surname;
   return raw;
 }
 function inputOf(el){
   if(el?.tagName!=='INPUT'||el.getAttribute('role')!=='combobox'||el.disabled||el.readOnly)return false;
   const field=el.closest('.el-form-item');
   return field?.querySelector('.el-form-item__label')?.textContent.replace(/[*\s：:]/g,'')==='上课学生'
 }
 function candidates(el){
   const seen=new Set();
   function add(n){
     if(typeof n!=='string')return;
     n=n.split(/\s*·\s*/)[0].trim();
     if(n&&n.length<=45&&!/[<>@/\\\r\n]/.test(n))seen.add(n)
   }
   for(const rows of [state.history,state.events,state.drafts])for(const r of rows)if(r.status!=='trash')add(r.name);
   const list=el.ownerDocument.getElementById(el.getAttribute('aria-controls')||'');
   for(const option of list?.querySelectorAll('[role=option]')||[])add(option.textContent);
   return [...seen]
 }
 function stop(){
   current=null;obs?.disconnect();obs=null;
   if(paint)cancelAnimationFrame(paint);paint=0;clearTimeout(delayed)
 }
 function keepText(){
   const c=current;if(!c)return;
   const {el,raw,term,from,to}=c;
   if(!el.isConnected||el.ownerDocument.activeElement!==el||composing){stop();return}
   if(el.value===term){
     el.value=raw;
     if(el.selectionStart!==null)el.setSelectionRange(from??raw.length,to??raw.length)
   }
 }
 function onInput(e){
   const el=e.target;
   if(!e.isTrusted||!inputOf(el))return;
   stop();
   if(!owner||owner!==Portal.teacher()||composing||e.isComposing||!el.value)return;
   const raw=el.value;
   let term;try{term=translate(raw,candidates(el))}catch{return}
   if(!term||raw===term)return;
   current={el,raw,term,from:el.selectionStart,to:el.selectionEnd};
   // Deliver the translated query to both v-model and the select handler in
   // one event. Native keystrokes must never append to the translated name.
   e.stopImmediatePropagation();
   el.value=term;
   try{el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true,composed:true}))}
   finally{keepText()}
   if(!current)return;
   obs=new MutationObserver(keepText);
   const wrap=el.closest('.el-select');if(wrap)obs.observe(wrap,{attributes:true,subtree:true,childList:true,characterData:true});
   const target=el.ownerDocument.getElementById(el.getAttribute('aria-controls')||'')?.closest('.el-select-dropdown');
   if(target)obs.observe(target,{attributes:true,subtree:true,childList:true,characterData:true});
   paint=requestAnimationFrame(keepText);delayed=setTimeout(keepText,420)
 }
 function describe(el){
   if(!inputOf(el))return;
   const tip='姓名、学号、拼音全拼或首字母';
   if(el.title!==tip)el.title=tip;
   const ph=el.closest('.el-select')?.querySelector('.el-select__placeholder');
   if(ph&&ph.textContent.trim()==='输入姓名 / 学号 / 拼音首字母搜索'){
     const child=ph.querySelector('span')||ph;
     if(child.childElementCount===0)child.textContent='输入姓名 / 学号 / 全拼或首字母'
   }
 }
 function refresh(){
   if(current&&!current.el.isConnected)stop();
   if(!owner)return;
   for(const input of document.querySelectorAll('.el-form-item .el-select input[role="combobox"]'))describe(input)
 }
 function install(doc=document){
   doc.addEventListener('input',onInput,true);
   doc.addEventListener('compositionstart',e=>{if(inputOf(e.target)){stop();composing=true}},true);
   doc.addEventListener('compositionend',()=>{composing=false},true);
   doc.addEventListener('focusout',e=>{if(e.target===current?.el||inputOf(e.target)){stop();composing=false}},true);
   doc.addEventListener('keydown',e=>{if(e.target===current?.el&&e.key==='Escape')stop()},true);
   doc.defaultView.addEventListener('hashchange',()=>{stop();composing=false})
 }
 return {install,refresh,translate,describe}
})();
