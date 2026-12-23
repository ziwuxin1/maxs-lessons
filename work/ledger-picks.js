// Transient UI state only. Never serialize a live row (it may contain the original edit button).
const LedgerPicks=()=>{
 let rows=[],scope,ids=new WeakMap(),picked=new Set(),anchor;
 function clear(){picked.clear();anchor=undefined}
 function bind(items,filterKey){
   if(scope!==filterKey)clear();
   scope=filterKey;rows=items;ids=new WeakMap();
   const counts=new Map(),current=new Set();
   for(const r of rows){
     const base=JSON.stringify([r.teacher,r.start,r.name,r.course,r.type||'',r.progress,r.minutes,r.content,r.homework||'',r.last||'',r.next||'',r.note||'']);
     const occurrence=counts.get(base)||0;counts.set(base,occurrence+1);
     const id=base+'#'+occurrence;
     ids.set(r,id);current.add(id)
   }
   for(const id of picked)if(!current.has(id))picked.delete(id);
   if(!current.has(anchor))anchor=undefined
 }
 const has=r=>picked.has(ids.get(r));
 const set=(r,on)=>{const id=ids.get(r);if(id!==undefined)on?picked.add(id):picked.delete(id)};
 function toggle(row,on,shift=false){
   if(!ids.has(row))return;
   if(shift&&anchor!==undefined){
     const from=rows.findIndex(r=>ids.get(r)===anchor),to=rows.indexOf(row);
     if(from>=0&&to>=0){for(let i=Math.min(from,to);i<=Math.max(from,to);i++)set(rows[i],on);return}
   }
   set(row,on);anchor=ids.get(row)
 }
 function page(items,on){anchor=undefined;for(const r of items)set(r,on)}
 function status(items){
   const count=items.filter(has).length;
   return {checked:count>0&&count===items.length,indeterminate:count>0&&count<items.length}
 }
 return {bind,has,toggle,page,all:()=>page(rows,true),clear,status,selected:()=>rows.filter(has)}
};
