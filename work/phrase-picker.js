// Manual text suggestions only. No saved form state, clipboard or network access.
const PhrasePicker=(()=>{
 const labels={content:'上课内容',homework:'作业布置'};
 const keys=Object.keys(labels), groups=[...new Set(LessonPhrases.map(p=>p.group))];
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·.、_\-，。/]+/gu,'');
 const index=LessonPhrases.map(p=>normalize([p.group,p.title,p.keywords,p.content,p.homework].join(' ')));
 const bindings=new WeakMap();
 let recent=[],lastTeacher='',active=null;
 function editable(el){
   return !!el?.isConnected&&!el.readOnly&&!el.closest(':disabled,[inert],[hidden],.is-disabled,[aria-disabled="true"],[aria-hidden="true"]')
 }
 const custom=(el,k)=>el.value.trim()&&el.value.trim()!==defaultSettings[k]&&el.value.trim()!==state.prefs[k];
 function changed(el,value){
   el.value=value;
   el.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
   el.dispatchEvent(new Event('change',{bubbles:true}));
 }
 function valid(b){
   return !task&&!!owner&&owner===b.teacher&&owner===Portal.teacher()&&editable(b.el)&&b.slot.isConnected&&
     b.box.contains(b.el)&&bindings.get(b.el)===b&&b.set[b.key]===b.el
 }
 function forget(change){
   if(!change)return;
   for(const {b} of change)if(b.change===change){b.change=null;b.undo.hidden=true}
 }
 function undo(b){
   const change=b.change;
   if(!change)return;
   if(change.some(c=>!valid(c.b)||c.b.el.value!==c.after)){
     forget(change);toast('文字已改动，保留当前内容。',true);return
   }
   forget(change);
   for(const c of change)changed(c.b.el,c.before);
   b.el.focus({preventScroll:true})
 }
 function open(b){
   if(!valid(b)||active)return;
   const {key,sr,el}=b, other=key==='content'?'homework':'content';
   const linked=bindings.get(b.set[other]), canPair=linked&&valid(linked);
   const dialog=document.createElement('dialog');
   dialog.setAttribute('aria-label',labels[key]+'常用句');
   dialog.innerHTML=`<div class="head"><h2>${labels[key]}<span>常用句</span></h2><button type="button" data-cancel aria-label="关闭常用句">${ico('close',19)}</button></div>
    <div class="tools"><div class="query"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>
     <input type="search" aria-label="搜索常用句" autocomplete="off" placeholder="搜索主题或句子，如白盒、UV、灯光" autofocus></div>
     <div class="modes" role="group" aria-label="填入方式"><button type="button" data-mode="replace">替换</button><button type="button" data-mode="append">追加</button></div></div>
    <div class="body"><nav aria-label="常用句分类"></nav><div class="results"></div></div>
    <div class="foot"><label ${canPair?'':'hidden'}><input type="checkbox" data-pair>同时填写${labels[other]}</label><span role="status"></span></div>`;
   sr.append(dialog);
   const $d=s=>dialog.querySelector(s),input=$d('input[type=search]'),nav=$d('nav'),list=$d('.results'),pair=$d('[data-pair]'),status=$d('[role=status]');
   active={dialog,b};
   const snapshot=[b,...(canPair?[linked]:[])].map(x=>({b:x,before:x.el.value}));
   const targets=()=>pair.checked&&canPair?snapshot:snapshot.slice(0,1);
   let group=groups[0],mode='',manualMode='',composing=false;
   const categories=[...(recent.length?['最近使用']:[]),...groups];
   nav.innerHTML=categories.map(c=>`<button type="button" data-group="${esc(c)}">${esc(c)}</button>`).join('');
   function setMode(chosen){
     if(chosen)manualMode=chosen;
     mode=manualMode||(targets().some(t=>custom(t.b.el,t.b.key))?'append':'replace');
     for(const btn of dialog.querySelectorAll('[data-mode]'))btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
     status.textContent=mode==='append'?'点击句子，另起一行追加':targets().some(t=>t.before)?'点击句子，替换现有文字':'点击句子填入'
   }
   function draw(){
     const q=normalize(input.value);
     for(const btn of nav.children)btn.setAttribute('aria-pressed',String(!q&&btn.dataset.group===group));
     const ids=(!q&&group==='最近使用')?recent:LessonPhrases.map((_,i)=>i).filter(i=>{
       const p=LessonPhrases[i];
       return q?index[i].includes(q)||Pinyin.match(p.title,q):p.group===group
     });
     list.innerHTML=ids.length?ids.map(i=>{
       const p=LessonPhrases[i];
       return `<button type="button" data-pick="${i}"><strong>${esc(p.title)}</strong><span>${esc(p[key])}</span>${pair.checked?`<small><b>${labels[other]}</b>${esc(p[other])}</small>`:''}</button>`
     }).join(''):'<p>没有找到相关句子<br>试试「材质」「构图」或「灯光」</p>';
     list.scrollTop=0
   }
   function close(){
     if(active?.dialog===dialog)active=null;
     if(dialog.open)dialog.close();
     dialog.remove()
   }
   function apply(i){
     const phrase=LessonPhrases[i],items=targets();
     if(!phrase||items.some(t=>!valid(t.b)||t.b.el.value!==t.before)){
       close();toast('表单已变化，请重新选择常用句。',true);return
     }
     const change=[];
     for(const t of items){
       const value=phrase[t.b.key],field=t.b.el;
       const append=mode==='append'&&t.before.trim();
       if(append&&t.before.trimEnd().split('\n').at(-1).trim()===value)continue;
       const after=append?t.before+(t.before.endsWith('\n')?'':'\n')+value:value;
       if(field.maxLength>=0&&after.length>field.maxLength){
         status.textContent=labels[t.b.key]+'超过 '+field.maxLength+' 字，请换短句';return
       }
       if(after!==t.before)change.push({...t,after})
     }
     close();
     for(const c of change){forget(c.b.change);changed(c.b.el,c.after)}
     for(const c of change){
       c.b.change=change;c.b.undo.hidden=false;
       c.b.undo.title=change.length===2?'撤销两栏填入':'撤销本次填入'
     }
     recent=[i,...recent.filter(n=>n!==i)].slice(0,8);
     el.focus({preventScroll:true});el.setSelectionRange(el.value.length,el.value.length)
   }
   input.addEventListener('compositionstart',()=>{composing=true});
   input.addEventListener('compositionend',()=>{composing=false;draw()});
   input.addEventListener('input',e=>{if(!composing&&!e.isComposing)draw()});
   pair.addEventListener('change',()=>{setMode();draw()});
   dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
   dialog.addEventListener('close',()=>{if(active?.dialog===dialog)active=null;dialog.remove()});
   dialog.addEventListener('keydown',e=>{
     e.stopPropagation();
     if(composing||e.isComposing||e.keyCode===229)return;
     if(e.key==='Enter'&&e.target===input){e.preventDefault();list.querySelector('button')?.focus()}
     if(e.key==='Escape'){e.preventDefault();if(input.value){input.value='';draw();input.focus()}else close()}
   });
   dialog.addEventListener('click',e=>{
     e.stopPropagation();
     if(e.target===dialog){
       const r=dialog.getBoundingClientRect();
       if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
       return
     }
     const btn=e.target.closest('button');if(!btn||!e.isTrusted)return;
     const d=btn.dataset;
     if('cancel' in d)return close();
     if(d.group){group=d.group;input.value='';draw()}
     else if(d.mode)setMode(d.mode);
     else if('pick' in d)apply(+d.pick)
   });
   setMode();draw();dialog.showModal();input.focus({preventScroll:true})
 }
 function mount(set,key,box,native){
   const el=set[key],old=bindings.get(el);
   if(old&&old.slot.isConnected&&old.teacher===owner&&old.box===box){old.set=set;return}
   old?.slot.remove();
   const slot=document.createElement('span');
   slot.dataset.mxlPhrases=key;
   if(native){
     const above=el.getBoundingClientRect().top-box.getBoundingClientRect().top>=23;
     if(above&&getComputedStyle(box).position==='static')box.style.position='relative';
     if(!above)slot.setAttribute('data-below','')
   }
   const sr=slot.attachShadow({mode:'open'});
   sr.innerHTML=`<style>${phraseCSS}</style><button type="button" data-undo hidden>撤销</button>
    <button type="button" data-open aria-label="${labels[key]}常用句" aria-haspopup="dialog">${ico('draft',14)}常用句</button>`;
   const b={el,set,key,box,slot,sr,teacher:owner,undo:sr.querySelector('[data-undo]')};
   bindings.set(el,b);
   sr.addEventListener('click',e=>{
     const btn=e.target.closest('button');if(!btn||!e.isTrusted)return;
     e.stopPropagation();
     if(btn.hasAttribute('data-open'))open(b);
     if(btn.hasAttribute('data-undo'))undo(b)
   });
   el.addEventListener('input',()=>forget(b.change));
   box.append(slot)
 }
 function local(container){
   const set=Object.fromEntries(keys.map(k=>[k,container.querySelector('.phrase-field textarea[name="'+k+'"]')]));
   for(const k of keys)if(set[k]&&!set[k].disabled)mount(set,k,set[k].closest('.phrase-field'),false)
 }
 function refresh(){
   if(lastTeacher!==owner){recent=[];lastTeacher=owner}
   if(active&&!valid(active.b)){active.dialog.remove();active=null}
   if(!owner||task)return;
   const forms=new Map(),keep=new Set();
   for(const el of document.querySelectorAll('.el-form-item textarea')){
     if(!editable(el))continue;
     const item=el.closest('.el-form-item');
     const title=item.querySelector('.el-form-item__label')?.textContent.replace(/[\s*：:]/g,'');
     const k=title==='上课内容'||title==='本节课内容'?'content':title==='作业布置'||title==='本次作业'?'homework':'';
     if(!k)continue;
     const form=el.closest('form,.el-form,[role=dialog],.lesson-page')||item.parentElement;
     if(!forms.has(form))forms.set(form,{});
     const set=forms.get(form);
     set[k]=k in set?null:el
   }
   for(const set of forms.values())for(const k of keys)if(set[k]){
     mount(set,k,set[k].closest('.el-form-item'),true);
     keep.add(bindings.get(set[k]).slot)
   }
   for(const slot of document.querySelectorAll('span[data-mxl-phrases]'))if(!keep.has(slot))slot.remove()
 }
 return {local,refresh}
})();
