// 教务系统适配层。只通过已登录网页上可用的控件工作，不读取站点内部状态。
const Portal = (() => {
  const prepared = new WeakMap(), used = new WeakSet();
  const textKeys = ['last','content','homework','next','note'];
  const labels = {start:'上课时间',teacher:'上课老师',student:'上课学生',course:'课程名称',minutes:'上课时长',progress:'作品集进度',type:'项目类型',last:'上节课作业完成情况',content:'上课内容',homework:'作业布置',next:'下节课安排',note:'备注'};
  const all = (root, selector) => Array.from(root?.querySelectorAll(selector) || []);
  const raw = el => (el?.innerText || el?.textContent || '').trim();
  const clean = s => String(s ?? '').replace(/\s+/g,' ').trim();
  const text = el => clean(raw(el));
  const line = s => String(s ?? '').replace(/\r\n?/g,'\n').trim();
  const fail = msg => { throw new Error(msg); };
  const guard = sig => { if (sig?.aborted) fail('已中止，请核对正在处理的记录'); };
  const pause = n => new Promise(r=>setTimeout(r,n));
  async function until(check, signal, reason, limit=6000) {
    const end=Date.now()+limit;
    do {
      guard(signal);
      const found=check();
      if (found) return found;
      await pause(85);
    } while (Date.now()<end);
    fail(reason);
  }
  function visible(el) {
    if (!el?.isConnected || el.closest('[hidden], [aria-hidden="true"]')) return false;
    if (typeof el.checkVisibility==='function') return el.checkVisibility({checkVisibilityCSS:true});
    for (let p=el; p; p=p.parentElement) {
      const cs=p.ownerDocument.defaultView.getComputedStyle(p);
      if (cs.display==='none'||cs.visibility==='hidden') return false;
    }
    return true;
  }
  const locked = el => !el || !!el.closest(':disabled,.is-disabled,[aria-disabled="true"],[inert]');
  function fields(doc) {
    const found={};
    for(const item of all(doc,'.el-form-item')) {
      const label=text(item.querySelector('.el-form-item__label')).replace(/^[*\s]+|[：:]\s*$/g,'');
      const key=Object.keys(labels).find(k=>label===labels[k] || (k==='progress' && label.startsWith('作品集进度')));
      if (key) found[key]=item.querySelector('.el-form-item__content') || item;
    }
    return found;
  }
  function submitButton(doc) {
    const buttons=all(doc,'.lesson-page button,.el-form button').filter(b=>text(b)==='提交上课记录' && visible(b));
    return buttons.length===1 ? buttons[0] : null;
  }
  function ready(doc=document) {
    const f=fields(doc);
    return !!(f.start?.querySelector('.el-date-editor input') && f.student?.querySelector('[role="combobox"]') && f.course && f.minutes && f.progress && f.content && f.homework && submitButton(doc) && teacher(doc));
  }
  function selected(item) {
    const p=item?.querySelector('.el-select__placeholder:not(.is-transparent)');
    const value=text(p?.querySelector('span')||p);
    return /^(输入姓名|选择课程|选择进度|选择或输入|请选择|Select\b)/i.test(value)?'':value;
  }
  function teacher(doc=document) {
    const who=doc.querySelector('.topbar .who');
    const t=who && clean(Array.from(who.childNodes).filter(x=>x.nodeType===3).map(x=>x.textContent).join(' '));
    return t || selected(fields(doc).teacher) || '';
  }
  const num2 = n=>String(n).padStart(2,'0');
  const minute = n=>Math.floor(Number(n)/60000)*60000;
  function localDate(ts,doc) {
    const d=new doc.defaultView.Date(ts);
    return [d.getFullYear(),num2(d.getMonth()+1),num2(d.getDate())].join('/')+' '+num2(d.getHours())+':'+num2(d.getMinutes());
  }
  function parseDate(str, bj=true) {
    const m=String(str).match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s+(\d{1,2}):(\d{2})/);
    if(!m) return 0;
    const [,y,mo,d,h,mi]=m.map(Number);
    return bj?Date.UTC(y,mo-1,d,h-8,mi):new Date(y,mo-1,d,h,mi).getTime();
  }
  function beijing(f) {
    const hint=all(f.start,'.lf-hint').find(el=>text(el).includes('北京时间'));
    return parseDate(text(hint));
  }
  function duration(s) {
    const v=clean(s).replace(/\s/g,'').replace(/[。.]+$/,'').replace(/^一/,'1').replace(/^两/,'2').replace('个','');
    if (v==='半小时') return 30;
    if (/^\d+半小时$/.test(v)) return parseInt(v,10)*60+30;
    if (/^\d+分(?:钟)?$/.test(v)) return parseInt(v,10);
    const m=v.match(/^(\d+(?:\.\d+)?)小时(?:(\d+)分(?:钟)?|半)?$/);
    return m ? Math.round(Number(m[1])*60) + (v.endsWith('半') ? 30 : Number(m[2] || 0)) : 0;
  }
  function durationText(m) {
    return (m>=60?Math.floor(m/60)+'小时':'')+(m%60?m%60+'分钟':'');
  }
  const pct=s=>clean(s).match(/^(?:\d{1,3}%|N\/A)/i)?.[0]?.toUpperCase()||clean(s);
  const typeText=s=>clean(s).match(/^(?:电子游戏|桌面游戏|N\/A)/)?.[0] || '';
  // The portal uses both regular radios and segmented radio buttons. Read the
  // actual input for state, and use its visible label for the click.
  function typeChoices(field) {
    const controls=new Map();
    for(const node of all(field,'input[type="radio"],[role="radio"],.el-radio-button,.el-radio')){
      const input=node.matches('input')?node:node.querySelector('input[type="radio"]');
      const button=node.closest('.el-radio-button,.el-radio,label') ||
        Array.from(input?.labels||[]).find(el=>field.contains(el)) || node.closest('[role="radio"]') || node;
      if(controls.has(button)||!visible(button))continue;
      const label=typeText(text(button.querySelector('.el-radio-button__inner,.el-radio__label'))) ||
        typeText(text(button)) || typeText(button.getAttribute('aria-label')) || typeText(input?.value);
      if(!label)continue;
      const checked=input?input.checked:button.getAttribute('aria-checked')==='true'||button.matches('.is-active,.is-checked');
      controls.set(button,{button,label,checked,disabled:locked(button)||!!input&&locked(input)});
    }
    return [...controls.values()];
  }
  function checkedType(field) {
    const selected=typeChoices(field).filter(x=>x.checked);
    return selected.length===1?selected[0].label:'';
  }
  const firstName=s=>clean(s).split(/\s+·\s+/)[0].trim();
  function read(doc=document) {
    const f=fields(doc);
    if(!f.start || !f.student) fail('请打开填写上课记录页面');
    const student=selected(f.student);
    const out={
      student, name:firstName(student), teacher:selected(f.teacher)||teacher(doc),
      start:beijing(f)||parseDate(f.start.querySelector('input')?.value,false),
      course:selected(f.course), minutes:duration(selected(f.minutes)),progress:pct(selected(f.progress)),
      type:checkedType(f.type)
    };
    for (const k of textKeys) out[k]=line(f[k]?.querySelector('textarea,input')?.value);
    return out;
  }
  const feedbackKeys=new Map([
    ...textKeys.map(k=>[labels[k],k]),['本次上课内容','content'],['本节课内容','content'],
    ['本次作业','homework'],['本次作业布置','homework'],['课后作业','homework']
  ]);
  function detailText(el){
    if(!el)return '';
    if(!el.querySelector('br'))return line(el.textContent);
    const walk=n=>n.nodeType===3?n.nodeValue:n.nodeName==='BR'?'\n':Array.from(n.childNodes,walk).join('');
    return line(walk(el))
  }
  // Only the immediately following expansion belongs to this lesson. The
  // workspace hides the original list, so innerText cannot preserve its breaks.
  function details(tr){
    const next=tr.nextElementSibling;
    if(!next||next.matches('tr.el-table__row'))return null;
    const cell=next.querySelector('.el-table__expanded-cell');
    if(!cell)return null;
    const result={};
    for(const p of all(cell,'p,.lc-section')){
      const label=p.querySelector('.lc-label');
      const value=detailText(p),i=value.search(/[:：]/);
      const title=label?text(label).replace(/[：:]$/,''):i>=0?value.slice(0,i):'';
      const k=feedbackKeys.get(title.replace(/\s+/g,''));
      if(k)result[k]=label?detailText(p.querySelector('.lc-text')):value.slice(i+1).trim()
    }
    return result
  }
  function summary(doc=document) {
    const card=doc.querySelector('.summary-wrap .lesson-card');
    if(!card) return null;
    const [teacherNode,courseNode]=all(card,'.lc-meta b');
    const dt=text(card.querySelector('.lc-time')), name=text(card.querySelector('.lc-name'));
    const start=parseDate(dt);
    if(!name || !start) return null;
    const courseLabel=text(courseNode);
    const project=courseLabel.match(/^(项目[一二三四]|单项目)\s*(?:[·/（(]\s*)?(电子游戏|桌面游戏|N\/A)[）)]?$/);
    const result={name,student:'',teacher:text(teacherNode),start,minutes:duration(dt.split('·').pop()),course:project?.[1]||courseLabel,
      progress:pct(text(card.querySelector('.lc-progress .el-progress__text span,.lc-progress .el-progress__text'))),type:project?.[2]||'',content:'',homework:'',last:'',next:'',note:''};
    for(const section of all(card,'.lc-section')){
      const lab=text(section.querySelector('.lc-label')).replace(/[\s:：]/g,'');
      const k=feedbackKeys.get(lab);
      if(k==='content'||k==='homework')result[k]=detailText(section.querySelector('.lc-text'));
    }
    return result;
  }
  function rows(doc=document) {
    const result=[], teacherName=teacher(doc);
    for (const tr of all(doc,'.el-table__body tr.el-table__row')) {
      const c=Array.from(tr.cells);
      const start=parseDate(text(c[1]));
      if(!c[6] || !visible(tr)) continue;
      const ptype=c[3].querySelector('.ptype'), type=typeText(text(ptype));
      const course=text(c[3]).replace(text(ptype),'').trim();
      const d={name:text(c[2]),student:'',teacher:teacherName,start,course,type,progress:pct(text(c[4])),minutes:duration(text(c[5]))||null,durationRaw:text(c[5]),content:raw(c[6]),homework:'',last:'',next:'',note:''};
      Object.assign(d,details(tr));
      result.push(d);
    }
    return result;
  }
  function writeInput(el,value,change=false) {
    if(locked(el)||el.readOnly) fail('输入框不可编辑');
    const w=el.ownerDocument.defaultView;
    el.focus();
    el.value=value;
    el.dispatchEvent(new w.Event('input',{bubbles:true}));
    if(change) el.dispatchEvent(new w.Event('change',{bubbles:true}));
  }
  function lessonTime(doc=document){
    const f=fields(doc),field=f.start,input=field?.querySelector('.el-date-editor input');
    if(!input||!visible(field))return null;
    const hint=all(field,'.lf-hint').find(el=>text(el).includes('北京时间'));
    const confirmed=beijing(f),time=confirmed||parseDate(input.value,false);
    const consistent=confirmed?input.value===localDate(confirmed,doc):!input.value.trim();
    return {field,input,hint,time:time||null,consistent,locked:locked(input)||input.readOnly}
  }
  async function setTime(doc,ts,sig,expected) {
    const f=fields(doc), input=f.start.querySelector('.el-date-editor input');
    function verifyTarget(){
      guard(sig);
      if(!expected)return;
      const current=lessonTime(doc);
      if(input!==expected.input||current?.input!==input||current.locked||!current.consistent||current.time!==expected.time)
        fail('原表时间已变化，请重新读取后再试');
    }
    verifyTarget();
    const wanted=localDate(ts,doc);
    if(input.value===wanted && beijing(f)===ts) return;
    input.focus();
    input.click();
    await pause(80);
    verifyTarget();
    writeInput(input,wanted);
    await pause(70);
    guard(sig);
    if(expected&&lessonTime(doc)?.input!==input)fail('表单已变化，请重新核对');
    // 仅在日期编辑器内确认时间，不向表单或其他元素发送回车。
    const w=doc.defaultView;
    const enter=new w.KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true});
    const boundary=input.closest('.el-date-editor')||input;
    const keepInside=e=>{if(e===enter)e.stopPropagation()};
    boundary.addEventListener('keydown',keepInside);
    try{input.dispatchEvent(enter)}finally{boundary.removeEventListener('keydown',keepInside)}
    await pause(130);
    input.blur();
    await until(()=>input.value===wanted && beijing(fields(doc))===ts,sig,'时间未生效或北京时间不符，已停止',2600);
  }
  function matchOptions(doc,input) {
    const list=doc.getElementById(input.getAttribute('aria-controls')||'');
    return all(list,'[role="option"]').filter(visible);
  }
  async function pick(doc,key,d,sig) {
    guard(sig);
    const item=fields(doc)[key], input=item?.querySelector('input[role="combobox"]');
    if (locked(input)) fail(labels[key]+'不可编辑');
    const value=key==='student'?clean(d.student||d.name):d[key];
    // The course's optional <small> carries the lock owner, never the course label.
    const labelOf=el=>text(key==='course'?(el.querySelector('span')||el):el);
    const match=s=>{
      if(key==='student') return d.student?clean(s)===value:firstName(s)===value;
      if(key==='progress') return pct(s)===d.progress;
      if(key==='minutes') return duration(s)===d.minutes;
      return clean(s)===value;
    };
    if(input.getAttribute('aria-expanded')!=='true') input.click();
    await pause(100);
    guard(sig);
    if(key==='student') {
      writeInput(input,d.name);
      await pause(450);
    } else if(key==='minutes' && ![30,45,60,90,120].includes(value)) {
      writeInput(input,durationText(value));
      await pause(370);
    }
    const option=await until(()=>{
      const found=matchOptions(doc,input).filter(x=>match(labelOf(x)));
      if(found.length>1) {
        if(key!=='student')fail('存在多个匹配项，请手动核对'+labels[key]);
        const students=found.filter(el=>!locked(el)).map(labelOf);
        if(d.student||students.length<2||new Set(students).size!==students.length)
          fail('教务档案有重复或不可选的同名学生，请在原表单核对学号');
        const err=new Error('有同名学生，请点「选择学号」核对教务档案');
        err.students=students;
        throw err;
      }
      if(found.length===1) {
        if(locked(found[0])) fail(labels[key]+'已锁定或不可选：'+text(found[0]));
        return found[0];
      }
    },sig,labels[key]+'未匹配，请核对姓名、选项或时长',key==='student'?7500:3000);
    guard(sig);
    const chosen=labelOf(option);
    option.click();
    await until(()=>input.getAttribute('aria-expanded')!=='true' && match(selected(item)),sig,labels[key]+'未正确选中',2300);
    if(key==='student' && chosen!==selected(item)) fail('所选学生档案与显示不一致');
    return chosen;
  }
  async function chooseType(doc,d,sig) {
    if(needsProjectType(d)){
      await until(()=>visible(fields(doc).type),sig,'未显示立项或结项的项目类型，请核对',2000);
    }
    const f=fields(doc);
    if (!f.type || !visible(f.type)) return;
    const desired=typeText(d.type);
    if (!desired) fail('该进度需要选择项目类型，请先核对');
    const radio=await until(()=>{
      const matches=typeChoices(fields(doc).type).filter(x=>x.label===desired);
      if(matches.length>1)fail('教务页有多个「'+desired+'」选项，请手动核对');
      return matches[0];
    },sig,'未找到项目类型「'+desired+'」，请核对教务表单',2500);
    if(!radio.checked){
      if(radio.disabled)fail('教务页已锁定项目类型「'+desired+'」，请核对');
      guard(sig);
      radio.button.click();
    }
    await until(()=>checkedType(fields(doc).type)===desired,sig,'项目类型「'+desired+'」未生效',2000);
  }
  function checkTeacher(doc, d) {
    const who=teacher(doc), shown=selected(fields(doc).teacher);
    if (!who || (d.teacher && clean(d.teacher)!==who) || (shown && who!==shown)) fail('当前上课老师与草稿不符，已停止');
    return who;
  }
  function verify(doc,d) {
    const f=fields(doc), r=read(doc);
    checkTeacher(doc,d);
    if(!d.name || r.name!==clean(d.name) || (d.student && clean(d.student)!==r.student)) fail('学生或学号不一致，请核对');
    if(beijing(f)!==minute(d.start) || f.start.querySelector('input')?.value!==localDate(minute(d.start),doc)) fail('北京时间与草稿不一致');
    if(r.course!==d.course || r.progress!==d.progress || r.minutes!==Number(d.minutes)) fail('课程、进度或时长不一致，请核对');
    if(needsProjectType(d)&&!visible(f.type)) fail('未显示立项或结项的项目类型，请核对');
    if(f.type && visible(f.type) && (!r.type || r.type!==typeText(d.type))) fail('项目类型不一致');
    for(const k of textKeys) if(r[k]!==line(d[k])) fail(labels[k]+'与草稿不一致');
    const error=all(doc,'.el-form-item__error').find(visible);
    if(error) fail('表单校验未通过：'+text(error));
    return r;
  }
  async function fill(d,doc=document,signal) {
    guard(signal);
    if(used.has(doc)) fail('该页已经尝试提交，请先核对记录');
    prepared.delete(doc);
    if(!ready(doc)) fail('未找到可填写的上课记录表单');
    checkTeacher(doc,d);
    const target=completeProjectType({...d,start:minute(d.start),name:clean(d.name),student:clean(d.student),minutes:Number(d.minutes),progress:pct(d.progress)});
    if(!target.name||!Number.isFinite(target.start)||!target.start||!target.course||!Number.isInteger(target.minutes)||target.minutes<=0||!target.progress) fail('请补全学生、时间、课程、时长和进度');
    if(target.student && firstName(target.student)!==target.name) fail('姓名与学生档案不一致');
    const before=read(doc);
    if(before.student && (before.name!==target.name || (target.student && before.student!==target.student))) fail('页面已有其他学生的记录，请打开空白表单');
    await setTime(doc,target.start,signal);
    target.student=await pick(doc,'student',target,signal);
    await until(()=>doc.querySelector('.proj-board .pchip') && selected(fields(doc).student)===target.student,signal,'未能核实学生项目归属，请检查档案加载情况',9500);
    await pause(200);
    await pick(doc,'course',target,signal);
    await pick(doc,'minutes',target,signal);
    await pick(doc,'progress',target,signal);
    await pause(140);
    guard(signal);
    await chooseType(doc,target,signal);
    const f=fields(doc);
    for(const k of textKeys) {
      guard(signal);
      const input=f[k]?.querySelector('textarea,input');
      if(!input && !target[k]) continue;
      if(!input) fail('未找到'+labels[k]);
      writeInput(input,line(target[k]),true);
      input.blur();
    }
    await pause(330);
    guard(signal);
    const verified=verify(doc,target);
    prepared.set(doc,{...verified});
    return verified;
  }
  async function submit(d,doc=document,signal,beforeClick) {
    guard(signal);
    const previous=prepared.get(doc);
    if(!previous || used.has(doc)) fail('请在新页面重新核对，禁止重复提交');
    if(!ready(doc) || !previous.content || !previous.homework) fail('表单未就绪，或上课内容、作业为空');
    const now=verify(doc,previous);
    verify(doc,{...d,progress:pct(d.progress)});
    const btn=submitButton(doc);
    const blocking=()=>all(doc,'[role="dialog"],[role="alertdialog"],.el-message-box,.el-overlay').find(visible);
    if(locked(btn) || btn.classList.contains('is-loading') || blocking() || summary(doc)) fail('页面存在弹窗或提交按钮不可用');
    const oldNotices=new Set(all(doc,'.el-message,.el-notification'));
    guard(signal);
    beforeClick?.();
    used.add(doc);
    prepared.delete(doc);
    btn.click();
    const verifyHistory=message=>{throw Object.assign(new Error(message),{verifyHistory:true})};
    const started=Date.now();
    let mismatchSince=0,mismatchReason='',dialogSince=0;
    return until(()=>{
      const error=all(doc,'.el-message--error,.el-message--warning,.el-notification--error,.el-form-item__error').find(el=>!oldNotices.has(el)&&visible(el));
      if(error) fail('系统提示：'+text(error).slice(0,120)+'，请核对提交结果');
      // Loading overlays can appear during a save. Never act on a real dialog.
      const dialog=all(doc,'[role="dialog"],[role="alertdialog"],.el-message-box,.el-dialog').find(visible);
      if(dialog){
        if(!dialogSince)dialogSince=Date.now();
        if(Date.now()-dialogSince<500)return;
        const reason=text(dialog.querySelector('.el-message-box__message,.el-dialog__body')).slice(0,180);
        fail('教务系统弹出确认框'+(reason?'「'+reason+'」':'')+'，请人工核实，切勿重复提交');
      }
      dialogSince=0;
      const card=summary(doc), side=doc.querySelector('.summary-wrap .summary-side');
      if(visible(side) && /已保存到飞书/.test(text(side))) {
        const differences=card?['name','start','course','teacher','minutes','progress','type','content','homework'].filter(k=>{
          if(k==='progress'&&!/^\d+%$/.test(now.progress))return false;
          if(['type','content','homework'].includes(k)&&!card[k])return false;
          return card[k]!==now[k]
        }):[];
        if(card&&!differences.length)return {message:'已保存到飞书',record:card};
        if(!mismatchSince)mismatchSince=Date.now();
        const fields=differences.map(k=>k==='name'?'学生姓名':labels[k]).join('、');
        if(fields)mismatchReason='回执的'+fields+'与表单不一致';
      }
      // A short-lived receipt can vanish before the rest of the card renders.
      if(mismatchSince&&Date.now()-mismatchSince>700)verifyHistory(mismatchReason||'教务提示已保存，但未能读取回执详情');
      if(Date.now()-started>=15500&&!blocking())verifyHistory('等待教务回执超时');
    },signal,'未能核实保存回执，可能已提交，请先在上课记录中核对，切勿直接重试',16000);
  }
  return {ready,teacher,read,studentField:doc=>fields(doc).student,studentSelection:selected,summary,rows,details,fill,submit,lessonTime,setTime};
})();
