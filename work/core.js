const defaultSettings={match:'一对一',exclude:'80lv',aliases:'',auto:false,poll:false,content:'一对一作业与项目反馈',homework:'根据本次反馈修改并完善项目'};
const defaults=()=>({events:[],history:[],drafts:[],scanned:0,synced:0,prefs:{...defaultSettings},syncNote:''});
const uuid=()=>crypto.randomUUID();
let owner='',state=defaults(),tab='board',selection=new Set(),bucket='draft',task=null,popup='',temporaryURL='',folderName='',editing=null,alertPending=false,fetching=false,queuedFeed='';
const namespace=(kind)=>'krecord-v1:'+encodeURIComponent(owner)+':'+kind;
function ensureOwner(){if(!owner||owner!==Portal.teacher())fail('请先登录并确认当前上课老师。')}
function load(){
 ensureOwner();
 const stored=GM_getValue(namespace('workspace'),'');
 state=stored?JSON.parse(stored):defaults();state.prefs={...defaultSettings,...state.prefs};
 // Older drafts use the same value in the editor, preview and submission snapshot.
 state.drafts.forEach(completeProjectType);
}
function save(){
 ensureOwner();state.rev=uuid();
 GM_setValue(namespace('workspace'),JSON.stringify(state));
}
function transaction(fn){
 load();const result=fn(state);save();return result
}
function blankDraft(init={}){
 return completeProjectType({id:uuid(),name:'',student:'',start:Math.floor(Date.now()/1800000)*1800000,course:'',minutes:60,teacher:owner,progress:'',type:'',last:'',note:'',next:'',content:state.prefs.content,homework:state.prefs.homework,eventKey:'',updated:Date.now(),status:'draft',issue:'',...init});
}
const draftBy=id=>state.drafts.find(d=>d.id===id);
const eventBy=key=>state.events.find(e=>e.key===key);
const isUnknown=d=>['submitting','unknown'].includes(d.status);
function blocker(d,when=Date.now()){
 const e=eventBy(d.eventKey);
 if(d.status!=='draft')return '已处理或需核实结果';
 if(d.teacher!==owner)return '授课老师不匹配';
 if(d.issue)return d.issue;
 if(e?.cancelled||e?.missing||e?.skipped)return '约课取消、缺失或已跳过';
 const missing=[];
 if(!d.name)missing.push('学生姓名');
 if(!d.start)missing.push('上课时间');
 if(!d.course)missing.push('课程');
 if(!d.progress)missing.push('项目进度');
 if(!d.content?.trim())missing.push('上课内容');
 if(!d.homework?.trim())missing.push('作业布置');
 if(missing.length)return '缺少'+missing.join('、');
 if(d.start%60000!==0)return '需确认上课时间到分钟';
 if(!Number.isInteger(d.minutes)||d.minutes<=0)return '时长待核对';
 if(needsProjectType(d)&&!d.type)return '待选项目类型';
 if(d.start+d.minutes*60000>when)return '尚未下课';
 if(state.history.some(r=>sameSlot(d,r)))return '教务中已有同名同时间记录';
 if(state.drafts.some(r=>d.id!==r.id&&sameSlot(d,r)&&(r.status!=='trash'||r.trashFrom==='unknown')))return '同名同时间有多份记录';
 if(d.err){
   if(d.err.startsWith('有同名学生'))return '待选学号';
   if(d.err.startsWith('课程名称已锁定'))return '课程已锁定';
   return '需重新试填';
 }
 return '';
}
function closePopup(force=false){
 if(!force&&task)return;
 if(temporaryURL){URL.revokeObjectURL(temporaryURL);temporaryURL=''}
 popup='';editing=null;queuedFeed='';$('#pop').hidden=true;$('#pop').replaceChildren();$('#app').inert=false
}
function pop(title,html,kind='info',large=false){
 closePopup(true);popup=kind;$('#pop').hidden=false;$('#app').inert=true;
 $('#pop').innerHTML=`<div role="dialog" aria-modal="true" class="box ${large?'large':''}"><div class="between"><h3>${esc(title)}</h3>${kind==='task'?'':action('close',ico('close',20),'','icon','aria-label="关闭"')}</div>${html}</div>`;
}
function formField(label,key,val,attr='',wide=false,area=false){
 const nm=`name="${esc(key)}" ${attr}`;
 if(area&&(key==='content'||key==='homework')){
   const id=(wide?'lesson-':'template-')+key;
   return `<div class="phrase-field ${wide?'fullrow':''}"><label for="${id}">${esc(label)}</label><textarea id="${id}" ${nm}>${esc(val)}</textarea></div>`
 }
 return `<label class="${wide?'fullrow':''}">${esc(label)}${area?`<textarea ${nm}>${esc(val)}</textarea>`:`<input ${nm} value="${esc(val)}">`}</label>`
}
const media=matchMedia('(prefers-color-scheme: dark)');
let theme={...baseTheme,...JSON.parse(GM_getValue('krecord-display','{}'))};
function saveTheme(){GM_setValue('krecord-display',JSON.stringify(theme))}
const host=document.createElement('div');host.id='maxs-workbench-v1';host.style.cssText='position:fixed;z-index:2147483600;inset:auto 0 0 auto;width:0;height:0;';
document.body.appendChild(host);
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>${css+deskCSS+zoneCSS}</style><div id="scrim" hidden></div><div class="floating" id="app" hidden></div><div id="pop" hidden></div><div id="toast" role="status" hidden></div>`;
let displayedCard=null;
async function lessonFeedback(row){
 const d=await LiveRows.withDetails(row);
 ensureOwner();
 if(d.teacher!==owner||task)fail('当前老师或任务已改变，请重新打开记录');
 if(LiveRows.missingHomework(d.homework))fail('未读到本次作业，请同步全部记录后重试。');
 return d
}
async function previewLesson(row){
 const d=await lessonFeedback(row);
 if(!popup)return openCard(d)
}
function copyLesson(row,mode='copy-img'){
 // Keep clipboard.write inside the original click, while the PNG waits for the detail row.
 return exportCard(row,mode,lessonFeedback(row).then(d=>Card.render(d)))
}
async function openCard(record){
 if(!record?.name||!record.start)fail('缺少学生或时间');
 const d={...record};const blob=await Card.render(d);
 pop('课堂反馈 · '+d.name,`<img class="preview" alt="打卡图预览"><p class="hint">${esc(Card.filename(d))}<br>保存到 ${esc(folderName||'浏览器下载目录')} · 不包含备注</p><div class="row bottom">${action('copy-img','复制图片')}${action('save-img','保存 PNG')}${action('both-img','复制并保存','','primary')}</div>`,'card');
 displayedCard={d,blob};temporaryURL=URL.createObjectURL(blob);$('.preview').src=temporaryURL;
 if(d.homework)$('.preview').alt='打卡图预览 · 本次作业 '+d.homework
}
async function exportCard(d,mode='copy-img',blob=null){
 if(!d?.name||!d.start)fail('此页没有可用的课堂反馈，请先打开一条记录');
 const source=blob||Card.render(d),ops=[];
 if(mode!=='save-img')ops.push(Card.copy(source));
 if(mode==='save-img'||mode==='both-img')ops.push(Card.save(source,Card.filename(d)));
 // The clipboard can reject before it consumes the PNG promise.
 const [rendered,...res]=await Promise.allSettled([source,...ops]);
 if(rendered.status==='rejected')throw rendered.reason;
 toast(res.map(x=>x.status==='fulfilled'?x.value:x.reason?.message||'操作未完成').join('\n'),res.some(x=>x.status==='rejected'))
}
function settings(){
 const p=state.prefs,subscribed=!!GM_getValue(namespace('url'),'');
 const ck=(k,t)=>`<label class="inline"><input name="${k}" type="checkbox" ${p[k]?'checked':''}>${t}</label>`;
 return `<div class="between"><div><h2>设置</h2><p class="hint">${esc(owner)}老师 · 资料保存在当前浏览器</p></div>${action('save-prefs','保存日历与模板','','primary')}</div>
 <div class="grid2"><div><section class="sect"><div class="between"><h3>Google 日历</h3><span class="${subscribed?'good':'subtle'}">${subscribed?'已配置 · 只读':'未连接'}</span></div>
 <p class="hint">Google 日历 → 设置 → 选择日历 → 集成日历 → 以 iCal 格式显示的非公开网址。仅在弹窗中粘贴。持有链接的人可以读取这本日历，请勿分享。</p>
 <div class="row">${action('connect',subscribed?'更换订阅':'连接 Google 日历','','primary')}${subscribed?action('disconnect','取消订阅'):''}${action('file','导入 .ics')}</div>
 <div id="cal-prefs" class="formgrid">${formField('标题包含任一关键词','match',p.match)}${formField('排除任一关键词','exclude',p.exclude)}
 ${formField('学生别名 · 每行一组','aliases',p.aliases,'placeholder="英文姓名=中文姓名"',true,true)}
 </div><p class="hint">多个词用逗号分隔。匹配 w/ 后的姓名，可将英文名映射为教务姓名。同步最近 90 天至未来 180 天。</p>
 ${ck('poll','教务页在前台时，每 30 分钟同步一次')}${ck('auto','为新识别的约课自动建草稿，不提交')}
 </section><section class="sect"><h3>新草稿模板</h3>${formField('上课内容','content',p.content,'',false,true)}${formField('作业布置','homework',p.homework,'',false,true)}${action('save-prefs','保存日历与模板','','primary')}</section></div>
 <div>${LessonTime.settings()}${themePanel()}<section class="sect"><h3>打卡图</h3><b id="folder">${esc(folderName||'浏览器下载目录')}</b>
 <div class="row">${action('folder','选择保存文件夹')}${action('forget','忘记目录','','link')}</div><p class="hint">上课明细的复制按钮只把打卡图放入剪贴板。要保存文件，请打开图片预览，点击「保存 PNG」。建议选择专用空文件夹，重名时会自动增加序号。</p></section>
 <section class="sect"><div class="between"><h3>课录 v${esc(RELEASE.version)}</h3><span class="subtle">由油猴检查更新</span></div>
 <p class="hint">油猴会按设置的周期检查 GitHub 发布的通用版。请在油猴中开启更新检查和自动安装，更新后刷新教务页即可。</p></section>
 <section class="sect"><h3>本地数据</h3><p class="hint">工作台按当前老师姓名保存。草稿导出包含学生资料，请妥善保管。不会导出订阅链接或文件夹权限。</p>
 <div class="row">${action('backup','导出草稿')}${action('restore','导入草稿')}</div></section></div></div>`
}
function readFile(accept,cb){
 const f=document.createElement('input');f.type='file';f.accept=accept;f.addEventListener('change',async()=>{try{const file=f.files[0];if(!file)return;if(file.size>24*1024*1024)fail('文件过大，请选择小于 24 MB 的文件');await cb(await file.text())}catch(e){toast(e.message,true)}});f.click()
}
function updatePrefs(){
 const vals=Object.fromEntries(['match','exclude','aliases','poll','auto','content','homework'].map(k=>{const el=$('main [name="'+k+'"]');return [k,el.type==='checkbox'?el.checked:el.value.trim()]}));
 if(!vals.match)fail('请指定约课标题关键词，避免读取无关会议。');
 aliases(vals.aliases);transaction(s=>s.prefs=vals);toast('日历规则和草稿模板已保存')
}
function aliases(str){
 return Object.fromEntries(str.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{
 const parts=l.split(/[=＝]/).map(s=>s.trim());if(parts.length!==2||!parts[0]||!parts[1])fail('别名请按 英文姓名=中文姓名 每行一组填写');return parts
 }))
}
function restoreDrafts(str){
 let obj;try{obj=JSON.parse(str)}catch{fail('请使用此脚本导出的 JSON 文件')}
 if(obj?.format!=='maxs-drafts-1'||!Array.isArray(obj.drafts)||obj.teacher!==owner)fail('备份与当前老师不匹配');
 let n=0;
 transaction(s=>{for(const a of obj.drafts){
 if(!a||a.status!=='draft'||!Number.isSafeInteger(a.start)||a.start<946684800000||a.start>4102444800000||!Number.isInteger(a.minutes)||s.drafts.some(d=>sameSlot(d,a)))continue;
 const d=blankDraft({start:a.start,minutes:a.minutes,issue:'从备份恢复，请核对'});
 for(const k of ['name','course','student','progress','type','last','next','note','content','homework'])d[k]=String(a[k]||'').slice(0,20000);
 s.drafts.push(completeProjectType(d));n++
 }});toast('已导入 '+n+' 条草稿，重复项已跳过')
}
