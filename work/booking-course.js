// Keep the booking course values independent of the student's native lesson form.
const BookingCourse=(()=>{
 function fields(course){
   return `<div class="courseSlot">
     <label for="course-search">课程名称</label>
     <select hidden id="book-course">${option('','一对一辅导',course)}${optList(courses,course)}</select>
     <div class="coursePicker">
       <input id="course-search" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="course-list" placeholder="选择或搜索课程">
       <span class="courseChevron" aria-hidden="true"></span>
       <div class="coursePopup" hidden><div id="course-list" role="listbox" aria-label="课程名称"></div></div>
     </div>
   </div>`
 }
 function attach(){
   const value=$('#book-course'),input=$('#course-search'),popup=$('.coursePopup'),list=$('#course-list');
   const items=Array.from(value.options,o=>o.text);
   let current=-1,shown=[],chosen=false;
   const sync=()=>{input.value=items[value.selectedIndex]||''};
   function close(){
     popup.hidden=true;input.setAttribute('aria-expanded','false');
     input.removeAttribute('aria-activedescendant');sync()
   }
   function mark(index){
     current=index;
     const rows=list.querySelectorAll('[role=option]');
     for(const row of rows)row.classList.toggle('over',Number(row.dataset.index)===index);
     const item=list.querySelector('.over');
     if(!item){input.removeAttribute('aria-activedescendant');return}
     input.setAttribute('aria-activedescendant',item.id);
     if(item.offsetTop<list.scrollTop)list.scrollTop=item.offsetTop;
     else if(item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=item.offsetTop+item.offsetHeight-list.clientHeight
   }
   function show(search=''){
     const term=search.trim().toLowerCase();
     shown=items.map((_,i)=>i).filter(i=>items[i].toLowerCase().includes(term));
     list.innerHTML=shown.map(i=>`<div role="option" id="course-item-${i}" data-index="${i}" aria-selected="${i===value.selectedIndex}">${esc(items[i])}</div>`).join('')||'<div class="courseEmpty">没有匹配的课程</div>';
     popup.hidden=false;input.setAttribute('aria-expanded','true');
     list.scrollTop=0;
     mark(shown.includes(value.selectedIndex)?value.selectedIndex:shown[0]??-1)
   }
   function choose(index){
     if(index<0)return;
     chosen=true;value.selectedIndex=index;close();
     value.dispatchEvent(new Event('change',{bubbles:true}))
   }
   function open(){show();input.placeholder=items[value.selectedIndex];input.value=''}
   input.addEventListener('click',()=>{if(popup.hidden)open();else if(!input.value)close()});
   input.addEventListener('input',()=>show(input.value));
   input.addEventListener('blur',close);
   input.addEventListener('keydown',ev=>{
     if(ev.isComposing||ev.keyCode===229)return;
     if(ev.key==='Escape'&&!popup.hidden){ev.preventDefault();ev.stopPropagation();close();return}
     if(ev.key==='Enter'&&!popup.hidden){ev.preventDefault();choose(current);return}
     if(['ArrowDown','ArrowUp','Enter'].includes(ev.key)){
       ev.preventDefault();
       if(popup.hidden){open();return}
       if(shown.length)mark(shown[(shown.indexOf(current)+(ev.key==='ArrowDown'?1:-1)+shown.length)%shown.length])
     }
   });
   input.addEventListener('focus',()=>input.select());
   list.addEventListener('mousedown',ev=>ev.preventDefault());
   list.addEventListener('pointermove',ev=>{
     const row=ev.target.closest('[role=option]');
     if(row&&current!==+row.dataset.index)mark(+row.dataset.index)
   });
   list.addEventListener('click',ev=>{
     const row=ev.target.closest('[role=option]');
     if(row)choose(+row.dataset.index)
   });
   value.addEventListener('change',sync);sync();
   return course=>{if(!chosen&&(!course||courses.includes(course))){value.value=course;sync()}}
 }
 return {fields,attach}
})();
