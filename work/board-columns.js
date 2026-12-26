// Local presentation preferences, kept separate from the roster and lesson records.
function createTableColumns(kind){
 const draft=kind==='draft',ledger=kind==='ledger',records=draft||ledger;
 const container=draft?'.draftList':ledger?'.ledger':'#matrix';
 const tableClass=draft?'draftRows':ledger?'lessonRows':'matrix';
 const tableSelector='.'+tableClass+'.adjustable';
 const gridSelector=draft?'.draftList .grid-scroll':ledger?'#ledgerBody .grid-scroll':'#matrix-results .grid-scroll';
 const layoutKey=kind+'-layout';
 const fixedWidth=()=>ledger?48:draft&&bucket==='draft'?42:0;
 const flexKeys=draft?['feedback','actions','course','status','name','date','duration','progress']:ledger?['feedback','course','progress','name','date','duration','group','actions']:['heat','course','last'];
 const columns=draft?[
   ['name','学生',132,82],['course','课程',142,82],['progress','进度',88,74],
   ['date','上课时间',166,110],['duration','时长',110,74],['feedback','上课内容',230,110],
   ['status','状态',136,84],['actions','操作',330,176]
 ]:ledger?[
   ['name','学生',186,128],['group','报名班型',112,94],['date','上课时间',172,112],
   ['course','课程',165,92],['progress','项目进度',158,104],['duration','时长',132,84],
   ['feedback','上课内容',290,110],['actions','操作',160,146]
 ]:[
   ['name','学生',168,122],['group','报名班型',116,106],['count','节数',78,76],
   ['time','累计时长',128,118],['heat','每月节数',250,200],
   ['course','最近课程 · 进度',170,142],['last','最近上课',120,116]
 ];
 const sorts={group:'按报名班型',count:'按节数',time:'按时长',last:'最近上课',name:'按姓名'};
 const sortable=k=>records?columns.some(([id])=>id===k&&id!=='actions'):Object.hasOwn(sorts,k);
 let recordSort='date';
 const sortKey=()=>records?recordSort:view.sort;
 const ascending=k=>['name','group','course','feedback','status'].includes(k)!==reverse;
 const defaults=columns.map(c=>c[0]);
 let sequence=[...defaults];
 let widths={},reverse=false;
 function load(){
   let saved;
   try{saved=JSON.parse(GM_getValue(namespace(layoutKey),'{}'))}catch{}
   if(records)recordSort=sortable(saved?.sort)?saved.sort:'date';
   else view.sort=sortable(saved?.sort)?saved.sort:'group';
   const stored=Array.isArray(saved?.sequence)?saved.sequence:[];
   sequence=[...new Set([...stored.filter(k=>defaults.includes(k)),...defaults])];
   reverse=sortable(saved?.sort)&&saved.reverse===true;
   widths={};
   for(const [k,,,min] of columns){
     const n=saved?.widths?.[k];
     if(Number.isInteger(n)&&n>=min&&n<=4096)widths[k]=n
   }
 }
 function save(){
   ensureOwner();
   GM_setValue(namespace(layoutKey),JSON.stringify({widths,sequence,sort:sortKey(),reverse}))
 }
 function tools(){
   const resetButtons=`${action('reset-order','恢复列序','','link resetWidths','title="只恢复列的默认排列顺序"'+(sequence.every((k,i)=>k===defaults[i])?' hidden':''))}${action('reset-widths','重置列宽','','link resetWidths','title="恢复所有列的默认宽度"')}`;
   if(records)return resetButtons;
   return `${resetButtons}<select id="sort" aria-label="学生排序">${Object.entries(sorts).map(([k,t])=>option(k,t,view.sort)).join('')}</select>`
 }
 // Compare typed values rather than formatted cell text. Leave unknowns last
 // in both directions, then show the newest lesson first for ties.
 function orderLessons(rows,statusText){
   const key=sortKey(),direction=ascending(key)?1:-1;
   const rank=key==='group'?new Map(Enrollment.groups().map((g,i)=>[g,i])):null;
   const value={
     name:draft?r=>r.name?.trim():studentLabel,
     status:statusText,
     group:r=>rank.get(Enrollment.group(r.name)),
     date:r=>r.start,
     course:r=>(draft?r.course:lessonCourse(r))?.trim(),
     progress:r=>/^\d+(?:\.\d+)?%$/.test(r.progress)?parseFloat(r.progress):null,
     duration:r=>Number.isFinite(r.minutes)&&r.minutes>0?r.minutes:null,
     feedback:r=>r.content?.trim()
   }[key];
   const text=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
   const values=new Map(rows.map(row=>[row,value(row)]));
   rows.sort((a,b)=>{
     const x=values.get(a),y=values.get(b);
     const missingX=x==null||x==='',missingY=y==null||y==='';
     if(missingX!==missingY)return missingX?1:-1;
     const order=missingX?0:typeof x==='number'?x-y:text.compare(x,y);
     return direction*order||b.start-a.start
   })
 }


 function order(entries){
   const rank=new Map(Enrollment.groups().map((g,i)=>[g,i]));
   for(const e of entries)e.group=Enrollment.group(e.name);
   const compare={
     group:(a,b)=>rank.get(a.group)-rank.get(b.group),
     name:(a,b)=>a.name.localeCompare(b.name,'zh'),
     count:(a,b)=>b.rs.length-a.rs.length,
     time:(a,b)=>b.minutes-a.minutes,
     last:(a,b)=>b.latest.start-a.latest.start
   };
   entries.sort((a,b)=>(reverse?-1:1)*compare[view.sort](a,b)||(view.sort==='group'&&compare.count(a,b))||compare.time(a,b)||compare.last(a,b)||compare.name(a,b))
 }
 function refresh(focus){
   if(records){mount();return}
   const box=$('#matrix-results'),left=box.querySelector('.grid-scroll')?.scrollLeft||0;
   box.innerHTML=matrixResults(boardData());
   mount();
   const grid=box.querySelector('.grid-scroll');
   if(grid)grid.scrollLeft=left;
   if(focus)box.querySelector('[data-do="matrix-sort"][data-v="'+focus+'"]')?.focus({preventScroll:true})
 }
 function sort(k,header){
   if(!sortable(k))return;
   reverse=!!header&&sortKey()===k&&!reverse;
   if(records){recordSort=k;save();return}
   view.sort=k;$('#sort').value=k;
   save();refresh(header?k:null)
 }
 function reset(k){
   if(k)delete widths[k];else widths={};
   save();refresh();
   if(k)$(container+' [data-resize="'+k+'"]')?.focus({preventScroll:true})
 }
 function size(k){return widths[k]||columns.find(c=>c[0]===k)[2]}
 const baseMinimum=columns.reduce((sum,c)=>sum+c[3],0);
 // Fit saved preferences to this viewport without writing the fitted values back.
 function fit(available,preferred,active=''){
   const fixed=fixedWidth(),limit=Math.max(baseMinimum+fixed,Math.floor(available));
   const result={...preferred};
   let over=columns.reduce((sum,[key])=>sum+result[key],fixed)-limit;
   const pos=sequence.indexOf(active);
   const neighbors=[...sequence.slice(pos+1),...sequence.slice(0,pos).reverse()];
   const flexible=neighbors.filter(k=>flexKeys.includes(k));
   if(records&&over<0&&!active&&!Object.keys(widths).length){
     const extra=-over;
     for(const [key,share] of Object.entries(draft?{name:.1,course:.1,date:.08,status:.12,actions:.22}:{name:.12,date:.1,course:.16,progress:.12})){
       const grow=Math.floor(extra*share);
       result[key]+=grow;over+=grow
     }
   }
   if(over<0){
     const fill=active?flexible[0]:flexKeys.find(k=>!widths[k])||flexKeys[0];
     result[fill]-=over
   }
   // Keep a dragged divider under the pointer while the adjacent columns have room.
   if(active&&over>0){
     const priority=flexible;
     for(const key of priority){
       if(key===active||over<=0)continue;
       const min=columns.find(c=>c[0]===key)[3];
       const take=Math.min(over,result[key]-min);
       result[key]-=take;over-=take
     }
   }
   // Reclaim oversize columns first. Only shorten ordinary cells if still needed.
   for(const floor of [2,3]){
     if(over<=0)break;
     const room=columns.map(c=>c[0]===active?0:Math.max(0,result[c[0]]-c[floor]));
     let total=room.reduce((s,n)=>s+n,0);
     for(const [i,[key]] of columns.entries()){
       if(!room[i])continue;
       const take=Math.min(room[i],Math.round(over*room[i]/total));
       result[key]-=take;over-=take;total-=room[i]
     }
   }
   if(active&&over>0)result[active]-=over;
   return result
 }
 function apply(table,sizes){
   for(const col of table.querySelectorAll('col[data-col]')){
     const k=col.dataset.col;
     col.style.width=sizes[k]+'px';
     table.querySelector('[data-resize="'+k+'"]').setAttribute('aria-valuenow',sizes[k])
   }
 }
 const preferred=()=>Object.fromEntries(columns.map(([k])=>[k,size(k)]));
 function layout(grid){
   const table=grid?.querySelector(tableSelector);
   if(!table||table.querySelector('.dragging'))return;
   if(!grid.clientWidth){apply(table,preferred());return}
   const minimum=baseMinimum+fixedWidth();
   grid.classList.toggle('compactMatrix',grid.clientWidth<minimum);
   const sizes=fit(grid.clientWidth,preferred());
   if(records&&grid.clientWidth<minimum){
     for(const [k,,normal] of columns)sizes[k]=Math.min(size(k),Math.max(normal,grid.clientWidth-60))
   }else if(grid.clientWidth<minimum){
     for(const [k,,normal] of columns)if(k!=='last')sizes[k]=Math.min(size(k),Math.max(normal,grid.clientWidth-sizes.last))
   }
   apply(table,sizes)
 }
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
   for(const {target} of entries)layout(target)
 }):null;
 function mount(){
   cancelMove?.();observer?.disconnect();
   const grid=$(gridSelector);
   if(!grid)return;
   arrange(grid.querySelector("table"));layout(grid);observer?.observe(grid)
 }

 function header(timeline){
   const fixed=fixedWidth(),minimum=baseMinimum+fixed;
   const pick=draft&&fixed?'<th class="draftPick" scope="col" aria-label="选择草稿"></th>':ledger?'<th scope="col" class="pickCell"><label title="全选本页或取消本页选择"><input type="checkbox" id="pickPage" aria-label="全选本页"></label></th>':'';
   const cols=columns.map(([k])=>`<col data-col="${k}" style="width:${size(k)+'px'}">`).join('');
   const row=columns.map(([k,title,,min])=>{
     const selected=sortKey()===k,asc=ascending(k);
     const dir=selected?(asc?'ascending':'descending'):'none';
     const heat=k==='heat';
     const label=heat?`<div class="between"><span>${timeline[0]}</span>每月节数<span>${timeline.at(-1)}</span></div>`:title;
     const caret='<svg aria-hidden="true" width="10" height="14" viewBox="0 0 10 14" fill="currentColor"><path d="M1 6 5 1 9 6Z"/><path d="M1 8 5 13 9 8Z"/></svg>';
     const head=sortable(k)?action(draft?'draft-sort':ledger?'ledger-sort':'matrix-sort',title+caret,k,'matrixSort',`title="点击按${title}排序，左右拖动换位置"`):label;
     return `<th scope="col" title="左右拖动换位置，或按 Alt + 左右方向键" ${sortable(k)?'':'tabindex="0"'} ${sortable(k)?'aria-sort="'+dir+'"':''}>${head}
       <span class="colGrip" data-resize="${k}" role="separator" tabindex="0" aria-orientation="vertical" aria-label="调整${title}列宽" aria-valuenow="${size(k)}" aria-valuemin="${min}" aria-valuemax="4096" title="${k==='last'?'向左拖动加宽，向右拖动缩窄':'左右拖动调整列宽'}，双击恢复"></span></th>`
   }).join('');
   return `<table class="${tableClass} adjustable" style="width:100%;min-width:${minimum}px"><colgroup>${fixed?`<col style="width:${fixed}px">`:''}${cols}</colgroup><thead><tr>${pick}${row}</tr></thead>`
 }
 function snapshot(table){
   return Object.fromEntries(Array.from(table.querySelectorAll('col[data-col]'),c=>[c.dataset.col,parseInt(c.style.width,10)]))
 }
 function resize(handle,n,start){
   const k=handle.dataset.resize,table=handle.closest('table'),grid=table.parentElement;
   const px=Math.min(4096,Math.max(+handle.getAttribute('aria-valuemin'),Math.round(n)));
   const wanted={...start,[k]:px};
   if(grid.clientWidth>0&&grid.clientWidth<baseMinimum+fixedWidth()){
     if(k==='last')return;
     widths[k]=px;
     apply(table,{...start,[k]:px});
     return
   }
   const sizes=grid.clientWidth?fit(grid.clientWidth,wanted,k):wanted;
   apply(table,sizes);
   widths={};
   for(const [key,,normal] of columns)if(sizes[key]!==normal)widths[key]=sizes[key]
 }

 // Each column, header and data cell travels as a unit. The original markup
 // always uses the canonical order, including after search or sorting.
 function arrange(table){
   const rows=[table.querySelector('colgroup'),...table.rows],offset=fixedWidth()?1:0;
   for(const row of rows){
     const cells=new Map(Array.from(row.children).slice(offset).map((cell,i)=>{
       const k=cell.dataset.column||defaults[i];
       cell.dataset.column=k;return [k,cell]
     }));
     sequence.forEach((key,i)=>{
       if(row.children[i+offset]!==cells.get(key))row.insertBefore(cells.get(key),row.children[i+offset])
     })
   }
   const reset=$(container+' [data-do="reset-order"]');
   if(reset)reset.hidden=sequence.every((key,i)=>key===defaults[i]);
   for(const h of table.querySelectorAll('.colGrip')){
     const end=h.dataset.resize===sequence.at(-1);
     h.title=(end?'向左拖动加宽，向右拖动缩窄':'左右拖动调整列宽')+'，双击恢复'
   }
 }
 function commitOrder(next,focusKey){
   if(next.every((k,i)=>k===sequence[i]))return;
   const table=$(tableSelector);
   const animate=table&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof table.animate==='function';
   const before=animate?new Map(Array.from(table.rows[0].cells,c=>[c,c.getBoundingClientRect().left])):null;
   sequence=next;save();
   if(!table)return;
   arrange(table);
   if(animate){
     const shifts=Array.from(table.rows[0].cells,c=>before.get(c)-c.getBoundingClientRect().left);
     for(const row of table.rows)for(const [i,cell] of Array.from(row.cells).entries()){
       if(shifts[i])cell.animate([{transform:'translateX('+shifts[i]+'px)'},{transform:'none'}],{duration:180,easing:'ease-out'})
     }
   }
   if(focusKey)table.querySelector('th[data-column="'+focusKey+'"] .matrixSort,th[data-column="'+focusKey+'"][tabindex]')?.focus({preventScroll:true})
 }
 function move(key,to){
   const next=sequence.filter(k=>k!==key);
   next.splice(to,0,key);
   commitOrder(next,key)
 }
 function resetOrder(){commitOrder([...defaults],defaults[0])}
 let cancelMove=null,dragClick=false;
 function startMove(e,th){
   if(cancelMove||task||popup)return;
   const table=th.closest('table'),grid=table.parentElement,key=th.dataset.column;
   const origin=sequence.indexOf(key),x=e.clientX,id=e.pointerId,teacher=owner;
   if(origin<0)return;
   const target=e.target.closest('button')||th;
   const listeners=new AbortController(),opts={signal:listeners.signal};
   let chip=null,marker=null,to=origin,pointer=x,frame=0;
   function update(){
     if(!table.isConnected||teacher!==owner)return finish(false);
     const cells=Array.from(th.parentElement.cells).filter(c=>c.dataset.column);
     const box=grid.getBoundingClientRect();
     const rects=cells.map(c=>c.getBoundingClientRect());
     const left=Math.max(box.left,Math.min(box.right,pointer));
     chip.style.left=Math.max(85,Math.min(innerWidth-85,left))+'px';
     chip.style.top=(rects[0].top<46?rects[0].bottom+46:rects[0].top)+'px';
     to=origin;
     // Dropping inside another heading inserts on the side away from the source.
     for(let i=0;i<cells.length;i++){
       const r=rects[i];
       if(i<origin&&left<r.right-3){to=i;break}
       if(i>origin&&left>r.left+3)to=i
     }
     if(marker!==cells[to]){
       marker?.classList.remove('insertBefore','insertAfter');
       marker=cells[to];
       if(to!==origin)marker.classList.add(to<origin?'insertBefore':'insertAfter')
     }
     const dx=left<box.left+30?-12:left>box.right-30?12:0;
     if(dx&&grid.scrollWidth>grid.clientWidth&&!frame){
       frame=requestAnimationFrame(()=>{
         frame=0;
         const prev=grid.scrollLeft;grid.scrollLeft+=dx;
         if(prev!==grid.scrollLeft)update()
       })
     }
   }
   function finish(commit){
     listeners.abort();cancelMove=null;
     cancelAnimationFrame(frame);
     if(!chip)return;
     chip.remove();marker?.classList.remove('insertBefore','insertAfter');
     th.classList.remove('movingColumn');table.classList.remove('reordering');
     if(commit&&teacher===owner&&table.isConnected&&to!==origin)move(key,to)
   }
   cancelMove=()=>finish(false);
   target.setPointerCapture(id);
   target.addEventListener('pointermove',ev=>{
     if(ev.pointerId!==id)return;
     pointer=ev.clientX;
     if(!chip){
       if(Math.abs(pointer-x)<6)return;
       dragClick=true;table.classList.add('reordering');th.classList.add('movingColumn');
       chip=document.createElement('span');chip.className='columnGhost';
       chip.setAttribute('aria-hidden','true');chip.textContent=columns[defaults.indexOf(key)][1];
       root.append(chip)
     }
     update()
   },opts);
   target.addEventListener('pointerup',ev=>{if(ev.pointerId===id)finish(true)},opts);
   for(const name of ['pointercancel','lostpointercapture'])target.addEventListener(name,ev=>{if(ev.pointerId===id)finish(false)},opts);
   window.addEventListener('blur',cancelMove,opts);
   window.addEventListener('keydown',ev=>{
     if(ev.key==='Escape'){ev.stopPropagation();ev.preventDefault();finish(false)}
   },{...opts,capture:true})
 }


 function install(){
   // Escape may cancel a drag long before the mouse is released.
   root.addEventListener('click',e=>{
     if(dragClick&&e.detail&&e.target.closest(tableSelector+' th[data-column]')){
       e.stopImmediatePropagation();e.preventDefault();dragClick=false
     }
   },true);
   root.addEventListener('pointerdown',e=>{
     if(e.isPrimary)dragClick=false;
     const h=e.target.closest(tableSelector+' .colGrip');
     if(e.button!==0||!e.isPrimary||!e.isTrusted)return;
     if(!h){
       const th=e.target.closest(tableSelector+' th[data-column]');
       if(th)startMove(e,th);
       return
     }
     e.preventDefault();
     const grid=h.closest('.grid-scroll'),initial=h.parentElement.getBoundingClientRect().width;
     const start=snapshot(h.closest('table'));
     const x=e.clientX,scroll=grid.scrollLeft,teacher=owner,id=e.pointerId;
     h.setPointerCapture(id);h.classList.add('dragging');
     const listeners=new AbortController(),opts={signal:listeners.signal};
     let moved=false;
     h.addEventListener('pointermove',ev=>{
       if(ev.pointerId!==id||teacher!==owner)return;
       const delta=(ev.clientX-x+grid.scrollLeft-scroll)*(h.dataset.resize===sequence.at(-1)?-1:1);
       if(!moved&&Math.abs(delta)<2)return;
       moved=true;resize(h,initial+delta,start)
     },opts);
     h.addEventListener('lostpointercapture',ev=>{
       if(ev.pointerId!==id)return;
       listeners.abort();h.classList.remove('dragging');
       if(moved&&teacher===owner&&h.isConnected)save()
     },opts)
   });
   root.addEventListener('dblclick',e=>{
     const h=e.target.closest(tableSelector+' .colGrip');
     if(h&&e.isTrusted)reset(h.dataset.resize)
   });
   root.addEventListener('keydown',e=>{
     const h=e.target.closest(tableSelector+' .colGrip');
     if(!e.isTrusted)return;
     if(!h&&e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
       const th=e.target.closest(tableSelector+' th[data-column]');
       if(!th)return;
       e.preventDefault();
       const key=th.dataset.column;
       move(key,Math.max(0,sequence.indexOf(key)+(e.key==='ArrowLeft'?-1:1)));
       return
     }
     if(!h||!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
     e.preventDefault();
     if(e.key==='Home')return reset(h.dataset.resize);
     resize(h,h.parentElement.getBoundingClientRect().width+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?40:8),snapshot(h.closest('table')));
     save()
   })
 }
 return {resetOrder,mount,load,tools,order,orderLessons,header,sort,reset,install}
}
const BoardColumns=createTableColumns('board');
const LedgerColumns=createTableColumns('ledger');
const DraftColumns=createTableColumns('draft');
const tableLayouts=[BoardColumns,LedgerColumns,DraftColumns];
